import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { advance, collectErrors, enterDesktop, openGame } from './helpers';

const state = (page: Page): Promise<string> =>
  page.evaluate(() => window.__game!.stateMachine.state);
const giftCount = (page: Page): Promise<number> =>
  page.evaluate(() => window.__game!.gifts.getActiveCount());
const signVisible = (page: Page): Promise<boolean> =>
  page.evaluate(() => window.__game!.engine.scene.getObjectByName('TutorialSign').visible);

/** Where a point of a named object in the 3D world appears in the browser window. */
function onScreen(page: Page, name: string, local: [number, number, number]) {
  return page.evaluate(
    ([objectName, [x, y, z]]) => {
      const { engine } = window.__game!;
      const object = engine.scene.getObjectByName(objectName);
      object.updateWorldMatrix(true, false);
      engine.camera.updateMatrixWorld(true);
      const p = object.position.clone().set(x, y, z);
      object.localToWorld(p).project(engine.camera);
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
    },
    [name, local] as const
  );
}

/** A panel that has just opened ignores clicks for half a second. */
const waitForButtons = (page: Page): Promise<void> => advance(page, 0.6);

const nameOfGift = (page: Page): Promise<string> =>
  page.evaluate(() => window.__game!.gifts.group.children[0].name);

for (const hand of ['right', 'left'] as const) {
  test(`mit der Maus durch die Kobold-Schule (Wurfhand: ${hand})`, async ({ page }) => {
    const errors = collectErrors(page);
    await openGame(page, { introduction: true });
    await page.evaluate((handedness) => {
      const { store } = window.__game!;
      store.updatePlayer(store.getActivePlayer().id, { handedness });
    }, hand);
    await enterDesktop(page);
    await page.evaluate(() => window.__game!.startRound());
    expect(await state(page)).toBe('TUTORIAL');
    expect(await signVisible(page)).toBe(true);
    await advance(page, 1);
    expect(await giftCount(page)).toBe(0);

    const target = await onScreen(page, 'PracticeTargets', [0, 1.42, 0]);
    await page.mouse.click(target.x, target.y);
    await advance(page, 3);
    expect(await giftCount(page)).toBe(1);

    const gift = await onScreen(page, await nameOfGift(page), [0, 0, 0]);
    await page.mouse.move(gift.x, gift.y);
    await page.mouse.down({ button: 'right' });
    await advance(page, 0.6);
    await page.mouse.up({ button: 'right' });
    await advance(page, 1);
    expect(await giftCount(page)).toBe(0);
    await expect(page.locator('#hud-hits')).toContainText('Punkte: 0');

    await advance(page, 3);
    expect(await state(page)).toBe('PLAYING');
    expect(await signVisible(page)).toBe(false);
    await expect(page.locator('#hud-phase')).toContainText('Welle 1');
    expect(await page.evaluate(() => window.__game!.store.getActivePlayer().roundsPlayed)).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('Überspringen mit einem Klick auf das Schild', async ({ page }) => {
  await openGame(page, { introduction: true });
  await enterDesktop(page);
  await page.evaluate(() => window.__game!.startRound());
  await waitForButtons(page);
  const button = await onScreen(page, 'TutorialSign', [-0.39, -0.4, 0]);
  await page.mouse.click(button.x, button.y);
  expect(await state(page)).toBe('PLAYING');
});

test('Üben aus dem Menü, ESC führt zurück und räumt auf', async ({ page }) => {
  await openGame(page);
  await enterDesktop(page);
  await waitForButtons(page);
  // The left place next to the start button
  const practise = await onScreen(page, 'MainMenuVRPanel', [-0.88, -0.55, 0]);
  await page.mouse.click(practise.x, practise.y);
  expect(await state(page)).toBe('TUTORIAL');
  const target = await onScreen(page, 'PracticeTargets', [0, 1.42, 0]);
  await page.mouse.click(target.x, target.y);
  await advance(page, 3);
  expect(await giftCount(page)).toBe(1);

  await page.keyboard.press('Escape');
  expect(await state(page)).toBe('MENU');
  await advance(page, 5);
  expect(await giftCount(page)).toBe(0);
  expect(await signVisible(page)).toBe(false);
  expect(await page.evaluate(() => window.__game!.mainMenuUI.panel.isVisible())).toBe(true);
});

/** Emulated Quest 3; Chromium ships its own navigator.xr, hence the forced install. */
const QUEST_EMULATOR = `${readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8')};
  window.__quest = new window.IWER.XRDevice(window.IWER.metaQuest3);
  window.__quest.installRuntime({ forceInstall: true });`;

/** Holds the controller of that hand at the hip and points it at a place in the world. */
function pointAt(page: Page, hand: 'left' | 'right', name: string, height: number): Promise<void> {
  return page.evaluate(
    ([side, objectName, y]) => {
      const { engine } = window.__game!;
      const goal = engine.scene.getObjectByName(objectName).position.clone();
      goal.y += y;
      const aim = new engine.scene.constructor();
      aim.position.set(side === 'left' ? -0.25 : 0.25, 1, -0.3);
      // Objects look along +z, controllers point along -z.
      aim.lookAt(aim.position.clone().multiplyScalar(2).sub(goal));
      const controller = (window as any).__quest.controllers[side];
      controller.position.copy(aim.position);
      controller.quaternion.copy(aim.quaternion);
    },
    [hand, name, height] as const
  );
}

const trigger = (page: Page, hand: 'left' | 'right', value: 0 | 1): Promise<void> =>
  page.evaluate(
    ([side, v]) => (window as any).__quest.controllers[side].updateButtonValue('trigger', v),
    [hand, value] as const
  );

for (const [throwing, wand] of [
  ['right', 'left'],
  ['left', 'right'],
] as const) {
  test(`mit der Quest durch die Kobold-Schule (Wurfhand: ${throwing})`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.addInitScript(QUEST_EMULATOR);
    await openGame(page, { introduction: true });
    await page.evaluate((handedness) => {
      const { store } = window.__game!;
      store.updatePlayer(store.getActivePlayer().id, { handedness });
      return window.__game!.startXR('vr');
    }, throwing);
    await page.evaluate(() => window.__game!.startRound());
    expect(await state(page)).toBe('TUTORIAL');

    await pointAt(page, throwing, 'PracticeTargets', 1.42);
    await page.waitForTimeout(300);
    await trigger(page, throwing, 1);
    await expect.poll(() => giftCount(page)).toBe(1);
    await trigger(page, throwing, 0);

    await expect
      .poll(() => page.evaluate(() => window.__game!.gifts.gifts[0].state), { timeout: 30_000 })
      .toBe('resting');
    await pointAt(page, wand, await nameOfGift(page), 0);
    await trigger(page, wand, 1);
    await expect
      .poll(() => page.evaluate(() => window.__game!.starLasso.pullProgress), { timeout: 30_000 })
      .toBe(1);
    await trigger(page, wand, 0);
    await expect.poll(() => state(page), { timeout: 60_000 }).toBe('PLAYING');
    expect(errors).toEqual([]);
  });
}
