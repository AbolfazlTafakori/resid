import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

describe('0016 visual refresh migration', () => {
  const pg = new PGlite();
  const oldDefaultMerchant = randomUUID();
  const customMerchant = randomUUID();

  beforeAll(async () => {
    const folder = resolve('../../packages/db/drizzle');
    const migrations = readdirSync(folder)
      .filter((name) => name.endsWith('.sql'))
      .sort();

    for (const name of migrations.filter((migration) => migration !== '0016_visual_refresh.sql')) {
      await pg.exec(readFileSync(resolve(folder, name), 'utf8'));
    }

    await pg.query(
      `INSERT INTO merchants(id, name, slug) VALUES ($1, 'Legacy shop', 'legacy-shop'), ($2, 'Custom shop', 'custom-shop')`,
      [oldDefaultMerchant, customMerchant],
    );
    await pg.query(
      `INSERT INTO merchant_brands(merchant_id, accent_color) VALUES ($1, '#047857'), ($2, '#8B5CF6')`,
      [oldDefaultMerchant, customMerchant],
    );
    await pg.exec(readFileSync(resolve(folder, '0016_visual_refresh.sql'), 'utf8'));
  }, 30_000);

  afterAll(async () => {
    await pg.close();
  });

  it('moves only the previous default green to the current blue brand', async () => {
    const result = await pg.query<{ merchant_id: string; accent_color: string }>(
      `SELECT merchant_id, accent_color FROM merchant_brands ORDER BY merchant_id`,
    );
    const byMerchant = new Map(result.rows.map((row) => [row.merchant_id, row.accent_color]));

    expect(byMerchant.get(oldDefaultMerchant)).toBe('#0055FF');
    expect(byMerchant.get(customMerchant)).toBe('#8B5CF6');
  });

  it('sets blue as the default for newly-created brand rows', async () => {
    const newMerchant = randomUUID();
    await pg.query(`INSERT INTO merchants(id, name, slug) VALUES ($1, 'New shop', 'new-shop')`, [
      newMerchant,
    ]);
    await pg.query(`INSERT INTO merchant_brands(merchant_id) VALUES ($1)`, [newMerchant]);

    const result = await pg.query<{ accent_color: string }>(
      `SELECT accent_color FROM merchant_brands WHERE merchant_id = $1`,
      [newMerchant],
    );
    expect(result.rows[0]?.accent_color).toBe('#0055FF');
  });
});
