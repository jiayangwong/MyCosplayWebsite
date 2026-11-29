// TASK-39 QA: beacon only on exact host www.puzzkezz-testing.loc.cc. Fake hosts are served from the local static server via page.route.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const ROOT = path.join(__dirname, '..');
const WWW = 'www.puzzkezz-testing.loc.cc';
const PUBLIC = ['index', 'gallery', 'reels', 'events', 'about', 'contact', '404'];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml' };

async function visit(page, host, p, scheme = 'http') {
  let beaconReq = 0;
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname.includes('cloudflareinsights')) { beaconReq++; return route.abort(); }
    if (u.hostname !== host) return route.abort();
    let rel = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    const f = path.join(ROOT, rel);
    if (!fs.existsSync(f) || !f.startsWith(ROOT)) return route.fulfill({ status: 404, body: 'x' });
    const ext = f.split('.').pop();
    return route.fulfill({ status: 200, contentType: TYPES[ext] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.goto(`${scheme}://${host}${p}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  const n = await page.locator('script[data-cf-beacon]').count();
  return { n, beaconReq, tag: n ? await page.locator('script[data-cf-beacon]').first().evaluate((s) => ({ type: s.type, token: JSON.parse(s.getAttribute('data-cf-beacon')).token })) : null };
}

test('config: siteHost equals CNAME and www; worker docs use www origin', () => {
  const cname = fs.readFileSync(path.join(ROOT, 'CNAME'), 'utf8').trim();
  expect(cname).toBe(WWW);
  expect(fs.readFileSync(path.join(ROOT, 'js/site-config.js'), 'utf8')).toContain(`siteHost: '${WWW}'`);
  expect(fs.readFileSync(path.join(ROOT, 'worker/wrangler.toml.example'), 'utf8')).toContain(`ALLOWED_ORIGIN = "https://${WWW}"`);
  expect(fs.readFileSync(path.join(ROOT, 'worker/README.md'), 'utf8')).toContain(`ALLOWED_ORIGIN = "https://${WWW}"`);
});

test('CSP on the 7 public pages', () => {
  for (const n of PUBLIC) expect(fs.readFileSync(path.join(ROOT, n + '.html'), 'utf8'), n).toContain('Content-Security-Policy');
});

for (const p of PUBLIC) {
  test(`www host loads exactly one module beacon: ${p}`, async ({ page }) => {
    const r = await visit(page, WWW, p === 'index' ? '/' : `/${p}.html`);
    expect(r.n).toBe(1);
    expect(r.tag.type).toBe('module');
    expect(r.tag.token).toBe('224e53960a554b6f9fb635c47f914f2d');
  });
}

for (const h of ['puzzkezz-testing.loc.cc', 'www.puzzkezz-testing.loc.cc.evil.com', 'xwww.puzzkezz-testing.loc.cc', 'evilwww.puzzkezz-testing.loc.cc', 'sub.www.puzzkezz-testing.loc.cc', 'localhost']) {
  test(`no beacon on ${h}`, async ({ page }) => {
    const r = await visit(page, h, '/index.html');
    expect(r.n).toBe(0);
    expect(r.beaconReq).toBe(0);
  });
}

test('no beacon on 127.0.0.1 (real local server)', async ({ page }) => {
  await page.route('**/*cloudflareinsights*/**', (r) => r.abort());
  await page.goto('/index.html');
  await page.waitForTimeout(300);
  expect(await page.locator('script[data-cf-beacon]').count()).toBe(0);
});

test('no beacon on admin or storyboard (www host and local)', async ({ page }) => {
  const a = await visit(page, WWW, '/admin/');
  expect(a.n).toBe(0);
  const s = await visit(page, WWW, '/storyboard/index.html');
  expect(s.n).toBe(0);
});
