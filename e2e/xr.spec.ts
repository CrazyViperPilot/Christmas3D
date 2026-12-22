import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { collectErrors, enterDesktop, openGame } from './helpers';

/** Emulated Quest 3; Chromium ships its own navigator.xr, hence the forced install. */
const QUEST_EMULATOR = `${readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8')};
  window.__quest = new window.IWER.XRDevice(window.IWER.metaQuest3);
  window.__quest.installRuntime({ forceInstall: true });`;

async function openOnQuest(page: Page): Promise<void> {
  await page.addInitScript(QUEST_EMULATOR);
  await openGame(page);
}

async function setController(page: Page, hand: 'left' | 'right', connected: boolean): Promise<void> {
  await page.evaluate(
    ([h, c]) => {
      (window as any).__quest.controllers[h as string].connected = c;
    },
    [hand, connected] as const
  );
}

const isInXR = (page: Page): Promise<boolean> =>
  page.evaluate(() => window.__game!.engine.isInXR());

const toolParents = (page: Page) =>
  page.evaluate(() => {
    const { launcher, starLasso, input } = window.__game!;
    const describe = (tool: any): string => {
      const slot = input.xr.controllers.find((c: any) => c.raySpace === tool.parent);
      return slot ? (slot.inputSource?.handedness ?? 'nicht verbunden') : tool.parent.name;
    };
    return { launcher: describe(launcher.toolGroup), lasso: describe(starLasso.toolGroup) };
  });

const endSession = (page: Page): Promise<void> =>
  page.evaluate(() => window.__game!.engine.renderer.xr.getSession().end());

for (const [first, second] of [
  ['left', 'right'],
  ['right', 'left'],
] as const) {
  test(`Werfer rechts, Lasso links, wenn sich zuerst ${first} verbindet`, async ({ page }) => {
    await openOnQuest(page);
    await setController(page, second, false);
    await page.evaluate(() => window.__game!.startXR('vr'));
    await expect.poll(async () => Object.values(await toolParents(page))).toContain(first);
    await setController(page, second, true);
    await expect.poll(() => toolParents(page)).toEqual({ launcher: 'right', lasso: 'left' });
  });
}

test('nach der VR-Sitzung lässt sich am PC weiterspielen', async ({ page }) => {
  const errors = collectErrors(page);
  await openOnQuest(page);
  const view = () =>
    page.evaluate(() => {
      const { camera, renderer } = window.__game!.engine;
      return {
        fov: Math.round(camera.fov),
        projection: camera.projectionMatrix.elements.map((n: number) => +n.toFixed(4)),
        roll: +camera.rotation.z.toFixed(4),
        canvas: [renderer.domElement.width, renderer.domElement.height],
      };
    });
  const before = await view();

  await page.evaluate(() => {
    (window as any).__quest.quaternion.set(0, 0, 0.17, 0.985);
    return window.__game!.startXR('vr');
  });
  await expect.poll(() => toolParents(page)).toEqual({ launcher: 'right', lasso: 'left' });
  await page.waitForTimeout(500);
  await endSession(page);
  await expect(page.locator('#overlay')).not.toHaveClass(/hidden/);
  expect(await isInXR(page)).toBe(false);

  await enterDesktop(page);
  await page.evaluate(() => window.__game!.startRound());
  expect(await toolParents(page)).toEqual({
    launcher: 'DesktopLauncherAnchor',
    lasso: 'DesktopLassoAnchor',
  });
  expect(await page.evaluate(() => window.__game!.launcher.toolGroup.visible)).toBe(true);
  expect(await view()).toEqual(before);
  expect(errors).toEqual([]);
});

for (const step of ['makeXRCompatible', 'requestReferenceSpace'] as const) {
  test(`nach gescheitertem VR-Start (${step}) klappt der nächste Versuch`, async ({ page }) => {
    await openOnQuest(page);
    await enterDesktop(page);
    const size = () =>
      page.evaluate(() => {
        const { width, height } = window.__game!.engine.renderer.domElement;
        return [width, height];
      });
    const before = await size();

    const started = await page.evaluate(async (method) => {
      const { engine } = window.__game!;
      const request = navigator.xr!.requestSession.bind(navigator.xr);
      let owner: any = engine.renderer.getContext();
      navigator.xr!.requestSession = async (...args) => {
        const session = await request(...args);
        if (method === 'requestReferenceSpace') owner = session;
        const original = owner[method];
        owner[method] = () => {
          owner[method] = original;
          return Promise.reject(new Error('kaputt'));
        };
        navigator.xr!.requestSession = request;
        return session;
      };
      return engine.enterVR();
    }, step);

    expect(started).toBe('failed');
    expect(await isInXR(page)).toBe(false);
    expect(await size()).toEqual(before);
    // The 3D menu stays open: a failed start must not throw the child out of it.
    await expect(page.locator('#overlay')).toHaveClass(/hidden/);

    expect(await page.evaluate(() => window.__game!.engine.enterVR())).toBe('started');
    expect(await isInXR(page)).toBe(true);
  });
}

test('Namen am PC tippen: nur das Getippte, ESC führt ins 3D-Menü', async ({ page }) => {
  await openGame(page);
  await enterDesktop(page);
  const openKeyboard = () =>
    page.evaluate(() => window.__game!.mainMenuUI.actions.onOpenNewPlayerKeyboard());
  const rotation = () =>
    page.evaluate(() => {
      const { x, y } = window.__game!.engine.camera.rotation;
      return [x, y];
    });

  // Focus sits on a HUD button, which the space bar would press as well.
  await page.click('#btn-mute');
  const muteLabel = await page.locator('#btn-mute').textContent();
  await openKeyboard();
  // Aim at a letter key, so that a stray click would add it.
  await page.mouse.move(480, 270);
  const before = await rotation();
  await page.keyboard.type('Ada B', { delay: 60 });
  expect(await page.evaluate(() => window.__game!.vrKeyboard.text)).toBe('Ada B');
  expect(await rotation()).toEqual(before);
  expect(await page.locator('#btn-mute').textContent()).toBe(muteLabel);

  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).toHaveClass(/hidden/);
  const menuOpen = () => page.evaluate(() => window.__game!.mainMenuUI.panel.isVisible());
  expect(await menuOpen()).toBe(true);

  await openKeyboard();
  await page.keyboard.type('Ada B');
  await page.keyboard.press('Enter');
  expect(await menuOpen()).toBe(true);
  expect(await page.evaluate(() => window.__game!.store.getActivePlayer().name)).toBe('Ada B');
});
