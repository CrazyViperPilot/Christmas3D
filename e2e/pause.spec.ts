import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { advance, collectErrors, enterDesktop, openGame } from './helpers';

const QUEST_EMULATOR = `${readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8')};
  window.__quest = new window.IWER.XRDevice(window.IWER.metaQuest3);
  window.__quest.installRuntime({ forceInstall: true });`;

const status = (page: Page) =>
  page.evaluate(() => {
    const { engine, waveDirector, stateMachine } = window.__game!;
    return {
      panel: engine.scene.getObjectByName('PauseVRPanel').visible,
      paused: engine.isGameplayPaused(),
      state: stateMachine.state,
      timeLeft: waveDirector.getTimeRemainingSeconds(),
    };
  });

async function startRoundOnQuest(page: Page): Promise<void> {
  await page.addInitScript(QUEST_EMULATOR);
  await openGame(page);
  await page.evaluate(async () => {
    await window.__game!.startXR('vr');
    window.__game!.startRound();
  });
  await expect.poll(async () => (await status(page)).timeLeft).toBeLessThan(170);
}

/** The emulator applies the change with one of its next frames. */
async function setVisibility(page: Page, state: string): Promise<void> {
  await page.evaluate((s) => (window as any).__quest.updateVisibilityState(s), state);
  await expect
    .poll(() =>
      page.evaluate(() => window.__game!.engine.renderer.xr.getSession().visibilityState)
    )
    .toBe(state);
}

/** A panel ignores the first moment after opening; slow test machines need longer for it. */
const waitForButtons = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => !window.__game!.screens.opening.isGuarded());

/** Points a controller at a panel button and pulls its trigger. */
async function clickInVR(page: Page, hand: 'left' | 'right', buttonId: string): Promise<void> {
  await page.evaluate(
    ([h, id]) => {
      const { engine, screens } = window.__game!;
      const panel = [...screens.panels.keys()].find((p: any) => p.isVisible());
      const { x, y, w, h: height } = panel.buttons.find((b: any) => b.id === id);
      const target = panel.group.position.clone();
      target.x += ((x + w / 2) / panel.canvasWidth - 0.5) * panel.panelWidthMeters;
      target.y -= ((y + height / 2) / panel.canvasHeight - 0.5) * panel.panelHeightMeters;
      const controller = (window as any).__quest.controllers[h];
      controller.position.set(target.x, target.y, engine.camera.position.z - 0.3);
      controller.quaternion.set(0, 0, 0, 1);
    },
    [hand, buttonId] as const
  );
  await waitForButtons(page);
  await page.waitForTimeout(400);
  for (const value of [1, 0]) {
    await page.evaluate(
      ([h, v]) => (window as any).__quest.controllers[h as string].updateButtonValue('trigger', v),
      [hand, value] as const
    );
    await page.waitForTimeout(300);
  }
}

for (const [button, hand] of [
  ['a-button', 'right'],
  ['x-button', 'left'],
] as const) {
  test(`${button} öffnet in der Runde die Pause, der Trigger auf „Weiter“ beendet sie`, async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await startRoundOnQuest(page);
    await page.evaluate(
      ([h, b]) => (window as any).__quest.controllers[h].updateButtonValue(b, 1),
      [hand, button] as const
    );
    await expect.poll(async () => (await status(page)).panel).toBe(true);
    const before = await status(page);
    expect(before).toMatchObject({ paused: true, state: 'PLAYING' });
    await page.waitForTimeout(800);
    expect(await status(page)).toEqual(before);

    await clickInVR(page, hand, 'btn-pause-resume');
    await expect.poll(async () => (await status(page)).panel).toBe(false);
    await expect.poll(async () => (await status(page)).timeLeft).toBeLessThan(before.timeLeft);
    expect(errors).toEqual([]);
  });
}

test('Brille ab: Das Spiel hält an und wartet nach dem Aufsetzen', async ({ page }) => {
  await startRoundOnQuest(page);
  await setVisibility(page, 'hidden');
  await expect.poll(async () => (await status(page)).panel).toBe(true);
  const before = await status(page);
  await setVisibility(page, 'visible');
  await page.waitForTimeout(1000);
  expect(await status(page)).toEqual(before);
});

test('Brille ab im Menü öffnet keine Pause', async ({ page }) => {
  await page.addInitScript(QUEST_EMULATOR);
  await openGame(page);
  await page.evaluate(() => window.__game!.startXR('vr'));
  await setVisibility(page, 'hidden');
  await setVisibility(page, 'visible');
  await page.waitForTimeout(300);
  expect(await status(page)).toMatchObject({ panel: false, paused: false, state: 'MENU' });
});

test('nach dem VR-Start steht das Menü auf Augenhöhe', async ({ page }) => {
  await page.addInitScript(QUEST_EMULATOR);
  await openGame(page);
  await page.evaluate(() => {
    (window as any).__quest.position.set(0, 1.2, 0);
    return window.__game!.startXR('vr');
  });
  const menuHeight = () =>
    page.evaluate(() => window.__game!.mainMenuUI.panel.group.position.y);
  await expect.poll(menuHeight).toBeCloseTo(1.15, 2);
});

test('am PC: ESC hält an, ein Klick auf „Menü“ beendet die Runde', async ({ page }) => {
  await openGame(page);
  await enterDesktop(page);
  await page.evaluate(() => window.__game!.startRound());
  await advance(page, 5);
  await page.keyboard.press('Escape');
  const before = await status(page);
  expect(before).toMatchObject({ panel: true, paused: true });
  await advance(page, 10);
  expect(await status(page)).toEqual(before);

  const spot = await page.evaluate(() => {
    const { engine, screens } = window.__game!;
    const panel = [...screens.panels.keys()].find((p: any) => p.isVisible());
    const { x, y, w, h } = panel.buttons.find((b: any) => b.id === 'btn-pause-menu');
    const point = panel.group.position.clone();
    point.x += ((x + w / 2) / panel.canvasWidth - 0.5) * panel.panelWidthMeters;
    point.y -= ((y + h / 2) / panel.canvasHeight - 0.5) * panel.panelHeightMeters;
    point.project(engine.camera);
    return [((point.x + 1) / 2) * innerWidth, ((1 - point.y) / 2) * innerHeight];
  });
  await page.mouse.click(spot[0], spot[1]);
  expect(await status(page)).toMatchObject({ panel: false, paused: false, state: 'MENU' });
});
