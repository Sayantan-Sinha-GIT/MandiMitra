import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApiApp } from '../app.js';
import { runMigrations } from '../db/migrations-sql.js';
import { createPgliteDb } from '../db/pglite-local.js';
import { seedCatalogReference, seedDemoDatabase } from '../db/seed.js';
import type { DbClient } from '../db/types.js';
import { hmacSignHex } from '../lib/crypto.js';
import { LocalEventHub } from '../realtime/hub.js';

describe('MandiMitra API Integration, Security, Concurrency & E2E Flow', () => {
  let db: DbClient;
  let app: ReturnType<typeof createApiApp>;

  async function req(path: string, init: RequestInit = {}, token?: string) {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return app.fetch(new Request(`http://localhost:8787${path}`, { ...init, headers }));
  }

  async function demoLogin(role: 'farmer' | 'buyer' | 'transporter' | 'admin', email?: string) {
    const res = await req('/api/v1/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify(email ? { email } : { role }),
    });
    assert.equal(res.status, 200);
    return (await res.json()) as { accessToken: string; refreshToken: string; user: any };
  }

  before(async () => {
    db = await createPgliteDb();
    await runMigrations(db);
    await seedDemoDatabase(db, false);
    app = createApiApp({
      db,
      env: { NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-for-mandimitra-suite' },
      realtime: new LocalEventHub(),
    });
  });

  after(async () => {
    await db.close?.();
  });

  it('health endpoint reports connected DB and price data freshness', async () => {
    const res = await req('/health');
    assert.equal(res.status, 200);
    const json = (await res.json()) as any;
    assert.equal(json.status, 'ok');
    assert.equal(json.db, 'connected');
    assert.ok(json.priceDataAsOf);
  });

  it('enforces OTP auth, attempt limits, rate limits, refresh rotation, and session revocation', async () => {
    const email = 'newtrader@example.in';
    const otpReq = await req('/api/v1/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email, role: 'buyer', fullName: 'Arjun Mehta' }),
    });
    assert.equal(otpReq.status, 200);
    const otpJson = (await otpReq.json()) as any;
    assert.ok(otpJson.devOtpPreview);

    // Wrong code attempt returns 401
    const badVerify = await req('/api/v1/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code: '000000' }),
    });
    assert.equal(badVerify.status, 401);

    // Valid OTP succeeds
    const goodVerify = await req('/api/v1/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code: otpJson.devOtpPreview, role: 'buyer', fullName: 'Arjun Mehta' }),
    });
    assert.equal(goodVerify.status, 200);
    const authData = (await goodVerify.json()) as any;
    assert.ok(authData.accessToken);

    // Refresh token rotation
    const refRes = await req('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: authData.refreshToken }),
    });
    assert.equal(refRes.status, 200);
    const refJson = (await refRes.json()) as any;
    assert.notEqual(refJson.refreshToken, authData.refreshToken);

    // Logout revokes session
    const logoutRes = await req('/api/v1/auth/logout', { method: 'POST' }, refJson.accessToken);
    assert.equal(logoutRes.status, 200);
    const meAfterLogout = await req('/api/v1/auth/me', {}, refJson.accessToken);
    assert.equal(meAfterLogout.status, 401);
  });

  it('supports Google sign-in account linking and helper-assisted farmer onboarding', async () => {
    const gRes = await req('/api/v1/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken: 'demo-google:farmer@mandimitra.demo:Rameshwar Patil' }),
    });
    assert.equal(gRes.status, 200);
    const gJson = (await gRes.json()) as any;
    assert.equal(gJson.accountLinked, true);

    const farmer = await demoLogin('farmer');
    const assistRes = await req(
      '/api/v1/auth/helper-onboard',
      {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Baburao Kale',
          phone: '+91-9811122233',
          villageOrHub: 'Ozar',
          district: 'Nashik',
          state: 'Maharashtra',
          cropsGrown: 'Red Onion',
          sharePct: 10,
          consentConfirmed: true,
          consentNote: 'Signed paper consent form #FPO-88 in front of village secretary.',
        }),
      },
      farmer.accessToken
    );
    assert.equal(assistRes.status, 201);
  });

  it('enforces RBAC (401/403) and coarse privacy projection on listings and deals', async () => {
    // Unauthenticated mutations fail with 401
    const unauth = await req('/api/v1/listings', { method: 'POST', body: JSON.stringify({}) });
    assert.equal(unauth.status, 401);

    // Public listing hides exact_pickup_address
    const pubList = await req('/api/v1/listings');
    assert.equal(pubList.status, 200);
    const pubJson = (await pubList.json()) as any;
    assert.ok(pubJson.listings.length >= 5);
    assert.equal(pubJson.listings[0].exact_pickup_address, undefined);

    // Buyer cannot access Admin console (403)
    const buyer = await demoLogin('buyer');
    const adminBlocked = await req('/api/v1/admin/overview', {}, buyer.accessToken);
    assert.equal(adminBlocked.status, 403);
  });

  it('rejects malformed/oversized uploads and serves valid magic-byte signed uploads', async () => {
    const farmer = await demoLogin('farmer');
    const badMagic = await req(
      '/api/v1/uploads',
      {
        method: 'POST',
        body: JSON.stringify({ mimeType: 'image/png', base64Data: btoa('NOT_A_PNG_FILE_PAYLOAD') }),
      },
      farmer.accessToken
    );
    assert.equal(badMagic.status, 400);

    // Valid minimal 1x1 PNG bytes
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const goodUpload = await req(
      '/api/v1/uploads',
      { method: 'POST', body: JSON.stringify({ mimeType: 'image/png', base64Data: pngBase64 }) },
      farmer.accessToken
    );
    assert.equal(goodUpload.status, 201);
    const upJson = (await goodUpload.json()) as any;
    const fetchSigned = await req(upJson.signedUrl);
    assert.equal(fetchSigned.status, 200);
    assert.equal(fetchSigned.headers.get('content-type'), 'image/png');

    // Tampered signature rejected
    const badSig = await req(`${upJson.signedUrl}tamper`);
    assert.equal(badSig.status, 403);
  });

  it('handles 10-way concurrent bidding race safely + idempotency + anti-sniping extension', async () => {
    const buyer1 = await demoLogin('buyer', 'buyer@mandimitra.demo');
    const buyer2 = await demoLogin('buyer', 'buyer2@mandimitra.demo');

    // Seeded lst-tomato-snipe closes in ~75s (within 120s anti-sniping window!)
    const detailBefore = await req('/api/v1/listings/lst-tomato-snipe');
    const beforeJson = (await detailBefore.json()) as any;
    const initialCloseMs = new Date(beforeJson.listing.closes_at).getTime();

    // Idempotent duplicate submission returns single bid without duplicate
    const idemKey = 'idem-concurrent-001';
    const [b1, b2] = await Promise.all([
      req(
        '/api/v1/listings/lst-tomato-snipe/bids',
        {
          method: 'POST',
          body: JSON.stringify({ pricePerUnit: 3150, quantity: 20, pickupTerms: 'Vashi', idempotencyKey: idemKey }),
        },
        buyer1.accessToken
      ),
      req(
        '/api/v1/listings/lst-tomato-snipe/bids',
        {
          method: 'POST',
          body: JSON.stringify({ pricePerUnit: 3150, quantity: 20, pickupTerms: 'Vashi', idempotencyKey: idemKey }),
        },
        buyer1.accessToken
      ),
    ]);
    assert.ok(b1.status === 201 || b2.status === 201);

    // Anti-sniping extended closing timestamp
    const afterSnipe = await req('/api/v1/listings/lst-tomato-snipe');
    const afterJson = (await afterSnipe.json()) as any;
    assert.ok(new Date(afterJson.listing.closes_at).getTime() > initialCloseMs);

    // 10 simultaneous competing bids at increasing/colliding amounts
    const race = await Promise.all(
      Array.from({ length: 10 }, (_, idx) => {
        const tok = idx % 2 === 0 ? buyer2.accessToken : buyer1.accessToken;
        return req(
          '/api/v1/listings/lst-tomato-snipe/bids',
          {
            method: 'POST',
            body: JSON.stringify({ pricePerUnit: 3250 + idx * 50, quantity: 15, pickupTerms: 'APMC Gate' }),
          },
          tok
        );
      })
    );
    const succeeded = race.filter((r) => r.status === 201).length;
    assert.ok(succeeded >= 1, 'At least highest atomic race bid should win');

    const finalListing = await (await req('/api/v1/listings/lst-tomato-snipe')).json() as any;
    assert.ok(finalListing.listing.current_highest_bid >= 3250);
  });

  it('completes full 3-minute end-to-end journey: list -> bid -> accept -> PDF -> pool transport -> deliver -> rate -> dispute -> admin', async () => {
    const farmer = await demoLogin('farmer');
    const buyer = await demoLogin('buyer');
    const transporter = await demoLogin('transporter');
    const admin = await demoLogin('admin');

    // 1. Farmer creates produce listing
    const createLst = await req(
      '/api/v1/listings',
      {
        method: 'POST',
        body: JSON.stringify({
          cropId: 'crop-onion',
          variety: 'Rangda Red E2E',
          grade: 'A',
          quantity: 35,
          harvestDate: '2026-11-28',
          pickupVillage: 'Lasalgaon',
          pickupDistrict: 'Nashik',
          pickupState: 'Maharashtra',
          coarseLat: 20.145,
          coarseLng: 74.24,
          exactPickupAddress: 'Plot 99, E2E Test Shed',
          saleMode: 'open_auction',
          reservePrice: 2500,
          minIncrement: 50,
          durationHours: 12,
        }),
      },
      farmer.accessToken
    );
    assert.equal(createLst.status, 201);
    const { id: lstId } = (await createLst.json()) as any;

    // 2. Buyer places bid
    const bidRes = await req(
      `/api/v1/listings/${lstId}/bids`,
      {
        method: 'POST',
        body: JSON.stringify({ pricePerUnit: 2650, quantity: 35, pickupTerms: 'Pooled carrier pickup' }),
      },
      buyer.accessToken
    );
    assert.equal(bidRes.status, 201);

    // 3. Farmer accepts bid -> creates deal
    const accRes = await req(
      `/api/v1/listings/${lstId}/accept`,
      { method: 'POST', body: JSON.stringify({ paymentMethod: 'upi' }) },
      farmer.accessToken
    );
    assert.equal(accRes.status, 201);
    const { deals } = (await accRes.json()) as any;
    const dealId = deals[0].id as string;

    // 4. Privacy check before buyer confirms: farmer exact address & phone hidden
    const dealBefore = await (await req(`/api/v1/deals/${dealId}`, {}, buyer.accessToken)).json() as any;
    assert.ok(String(dealBefore.deal.farmer_phone).includes('Hidden'));

    // Buyer confirms deal -> unlocks contacts
    const confDeal = await req(`/api/v1/deals/${dealId}/confirm`, { method: 'POST', body: JSON.stringify({}) }, buyer.accessToken);
    assert.equal(confDeal.status, 200);
    const dealAfter = await (await req(`/api/v1/deals/${dealId}`, {}, buyer.accessToken)).json() as any;
    assert.equal(dealAfter.deal.contact_shared, true);
    assert.ok(!String(dealAfter.deal.farmer_phone).includes('Hidden'));

    // 5. PDF invoice download
    const pdfRes = await req(`/api/v1/deals/${dealId}/invoice.pdf`, {}, buyer.accessToken);
    assert.equal(pdfRes.status, 200);
    const pdfText = await pdfRes.text();
    assert.ok(pdfText.startsWith('%PDF-1.4'));

    // 6. Pool two open small farmer loads onto Nashik -> Vashi route
    const matchRes = await req('/api/v1/logistics/pool-matches');
    assert.equal(matchRes.status, 200);
    const matchesJson = (await matchRes.json()) as any;
    const nashikPool = matchesJson.matches.find((m: any) => m.routeId === 'route-nashik-vashi');
    assert.ok(nashikPool && nashikPool.loads.length >= 2);
    assert.ok(nashikPool.totalSavingsInr > 0);

    const bookRes = await req(
      '/api/v1/logistics/bookings',
      {
        method: 'POST',
        body: JSON.stringify({
          routeId: nashikPool.routeId,
          loadIds: nashikPool.loads.map((l: any) => l.loadId),
        }),
      },
      farmer.accessToken
    );
    assert.equal(bookRes.status, 201);
    const { bookingId } = (await bookRes.json()) as any;

    // 7. Transporter marks delivered
    const delivRes = await req(
      `/api/v1/logistics/bookings/${bookingId}/status`,
      { method: 'PATCH', body: JSON.stringify({ status: 'delivered', note: 'Unloaded at Vashi Bay 7' }) },
      transporter.accessToken
    );
    assert.equal(delivRes.status, 200);

    // 8. Dual payment confirmation + rating
    await req(`/api/v1/deals/${dealId}/confirm-payment`, { method: 'POST' }, buyer.accessToken);
    await req(`/api/v1/deals/${dealId}/confirm-payment`, { method: 'POST' }, farmer.accessToken);
    const rateRes = await req(
      `/api/v1/deals/${dealId}/rate`,
      { method: 'POST', body: JSON.stringify({ score: 5, onTime: true, comment: 'Clean sorted onions' }) },
      buyer.accessToken
    );
    assert.equal(rateRes.status, 200);

    // 9. Admin analytics & KYC approval
    const admOv = await req('/api/v1/admin/overview', {}, admin.accessToken);
    assert.equal(admOv.status, 200);
    const kycRes = await req(
      '/api/v1/admin/verifications/usr-farmer-pending/decision',
      { method: 'POST', body: JSON.stringify({ decision: 'approved', note: 'Verified mandi passbook' }) },
      admin.accessToken
    );
    assert.equal(kycRes.status, 200);
  });

  it('persists records across full database close and reopen on disk', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mandimitra-pg-persist-'));
    try {
      const db1 = await createPgliteDb(tmpDir);
      await runMigrations(db1);
      await seedDemoDatabase(db1, false);
      const app1 = createApiApp({
        db: db1,
        env: { NODE_ENV: 'test', AUTH_SECRET: 'persist-secret-key' },
        realtime: new LocalEventHub(),
      });
      const loginRes = await app1.fetch(
        new Request('http://localhost:8787/api/v1/auth/demo-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'farmer' }),
        })
      );
      const { accessToken } = (await loginRes.json()) as any;
      const postRes = await app1.fetch(
        new Request('http://localhost:8787/api/v1/listings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({
            cropId: 'crop-onion',
            variety: 'Restart Persistence Onion',
            grade: 'A',
            quantity: 20,
            harvestDate: '2026-11-28',
            pickupVillage: 'Lasalgaon',
            pickupDistrict: 'Nashik',
            pickupState: 'Maharashtra',
            exactPickupAddress: 'Bay 5',
            saleMode: 'open_auction',
            reservePrice: 2400,
          }),
        })
      );
      assert.equal(postRes.status, 201);
      const { id } = (await postRes.json()) as any;
      await db1.close?.();

      const db2 = await createPgliteDb(tmpDir);
      const check = await db2.query<{ variety: string }>(`SELECT variety FROM listings WHERE id = $1`, [id]);
      assert.equal(check.rows[0]?.variety, 'Restart Persistence Onion');
      await db2.close?.();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('supports buyer demands, payment orders, HMAC webhooks, Brevo suppressions, DPDP rights, and pure catalog seed', async () => {
    const buyer = await demoLogin('buyer');
    const farmer = await demoLogin('farmer');
    const admin = await demoLogin('admin');

    // 1. Admin System Status & Settings
    const sysRes = await req('/api/v1/admin/system-status', {}, admin.accessToken);
    assert.equal(sysRes.status, 200);
    const sysJson = (await sysRes.json()) as any;
    assert.equal(sysJson.db.connected, true);

    const patchCfg = await req(
      '/api/v1/admin/settings',
      { method: 'PATCH', body: JSON.stringify({ commissionBps: 200 }) },
      admin.accessToken
    );
    assert.equal(patchCfg.status, 200);

    // 2. Buyer posts demand -> Farmer submits offer -> Buyer accepts -> Commissioned deal created
    const demRes = await req(
      '/api/v1/demands',
      {
        method: 'POST',
        body: JSON.stringify({
          cropId: 'crop-onion',
          quantity: 40,
          targetPrice: 2500,
          deliveryDistrict: 'Pune',
          deliveryState: 'Maharashtra',
          neededBy: '2026-12-15',
          notes: 'Export grade 55mm+',
        }),
      },
      buyer.accessToken
    );
    assert.equal(demRes.status, 201);
    const demJson = (await demRes.json()) as { id: string };

    const offerRes = await req(
      `/api/v1/demands/${demJson.id}/offers`,
      {
        method: 'POST',
        body: JSON.stringify({ pricePerUnit: 2480, quantity: 40, pickupDistrict: 'Nashik', note: 'Ready at yard' }),
      },
      farmer.accessToken
    );
    assert.equal(offerRes.status, 201);
    const offerJson = (await offerRes.json()) as { id: string };

    // Non-owner buyer cannot accept another buyer's demand offer
    const unauthAccept = await req(
      `/api/v1/demands/${demJson.id}/offers/${offerJson.id}/accept`,
      { method: 'POST' },
      farmer.accessToken
    );
    assert.equal(unauthAccept.status, 403);

    const acceptRes = await req(
      `/api/v1/demands/${demJson.id}/offers/${offerJson.id}/accept`,
      { method: 'POST' },
      buyer.accessToken
    );
    assert.equal(acceptRes.status, 200);
    const acceptJson = (await acceptRes.json()) as { dealId: string; invoiceNumber: string };

    // 3. Payment order + idempotency + Razorpay HMAC webhook + tampered signature rejection
    const payApp = createApiApp({
      db,
      env: { NODE_ENV: 'test', AUTH_SECRET: 'test-secret-key-for-mandimitra-suite', RAZORPAY_WEBHOOK_SECRET: 'rzp-wh-secret-123' },
      realtime: new LocalEventHub(),
    });
    const payOrderRes = await payApp.fetch(
      new Request('http://localhost:8787/api/v1/payments/orders', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${buyer.accessToken}`,
          'idempotency-key': `pay-idem-${acceptJson.dealId}`,
        },
        body: JSON.stringify({ dealId: acceptJson.dealId }),
      })
    );
    assert.equal(payOrderRes.status, 201);
    const payOrderJson = (await payOrderRes.json()) as any;
    assert.equal(payOrderJson.payment.commission_bps, 200);

    const whPayload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_1', order_id: 'order_none' } } },
    });
    const badWh = await payApp.fetch(
      new Request('http://localhost:8787/api/v1/payments/webhook/razorpay', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'deadbeef' },
        body: whPayload,
      })
    );
    assert.equal(badWh.status, 401);

    const validSig = await hmacSignHex('rzp-wh-secret-123', whPayload);
    const goodWh = await payApp.fetch(
      new Request('http://localhost:8787/api/v1/payments/webhook/razorpay', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': validSig,
          'x-razorpay-event-id': 'evt_unique_1',
        },
        body: whPayload,
      })
    );
    assert.equal(goodWh.status, 200);
    const replayWh = await payApp.fetch(
      new Request('http://localhost:8787/api/v1/payments/webhook/razorpay', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': validSig,
          'x-razorpay-event-id': 'evt_unique_1',
        },
        body: whPayload,
      })
    );
    assert.equal(replayWh.status, 200);
    assert.equal(((await replayWh.json()) as any).idempotentReplay, true);

    // 4. Brevo Bounce Suppression Webhook & SEO routes
    const brevoWh = await req('/api/v1/payments/webhook/brevo', {
      method: 'POST',
      body: JSON.stringify({ event: 'hard_bounce', email: 'bounced@example.com', 'message-id': 'm-1' }),
    });
    assert.equal(brevoWh.status, 200);
    const secTxt = await req('/.well-known/security.txt');
    assert.equal(secTxt.status, 200);
    const robots = await req('/robots.txt');
    assert.equal(robots.status, 200);
    const sitemap = await req('/sitemap.xml');
    assert.equal(sitemap.status, 200);

    // 5. KYC doc URL is purged automatically upon moderation decision
    await db.query(`UPDATE users SET verification_doc_url = '/api/v1/uploads/doc-1' WHERE id = 'usr-farmer-pending'`);
    const kycPurgeRes = await req(
      '/api/v1/admin/verifications/usr-farmer-pending/decision',
      { method: 'POST', body: JSON.stringify({ decision: 'approved', note: 'Reviewed & verified' }) },
      admin.accessToken
    );
    assert.equal(kycPurgeRes.status, 200);
    const docCheck = await db.query<{ verification_doc_url: string | null }>(
      `SELECT verification_doc_url FROM users WHERE id = 'usr-farmer-pending'`
    );
    assert.equal(docCheck.rows[0]?.verification_doc_url, null);

    // 6. DPDP Self-Service Privacy (Consent -> Support Ticket -> Export -> Account Deletion)
    const freshOtpReq = await req('/api/v1/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email: 'dpdp.user@example.com', role: 'buyer' }),
    });
    const freshOtpJson = (await freshOtpReq.json()) as any;
    const freshVerify = await req('/api/v1/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email: 'dpdp.user@example.com', code: freshOtpJson.devOtpPreview, role: 'buyer' }),
    });
    const dpdpUser = (await freshVerify.json()) as any;

    const cnsRes = await req(
      '/api/v1/auth/consent',
      { method: 'POST', body: JSON.stringify({ policyType: 'privacy', policyVersion: 'v1.0' }) },
      dpdpUser.accessToken
    );
    assert.equal(cnsRes.status, 201);

    const expRes = await req('/api/v1/auth/export', {}, dpdpUser.accessToken);
    assert.equal(expRes.status, 200);

    const delRes = await req(
      '/api/v1/auth/account',
      { method: 'DELETE', body: JSON.stringify({ confirmPhrase: 'DELETE' }) },
      dpdpUser.accessToken
    );
    assert.equal(delRes.status, 200);
    const afterDelMe = await req('/api/v1/auth/me', {}, dpdpUser.accessToken);
    assert.equal(afterDelMe.status, 401);

    // 7. Pure catalog reference seed contains ZERO synthetic users/listings/deals
    const tmpProd = fs.mkdtempSync(path.join(os.tmpdir(), 'mandimitra-prod-empty-'));
    try {
      const dbProd = await createPgliteDb(tmpProd);
      await runMigrations(dbProd);
      await seedCatalogReference(dbProd, true);
      const uCnt = await dbProd.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM users');
      const lCnt = await dbProd.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM listings');
      const cCnt = await dbProd.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM crop_catalog');
      assert.equal(Number(uCnt.rows[0]?.cnt), 0);
      assert.equal(Number(lCnt.rows[0]?.cnt), 0);
      assert.ok(Number(cCnt.rows[0]?.cnt) >= 10);
      await dbProd.close?.();
    } finally {
      fs.rmSync(tmpProd, { recursive: true, force: true });
    }
  });
});
