// QA TASK-30: the public pages served under their real host name (every request answered from this repo, nothing
// leaves the machine), so the auto-load path runs without a test hook. Covers: one beacon on the CNAME host, none for
// opt-out / www / admin, the CSP next to every public feature, and links / alt text / 375px / console errors.
// The beacon script is a stub. Whether Cloudflare's real beacon.min.js records a visit cannot be tested here.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { stubGoogleFonts, mockEvents, mockMoments } = require('./helpers');

const ROOT = path.join(__dirname, '..');
const HOST = 'puzzkezz-testing.loc.cc';
const SITE_URL = `https://${HOST}`;
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
const RUM = 'https://cloudflareinsights.com/cdn-cgi/rum';
const PAGES = ['index', 'gallery', 'reels', 'events', 'about', 'contact', '404'];
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};
const TOKEN = /beaconToken: '([0-9a-f]{32})'/.exec(fs.readFileSync(path.join(ROOT, 'js/site-config.js'), 'utf8'))[1];

function localFile(pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  const full = path.join(ROOT, rel);
  return full.startsWith(ROOT) && fs.existsSync(full) && fs.statSync(full).isFile() ? full : null;
}

/** Serves the repo as https://<host>/ and stubs the two Cloudflare hosts. Returns what was seen. */
async function realHost(page, host = HOST) {
  const seen = { beacon: [], rum: [], errors: [], missing: [] };
  await stubGoogleFonts(page);
  await page.route(`https://${host}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    const file = localFile(pathname);
    if (file) return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
    seen.missing.push(pathname);
    // GitHub Pages answers unknown paths with 404.html.
    return route.fulfill({ status: 404, contentType: 'text/html', body: fs.readFileSync(path.join(ROOT, '404.html')) });
  });
  await page.route(/^https:\/\/static\.cloudflareinsights\.com\//, (route) => {
    seen.beacon.push(route.request().url());
    route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: `const tag = document.querySelector('script[data-cf-beacon]');
window.__beacon = JSON.parse(tag.dataset.cfBeacon);
fetch('${RUM}', { method: 'POST', body: '{}' }).then(() => { window.__sent = true; });`,
    });
  });
  await page.route(/^https:\/\/cloudflareinsights\.com\//, (route) => {
    seen.rum.push(route.request().url());
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '' });
  });
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('pageerror', (e) => seen.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') seen.errors.push(m.text()); });
  return seen;
}

const csp = (page) => page.evaluate(() => window.__csp);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const name of PAGES) {
  test(`real host ${name}: exactly one beacon with the token, allowed by the CSP; links, alt text, 375px`, async ({ page }) => {
    const seen = await realHost(page);
    await page.goto(`${SITE_URL}/${name}.html`);
    await expect.poll(() => page.evaluate(() => window.__sent === true)).toBe(true);
    await page.waitForLoadState('networkidle');
    const tags = page.locator('script[data-cf-beacon]');
    await expect(tags).toHaveCount(1);
    expect(await tags.evaluate((s) => ({ inHead: s.parentElement === document.head, type: s.type, defer: s.defer, src: s.src })))
      .toEqual({ inHead: true, type: 'module', defer: true, src: BEACON });
    expect(await page.evaluate(() => window.__beacon)).toEqual({ token: TOKEN });
    expect(seen.beacon).toEqual([BEACON]);
    expect(seen.rum).toEqual([RUM]);

    expect(await page.locator('img:not([alt])').count()).toBe(0);
    const refs = await page.evaluate(() => [...document.querySelectorAll('a[href], img[src], link[href], script[src]')]
      .map((el) => el.href || el.src).filter(Boolean));
    for (const ref of refs) {
      const u = new URL(ref);
      if (u.hostname === HOST) expect(localFile(u.pathname), `${name}: broken link ${u.pathname}`).not.toBeNull();
    }
    await page.setViewportSize({ width: 375, height: 740 });
    await page.waitForTimeout(150);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    expect(seen.missing).toEqual([]);
    expect(await csp(page)).toEqual([]);
    expect(seen.errors).toEqual([]);
  });
}

test('real host: an unknown nested path gets the 404 page with its scripts and one beacon', async ({ page }) => {
  const seen = await realHost(page);
  await page.goto(`${SITE_URL}/no/such/page`);
  await expect(page.getByRole('heading', { name: 'Lost in the hall' })).toBeVisible();
  await expect.poll(() => seen.beacon.length).toBe(1);
  await expect(page.locator('.site-header, header').first()).toBeVisible();
  expect(seen.missing).toEqual(['/no/such/page']);
  expect(await csp(page)).toEqual([]);
});

test('real host: an opted-out browser requests no beacon on any page', async ({ page }) => {
  const seen = await realHost(page);
  await page.addInitScript(() => localStorage.setItem('puzzkezz.analytics.optout', '1'));
  for (const name of PAGES) {
    await page.goto(`${SITE_URL}/${name}.html`, { waitUntil: 'networkidle' });
    await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  }
  expect(seen.beacon).toEqual([]);
  expect(seen.errors).toEqual([]);
});

test('real host: blocked localStorage counts as not opted out and the page still works', async ({ page }) => {
  const seen = await realHost(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await page.goto(`${SITE_URL}/about.html`, { waitUntil: 'networkidle' });
  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(1);
  expect(seen.beacon).toHaveLength(1);
  expect(seen.errors).toEqual([]);
});

test('no beacon on /admin/ even on the real host', async ({ page }) => {
  const seen = await realHost(page);
  await page.goto(`${SITE_URL}/admin/index.html`, { waitUntil: 'networkidle' });
  await expect(page.locator('script[data-cf-beacon], script[src*="analytics.js"]')).toHaveCount(0);
  expect(seen.beacon).toEqual([]);
  expect(seen.rum).toEqual([]);
});

// Records the current limit (PENDING 1ST SERIOUS BUG): the approved criterion is "hostname === siteHost", so a visit
// on www is not counted. If the user decides www should count, change this test with that fix.
test('www host: no beacon (current approved rule, see the pending serious bug)', async ({ page }) => {
  const www = `www.${HOST}`;
  const seen = await realHost(page, www);
  await page.goto(`https://${www}/index.html`, { waitUntil: 'networkidle' });
  await expect(page.locator('.site-header, header').first()).toBeVisible();
  await expect(page.locator('script[data-cf-beacon]')).toHaveCount(0);
  expect(seen.beacon).toEqual([]);
});

const EVENTS = [
  { id: '2026-03-14-cf', date: '2026-03-14', short: 'CF', name: 'CF Test Con', link: 'https://www.youtube.com/watch?v=abcdefghijk' },
  { id: '2025-12-13-ig', date: '2025-12-13', short: 'IG', name: 'IG Test Con', link: 'https://www.instagram.com/reel/AbCdEf123/' },
  { id: '2025-08-09-tt', date: '2025-08-09', short: 'TT', name: 'TT Test Con', link: 'https://www.tiktok.com/@x/video/1234567890' },
];

test('CSP lets the three video embeds load on the Events page', async ({ page }) => {
  const seen = await realHost(page);
  const frames = [];
  await page.route(/^https:\/\/www\.(youtube-nocookie|instagram|tiktok)\.com\//, (route) => {
    frames.push(new URL(route.request().url()).hostname);
    route.fulfill({ contentType: 'text/html', body: '<p>stub video</p>' });
  });
  await mockEvents(page, EVENTS);
  await page.goto(`${SITE_URL}/events.html`);
  await expect(page.locator('.media-facade')).toHaveCount(3);
  for (let i = 0; i < 3; i += 1) {
    await page.locator('.media-facade').first().click();
    const frame = page.locator('iframe.media-frame').nth(i);
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.contentFrame().getByText('stub video')).toBeVisible();
  }
  expect(frames.sort()).toEqual(['www.instagram.com', 'www.tiktok.com', 'www.youtube-nocookie.com']);
  expect(await csp(page)).toEqual([]);
  expect(seen.errors).toEqual([]);
});

test('CSP does not block the hall, speakers, Hall ??? album, reels or the gallery viewer', async ({ page }) => {
  const seen = await realHost(page);
  await page.addInitScript(() => {
    window.__spoken = [];
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: (u) => { window.__spoken.push(u.text); if (u.onend) setTimeout(u.onend, 10); }, cancel() {}, getVoices: () => [] },
    });
  });
  await mockMoments(page, []);
  await page.goto(`${SITE_URL}/index.html`, { waitUntil: 'networkidle' });
  // Hall: a polaroid flips; the page scrolls to the end with every shown image loading.
  const station = page.locator('#hall-list > li.station').first();
  await station.scrollIntoViewIfNeeded();
  await expect(station.locator('img').first()).toHaveJSProperty('complete', true);
  const single = page.locator('#hall-list .station button.polaroid:visible').first();
  await single.scrollIntoViewIfNeeded();
  await single.click({ position: { x: 20, y: 20 } });
  // Speaker + Hall ??? album + reels.
  await page.locator('#hall-bangai .speaker').click();
  await page.locator('#hall-bangai .polaroid-shy').click();
  await expect(page.locator('dialog#bangai')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Sound on/ }).click();
  const dot = page.locator('.reel-dot').nth(2); // dots show on the phone carousel only
  if (await dot.isVisible()) await dot.click();
  expect((await page.evaluate(() => window.__spoken)).length).toBe(2);
  expect(await csp(page)).toEqual([]);

  await page.goto(`${SITE_URL}/gallery.html`);
  await page.locator('.gallery-tile').first().click();
  await expect(page.locator('dialog[open] .is-full')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('dialog[open] .is-full')).toBeVisible();
  expect(await csp(page)).toEqual([]);
  expect(seen.errors).toEqual([]);
});
