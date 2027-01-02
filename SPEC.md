# Homaic House Record Format Specification (`homaic-archive` v1)

**Format identifier:** `homaic-archive`  
**Archive version:** `1` (`ARCHIVE_VERSION = 1`)  
**Table schema version:** `"2.0"` (`EXPORT_SCHEMA_VERSION = "2.0"`)  
**Status:** Current draft aligned 1:1 with `homaic/homaic-platform` `origin/main` (`9a27c2edb0`, 2026-12-10)  
**License:** Apache-2.0

---

## 1. Design Principles

1. **File over app:** Every home record archive must remain readable decades from now using standard operating system tools (an unzip utility, a web browser with networking disabled, a spreadsheet app, and a JSON parser).
2. **Originals are archival:** User-uploaded files (PDFs, JPEGs, PNGs, manuals, invoices, inspection reports, scans) are stored byte for byte with zero recompression (`ZIP` method `0` / `STORE`). Derived thumbnails or downscaled working copies are omitted.
3. **Honest absence over silent defaults:** An unknown replacement cost is `""` in CSV (never `"0.00"`). A failed table read appears in `manifest.errors` and `INCOMPLETE.txt` (never as an empty array claiming zero records). Withheld condition-class records appear in `manifest.withheld`.
4. **Capabilities never travel in portable files:** Live share link tokens, invite codes, calendar feed token hashes, inbound email tokens, API keys, OAuth credentials, live helper permissions (see the draft [`PERMISSION-V0.md`](./PERMISSION-V0.md) specification), and door or alarm codes are redacted to `null` (and listed in `manifest.redacted`) or excluded by design (`manifest.excluded_by_design`).
5. **Deterministic provenance:** Every file entry written into the archive has its lowercase hex SHA-256 digest recorded in `manifest.json`.

---

## 2. Container Layout (ZIP Archive)

A Homaic House Record archive is a standard 32-bit ZIP container (non-ZIP64 for universal OS extraction compatibility).

### 2.1 Entry Order & Compression

Entries appear in the following deterministic order:

| Path | Compression | Required | Purpose |
|---|---|---|---|
| `things.csv` | Deflate (level 6) | Conditional (omitted only if `rooms` read failed) | Human- and spreadsheet-readable inventory sheet (16 canonical columns). |
| `tables/<name>.json` | Deflate (level 6) | One file per non-empty exported table | Complete JSON array of rows for each non-empty table in the canonical table census. Empty tables are omitted from `tables/` while still counted as `0` in `manifest.counts`. |
| `files/<house>/<thing>/<filename>` | **STORE (method 0, uncompressed)** | When `papers === "inside"` | Byte-for-byte original attachments, filed papers, request photos, and room-scan photos. Files not tied to a thing sit in `files/<house>/<filename>`; files not tied to a house sit in `files/No house/<filename>`. |
| `index.html` | Deflate (level 6) | Always | Zero-JavaScript, zero-network offline HTML reader rendering houses, rooms, things, photos/papers links, history, projects, claims, and people. |
| `PARTIAL.txt` | Deflate (level 6) | Only when split across parts | Present when the archive paused at the size ceiling (`3.5 GiB`) or server time budget; names how many files landed and provides the continuation cursor. |
| `INCOMPLETE.txt` | Deflate (level 6) | Only when `errors` or `file_errors` is non-empty | Plain-English list of every table or original that could not be read. |
| `README.txt` | Deflate (level 6) | Always | Plain-English guide explaining the archive contents and whether the copy is whole, partial, monthly-named, or incomplete. |
| `manifest.json` | Deflate (level 6) | Always (written LAST) | Complete archive metadata, table counts, redactions, honest absences, file inventory, and SHA-256 digests of every preceding entry. |

### 2.2 Multi-Part Split & Size Ceilings

- Standard ZIP offsets cap at `4 GiB`. A single part stops adding new originals before passing `3.5 GiB` (`3,758,096,384` bytes), and refuses to write past `4 GiB - 64 MiB`.
- Every part carries complete `things.csv` and `tables/*.json`; only `files/*` splits cleanly along a deterministic oldest-first cursor (`<15-digit-epoch-ms>|<bucket>|<storage_path>`).
- Monthly scheduled backup copies use `papers: "named"`: `files/` is omitted and `manifest.files` lists each original with `path: null` alongside its metadata and recorded SHA-256.

---

## 3. Safe Filename & Path Normalization

All ZIP paths under `files/` MUST obey cross-platform filesystem safety rules:

1. **No path traversal:** Never emit leading `/`, `\`, `.` or `..` segments, or NUL bytes.
2. **Forbidden characters:** Strip control chars (`0x00-0x1F`, `0x7F`) and `/ \ : * ? " < > |`, collapsing runs of whitespace to single spaces and trimming leading/trailing spaces and dots.
3. **Windows reserved device names:** Prefix `CON`, `PRN`, `AUX`, `NUL`, `COM0-COM9`, `LPT0-LPT9` (with or without extension) with `_`.
4. **Length cap:** At most `100` Unicode code points AND at most `200` UTF-8 bytes (preserving file extensions up to 10 chars, leaving room for `" (2)"` collision suffixes inside 255-byte filesystems).
5. **Case-insensitive uniqueness:** Per directory, collisions are resolved case-insensitively (`stem (2).ext`, `stem (3).ext`, ...).

---

## 4. `manifest.json` Contract

Validated formally by [`schemas/manifest-v1.schema.json`](./schemas/manifest-v1.schema.json).

Required top-level fields:
- `format`: literal `"homaic-archive"`
- `archive_version`: integer `1`
- `schema_version`: string `"2.0"`
- `generated_at`: RFC 3339 / ISO-8601 UTC timestamp
- `user_id`: UUID of the exporting owner account
- `options`: `{ include_demo_data: boolean, include_condition_records: boolean }`
- `counts`: map of `<table_name>` -> integer row count (includes `0` for empty tables)
- `withheld`: map of `<table_name>` -> count of rows intentionally omitted (e.g. condition-class `incidents` and `incident_log_entries` when `include_condition_records: false`)
- `redacted`: map of `<table_name>` -> array of capability column names written as `null` (e.g., `share_token`, `token`, `token_hash`, `code`)
- `errors`: map of `<table_name>` -> error text for any table read failure
- `file_errors`: array of `{ bucket, storage_path, row_id, error }`
- `papers`: `"inside"` or `"named"`
- `readme`: `{ path: "README.txt", sha256: "<64-hex>" }`
- `index`: `{ path: "index.html", sha256: "<64-hex>" }`
- `things`: `{ path: "things.csv" | "", rows: integer, sha256: "<64-hex>" | "" }`
- `tables`: map of `<table_name>` -> `{ path: "tables/<name>.json", rows: integer, sha256: "<64-hex>" }`
- `files`: array of file entries (`path`, `bucket`, `storage_path`, `table`, `row_id`, `name`, `mime`, `bytes`, `sha256`)
- `homaic_brings_back`: array of table names currently supported by round-trip import (`["assets"]` in v1, expanding in post-1.0 `R173` re-import)
- `brings_back_note`: plain-English import scope note
- `excluded_by_design`: array of `{ name, label, reason }` documenting every non-record or credential table omitted deliberately

Optional pagination fields:
- `partial`: `{ files_through, files_written, files_total, continue_after, words }`
- `continues_after`: string cursor from the previous part

---

## 5. `things.csv` Contract

RFC 4180 CSV encoded in UTF-8 with exactly the 16 columns below, in order. The file may start with a UTF-8 byte order mark (`EF BB BF`), which Homaic writes so that spreadsheet apps read the text correctly. Readers MUST NOT treat the mark as part of the first column name. The SHA-256 in `manifest.json` covers the file as stored, mark included.

1. `Homaic id` (UUID)
2. `House` (house display label or address line)
3. `Thing` (item name)
4. `Kind` (human-readable category label)
5. `Count` (integer >= 1)
6. `Where` (`"<Room>"` or `"<Room> / <Detail>"` or empty)
7. `Installed` (`YYYY-MM-DD` or empty)
8. `Condition` (`New`, `Good`, `Fair`, `Poor`, or empty)
9. `Each to replace (USD)` (plain decimal `1234.56` or empty; never `$` symbol, never `0.00` for unpriced)
10. `Total to replace (USD)` (`Each * Count`, plain decimal or empty)
11. `Brand`
12. `Model`
13. `Serial number`
14. `Warranty until` (`YYYY-MM-DD` or empty)
15. `Retired on` (`YYYY-MM-DD` in owner's local timezone, or empty)
16. `Reason` (how it left the house, or empty)

---

## 6. Canonical Table Domains (`tables/<name>.json`)

`EXPORT_TABLES` in `apps/dashboard/lib/export/build-export.ts` defines the exported tables, in parent-before-child dependency order. The names below are the ones a real export writes; `manifest.counts` has one key for each, and an empty table counts `0`.

1. **Houses & Spatial/Utility Topology:** `properties`, `floors`, `floor_openings`, `rooms`, `shape_history`, `house_listing_rooms`, `property_locations`, `property_enrichment`, `property_environment`, `house_shells`, `circuits`, `house_networks`, `network_members`, `house_drawings`, `render_jobs`
2. **Things & Sourced Facts:** `assets`, `asset_insights`, `facts`, `house_fields`
3. **Paint:** `paint_brands`, `paint_colours`, `paint_lines`, `paint_sheens`, `paint_formulas`, `paints`, `paint_surfaces`, `paint_applications`, `paint_samples`
4. **History & Claims:** `service_events`, `contractors`, `incidents`, `incident_log_entries`
5. **Papers:** `documents`, `attachments`, `clipped_pages`, `outside_text_screen`
6. **Money:** `acquisitions`, `acquisition_lines`, `quotes`, `quote_lines`, `change_orders`, `project_payments`
7. **Work & Maintenance:** `projects`, `project_milestones`, `project_list_lines`, `project_versions`, `tasks`, `recurring_schedules`, `project_people`, `schedule_helpers`, `service_event_helpers`, `task_helpers`
8. **People & Coverage:** `people`, `communications`, `coverage_edges`, `house_people`, `coverage_confirm_requests` (redacts `share_token`), `coverage_confirmations` (omits responder forensics: `share_token`, `ip_address`, `user_agent`)
9. **Warranties:** `home_warranty_plans`, `home_warranty_add_ons`, `home_warranty_renewals`, `home_warranty_plan_documents`, `warranty_claims`, `warranty_coverage`
10. **Preparedness:** `situations`, `safeguards`, `safeguard_assets`, `house_rules`
11. **Kits, Trips & Wants:** `kits`, `kit_items`, `kit_lines`, `want_lists`, `wants`, `want_candidates`, `want_list_shares` (redacts `token`)
12. **Decisions & Comparisons:** `decision_records`, `comparison_matrices`, `comparison_criteria`, `comparison_options`, `comparison_cells`, `configurator_sessions`, `configurator_events`, `configurator_responses`, `configurator_outputs`, `configurator_share_links` (redacts `share_token`)
13. **Briefs & Walkthroughs:** `property_briefs` (redacts `share_token`), `brief_responses` (omits responder forensics), `brief_response_components`, `brief_response_references`, `brief_response_ai_reads`, `brief_synthesis`, `brief_context_checks`, `brief_workflows`, `walkthroughs`, `walkthrough_assets`
14. **Conversations & Notes:** `chat_threads`, `chat_sessions`, `chat_messages`, `chat_feedback`, `thoughts`, `chat_capture_samples`, `homaic_notes`, `homaic_note_messages`, `survey_responses`
15. **Watchers & Shares (tokens redacted):** `watchers`, `watcher_events`, `share_links`, `job_shares`, `job_share_acts`, `job_share_upload_seats`, `pile_member_seats`, `kit_shares`, `house_requests`, `visit_shares`, `pick_shares`, `house_links`, `quote_shares`, `timeline_shares`, `prepare_shares`, `calendar_feeds` (redacts `token_hash`), `property_inbound_addresses` (redacts `token`)
16. **Household:** `access_grants`, `record_comments`, `record_comment_mentions`, `record_comment_links`, `household_invites` (redacts `token`), `access_asks`, `memberships`, `invite_links` (redacts `code`)
17. **Account & Ledger:** `user_preferences`, `user_settings`, `data_consent`, `consent_ledger`, `mcp_read_log`, `tags`, `entity_tags`, `relationships`, `pending_imports`, `manual_pages`, `ai_cost_log`, `change_log`

### 6.1 Core table columns

Each row in `tables/<name>.json` is a database row, keyed by its column names. [`schemas/core-tables-v1.schema.json`](./schemas/core-tables-v1.schema.json) lists these, with their types. Every listed column is present in every row (`null` when empty). Rows carry further columns that the schema does not list.

| Table | Listed columns |
|---|---|
| `properties` | `id`, `label`, `address_line1`, `city`, `state`, `zip`, `year_built`, `square_footage`, `time_zone` |
| `floors` | `id`, `property_id`, `level`, `label` |
| `rooms` | `id`, `property_id`, `floor_id`, `name`, `kind` |
| `circuits` | `id`, `property_id`, `panel_asset_id`, `position`, `label`, `amps` |
| `assets` | `id`, `property_id`, `room_id`, `circuit_id`, `name`, `category`, `brand`, `model`, `serial_number`, `install_date`, `warranty_expiry`, `replacement_value_cents`, `specifications` |
| `facts` | `id`, `entity_type`, `entity_id`, `field`, `value`, `source_kind`, `source_ref`, `superseded_by_fact_id` |
| `service_events` | `id`, `property_id`, `entity_type`, `entity_id`, `title`, `event_date`, `cost_amount`, `cost_currency` |
| `people` | `id`, `display_name`, `role`, `trade`, `phone`, `email` |
| `relationships` | `id`, `source_entity_type`, `source_id`, `relationship_type`, `target_entity_type`, `target_id` |

---

## 7. Offline HTML Reader (`index.html`) Security & Purity Rules

Every conformant `index.html` inside an archive MUST satisfy:
1. **Zero JavaScript:** No `<script>` elements and no inline `on*=` event handlers.
2. **Zero network fetches:** No `http://`, `https://`, `//`, or external `@import` resource references in `src`, `href`, or CSS `url(...)`. All styles are inline `<style>`.
3. **Safe relative paths only:** Every file link resolves cleanly inside `files/...` with per-segment URI encoding; no `javascript:` or `data:` navigation schemes.
4. **HTML-escaped user text:** Every owner-entered string is escaped (`& < > " '`).
5. **Honest unread banner:** If any core table appears in `manifest.errors`, `index.html` displays a plain warning naming the missing sections.

---

## 8. Optional Companion Extension Slots (Forward-Compatible)

Archives MAY additionally include standard interoperability artifacts in optional slots without breaking v1 validators:
- `calendar.ics`: RFC 5545 iCalendar feed of upcoming maintenance rhythms and warranty expirations.
- `cobie.xlsx`: COBie-aligned facility handover workbook (`apps/dashboard/lib/export/cobie.ts`).
- `spatial/`: Open spatial files (`*.glb`, `*.gltf`, `*.usdz`, `*.ifc`, `*.dxf`, RoomPlan JSON) referenced by `manifest.files` or an optional `manifest.spatial` array.
- `hpxml/`: Optional ANSI/BPI-2100 HPXML v5.0 home-performance export mapping.

---

## 9. Versioning & Compatibility Policy

- Within `archive_version: 1`, changes are strictly **additive** (new optional tables in `tables/`, new optional fields in `manifest.json`, new optional columns in table JSON).
- Existing fields in `manifest.json` and the 16 columns of `things.csv` MUST NOT change meaning or be removed without incrementing `archive_version` to `2`.
- An earlier copy of the core table schema listed names that exports never wrote (for example `display_name` appeared as `name`, and `zip` as `postal_code`). Correcting the schema changed nothing inside an archive, so `archive_version` stays `1`.
- Conformant importers (including Homaic's own self-hosted and cloud re-import flows) MUST ignore unknown additive fields and preserve original file checksums.
