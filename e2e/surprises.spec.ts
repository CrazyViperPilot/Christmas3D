import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { advance, collectErrors, enterDesktop, openGame } from './helpers';

const MAX_DRAW_CALLS = 300;

/** Starts a round in which every roll of the dice is `value`: 0.1 brings star and parade early. */
async function startLoadedRound(page: Page, value: number): Promise<void> {
  await openGame(page);
  await enterDesktop(page);
  await page.evaluate((v) => {
    Math.random = () => v;
    window.__game!.startRound();
  }, value);
}

/** Where on the screen a point 1 m above an object's feet is: -1 to 1 in both directions. */
function onScreen(page: Page, find: 'star' | 'marchers'): Promise<{ x: number; y: number }[]> {
  return page.evaluate((what) => {
    const { engine, goblins } = window.__game!;
    const { camera, scene } = engine;
    camera.updateMatrixWorld(true);
    const objects =
      what === 'star'
        ? [scene.getObjectByName('ShootingStar')].filter((o: any) => o.visible)
        : goblins.goblins.filter((g: any) => g.path.secondsFor && g.isActive()).map((g: any) => g.group);
    return objects.map((o: any) => {
      const { x, y } = o.position.clone().project(camera);
      return { x, y };
    });
  }, find);
}

test('die Sternschnuppe fliegt durchs Bild, und ein Klick auf sie bringt Turbo', async ({ page }) => {
  const errors = collectErrors(page);
  await startLoadedRound(page, 0.1);
  await advance(page, 12.5);
  await expect(page.locator('#hud-phase')).toContainText('Welle 1');

  const seen: number[] = [];
  for (let i = 0; i < 5; i++) {
    await advance(page, 0.5);
    for (const { x, y } of await onScreen(page, 'star')) {
      expect(Math.abs(x)).toBeLessThan(0.95);
      expect(y).toBeGreaterThan(0.1);
      // The buttons at the top cover the last tenth
      expect(y).toBeLessThan(0.8);
      seen.push(x);
    }
  }
  expect(seen.length).toBeGreaterThanOrEqual(5);

  const caught = await page.evaluate(() => {
    const { engine, launcher, bus } = window.__game!;
    let stars = 0;
    bus.on('star:caught', () => stars++);
    const star = engine.scene.getObjectByName('ShootingStar');
    const origin = engine.camera.getWorldPosition(star.position.clone());
    launcher.tryFire(origin, star.position.clone().sub(origin).normalize());
    for (let i = 0; i < 12; i++) engine.step(0.05);
    return { stars, turbo: launcher.isTurboActive(), visible: star.visible };
  });
  expect(caught).toEqual({ stars: 1, turbo: true, visible: false });
  expect(errors).toEqual([]);
});

test('alle fünf Kobolde der Parade sind lange zugleich im Bild, und das Budget hält', async ({ page }) => {
  const errors = collectErrors(page);
  await startLoadedRound(page, 0.1);
  await page.setViewportSize({ width: 480, height: 270 });
  await advance(page, 50);

  let secondsTogether = 0;
  let mostCalls = 0;
  for (let i = 0; i < 28; i++) {
    await advance(page, 1);
    mostCalls = Math.max(
      mostCalls,
      await page.evaluate(() => {
        const { renderer, scene, camera } = window.__game!.engine;
        renderer.info.autoReset = false;
        renderer.info.reset();
        renderer.render(scene, camera);
        return renderer.info.render.calls;
      })
    );
    const row = await onScreen(page, 'marchers');
    if (row.length === 5 && row.every(({ x, y }) => Math.abs(x) < 0.6 && y > -0.75)) secondsTogether++;
  }
  console.log(`Parade: ${secondsTogether} s zu fünft im Bild, höchstens ${mostCalls} Zeichenaufrufe`);
  expect(secondsTogether).toBeGreaterThanOrEqual(6);
  expect(mostCalls).toBeLessThanOrEqual(MAX_DRAW_CALLS);
  expect(errors).toEqual([]);
});

test('ein entkommener Kobold lacht auf dem Schild in beiden Sprachen', async ({ page }) => {
  const errors = collectErrors(page);
  await startLoadedRound(page, 0.99);
  const hint = () => page.evaluate(() => window.__game!.ctx.hud.sign.state.statusHint);
  const escaped = await page.evaluate(() => {
    const { engine, bus } = window.__game!;
    engine.renderer.setAnimationLoop(null);
    let count = 0;
    bus.on('goblin:escaped', () => count++);
    for (let i = 0; i < 600 && count === 0; i++) engine.step(0.05);
    return count;
  });
  expect(escaped).toBe(1);
  expect(await hint()).toBe('Hihi! Den kriegst du nächstes Mal!');
  await page.click('#btn-lang-hud');
  expect(await hint()).toBe('Hihi! Następnym razem go złapiesz!');
  expect(errors).toEqual([]);
});
