import { expect, test } from '@playwright/test';
import { collectErrors, enterDesktop, openGame } from './helpers';

const MAX_EXTRA_GEOMETRIES = 30;
const MAX_DRAW_CALLS = 300;

interface PlayStyle {
  /** Seconds between two hits; gifts are saved in the same rhythm. */
  secondsPerHit: number;
  framesPerSecond: 1 | 4;
}

interface RoundUsage {
  geometries: number;
  textures: number;
  /** Most calls in one frame, main pass plus shadow pass. */
  drawCalls: number;
  giftsSaved: number;
  goblinsHit: number;
}

/**
 * three.js only counts geometries that have been drawn. Tools, boss and panels exist from the
 * start but are hidden in the menu, so draw everything once: what comes on top was created in play.
 */
function countStartGeometries(): number {
  const { renderer, scene, camera } = window.__game!.engine;
  const { popups } = window.__game!.ctx;
  renderer.setAnimationLoop(null);
  // Popups keep a fixed set of text pictures: fill it, or its size would depend on the round's luck.
  for (let i = 0; i < 40; i++) {
    popups.spawn(scene.position, `Text ${i}`);
    if (i % 10 === 9) {
      renderer.render(scene, camera);
      popups.update(5);
    }
  }
  const hidden: any[] = [];
  const culled: any[] = [];
  scene.traverse((o: any) => {
    if (!o.visible) hidden.push(o);
    if (o.frustumCulled) culled.push(o);
  });
  hidden.forEach((o) => (o.visible = true));
  culled.forEach((o) => (o.frustumCulled = false));
  renderer.render(scene, camera);
  hidden.forEach((o) => (o.visible = false));
  culled.forEach((o) => (o.frustumCulled = true));
  return renderer.info.memory.geometries;
}

/** Plays one round in fast-forward, in steps of 0.05 s. */
function playRound({ secondsPerHit, framesPerSecond }: PlayStyle): RoundUsage {
  const { engine, waveDirector, goblins, snowmanBoss, starLasso } = window.__game!;
  const { renderer, scene, camera } = engine;
  const usage: RoundUsage = { geometries: 0, textures: 0, drawCalls: 0, giftsSaved: 0, goblinsHit: 0 };
  renderer.setAnimationLoop(null);
  // By default three.js resets the counter after the shadow pass, which would hide those calls.
  renderer.info.autoReset = false;
  window.__game!.startRound();

  const goblinsHitBefore = goblins.getTotalGoblinsHit();
  for (let step = 1; waveDirector.isRunning(); step++) {
    engine.step(0.05);

    if (step % (secondsPerHit * 20) === 0) {
      const goblin = goblins.goblins.find((g: { isActive(): boolean }) => g.isActive());
      goblin?.triggerHit(goblin.group.position.clone());
      if (snowmanBoss.isActive()) snowmanBoss.aimTarget.onHit(snowmanBoss.group.position.clone());
      starLasso.handleLassoStart();
      starLasso.handleLassoEnd();
    }
    // Drawn after the hit, so the frame shows its fresh sparkles
    if (step % (20 / framesPerSecond) === 0) {
      renderer.info.reset();
      renderer.render(scene, camera);
      usage.drawCalls = Math.max(usage.drawCalls, renderer.info.render.calls);
    }
    usage.giftsSaved = Math.max(usage.giftsSaved, starLasso.getTotalSaved());
  }
  usage.goblinsHit = goblins.getTotalGoblinsHit() - goblinsHitBefore;
  usage.geometries = renderer.info.memory.geometries;
  usage.textures = renderer.info.memory.textures;
  return usage;
}

/** Lets the new stickers fly after the round and looks into the album. Returns what is in memory then. */
function visitAlbum(): { geometries: number; textures: number; flown: number } {
  const { engine, store, openMainMenu, ctx } = window.__game!;
  const { renderer, scene, camera } = engine;
  let flown = 0;
  const stop = ctx.bus.on('sticker:unlocked', () => flown++);
  for (let step = 1; step <= 200; step++) {
    engine.step(0.05);
    if (step % 10 === 0) renderer.render(scene, camera);
  }
  stop();

  openMainMenu();
  const panels = [...ctx.screens.panels.keys()];
  const press = (panelName: string, buttonId: string): void =>
    panels
      .find((p: any) => p.group.name === panelName)
      .buttons.find((b: any) => b.id === buttonId)
      .onClick();
  press('MainMenuVRPanel', 'btn-side-right');
  renderer.render(scene, camera);
  press('AlbumVRPanel', 'btn-album-back');
  renderer.render(scene, camera);

  // An empty album again, so that the next round also earns stickers
  store.getActivePlayer().stickers.length = 0;
  return { ...renderer.info.memory, flown };
}

test('drei Runden bleiben im Speicher- und Zeichenbudget', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await enterDesktop(page);
  // Same 16:9 view in small: software rendering is slow, and the size does not change the counts.
  await page.setViewportSize({ width: 320, height: 180 });
  const start = await page.evaluate(countStartGeometries);

  let first: RoundUsage | undefined;
  for (let round = 1; round <= 3; round++) {
    const usage = await page.evaluate(playRound, { secondsPerHit: 1, framesPerSecond: 1 } as const);
    const { flown, ...memory } = await page.evaluate(visitAlbum);
    Object.assign(usage, memory);
    console.log(`Runde ${round}: Start ${start} Geometrien, danach`, usage);
    expect(usage.goblinsHit).toBeGreaterThan(20);
    expect(usage.giftsSaved).toBeGreaterThan(20);
    expect(flown).toBe(3);
    expect.soft(usage.drawCalls, `Zeichenaufrufe in Runde ${round}`).toBeLessThanOrEqual(MAX_DRAW_CALLS);
    expect.soft(usage.geometries - start, `neue Geometrien nach Runde ${round}`).toBeLessThanOrEqual(MAX_EXTRA_GEOMETRIES);
    // Once everything has been on screen, further rounds must not leave anything behind.
    first ??= usage;
    expect.soft(usage.geometries, `Geometrien nach Runde ${round}`).toBeLessThanOrEqual(first.geometries);
    expect.soft(usage.textures, `Texturen nach Runde ${round}`).toBeLessThanOrEqual(first.textures);
  }
  expect(errors).toEqual([]);
});

test('viele Kobolde auf Profi-Stufe bleiben im Zeichenbudget', async ({ page }) => {
  // 700 frames drawn in software: takes up to two minutes on a busy machine
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await openGame(page);
  await enterDesktop(page);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.evaluate(() => {
    const { store } = window.__game!;
    store.updatePlayer(store.getActivePlayer().id, { preferredDifficulty: 'pro' });
  });

  const usage = await page.evaluate(playRound, { secondsPerHit: 4, framesPerSecond: 4 } as const);
  console.log('Profi, ein Treffer alle 4 Sekunden:', usage);
  expect(await page.evaluate(() => window.__game!.waveDirector.difficulty)).toBe('pro');
  expect(usage.goblinsHit).toBeGreaterThan(20);
  expect(usage.drawCalls).toBeLessThanOrEqual(MAX_DRAW_CALLS);
  expect(errors).toEqual([]);
});
