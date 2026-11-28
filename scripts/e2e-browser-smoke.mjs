import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:8787';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const runtimeErrors = [];
  page.on('pageerror', (err) => runtimeErrors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') runtimeErrors.push(`console.error: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && res.url().startsWith(BASE_URL)) {
      runtimeErrors.push(`HTTP ${res.status()} ${res.url()}`);
    }
  });

  // 1. Home page + Theme Toggle
  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
  const initialClass = await page.locator('html').getAttribute('class');
  assert.ok(initialClass?.includes('dark'));
  await page.click('#theme-toggle');
  const toggledClass = await page.locator('html').getAttribute('class');
  assert.ok(toggledClass?.includes('light'));
  await page.click('#theme-toggle');

  // 2. Real Auth Surface (Google Sign-In + Brevo Email OTP, zero Demo login cards)
  await page.goto(`${BASE_URL}/auth`, { waitUntil: 'networkidle' });
  await page.waitForSelector('button:has-text("Continue with Google")');
  await page.waitForSelector('button:has-text("Send Email OTP via Brevo")');
  const legacyDemoButtons = await page.locator('button:has-text("Rameshwar Patil"), button:has-text("Priya Deshmukh")').count();
  assert.equal(legacyDemoButtons, 0, 'Demo quick-login buttons must not appear in live product mode');

  // Verify live backend explicitly disables demo-login (403) and advertises real providers
  const cfgRes = await fetch(`${BASE_URL}/api/v1/auth/config`);
  const cfg = await cfgRes.json();
  assert.equal(cfgRes.status, 200);
  assert.equal(cfg?.providers?.demoModeEnabled, false);
  assert.equal(cfg?.providers?.neonPostgres, true);
  assert.equal(cfg?.providers?.googleSignIn, true);
  assert.equal(cfg?.providers?.brevoEmail, true);

  const demoRes = await fetch(`${BASE_URL}/api/v1/auth/demo-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rameshwar.farmer@mandimitra.in' }),
  });
  assert.equal(demoRes.status, 403);

  // 3. Public Marketplace, Live Auction Room, Price Intelligence, Logistics, and Mobile Companion
  await page.goto(`${BASE_URL}/auctions`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Live Auctions');

  await page.goto(`${BASE_URL}/prices`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=90-Day Modal Price');

  await page.goto(`${BASE_URL}/logistics`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Post New Load Request');

  await page.goto(`${BASE_URL}/mobile`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=MandiMitra Android App');

  // 4. Compliance, Legal & Help Routes + Multilingual Switcher
  for (const r of ['/privacy', '/terms', '/refunds', '/delete-account', '/help']) {
    await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle' });
    assert.ok((await page.locator('h1').count()) > 0, `Expected h1 on ${r}`);
  }
  await page.click('#locale-toggle');
  await page.click('#locale-toggle');
  await page.click('#locale-toggle');

  await browser.close();
  assert.equal(runtimeErrors.length, 0, `Runtime errors detected:\n${runtimeErrors.join('\n')}`);
  console.log('E2E BROWSER SMOKE PASSED: Real Auth UI, provider config, demo gate (403), compliance routes, locale switcher, and 0 runtime errors verified.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
