import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { advance, collectErrors, enterDesktop, openGame } from './helpers';

/** Emulated Quest 3; Chromium ships its own navigator.xr, hence the forced install. */
const QUEST_EMULATOR = `${readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8')};
  new window.IWER.XRDevice(window.IWER.metaQuest3).installRuntime({ forceInstall: true });`;

/** Sizes and places of everything the living-room mode rearranges. */
const places = () => {
  const { sleigh, passthroughMode, goblins, engine } = window.__game!;
  const goblin = goblins.goblins.find((g: any) => g.isActive());
  const sign = engine.scene.getObjectByName('DiegeticNorthPoleHUD');
  return {
    sleigh: [...sleigh.group.position.toArray(), sleigh.group.scale.x],
    sign: sign.position.toArray().map((n: number) => +n.toFixed(2)),
    portals: passthroughMode.portalGroup.visible,
    background: engine.scene.background !== null,
    goblinsInRoom: goblin ? Math.abs(goblin.group.position.x) <= 2 && goblin.group.position.z >= -3.4 : null,
  };
};

test('im Wohnzimmer passt das Spiel in den Raum, danach ist wieder Winter', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(QUEST_EMULATOR);
  await openGame(page);
  const winter = await page.evaluate(places);

  await page.evaluate(() => window.__game!.startXR('ar'));
  await page.evaluate(() => window.__game!.startRound());
  await advance(page, 2);
  expect(await page.evaluate(places)).toMatchObject({
    sleigh: [1.3, 0, -1.2, 0.45],
    portals: true,
    background: false,
    goblinsInRoom: true,
  });

  await page.evaluate(() => window.__game!.waveDirector.skipToBoss());
  await advance(page, 3);
  const boss = await page.evaluate(() => {
    const { position, scale } = window.__game!.snowmanBoss.group;
    return { z: position.z, y: position.y, scale: scale.x };
  });
  expect(boss.z).toBe(-3);
  expect(boss.scale).toBe(0.4);
  expect(boss.y).toBeGreaterThan(0);

  await page.evaluate(() => window.__game!.engine.renderer.xr.getSession().end());
  await expect(page.locator('#overlay')).not.toHaveClass(/hidden/);
  expect(await page.evaluate(places)).toEqual(winter);

  await enterDesktop(page);
  await page.evaluate(() => window.__game!.startRound());
  await advance(page, 1);
  expect(await page.evaluate(places)).toMatchObject({ sleigh: winter.sleigh, goblinsInRoom: false });
  expect(errors).toEqual([]);
});
