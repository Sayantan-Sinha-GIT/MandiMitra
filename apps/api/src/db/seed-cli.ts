import path from 'node:path';
import { createNeonDb } from './neon.js';
import { createPgliteDb } from './pglite-local.js';
import { runMigrations } from './migrations-sql.js';
import { seedCatalogReference, seedDemoDatabase } from './seed.js';
import { loadLocalEnv } from '../lib/load-env.js';

async function main() {
  const repoRoot = path.resolve(process.cwd(), '../..');
  loadLocalEnv(repoRoot);

  const forceReset = process.argv.includes('--reset');
  const stagingFlag =
    process.argv.includes('--staging') ||
    process.argv.includes('--demo') ||
    process.env.ENABLE_STAGING_FIXTURES === 'true';
  const db = process.env.DATABASE_URL
    ? createNeonDb(process.env.DATABASE_URL)
    : await createPgliteDb(path.join(repoRoot, '.data', 'mandimitra-pg'));

  try {
    await runMigrations(db);
    if (stagingFlag) {
      const res = await seedDemoDatabase(db, forceReset);
      console.log(
        forceReset
          ? 'Staging database reset and seeded cleanly.'
          : `Staging fixtures complete (seeded=${res.seeded}).`
      );
    } else {
      const res = await seedCatalogReference(db, forceReset);
      console.log(
        forceReset
          ? 'Production catalog reset cleanly (zero fake users/listings/deals).'
          : `Production catalog check complete (seeded=${res.seeded}).`
      );
    }
  } finally {
    await db.close?.();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
