#!/usr/bin/env node
// Generates a clean, checksum-verified 671 Lincoln sample archive matching
// homaic-archive v1 (schema_version 2.0) under examples/671-lincoln/.

import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPECTED_THINGS_HEADER } from './validate-archive.mjs';

const OUT = fileURLToPath(new URL('../examples/671-lincoln', import.meta.url));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'tables'), { recursive: true });
mkdirSync(join(OUT, 'files', '671 Lincoln', 'Carrier Infinity Furnace'), { recursive: true });

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

const HOUSE_ID = '11111111-1111-4111-8111-111111111671';
const ROOM_BASEMENT = '22222222-2222-4222-8222-222222222001';
const ROOM_GARAGE = '22222222-2222-4222-8222-222222222002';
const CIRCUIT_FURNACE = '33333333-3333-4333-8333-333333333001';
const ASSET_FURNACE = '44444444-4444-4444-8444-444444444001';
const ASSET_WATER_HEATER = '44444444-4444-4444-8444-444444444002';
const PERSON_HVAC = '55555555-5555-4555-8555-555555555001';
const EVENT_TUNEUP = '66666666-6666-4666-8666-666666666001';
const ATT_RECEIPT = '77777777-7777-4777-8777-777777777001';
const USER_ID = '99999999-9999-4999-8999-999999999671';

const tablesData = {
  properties: [
    {
      id: HOUSE_ID,
      label: '671 Lincoln',
      address_line1: '671 Lincoln Ave',
      city: 'Winnetka',
      state: 'IL',
      zip: '60093',
      year_built: 1921,
      square_footage: 4250,
      time_zone: 'America/Chicago',
    },
  ],
  rooms: [
    { id: ROOM_BASEMENT, property_id: HOUSE_ID, floor_id: null, name: 'Utility Basement', kind: 'room' },
    { id: ROOM_GARAGE, property_id: HOUSE_ID, floor_id: null, name: 'Detached Garage', kind: 'room' },
  ],
  circuits: [
    { id: CIRCUIT_FURNACE, property_id: HOUSE_ID, panel_asset_id: null, position: '14', label: 'Main Furnace Dedicated', amps: 20 },
  ],
  assets: [
    {
      id: ASSET_FURNACE,
      property_id: HOUSE_ID,
      room_id: ROOM_BASEMENT,
      circuit_id: CIRCUIT_FURNACE,
      name: 'Carrier Infinity Furnace',
      category: 'furnace',
      brand: 'Carrier',
      model: '59MN7B080C17--14',
      serial_number: '3821A04921',
      install_date: '2021-10-14',
      warranty_expiry: '2031-10-14',
      replacement_value_cents: 1480000,
      specifications: { _facts: { condition: 'Good', filter_size: '20x25x4 MERV 11' } },
    },
    {
      id: ASSET_WATER_HEATER,
      property_id: HOUSE_ID,
      room_id: ROOM_BASEMENT,
      circuit_id: null,
      name: 'Bradford White Water Heater',
      category: 'water_heater',
      brand: 'Bradford White',
      model: 'RG250T6N',
      serial_number: 'XA42988102',
      install_date: '2019-06-03',
      warranty_expiry: '2025-06-03',
      replacement_value_cents: 295000,
      specifications: { _facts: { condition: 'Good', capacity_gal: 50 } },
    },
  ],
  facts: [
    {
      id: '88888888-8888-4888-8888-888888888001',
      entity_type: 'asset',
      entity_id: ASSET_FURNACE,
      field: 'install_date',
      value: '2021-10-14',
      prov_class: 'v',
      source_kind: 'document',
      source_ref: ATT_RECEIPT,
      superseded_by_fact_id: null,
    },
  ],
  people: [
    {
      id: PERSON_HVAC,
      display_name: 'North Shore Mechanical',
      role: null,
      is_business: true,
      member_kind: 'trades',
      trade: 'hvac',
      phone: '555-0192',
      email: 'service@northshore-example.invalid',
    },
  ],
  service_events: [
    {
      id: EVENT_TUNEUP,
      property_id: HOUSE_ID,
      entity_type: 'asset',
      entity_id: ASSET_FURNACE,
      title: 'Annual fall furnace tune-up and filter change',
      event_date: '2026-10-08',
      cost_amount: 189,
      cost_currency: 'USD',
      status: 'complete',
    },
  ],
  attachments: [
    {
      id: ATT_RECEIPT,
      entity_type: 'asset',
      entity_id: ASSET_FURNACE,
      storage_path: `${USER_ID}/${ASSET_FURNACE}/furnace-service-receipt.txt`,
      original_filename: 'furnace-service-receipt.txt',
      mime_type: 'text/plain',
      size_bytes: 0,
      deleted_at: null,
    },
  ],
  relationships: [
    {
      id: '88888888-8888-4888-8888-888888888099',
      source_entity_type: 'asset',
      source_id: ASSET_FURNACE,
      relationship_type: 'shares_space_with',
      target_entity_type: 'asset',
      target_id: ASSET_WATER_HEATER,
    },
  ],
  share_links: [
    {
      id: '88888888-8888-4888-8888-888888888055',
      person_id: PERSON_HVAC,
      note: 'Fall HVAC service share',
      token: null,
    },
  ],
};

// Write sample original file
const receiptRel = 'files/671 Lincoln/Carrier Infinity Furnace/furnace-service-receipt.txt';
const receiptBytes = Buffer.from(
  'North Shore Mechanical - Service Receipt\nDate: 2026-10-08\nUnit: Carrier 59MN7B080C17--14 (S/N 3821A04921)\nWork: Fall combustion check, condensate trap flush, replaced 20x25x4 MERV 11 filter\nTotal Paid: $189.00\n',
  'utf8',
);
tablesData.attachments[0].size_bytes = receiptBytes.byteLength;
writeFileSync(join(OUT, receiptRel), receiptBytes);

// Write things.csv
const csvRows = [
  EXPECTED_THINGS_HEADER.join(','),
  [
    ASSET_FURNACE,
    '671 Lincoln',
    'Carrier Infinity Furnace',
    'Furnace',
    '1',
    'Utility Basement',
    '2021-10-14',
    'Good',
    '14800.00',
    '14800.00',
    'Carrier',
    '59MN7B080C17--14',
    '3821A04921',
    '2031-10-14',
    '',
    '',
  ].join(','),
  [
    ASSET_WATER_HEATER,
    '671 Lincoln',
    'Bradford White Water Heater',
    'Water heater',
    '1',
    'Utility Basement',
    '2019-06-03',
    'Good',
    '2950.00',
    '2950.00',
    'Bradford White',
    'RG250T6N',
    'XA42988102',
    '2025-06-03',
    '',
    '',
  ].join(','),
];
const thingsBuf = Buffer.from(csvRows.join('\r\n') + '\r\n', 'utf8');
writeFileSync(join(OUT, 'things.csv'), thingsBuf);

// Write tables/*.json
const manifestTables = {};
const counts = {};
for (const [name, rows] of Object.entries(tablesData)) {
  counts[name] = rows.length;
  const rel = `tables/${name}.json`;
  const buf = Buffer.from(JSON.stringify(rows, null, 1) + '\n', 'utf8');
  writeFileSync(join(OUT, rel), buf);
  manifestTables[name] = { path: rel, rows: rows.length, sha256: sha256(buf) };
}

// Write offline zero-JS index.html
const indexHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your Homaic record - 671 Lincoln</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #16181d; background: #ffffff; max-width: 820px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.5; }
  h1, h2 { font-weight: 600; }
  .meta { color: #5b6170; font-size: 0.9rem; }
  ul { padding-left: 1.25rem; }
  a { color: #2e4edd; }
</style>
</head>
<body>
  <h1>671 Lincoln</h1>
  <p class="meta">671 Lincoln Ave, Winnetka, IL 60093 · Built 1921 · Exported Dec 10, 2026</p>
  <h2>Things</h2>
  <ul>
    <li><strong>Carrier Infinity Furnace</strong> (Utility Basement · Installed Oct 14, 2021 · Replace $14,800)
      <ul><li><a href="files/671%20Lincoln/Carrier%20Infinity%20Furnace/furnace-service-receipt.txt">furnace-service-receipt.txt</a></li></ul>
    </li>
    <li><strong>Bradford White Water Heater</strong> (Utility Basement · Installed Jun 3, 2019 · Replace $2,950)</li>
  </ul>
  <h2>Service history</h2>
  <ul>
    <li>Oct 8, 2026 · Annual fall furnace tune-up and filter change · $189.00</li>
  </ul>
  <h2>People</h2>
  <ul>
    <li>North Shore Mechanical (HVAC · 555-0192)</li>
  </ul>
</body>
</html>
`;
const indexBuf = Buffer.from(indexHtml, 'utf8');
writeFileSync(join(OUT, 'index.html'), indexBuf);

// Write README.txt
const readmeText = `Your Homaic record

This archive is your whole record, and it opens without Homaic.

things.csv
  Every thing in every house, one row each, with its Homaic id. Opens in any
  spreadsheet.

tables/
  Every table of your record that holds anything, as JSON, one file per
  table: your houses, things, the log, money, people, plans and documents.

files/
  Every original file, byte for byte, exactly as it was kept, by name.

index.html
  Open it in any browser to read the record offline without JavaScript.

manifest.json
  What is in this archive: row counts, SHA-256 checksums, redactions, and
  exclusions by design.
`;
const readmeBuf = Buffer.from(readmeText, 'utf8');
writeFileSync(join(OUT, 'README.txt'), readmeBuf);

// Write manifest.json
const manifest = {
  format: 'homaic-archive',
  archive_version: 1,
  schema_version: '2.0',
  generated_at: '2026-12-10T21:00:00.000Z',
  user_id: USER_ID,
  options: {
    include_demo_data: false,
    include_condition_records: false,
  },
  counts,
  withheld: {},
  redacted: {
    share_links: ['token'],
  },
  errors: {},
  file_errors: [],
  papers: 'inside',
  readme: { path: 'README.txt', sha256: sha256(readmeBuf) },
  index: { path: 'index.html', sha256: sha256(indexBuf) },
  things: { path: 'things.csv', rows: 2, sha256: sha256(thingsBuf) },
  tables: manifestTables,
  files: [
    {
      path: receiptRel,
      bucket: 'attachments',
      storage_path: tablesData.attachments[0].storage_path,
      table: 'attachments',
      row_id: ATT_RECEIPT,
      name: 'furnace-service-receipt.txt',
      mime: 'text/plain',
      bytes: receiptBytes.byteLength,
      sha256: sha256(receiptBytes),
    },
  ],
  homaic_brings_back: ['assets'],
  brings_back_note: 'Homaic brings your things back in from this archive. Everything else stays whole in the file.',
  excluded_by_design: [
    { name: 'user_model_keys', label: 'Your AI key', reason: 'your API key; keys never go in an export.' },
    { name: 'oauth_clients / oauth_grants', label: 'Connected-tool sign-ins', reason: 'sign-in credentials for connected tools; never exported.' },
  ],
};
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('Generated sample archive at', OUT);
