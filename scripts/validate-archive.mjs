#!/usr/bin/env node
// Homaic House Record Format Validator (homaic-archive v1, schema_version 2.0)
// License: Apache-2.0
// Zero external dependencies (Node.js 20+).
// Usage: node scripts/validate-archive.mjs <path-to-extracted-archive-dir>

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED_THINGS_HEADER = [
  'Homaic id',
  'House',
  'Thing',
  'Kind',
  'Count',
  'Where',
  'Installed',
  'Condition',
  'Each to replace (USD)',
  'Total to replace (USD)',
  'Brand',
  'Model',
  'Serial number',
  'Warranty until',
  'Retired on',
  'Reason',
];

const CORE_SCHEMA = JSON.parse(
  readFileSync(fileURLToPath(new URL('../schemas/core-tables-v1.schema.json', import.meta.url)), 'utf8'),
);

// The keywords schemaProblems enforces, plus the ones that only describe.
// Any other keyword throws, so a schema edit cannot be skipped without notice.
const SCHEMA_KEYWORDS = new Set([
  '$ref', 'type', 'required', 'properties', 'pattern', 'minimum', 'items',
  'additionalProperties', 'description', '$schema', '$id', 'title', '$defs',
]);

const typeOf = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

function schemaProblems(schema, value, at) {
  for (const key of Object.keys(schema)) {
    if (!SCHEMA_KEYWORDS.has(key) || (key === 'additionalProperties' && schema[key] !== true)) {
      throw new Error(`core-tables schema uses "${key}", which this validator does not check`);
    }
  }
  if (schema.$ref) return schemaProblems(CORE_SCHEMA.$defs[schema.$ref.replace('#/$defs/', '')], value, at);

  const types = [schema.type ?? []].flat();
  if (types.length && !types.includes(typeOf(value)) && !(types.includes('integer') && Number.isInteger(value))) {
    return [`${at}: expected ${types.join(' or ')}, got ${typeOf(value)}`];
  }
  const problems = [];
  if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value)) {
    problems.push(`${at}: does not match ${schema.pattern}`);
  }
  if (schema.minimum !== undefined && typeof value === 'number' && value < schema.minimum) {
    problems.push(`${at}: below the minimum of ${schema.minimum}`);
  }
  if (schema.items && Array.isArray(value)) {
    value.forEach((item, i) => problems.push(...schemaProblems(schema.items, item, `${at} row ${i}`)));
  }
  if (typeOf(value) === 'object') {
    for (const name of schema.required ?? []) {
      if (!Object.hasOwn(value, name)) problems.push(`${at}: missing "${name}"`);
    }
    for (const [name, child] of Object.entries(schema.properties ?? {})) {
      if (Object.hasOwn(value, name)) problems.push(...schemaProblems(child, value[name], `${at}.${name}`));
    }
  }
  return problems;
}

const SHA256_RE = /^[a-f0-9]{64}$/;
const UNSAFE_SEG_RE = /(^|\/)(\.\.?|\\|\0)|^\/|\\/;
const SCRIPT_TAG_RE = /<script\b/i;
const INLINE_HANDLER_RE = /\son[a-z]+\s*=/i;
const EXTERNAL_URL_RE = /\b(?:src|href)\s*=\s*["']\s*(?:https?:|\/\/|javascript:|data:)/i;
const CSS_EXTERNAL_RE = /url\(\s*["']?\s*(?:https?:|\/\/)/i;

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function parseFirstCsvRow(text) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else if (ch === '\r' || ch === '\n') {
      break;
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

export function validateArchiveDir(dirPath) {
  const root = resolve(dirPath);
  const errors = [];
  const warnings = [];

  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { ok: false, errors: [`Archive directory not found: ${root}`], warnings };
  }

  const manifestPath = join(root, 'manifest.json');
  if (!existsSync(manifestPath)) {
    return { ok: false, errors: ['Missing required manifest.json at archive root'], warnings };
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return { ok: false, errors: [`Invalid JSON in manifest.json: ${err.message}`], warnings };
  }

  // 1. Required manifest fields & format header
  if (manifest.format !== 'homaic-archive') errors.push(`Expected format="homaic-archive", got ${JSON.stringify(manifest.format)}`);
  if (manifest.archive_version !== 1) errors.push(`Expected archive_version=1, got ${JSON.stringify(manifest.archive_version)}`);
  if (typeof manifest.schema_version !== 'string' || !/^\d+\.\d+$/.test(manifest.schema_version)) {
    errors.push(`Invalid schema_version: ${JSON.stringify(manifest.schema_version)}`);
  }
  if (!manifest.generated_at || Number.isNaN(Date.parse(manifest.generated_at))) {
    errors.push(`Invalid generated_at timestamp: ${JSON.stringify(manifest.generated_at)}`);
  }
  if (!['inside', 'named'].includes(manifest.papers)) {
    errors.push(`Invalid papers mode: ${JSON.stringify(manifest.papers)}`);
  }
  if (!manifest.options || typeof manifest.options.include_condition_records !== 'boolean') {
    errors.push('Missing manifest.options.include_condition_records boolean');
  }

  // Helper to verify path safety + file presence + sha256
  function checkEntry(label, relPath, expectedSha) {
    if (!relPath || typeof relPath !== 'string') {
      errors.push(`${label}: missing path`);
      return null;
    }
    if (UNSAFE_SEG_RE.test(relPath)) {
      errors.push(`${label}: unsafe relative path "${relPath}"`);
      return null;
    }
    const full = join(root, relPath);
    if (!existsSync(full)) {
      errors.push(`${label}: file missing at "${relPath}"`);
      return null;
    }
    if (!SHA256_RE.test(expectedSha || '')) {
      errors.push(`${label}: invalid sha256 digest in manifest (${JSON.stringify(expectedSha)})`);
      return full;
    }
    const actual = sha256File(full);
    if (actual !== expectedSha) {
      errors.push(`${label}: sha256 mismatch for "${relPath}" (expected ${expectedSha.slice(0, 12)}..., got ${actual.slice(0, 12)}...)`);
    }
    return full;
  }

  // 2. README.txt & index.html
  checkEntry('readme', manifest.readme?.path, manifest.readme?.sha256);
  const indexFull = checkEntry('index', manifest.index?.path, manifest.index?.sha256);
  if (indexFull) {
    const html = readFileSync(indexFull, 'utf8');
    if (SCRIPT_TAG_RE.test(html)) errors.push('index.html: must not contain <script> tags (offline zero-JS rule)');
    if (INLINE_HANDLER_RE.test(html)) errors.push('index.html: must not contain inline on*= event handlers');
    if (EXTERNAL_URL_RE.test(html) || CSS_EXTERNAL_RE.test(html)) {
      errors.push('index.html: must not contain external http(s)://, //, javascript:, or data: URLs');
    }
  }

  // 3. things.csv contract
  if (manifest.things?.path) {
    const thingsFull = checkEntry('things', manifest.things.path, manifest.things.sha256);
    if (thingsFull) {
      // Homaic starts things.csv with a byte order mark so Excel reads it as UTF-8;
      // Node keeps that mark when decoding, which would make it part of the first column name.
      const csv = readFileSync(thingsFull, 'utf8').replace(/^\uFEFF/, '');
      const header = parseFirstCsvRow(csv);
      if (header.length !== EXPECTED_THINGS_HEADER.length || header.some((col, i) => col !== EXPECTED_THINGS_HEADER[i])) {
        errors.push(`things.csv: header mismatch (got [${header.join(', ')}])`);
      }
    }
  } else if (!manifest.errors || !manifest.errors.rooms) {
    errors.push('things.csv omitted without manifest.errors.rooms explaining the missing sheet');
  }

  // 4. tables/<name>.json integrity, row counts & capability-token redaction
  const redactedMap = manifest.redacted && typeof manifest.redacted === 'object' ? manifest.redacted : {};
  const tablesObj = manifest.tables && typeof manifest.tables === 'object' ? manifest.tables : {};
  let tablesMatchedToSchema = 0;
  for (const [tableName, meta] of Object.entries(tablesObj)) {
    const tableFull = checkEntry(`table:${tableName}`, meta?.path, meta?.sha256);
    if (!tableFull) continue;
    let rows;
    try {
      rows = JSON.parse(readFileSync(tableFull, 'utf8'));
    } catch (err) {
      errors.push(`table:${tableName}: invalid JSON (${err.message})`);
      continue;
    }
    if (!Array.isArray(rows)) {
      errors.push(`table:${tableName}: expected JSON array`);
      continue;
    }
    if (rows.length !== meta.rows) {
      errors.push(`table:${tableName}: row count mismatch (manifest=${meta.rows}, actual=${rows.length})`);
    }
    if (manifest.counts && typeof manifest.counts[tableName] === 'number' && manifest.counts[tableName] !== rows.length) {
      errors.push(`table:${tableName}: manifest.counts mismatch (${manifest.counts[tableName]} vs ${rows.length})`);
    }
    if (Object.hasOwn(CORE_SCHEMA.properties, tableName)) {
      tablesMatchedToSchema += 1;
      errors.push(...schemaProblems(CORE_SCHEMA.properties[tableName], rows, `table:${tableName}`));
    }
    // Verify every declared redacted capability column is null/undefined in every row
    const redactedCols = Array.isArray(redactedMap[tableName]) ? redactedMap[tableName] : [];
    for (const col of redactedCols) {
      const leaked = rows.find((r) => r && r[col] !== null && r[col] !== undefined);
      if (leaked) {
        errors.push(`table:${tableName}: redacted capability column "${col}" is non-null in exported row`);
      }
    }
  }

  // 5. files/* integrity
  const filesList = Array.isArray(manifest.files) ? manifest.files : [];
  for (let i = 0; i < filesList.length; i += 1) {
    const entry = filesList[i];
    if (manifest.papers === 'inside') {
      if (!entry.path) {
        errors.push(`files[${i}]: path is null while papers="inside"`);
        continue;
      }
      const full = checkEntry(`files[${i}]`, entry.path, entry.sha256);
      if (full && typeof entry.bytes === 'number') {
        const actualBytes = statSync(full).size;
        if (actualBytes !== entry.bytes) {
          errors.push(`files[${i}]: byte size mismatch for "${entry.path}" (manifest=${entry.bytes}, actual=${actualBytes})`);
        }
      }
    } else if (entry.path !== null) {
      warnings.push(`files[${i}]: non-null path while papers="named"`);
    }
  }

  // 6. Honest-absence companion files
  const hasErrors = Object.keys(manifest.errors || {}).length > 0 || (manifest.file_errors || []).length > 0;
  if (hasErrors && manifest.papers === 'inside' && !existsSync(join(root, 'INCOMPLETE.txt'))) {
    errors.push('Archive reports errors/file_errors but is missing INCOMPLETE.txt');
  }
  if (manifest.partial && !existsSync(join(root, 'PARTIAL.txt'))) {
    errors.push('Archive carries manifest.partial but is missing PARTIAL.txt');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      format: manifest.format,
      archive_version: manifest.archive_version,
      schema_version: manifest.schema_version,
      papers: manifest.papers,
      tables_checked: Object.keys(tablesObj).length,
      tables_matched_to_schema: tablesMatchedToSchema,
      files_checked: filesList.length,
    },
  };
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node scripts/validate-archive.mjs <archive-dir>');
    process.exit(2);
  }
  const res = validateArchiveDir(target);
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}
