import { expect, test } from '@playwright/test';
import { collectErrors, enterDesktop, openGame } from './helpers';

test('eine Runde startet ohne Fehler', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page);
  await enterDesktop(page);
  await page.evaluate(() => window.__game!.startRound());
  await expect(page.locator('#hud-phase')).toContainText('Welle 1');
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
