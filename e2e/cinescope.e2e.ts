import { expect, test } from '@playwright/test';

test('fresh launch completes splash, guest entry, city choice, and reaches live discovery', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const splash = page.getByTestId('cinescope-splash');
  await expect(splash).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => page.locator('[data-testid="splash-collage-layer"] [data-collage-film] img').evaluateAll(
    (images) => new Set(images.filter((image) => (image as HTMLImageElement).naturalWidth > 0).map((image) => (image as HTMLImageElement).currentSrc)).size,
  ), { timeout: 20_000 }).toBeGreaterThanOrEqual(3);
  await splash.screenshot({ path: testInfo.outputPath('screenshots/splash.png'), animations: 'disabled' });

  const signIn = page.getByTestId('cinescope-signin-entry');
  await expect(signIn).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => page.locator('[data-testid="signin-collage-layer"] [data-collage-film] img').evaluateAll(
    (images) => new Set(images.filter((image) => (image as HTMLImageElement).naturalWidth > 0).map((image) => (image as HTMLImageElement).currentSrc)).size,
  ), { timeout: 20_000 }).toBeGreaterThanOrEqual(3);
  await signIn.screenshot({ path: testInfo.outputPath('screenshots/sign-in.png'), animations: 'disabled' });
  await page.getByTestId('signin-entry-guest-btn').click();

  const citySelection = page.getByTestId('cinescope-city-selection');
  await expect(citySelection).toBeVisible();
  await citySelection.screenshot({ path: testInfo.outputPath('screenshots/city-selection.png'), animations: 'disabled' });
  await page.getByTestId('city-selection-search').fill('Mumbai');
  await expect(page.getByTestId('city-card-mumbai')).toBeVisible();
  await page.getByTestId('city-selection-search').fill('');
  await expect(page.getByTestId('city-card-chennai')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('city-selection-continue-btn').click();

  await expect(page.getByRole('button', { name: 'Change city, currently Chennai' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Now Showing in Chennai/i)).toBeVisible({ timeout: 30_000 });
  const discovery = await page.request.get('/api/district-mcp/discover?city=Chennai');
  expect(discovery.ok(), 'District discovery endpoint should return a structured response').toBeTruthy();
  const catalog = await discovery.json();
  expect(['LIVE', 'UNAVAILABLE', 'ERROR']).toContain(catalog.freshness);
  if (catalog.freshness === 'LIVE') {
    expect(catalog.movies.length).toBeGreaterThan(0);
    const filmLabel = `${catalog.movies.length} ${catalog.movies.length === 1 ? 'film' : 'films'} playing`;
    await expect(page.getByText(filmLabel)).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => page.locator('[data-testid^="movie-card-"]').count(), { timeout: 30_000 })
      .toBe(catalog.movies.length);
  } else {
    await expect(page.getByText(/\d+ films? playing/)).toBeVisible({ timeout: 30_000 });
  }
  await page.screenshot({ path: testInfo.outputPath('screenshots/homepage.png'), fullPage: true, animations: 'disabled' });
  expect(errors, 'application should not raise uncaught browser exceptions').toEqual([]);
});

test('movie detail route renders directly and remains responsive', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/movie/237240');
  await expect(page.getByRole('heading', { name: 'Mayan: Beyond the Shadows' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('movie-view-showtimes-btn')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('screenshots/movie-details.png'), fullPage: true, animations: 'disabled' });
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
});

test('live showtime opens provider seat map, 3D templates share seat state, and booking stays honest', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/movie/237240');
  await expect(page.getByRole('heading', { name: 'Mayan: Beyond the Shadows' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('showtimes-loading')).toBeHidden({ timeout: 30_000 });

  const liveTime = page.getByRole('button', { name: /left ₹/ }).first();
  test.skip(await liveTime.count() === 0, 'District has no currently bookable showtime in this run.');
  await liveTime.click();
  await expect(page.getByTestId('seat-quantity-modal')).toBeVisible();
  await page.getByTestId('seat-qty-preset-1').click();
  await page.getByTestId('choose-seats-btn').click();

  const bookingPage = page.getByTestId('seat-booking-page');
  await expect(bookingPage).toBeVisible({ timeout: 30_000 });
  const unavailable = page.getByTestId('seat-map-unavailable');
  if (await unavailable.isVisible().catch(() => false)) {
    test.skip(true, 'Provider did not return a usable map for the selected live screening.');
  }
  await expect(page.getByTestId('seat-map-2d')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('screenshots/seat-map-2d.png'), fullPage: true, animations: 'disabled' });

  const freeSeats = page.locator('[data-testid^="seat-btn-"]:not([disabled])');
  test.skip(await freeSeats.count() === 0, 'This live seat map has no selectable seats.');
  const firstSeat = freeSeats.first();
  const seatId = (await firstSeat.getAttribute('data-testid'))?.replace('seat-btn-', '');
  await firstSeat.click();
  await expect(firstSeat).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('seat-mode-3d').click();
  await expect(page.getByTestId('seat-map-3d')).toBeVisible();
  await page.getByTestId('auditorium-style-toggle-btn').click();
  await expect(page.getByTestId('auditorium-ambience-panel')).toBeVisible();
  for (const template of ['classic-velvet', 'imax-obsidian', 'luxury-gold', 'modern-minimalist', 'dolby-midnight', 'art-deco-royal']) {
    const option = page.getByTestId(`design-template-${template}`);
    await expect(option).toBeVisible();
    await option.click();
  }
  await page.screenshot({ path: testInfo.outputPath('screenshots/auditorium-3d.png'), fullPage: true, animations: 'disabled' });

  await page.getByTestId('seat-mode-2d').click();
  await expect(page.getByTestId(`seat-btn-${seatId}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('continue-booking-btn')).toBeEnabled();
  await page.getByTestId('continue-booking-btn').click();
  await expect(page.getByTestId('seat-booking-ticket-preview-step')).toBeVisible();
  await expect(page.getByTestId('skip-ticket-animation-btn')).toBeVisible();
  await page.getByTestId('skip-ticket-animation-btn').click();
  await expect(page.getByTestId('booking-ticket-preview')).toBeVisible();
  await expect(page.getByTestId('ticket-movie-title')).toHaveText('Mayan: Beyond the Shadows');
  await page.screenshot({ path: testInfo.outputPath('screenshots/booking-summary-preview.png'), fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: /Check booking availability/i }).click();
  await expect(page.getByTestId('booking-unavailable-status')).toBeVisible();
});
