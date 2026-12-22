import type { Page } from '@playwright/test';

/** Collects console errors and uncaught exceptions; call before `page.goto`. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/** Opens the game and waits until the dev-only `window.__game` hook is there. */
export async function openGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
}

/** Opens the 3D menu in the browser, without VR. */
export async function enterDesktop(page: Page): Promise<void> {
  await page.click('#btn-desktop');
}

/**
 * Stops the real animation loop and advances the game by hand: 0.05 s steps,
 * one drawn frame per simulated second. Much faster than waiting in real time.
 */
export async function advance(page: Page, seconds: number): Promise<void> {
  await page.evaluate((total) => {
    const { engine } = window.__game!;
    engine.renderer.setAnimationLoop(null);
    engine.manualElapsed ??= 1000;
    for (let i = 1; i <= Math.round(total / 0.05); i++) {
      engine.manualElapsed += 0.05;
      for (const update of engine.updatables) update(0.05, engine.manualElapsed);
      if (i % 20 === 0) engine.renderer.render(engine.scene, engine.camera);
    }
  }, seconds);
}
