import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPgliteDb } from '../apps/api/dist/db/pglite-local.js';
import { runMigrations } from '../apps/api/dist/db/migrations-sql.js';
import { seedCatalogReference } from '../apps/api/dist/db/seed.js';

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mandimitra-restore-drill-'));
  try {
    const db = await createPgliteDb(tmpDir);
    await runMigrations(db);
    await seedCatalogReference(db, true);

    await db.query(
      `INSERT INTO users (id, email, full_name, role, district, state)
       VALUES ('usr-drill-1', 'drill@mandimitra.in', 'Restore Drill Grower', 'farmer', 'Nashik', 'Maharashtra')`
    );
    await db.query(
      `INSERT INTO buyer_demands (id, buyer_id, crop_id, quantity, target_price, delivery_district, delivery_state, needed_by)
       VALUES ('dem-drill-1', 'usr-drill-1', 'crop-onion', 30, 2600, 'Pune', 'Maharashtra', '2026-12-10')`
    );

    const [crops, markets, users, demands, settings] = await Promise.all([
      db.query('SELECT * FROM crop_catalog'),
      db.query('SELECT * FROM markets'),
      db.query('SELECT * FROM users'),
      db.query('SELECT * FROM buyer_demands'),
      db.query('SELECT * FROM platform_settings'),
    ]);

    const snapshot = {
      capturedAtIso: new Date().toISOString(),
      crops: crops.rows,
      markets: markets.rows,
      users: users.rows,
      demands: demands.rows,
      settings: settings.rows,
    };

    const backupFile = path.join(tmpDir, 'mandimitra-logical-backup.json');
    fs.writeFileSync(backupFile, JSON.stringify(snapshot), 'utf8');

    // Simulate disaster recovery: wipe primary database tables cleanly
    await db.query(`TRUNCATE TABLE buyer_demands, users, markets, crop_catalog, platform_settings RESTART IDENTITY CASCADE`);
    const wipedCheck = await db.query('SELECT COUNT(*)::text AS cnt FROM buyer_demands');
    assert.equal(Number(wipedCheck.rows[0]?.cnt), 0);

    // Restore from JSON snapshot
    const restored = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
    for (const c of restored.crops) {
      await db.query(
        `INSERT INTO crop_catalog (id, name, category, default_unit, grades_json, perishable, image_url, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [c.id, c.name, c.category, c.default_unit, c.grades_json, c.perishable, c.image_url, c.active]
      );
    }
    for (const m of restored.markets) {
      await db.query(
        `INSERT INTO markets (id, name, district, state, lat, lng) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, m.name, m.district, m.state, m.lat, m.lng]
      );
    }
    for (const u of restored.users) {
      await db.query(
        `INSERT INTO users (id, email, full_name, role, district, state) VALUES ($1,$2,$3,$4,$5,$6)`,
        [u.id, u.email, u.full_name, u.role, u.district, u.state]
      );
    }
    for (const d of restored.demands) {
      await db.query(
        `INSERT INTO buyer_demands (id, buyer_id, crop_id, quantity, target_price, delivery_district, delivery_state, needed_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [d.id, d.buyer_id, d.crop_id, d.quantity, d.target_price, d.delivery_district, d.delivery_state, d.needed_by]
      );
    }
    for (const s of restored.settings) {
      await db.query(
        `INSERT INTO platform_settings (key, value_json, updated_by) VALUES ($1,$2,$3)`,
        [s.key, s.value_json, s.updated_by]
      );
    }

    const postRestoreDemands = await db.query('SELECT id FROM buyer_demands');
    const postRestoreCrops = await db.query('SELECT COUNT(*)::text AS cnt FROM crop_catalog');
    assert.equal(postRestoreDemands.rows[0]?.id, 'dem-drill-1');
    assert.equal(Number(postRestoreCrops.rows[0]?.cnt), restored.crops.length);

    console.log(
      'RESTORE_DRILL_PASSED:',
      JSON.stringify({
        cropsRestored: restored.crops.length,
        marketsRestored: restored.markets.length,
        usersRestored: restored.users.length,
        demandsRestored: restored.demands.length,
        settingsRestored: restored.settings.length,
      })
    );
    await db.close?.();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
