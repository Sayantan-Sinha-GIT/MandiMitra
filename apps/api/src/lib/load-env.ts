import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads `.env` and `.env.local` from workspace root.
 * `.env.local` overrides `.env`, while explicit pre-existing shell `process.env` variables always take precedence.
 */
export function loadLocalEnv(rootDir: string): void {
  const preExistingKeys = new Set(Object.keys(process.env));
  for (const filename of ['.env', '.env.local']) {
    const filePath = path.join(rootDir, filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (preExistingKeys.has(key)) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}
