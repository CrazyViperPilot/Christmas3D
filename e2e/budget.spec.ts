import { expect, test } from '@playwright/test';
import { collectErrors, enterDesktop, openGame } from './helpers';

const MAX_EXTRA_GEOMETRIES = 30;
const MAX_DRAW_CALLS = 300;
/** Once everything has been on screen, further rounds must not leave anything behind. */
const MAX_GROWTH_AFTER_FIRST_ROUND = 3;

interface RoundUsage {
  geometries: number;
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
  renderer.setAnimationLoop(null);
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

/** Plays one round in fast-forward: every simulated second one drawn frame, one goblin hit, one gift saved. */
function playRound(): RoundUsage {
  const { engine, waveDirector, goblins, snowmanBoss, starLasso } = window.__game!;
  const { renderer, scene, camera, updatables } = engine;
  const usage: RoundUsage = { geometries: 0, drawCalls: 0, giftsSaved: 0, goblinsHit: 0 };
  renderer.setAnimationLoop(null);
  // By default three.js resets the counter after the shadow pass, which would hide those calls.
  renderer.info.autoReset = false;
  engine.manualElapsed ??= 1000;
  window.__game!.startRound();

  const goblinsHitBefore = goblins.getTotalGoblinsHit();
  while (waveDirector.isRunning()) {
    for (let i = 0; i < 20; i++) {
      engine.manualElapsed += 0.05;
      for (const update of updatables) update(0.05, engine.manualElapsed);
    }
    renderer.info.reset();
    renderer.render(scene, camera);
    usage.drawCalls = Math.max(usage.drawCalls, renderer.info.render.calls);
    usage.giftsSaved = Math.max(usage.giftsSaved, starLasso.getTotalSaved());

    const goblin = goblins.goblins.find((g: { isActive(): boolean }) => g.isActive());
    goblin?.triggerHit(goblin.group.position.clone());
    if (snowmanBoss.isActive()) snowmanBoss.aimTarget.onHit(snowmanBoss.group.position.clone());
    starLasso.handleLassoStart();
    starLasso.handleLassoEnd();
  }
  usage.goblinsHit = goblins.getTotalGoblinsHit() - goblinsHitBefore;
  usage.geometries = renderer.info.memory.geometries;
  return usage;
}

test('drei Runden bleiben im Speicher- und Zeichenbudget', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await enterDesktop(page);
  // Same 16:9 view in small: software rendering is slow, and the size does not change the counts.
  await page.setViewportSize({ width: 320, height: 180 });
  const start = await page.evaluate(countStartGeometries);

  let afterFirstRound = 0;
  for (let round = 1; round <= 3; round++) {
    const usage = await page.evaluate(playRound);
    console.log(`Runde ${round}: Start ${start} Geometrien, danach`, usage);
    expect(usage.goblinsHit).toBeGreaterThan(20);
    expect(usage.giftsSaved).toBeGreaterThan(20);
    expect.soft(usage.drawCalls, `Zeichenaufrufe in Runde ${round}`).toBeLessThanOrEqual(MAX_DRAW_CALLS);
    expect.soft(usage.geometries - start, `neue Geometrien nach Runde ${round}`).toBeLessThanOrEqual(MAX_EXTRA_GEOMETRIES);
    afterFirstRound ||= usage.geometries;
    expect
      .soft(usage.geometries - afterFirstRound, `Zuwachs von Runde 1 bis ${round}`)
      .toBeLessThanOrEqual(MAX_GROWTH_AFTER_FIRST_ROUND);
    await page.evaluate(() => window.__game!.openMainMenu());
  }
  expect(errors).toEqual([]);
});
