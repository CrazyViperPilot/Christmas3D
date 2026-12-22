import { expect, test, type Page } from '@playwright/test';
import { openGame } from './helpers';

/** True if the middle of the element is on screen and nothing covers it (no auto scrolling). */
function isReachable(page: Page, selector: string): Promise<boolean> {
  return page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!hit && el.contains(hit);
  });
}

for (const viewport of [
  { width: 844, height: 390 },
  { width: 390, height: 844 },
]) {
  test(`Startseite ist bei ${viewport.width} x ${viewport.height} ganz erreichbar`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openGame(page);
    await page.mouse.move(viewport.width / 2, viewport.height / 2);

    // The top of the card must not be cut off.
    expect(await isReachable(page, '#btn-lang-de')).toBe(true);

    // Scroll like a player would; Playwright's own clicks would also scroll clipped boxes.
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => isReachable(page, '#btn-desktop')).toBe(true);
    const box = (await page.locator('#btn-desktop').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator('#overlay')).toHaveClass(/hidden/);
  });
}

test('die Startseite erlaubt das Vergrößern', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute(
    'content',
    /user-scalable|maximum-scale/
  );
});

test('vor dem Start des Spiels zeigt die Seite nur den Browser-Knopf', async ({ page }) => {
  // Keep the script from running; in dev mode it would also bring the styles.
  await page.route('**/src/main.ts*', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: '' })
  );
  await page.goto('/');
  await page.addStyleTag({ path: 'src/style.css' });

  await expect(page.locator('#btn-vr')).toBeHidden();
  await expect(page.locator('#btn-ar')).toBeHidden();
  await expect(page.locator('#btn-desktop')).toBeVisible();
  await expect(page.locator('#btn-desktop')).toHaveCSS('background-image', /gradient/);
  await expect(page.locator('#landing-badge')).toHaveText('Für euch und eure Brille');
  await expect(page.locator('#landing-desc')).toHaveText(
    'Die Eis-Kobolde haben die Geschenke geklaut! Wer holt sie zurück?'
  );
});

test('mit Brille ist VR der Hauptknopf', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#btn-vr')).toBeHidden();
  await page.locator('#btn-vr').evaluate((b: HTMLButtonElement) => (b.disabled = false));

  await expect(page.locator('#btn-vr')).toBeVisible();
  await expect(page.locator('#btn-desktop')).toHaveCSS('background-image', 'none');
});

test('nur mit Wohnzimmer-Modus bleibt der Browser-Knopf ein Nebenknopf', async ({ page }) => {
  await openGame(page);
  await page.locator('#btn-ar').evaluate((b: HTMLButtonElement) => (b.disabled = false));

  await expect(page.locator('#btn-ar')).toBeVisible();
  await expect(page.locator('#btn-vr')).toBeHidden();
  await expect(page.locator('#btn-desktop')).toHaveCSS('background-image', 'none');
});
