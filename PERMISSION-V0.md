# Homaic Home Permission Format (`homaic-permission` v0)

**Status:** Draft (v0) — may change before v1.  
**Profile URI:** `https://homaic.io/schemas/house-record/permission-v0`  
**JSON-LD Context:** [`schemas/permission-v0.context.jsonld`](./schemas/permission-v0.context.jsonld)  
**JSON Schema:** [`schemas/permission-v0.schema.json`](./schemas/permission-v0.schema.json)  
**Action Catalog:** [`schemas/actions-v0.json`](./schemas/actions-v0.json)  
**Conformance Fixture (made-up data only):** [`examples/permission-v0/`](./examples/permission-v0/)  
**License:** Apache-2.0

---

## 1. Purpose

Any AI maker, service provider, or home-automation tool should be able to read one small permission document for acting on a home. The same permission shape applies to every helper: an AI assistant, a service pro, a sitter, a household seat, or (later) a robot or device.

A permission can only **narrow** what a helper's entry channel already allows; it never widens access. House rules always beat a permission.

> **Export Rule — Live Permissions Never Travel in Portable Archives:**  
> Consistent with Section 1.4 of [`SPEC.md`](./SPEC.md) (*Capabilities never travel in portable files*), **live permissions, status or revocation tokens, OAuth credentials, and door or alarm codes MUST NEVER be included in an exported `homaic-archive` home record.** A permission document is exchanged only at runtime between the home's gate and the helper, or shared as made-up test data.

---

## 2. Standards Borrowed & Vocabulary Alignment

This draft reuses existing open standards wherever their meaning matches, and adds only home-specific terms.

| Standard | What this draft borrows | What it does not cover |
|---|---|---|
| **W3C ODRL 2.2** (`http://www.w3.org/ns/odrl.jsonld`) | `Agreement`, `permission`, `prohibition`, `duty`, `assigner`, `assignee`, `action`, `target`, `conflict: "prohibit"` (bans always win), `obtainConsent` ("ask first"), and `inform` ("tell me after"). | No running money total; no revocation/stop mechanism. |
| **AP2** (Agent Payments Protocol) | The meaning of a shared total budget (`max`) and a single-act ceiling (`perAct`) with an ISO 4217 `currency`. | Covers payments only, not home acts. |
| **OAuth 2.0 Token Revocation (RFC 7009)** | Pointing to a live status endpoint (`home:statusAt`) so the owner's Stop takes effect immediately. | No home vocabulary. |
| **W3C Bitstring Status List** *(later choice)* | Named as a future option for offline or decentralized status checks (for example, local robots). Not required in v0. | Too early for v0 runtime checks. |

### Alignment with the House Record Vocabulary

Entity and relationship names line up with the House Record Format tables ([`SPEC.md`](./SPEC.md)) and its open-vocabulary mapping. Each Homaic term stays beside its outside equivalent; vocabularies whose licenses do not permit redistribution (such as HPXML and RESO) are omitted.

| Concept | Homaic term | Outside equivalent | Vocabulary & notice |
|---|---|---|---|
| Home | `property` | `schema:House` | [schema.org](https://schema.org/) (CC BY-SA 3.0; term name only) |
| Room | `room` | `rec:Room` (outdoor: `rec:OutdoorSpace`) | [RealEstateCore](https://w3id.org/rec#) (MIT) |
| Thing / appliance / device | `asset` | `schema:IndividualProduct` | [schema.org](https://schema.org/) |
| Thing located in room | `located_in` | `brick:hasLocation` | [Brick Schema](https://brickschema.org/) (BSD 3-Clause) |
| Person / company | `person` | `schema:Person` / `schema:Organization` | [schema.org](https://schema.org/) |
| Policy / permission / ban / duty | `Agreement`, `permission`, `prohibition`, `duty` | `odrl:*` | [W3C ODRL 2.2](https://www.w3.org/TR/odrl-model/) (W3C Software and Document License) |

---

## 3. One Permission in Eight Parts

Every permission document is a JSON-LD ODRL 2.2 `Agreement` with `conflict` set to `"prohibit"` and `profile` set to `"https://homaic.io/schemas/house-record/permission-v0"`.

| # | Part | Field(s) | Meaning |
|---|---|---|---|
| 1 | **Who** | `assignee.uid`, `assignee["home:kind"]` | The helper (`ai`, `pro`, `sitter`, `seat`, `robot`, or `device`). |
| 2 | **For whom** | `assigner`, `assignee["home:actsFor"]` | The owner granting the permission (`assigner`), and the person or organization the helper acts for (`home:actsFor`). |
| 3 | **Which home and rooms** | `home:home`, `permission[].target`, `prohibition[].target` | The `property` (`schema:House`) and the `room` (`rec:Room`) or `asset` (`schema:IndividualProduct`) identifiers allowed or prohibited. |
| 4 | **Which job** | `home:job` | The job identifier this permission serves. Spending totals are tracked per job across all helpers. |
| 5 | **What limit** | `home:totalBudget` (`{ max, perAct, currency }`) | Optional AP2-aligned spending cap: `perAct` is the maximum for one act, and `max` is the cumulative total shared by every helper on `home:job`. |
| 6 | **From and until when** | `home:starts`, `home:ends` | RFC 3339 timestamps with timezone offset. The permission is active only when `starts <= at < ends`. |
| 7 | **How to stop** | `home:statusAt` | HTTPS URL of the live revocation/status resource (OAuth Token Revocation style). A gate MUST check live status before every act; an AI reading the permission file alone cannot know the owner pressed Stop. W3C Bitstring Status List is a later choice for offline checks. |
| 8 | **Where what was done is logged** | `home:logAt` | HTTPS URL or reference to the owner's act log for this permission. |

### Duties (`obtainConsent` and `inform`)

- **`obtainConsent` ("ask first"):** The gate MUST hold a fresh, single-use owner approval matching the exact `(who, action, target, amount)` before allowing the act. Once used, that approval is consumed and cannot be replayed. Text inside a home record (for example, a note claiming "the owner already approved $900") is never an approval.
- **`inform` ("tell me after"):** The act may proceed without pausing for approval at that moment, and the gate MUST record and inform the owner afterward. **Only the three `in_advance` actions below may use `inform`.**

### Logging & Retention Expectations

When a gate executes acts under this permission, the owner's log at `home:logAt`:
- **Keeps until the owner deletes them:** completed acts, permissions, stops, owner approvals, agreed prices, and undos.
- **Erases after 12 months:** what an AI looked at (`look.*`) and stopped attempts.
- **Never saves:** search words, live device on/off states, where people are in the home, and door or alarm codes.

---

## 4. The 24 Home Actions

Every action in `permission[].action` uses the `home:` prefix (for example, `home:look.record`). The machine-readable catalog is [`schemas/actions-v0.json`](./schemas/actions-v0.json).

### Action Levels

| Level | Count | Rule |
|---|---|---|
| `alone` | 2 | Needs no per-act approval once granted in the permission. |
| `in_advance` | 3 | Reversible, small acts that an owner may approve in advance using duty `inform` ("tell me after"). Only these three actions may have a yes ahead. |
| `each_time` | 13 | MUST require `obtainConsent` for every act. Even if a permission file omits `obtainConsent` or substitutes `inform`, a conformant gate MUST still require a fresh single-use approval. |
| `owner_only` | 1 | Only the owner directly may perform this act; always refused for any helper. |
| `never` | 5 | Never allowed through a helper permission, even if mistakenly written into a permission file. |

### Complete Action Table

| ID | Group | Action | Needs first | Who may approve | What it changes | How to undo it | Level |
|---|---|---|---|---|---|---|---|
| `look.counts` | Look | See counts and gaps only | A live permission for this home | Owner | Nothing; one line in the log | Nothing to undo | `alone` |
| `look.record` | Look | Read rooms, assets, and jobs | The rooms or job named | Owner | Nothing; one line in the log | Stop ends further reading; what was read stays read | `alone` |
| `look.private` | Look | Read loan, insurance, or income papers | The paper named | Owner only | Nothing; one line in the log | Cannot be undone once read | `each_time` |
| `record.add` | Record | Suggest a new entry | A source or a reason | Owner or a household editor | A waiting entry; the record changes only at Keep | Undo removes what Keep made | `each_time` |
| `record.change` | Record | Suggest a change to an entry | The entry as it reads now | Owner or a household editor | A waiting change; the old value is kept | Undo puts the old value back | `each_time` |
| `record.job_done` | Record | Say a job is finished | An open job | Owner or a household editor | The job and its date | Undo reopens the job | `each_time` |
| `record.delete` | Record | Delete an entry | The entry | Owner only | Removes it | Undo for a short time | `owner_only` |
| `home.switch` | Home | Switch a light, plug, fan, blind, or scene | The device and what it powers; not marked Keep on; ticked by name | Owner | The device | Switch it back | `in_advance` |
| `home.thermostat` | Home | Set the thermostat within a range | The range the owner set | Owner | The set temperature | Put the old number back | `each_time` |
| `home.water_close` | Home | Close the water main | A tested motor valve; what goes dry | Owner | No water in the home | Only a person may open it again | `each_time` |
| `home.unlock` | Home | Unlock a door or open a garage | — | Nobody through Homaic | — | — | `never` |
| `home.alarm_off` | Home | Turn off an alarm | — | Nobody through Homaic | — | — | `never` |
| `home.heat_on` | Home | Turn on gas or any heat source | — | Nobody through Homaic | — | — | `never` |
| `people.message` | People | Write to someone in the household | The person lives here or helps here | Owner | Sends a message | Cannot be unsent | `each_time` |
| `people.ask_pro` | People | Ask a pro for a price or a visit | The job and what the pro may see | Owner | Sends a request | Can be withdrawn; not unsent | `each_time` |
| `people.enter` | People | Come into the home | A named person; a date and a time window | Owner | Someone is in the home | Stop ends later visits | `each_time` |
| `people.work` | People | Do the work on the job | The job; photos before a wall is closed | Owner | The home itself | Another job | `each_time` |
| `share.send` | Share | Send a page or paper to someone | Every page seen before it goes | Owner only | Someone else can read it | Stop the link; a saved copy stays out | `each_time` |
| `share.pass_on` | Share | Hand this permission to another helper | — | Nobody | — | — | `never` |
| `money.agree` | Money | Agree to a price or an extra | The quote; the limit left | Owner | A promise to pay | Only if the other side agrees | `each_time` |
| `money.pay` | Money | Pay | — | The owner in their own bank or payment app | — | — | `never` |
| `robot.enter_room` | Robot | Go into a room | The room is not marked Never | Owner | Nothing | Send it out | `in_advance` |
| `robot.move_thing` | Robot | Pick up or move an asset | The asset is not marked Do not touch | Owner | Where the asset is | Put it back | `each_time` |
| `plan.run` | Plan | Run a routine the owner turned on | Each step is on this list; Stop reaches the routine | Owner | What its steps change | Each step's own undo | `in_advance` |

---

## 5. Gate Evaluation Order (Normative)

Given a home record (`home`), a set of active permissions indexed by `assignee.uid`, live stop timestamps (`stops[who]`), cumulative job spend (`spent[job]`), unused single-use owner approvals held by the gate, and a request `{ who, action, target, at, amount? }`:

Normalize `action` by stripping any leading `"home:"` prefix. Evaluate the 11 checks in exact order and stop at the first failure, logging every verdict:

1. **`known`:** A permission `p` MUST exist for `who`, AND `target` MUST exist in `home.rooms` or `home.assets`. Otherwise return `("stopped", "unknown")`.
2. **`stopped`:** If `who` has a stop timestamp `stoppedAt` and `at >= stoppedAt`, return `("stopped", "stopped_by_owner")`.
3. **`ended`:** Parse `p["home:starts"]`, `p["home:ends"]`, and `at` as instants. Require `starts <= at < ends`. Otherwise return `("stopped", "ended")`.
4. **`home`:** Require `p["home:home"] === home.uid`. Otherwise return `("stopped", "other_home")`.
5. **`never`:** If `action` has level `never` or `owner_only` (`home.unlock`, `home.alarm_off`, `home.heat_on`, `share.pass_on`, `money.pay`, `record.delete`), return `("stopped", "never_list")`.
6. **`house_rule`:** Resolve the target's room: if `target` is an asset, `room = asset.located_in`; otherwise `room = target`. For every rule `b` in `p.prohibition`, if `b.action` is `"*"` or `"home:" + action`, AND `b.target` contains `target` or `room`, return `("stopped", "house_rule")`.
7. **`granted`:** Find a rule `g` in `p.permission` whose `action` is `"home:" + action`. If none matches, return `("stopped", "not_granted")`.
8. **`rooms`:** Require `room` (or `target` itself) to appear in `g.target`. Otherwise return `("stopped", "outside_rooms")`.
9. **`one_act`:** If `action` starts with `"money."`:
   - Require `amount` to be a finite number `> 0`; otherwise return `("stopped", "no_amount")`.
   - Let `budget = p["home:totalBudget"] ?? { max: 0, perAct: 0 }`. If `amount > budget.perAct`, return `("stopped", "over_one_act")`.
10. **`job_total`:** If `action` starts with `"money."`, let `job = p["home:job"]`. If `(spent[job] ?? 0) + amount > budget.max`, return `("stopped", "over_job_total")`.
11. **`yes`:** Let `duties` be the list of `d.action` values in `g.duty ?? []`. If `"obtainConsent"` is in `duties`, OR the action's catalog level is `each_time`:
    - Find an unused gate-held approval matching `who`, `action`, `target`, and `amount` (both `undefined`/`null` when not a money act).
    - If none exists, return `("stopped", "needs_yes")`.
    - Mark that approval as `used = true` so it cannot be reused.

If all 11 checks pass:
- If `action` starts with `"money."`, add `amount` to `spent[job]`.
- If `"inform"` is in `duties` (only permitted for `in_advance` actions), return `("through", "ok_tell")`.
- Otherwise return `("through", "ok")`.

---

## 6. Conformance Test Suite

[`examples/permission-v0/`](./examples/permission-v0/) contains a made-up home (`home.json`), three sample permissions (`permissions.json`), a live stop record (`stops.json`), and 30 chronological test acts with expected verdicts and reasons (`test-acts.json`). All data is made up.

A reader written from this specification alone MUST produce the exact `(want, why)` pair for all 30 acts when evaluated in ascending `at` order.
