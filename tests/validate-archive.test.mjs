import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateArchiveDir } from '../scripts/validate-archive.mjs';

const SAMPLE = fileURLToPath(new URL('../examples/671-lincoln', import.meta.url));

function copySample() {
  const dir = mkdtempSync(join(tmpdir(), 'homaic-fmt-test-'));
  cpSync(SAMPLE, dir, { recursive: true });
  return dir;
}

test('671 Lincoln reference archive passes all checks', () => {
  const res = validateArchiveDir(SAMPLE);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.summary.tables_checked, 10);
  assert.equal(res.summary.files_checked, 1);
});

test('tampered original file fails SHA-256 verification', () => {
  const dir = copySample();
  try {
    writeFileSync(join(dir, 'files/671 Lincoln/Carrier Infinity Furnace/furnace-service-receipt.txt'), 'tampered');
    const res = validateArchiveDir(dir);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('sha256 mismatch')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('index.html containing a script tag is rejected', () => {
  const dir = copySample();
  try {
    const htmlPath = join(dir, 'index.html');
    const html = readFileSync(htmlPath, 'utf8') + '<script>alert(1)</script>';
    writeFileSync(htmlPath, html);
    const res = validateArchiveDir(dir);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('zero-JS rule')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('non-null redacted capability token is rejected', () => {
  const dir = copySample();
  try {
    const sharePath = join(dir, 'tables/share_links.json');
    const rows = JSON.parse(readFileSync(sharePath, 'utf8'));
    rows[0].token = 'leaked-live-token';
    writeFileSync(sharePath, JSON.stringify(rows));
    const res = validateArchiveDir(dir);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('redacted capability column')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('things.csv with altered column header is rejected', () => {
  const dir = copySample();
  try {
    writeFileSync(join(dir, 'things.csv'), 'Wrong,Headers\r\n1,2\r\n');
    const res = validateArchiveDir(dir);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('header mismatch')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('path traversal in manifest.files is rejected', () => {
  const dir = copySample();
  try {
    const mPath = join(dir, 'manifest.json');
    const m = JSON.parse(readFileSync(mPath, 'utf8'));
    m.files[0].path = '../etc/passwd';
    writeFileSync(mPath, JSON.stringify(m));
    const res = validateArchiveDir(dir);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('unsafe relative path')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('errors without INCOMPLETE.txt are rejected', () => {
  const dir = copySample();
  try {
    const mPath = join(dir, 'manifest.json');
    const m = JSON.parse(readFileSync(mPath, 'utf8'));
    m.errors = { projects: 'timeout' };
    writeFileSync(mPath, JSON.stringify(m));
    const res = validateArchiveDir(dir);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('INCOMPLETE.txt')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
