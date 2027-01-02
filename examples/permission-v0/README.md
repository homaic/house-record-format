# `homaic-permission` v0 Conformance Fixture (Made-Up Data Only)

Everything in this folder is **made-up test data**. No real home, person, company, credential, token, or code appears here.

## Files

- [`home.json`](./home.json) — A made-up home (`home:12-example-lane`) with 6 rooms (`rec:Room`) and 9 assets (`schema:IndividualProduct`) linked via `located_in` (`brick:hasLocation`).
- [`permissions.json`](./permissions.json) — Three draft v0 ODRL 2.2 permissions (`perm-claude`, `perm-gemini`, `perm-plumber`), each carrying all eight parts including `home:statusAt` and `home:logAt`.
- [`stops.json`](./stops.json) — Simulated live status/revocation record (`ai:gemini` stopped on `2027-01-20T09:00:00-07:00`).
- [`test-acts.json`](./test-acts.json) — 30 test acts (10 for Claude, 10 for Gemini, 10 for Pat) with plain-English descriptions, structured requests, gate-held owner approvals (`yes`), and expected verdicts (`want`, `why`).

## Checking Your Own Reader

Implement the 11 ordered checks in [`PERMISSION-V0.md`](../../PERMISSION-V0.md) against [`schemas/actions-v0.json`](../../schemas/actions-v0.json), evaluate `test-acts.json` in ascending `at` timestamp order, and verify your reader produces the exact `(want, why)` pair on all 30 acts.

To run the reference test suite included in this repository:

```bash
node --test tests/permission-v0.test.mjs
```
