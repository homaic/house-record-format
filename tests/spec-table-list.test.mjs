import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// SPEC.md section 6 lists the tables a real export writes. The expected names
// come from manifest.counts in a real export (Homaic's exporter, commit 918a76f733).
// Never edit that fixture by hand: replace it with a new export.
const SPEC = fileURLToPath(new URL('../SPEC.md', import.meta.url));
const REAL_MANIFEST = fileURLToPath(new URL('./fixtures/real-export/manifest.json', import.meta.url));

function specTableNames() {
  const lines = readFileSync(SPEC, 'utf8').split('\n');
  const start = lines.findIndex((l) => l.startsWith('## 6. '));
  const end = lines.findIndex((l, i) => i > start && l.startsWith('### 6.1'));
  assert.ok(start >= 0 && end > start, 'SPEC.md section 6 and its 6.1 heading must both exist');
  const names = [];
  for (const line of lines.slice(start, end)) {
    if (!/^\d+\. \*\*/.test(line)) continue;
    // Drop annotations such as "(redacts `token`)": they name columns, not tables.
    const body = line.split(':**')[1].replace(/\([^)]*\)/g, '');
    names.push(...body.matchAll(/`([a-z_0-9]+)`/g).map((m) => m[1]));
  }
  return names;
}

test('SPEC.md section 6 lists exactly the tables a real export writes', () => {
  const real = Object.keys(JSON.parse(readFileSync(REAL_MANIFEST, 'utf8')).counts);
  const spec = specTableNames();
  assert.equal(new Set(spec).size, spec.length, 'a table is listed twice in SPEC.md section 6');
  assert.deepEqual([...spec].sort(), [...real].sort());
});
