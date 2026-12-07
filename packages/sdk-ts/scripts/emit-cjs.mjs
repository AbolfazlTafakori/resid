import fs from 'node:fs/promises';
import path from 'node:path';

const cjsDir = path.resolve(import.meta.dirname, '../dist/cjs');
const indexJs = path.join(cjsDir, 'index.js');
const indexCjs = path.join(cjsDir, 'index.cjs');

try {
  const code = await fs.readFile(indexJs, 'utf8');
  await fs.writeFile(indexCjs, code, 'utf8');
  await fs.unlink(indexJs);
} catch (err) {
  console.error('Failed to emit .cjs entry:', err);
  process.exit(1);
}
