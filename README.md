# Homaic House Record Format (`homaic-archive` v1)

An open, versioned, checksum-verified archive format for a complete residential home record: houses, rooms, systems, appliances, receipts, manuals, photos, service history, warranties, projects, quotes, people, preparedness plans, and provenance.

Every Homaic archive opens on any computer without Homaic, without an internet connection, and without proprietary software.

## What Is in This Repository (`Apache-2.0`)

- [`SPEC.md`](./SPEC.md) · Normative specification of `homaic-archive` v1 (`schema_version: "2.0"`), matching Homaic's live `/api/export/archive` output byte for byte.
- [`PERMISSION-V0.md`](./PERMISSION-V0.md) · Draft (v0) specification for one ODRL 2.2 home permission (`homaic-permission` v0), the 24-action catalog ([`schemas/actions-v0.json`](./schemas/actions-v0.json)), JSON Schema ([`schemas/permission-v0.schema.json`](./schemas/permission-v0.schema.json)), JSON-LD context ([`schemas/permission-v0.context.jsonld`](./schemas/permission-v0.context.jsonld)), and made-up conformance fixture ([`examples/permission-v0/`](./examples/permission-v0/)). Live permissions, tokens, and codes never travel in exported home records.
- [`schemas/manifest-v1.schema.json`](./schemas/manifest-v1.schema.json) · JSON Schema (Draft 2020-12) for `manifest.json`.
- [`schemas/core-tables-v1.schema.json`](./schemas/core-tables-v1.schema.json) · JSON Schema (Draft 2020-12) for nine core record tables (`properties`, `floors`, `rooms`, `circuits`, `assets`, `facts`, `service_events`, `people`, `relationships`), using the column names a Homaic export writes. It does not yet cover the other tables.
- [`scripts/validate-archive.mjs`](./scripts/validate-archive.mjs) · Zero-dependency Node.js validator that verifies manifest integrity, every SHA-256 file checksum, the nine core tables against their schema, `things.csv` column contract, offline `index.html` purity (zero `<script>` tags, zero external URLs), safe relative paths, and capability-token redaction.
- [`examples/671-lincoln/`](./examples/671-lincoln/) · Scrubbed, self-contained sample archive that passes validation out of the box.
- [`tests/validate-archive.test.mjs`](./tests/validate-archive.test.mjs) · Automated test suite (`node --test`).

## Quick Start

```bash
# Validate the included 671 Lincoln sample archive
node scripts/validate-archive.mjs examples/671-lincoln

# Run the validator test suite (includes an export of a made-up home)
node --test tests/validate-archive.test.mjs

# Run the draft v0 home-permission conformance tests (30 made-up acts)
node --test tests/permission-v0.test.mjs
```

## Core Guarantees

1. **Originals stay untouched:** Photos, PDFs, manuals, and receipts are stored byte for byte (`ZipPassThrough`, never recompressed) under human-readable `files/<House>/<Thing>/<Filename>` folders.
2. **Offline-readable without Homaic:** `index.html` renders the complete home record using plain semantic HTML and inline CSS only (zero JavaScript, zero external network requests).
3. **Spreadsheet-ready:** `things.csv` follows RFC 4180 with 16 explicit columns; missing figures stay blank rather than invented zeros.
4. **Honest absence:** Any withheld condition record, redacted capability token, unreadable table, or skipped file is explicitly named in `manifest.json` (and `INCOMPLETE.txt` / `PARTIAL.txt` when applicable).
5. **Cryptographically verifiable:** Every file inside the archive carries a SHA-256 digest recorded in `manifest.json`.

## License

Apache License 2.0. See [`LICENSE`](./LICENSE).
