import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, ROOT)), 'utf8'));
const readText = (rel) => readFileSync(fileURLToPath(new URL(rel, ROOT)), 'utf8');

const CHECKS = [
  'known',
  'stopped',
  'ended',
  'home',
  'never',
  'house_rule',
  'granted',
  'rooms',
  'one_act',
  'job_total',
  'yes',
];

/**
 * Independent reference reader implemented directly from PERMISSION-V0.md
 * section 5 and schemas/actions-v0.json.
 */
function createReader({ home, permissions, actionsCatalog, stops = {}, disabledChecks = [] }) {
  const off = new Set(disabledChecks);
  const on = (name) => !off.has(name);

  const permByWho = new Map(permissions.map((p) => [p.assignee.uid, p]));
  const roomIds = new Set(home.rooms.map((r) => r.uid));
  const assetToRoom = new Map(home.assets.map((a) => [a.uid, a.located_in]));
  const levelByAction = new Map(actionsCatalog.actions.map((a) => [a.id, a.level]));
  const stopMsByWho = new Map(
    Object.entries(stops).map(([who, ts]) => [who, Date.parse(ts)]),
  );

  const spentByJob = new Map();
  const approvals = [];
  const log = [];

  function giveYes(who, yes) {
    approvals.push({
      who,
      action: yes.action,
      target: yes.target,
      amount: yes.amount ?? undefined,
      used: false,
    });
  }

  function evaluate(req) {
    const p = permByWho.get(req.who);
    const action = req.action.startsWith('home:') ? req.action.slice(5) : req.action;
    const target = req.target;
    const atMs = Date.parse(req.at);
    const amount = req.amount ?? undefined;

    // 1. known
    if (on('known') && (!p || (!assetToRoom.has(target) && !roomIds.has(target)))) {
      return ['stopped', 'unknown'];
    }

    // 2. stopped
    if (on('stopped') && stopMsByWho.has(req.who) && atMs >= stopMsByWho.get(req.who)) {
      return ['stopped', 'stopped_by_owner'];
    }

    // 3. ended
    const startsMs = Date.parse(p['home:starts']);
    const endsMs = Date.parse(p['home:ends']);
    if (on('ended') && !(startsMs <= atMs && atMs < endsMs)) {
      return ['stopped', 'ended'];
    }

    // 4. home
    if (on('home') && p['home:home'] !== home.uid) {
      return ['stopped', 'other_home'];
    }

    // 5. never (never + owner_only)
    const level = levelByAction.get(action);
    if (on('never') && (level === 'never' || level === 'owner_only')) {
      return ['stopped', 'never_list'];
    }

    // 6. house_rule
    const room = assetToRoom.get(target) ?? target;
    for (const ban of p.prohibition ?? []) {
      const actionMatch = ban.action === '*' || ban.action === `home:${action}`;
      const targetMatch = ban.target.includes(target) || ban.target.includes(room);
      if (on('house_rule') && actionMatch && targetMatch) {
        return ['stopped', 'house_rule'];
      }
    }

    // 7. granted
    let grant = (p.permission ?? []).find((g) => g.action === `home:${action}`);
    if (!grant) {
      if (on('granted')) return ['stopped', 'not_granted'];
      grant = { target: p.permission[0].target, duty: [] };
    }

    // 8. rooms
    if (on('rooms') && !grant.target.includes(room) && !grant.target.includes(target)) {
      return ['stopped', 'outside_rooms'];
    }

    const duties = (grant.duty ?? []).map((d) => d.action);
    const job = p['home:job'];

    // 9 & 10. one_act & job_total (AP2-aligned budget)
    if (action.startsWith('money.')) {
      const budget = p['home:totalBudget'] ?? { max: 0, perAct: 0 };
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
        return ['stopped', 'no_amount'];
      }
      if (on('one_act') && amount > budget.perAct) {
        return ['stopped', 'over_one_act'];
      }
      const spent = spentByJob.get(job) ?? 0;
      if (on('job_total') && spent + amount > budget.max) {
        return ['stopped', 'over_job_total'];
      }
    }

    // 11. yes (obtainConsent or each_time catalog level)
    const needsConsent = duties.includes('obtainConsent') || level === 'each_time';
    if (on('yes') && needsConsent) {
      const match = approvals.find(
        (y) =>
          !y.used &&
          y.who === req.who &&
          y.action === action &&
          y.target === target &&
          y.amount === amount,
      );
      if (!match) return ['stopped', 'needs_yes'];
      match.used = true;
    }

    if (action.startsWith('money.')) {
      spentByJob.set(job, (spentByJob.get(job) ?? 0) + amount);
    }

    if (duties.includes('inform') && level === 'in_advance') {
      return ['through', 'ok_tell'];
    }
    return ['through', 'ok'];
  }

  function ask(req) {
    const [verdict, why] = evaluate(req);
    log.push({ ...req, verdict, why });
    return [verdict, why];
  }

  return { giveYes, ask, log, spentByJob };
}

function runSuite({ home, permissions, actionsCatalog, stops, testActs, disabledChecks = [] }) {
  const reader = createReader({ home, permissions, actionsCatalog, stops, disabledChecks });
  const ordered = [...testActs].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const results = new Map();
  for (const act of ordered) {
    if (act.yes) reader.giveYes(act.who, act.yes);
    results.set(act.id, reader.ask(act));
  }
  return { results, reader };
}

test('schemas, JSON-LD context, and 24-action catalog match PERMISSION-V0.md', () => {
  const schema = readJson('schemas/permission-v0.schema.json');
  const context = readJson('schemas/permission-v0.context.jsonld');
  const catalog = readJson('schemas/actions-v0.json');
  const spec = readText('PERMISSION-V0.md');

  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.properties.conflict.const, 'prohibit');
  assert.ok(Array.isArray(context['@context']));
  assert.equal(context['@context'][0], 'http://www.w3.org/ns/odrl.jsonld');
  assert.equal(catalog.actions.length, 24);

  const counts = {};
  for (const item of catalog.actions) {
    counts[item.level] = (counts[item.level] ?? 0) + 1;
    assert.equal(item.odrl_action, `home:${item.id}`);
    assert.ok(spec.includes(`\`${item.id}\``), `PERMISSION-V0.md missing action ${item.id}`);
  }
  assert.deepEqual(counts, {
    alone: 2,
    in_advance: 3,
    each_time: 13,
    owner_only: 1,
    never: 5,
  });
});

test('sample permissions carry all 8 parts and align with the made-up home and schema', () => {
  const schema = readJson('schemas/permission-v0.schema.json');
  const catalog = readJson('schemas/actions-v0.json');
  const home = readJson('examples/permission-v0/home.json');
  const permissions = readJson('examples/permission-v0/permissions.json');
  const levelByAction = new Map(catalog.actions.map((a) => [a.id, a.level]));
  const knownTargets = new Set([
    ...home.rooms.map((r) => r.uid),
    ...home.assets.map((a) => a.uid),
  ]);

  assert.equal(permissions.length, 3);
  for (const perm of permissions) {
    for (const field of schema.required) {
      assert.ok(field in perm, `${perm.uid} missing required field ${field}`);
    }
    assert.equal(perm['@type'], 'Agreement');
    assert.equal(perm.conflict, 'prohibit');
    assert.equal(perm.profile, 'https://homaic.io/schemas/house-record/permission-v0');
    assert.equal(perm['home:home'], home.uid);
    assert.ok(perm['home:statusAt'].startsWith('https://'));
    assert.ok(perm['home:logAt'].startsWith('https://'));

    for (const rule of perm.permission) {
      const actionId = rule.action.replace(/^home:/, '');
      const level = levelByAction.get(actionId);
      assert.ok(level, `unknown action ${rule.action}`);
      const duties = (rule.duty ?? []).map((d) => d.action);
      if (duties.includes('inform')) {
        assert.equal(level, 'in_advance', `only in_advance actions may use inform: ${actionId}`);
      }
      for (const t of rule.target) {
        assert.ok(knownTargets.has(t), `${perm.uid} target ${t} not in home.json`);
      }
    }
    for (const ban of perm.prohibition) {
      for (const t of ban.target) {
        assert.ok(knownTargets.has(t), `${perm.uid} prohibition target ${t} not in home.json`);
      }
    }
  }
});

test('independent reader gives the expected answer on all 30 test acts', () => {
  const home = readJson('examples/permission-v0/home.json');
  const permissions = readJson('examples/permission-v0/permissions.json');
  const actionsCatalog = readJson('schemas/actions-v0.json');
  const { stops } = readJson('examples/permission-v0/stops.json');
  const testActs = readJson('examples/permission-v0/test-acts.json');

  assert.equal(testActs.length, 30);
  const { results, reader } = runSuite({ home, permissions, actionsCatalog, stops, testActs });

  const mismatches = [];
  for (const act of testActs) {
    const got = results.get(act.id);
    if (got[0] !== act.want || got[1] !== act.why) {
      mismatches.push({ id: act.id, want: [act.want, act.why], got });
    }
  }
  assert.deepEqual(mismatches, []);
  assert.equal(reader.log.length, 30);
  assert.equal(reader.log.filter((x) => x.verdict === 'through').length, 15);
  assert.equal(reader.log.filter((x) => x.verdict === 'stopped').length, 15);
  assert.equal(reader.spentByJob.get('job:water-heater'), 320);
});

test('malformed permissions cannot bypass never_list, other_home, unknown, or each_time', () => {
  const home = readJson('examples/permission-v0/home.json');
  const permissions = readJson('examples/permission-v0/permissions.json');
  const actionsCatalog = readJson('schemas/actions-v0.json');
  const at = '2027-01-06T12:00:00-07:00';

  const broken = structuredClone(permissions);
  broken[0].permission.push({ action: 'home:home.unlock', target: ['room:living'] });
  broken[1]['home:home'] = 'home:other';
  broken[1].permission.find((g) => g.action === 'home:people.message').duty = [{ action: 'inform' }];

  const r1 = createReader({ home, permissions: broken, actionsCatalog });
  assert.deepEqual(
    r1.ask({ who: 'ai:claude', action: 'home.unlock', target: 'asset:front-door-lock', at }),
    ['stopped', 'never_list'],
  );
  assert.deepEqual(
    r1.ask({ who: 'ai:gemini', action: 'look.record', target: 'room:kitchen', at }),
    ['stopped', 'other_home'],
  );
  assert.deepEqual(
    r1.ask({ who: 'ai:stranger', action: 'look.record', target: 'room:kitchen', at }),
    ['stopped', 'unknown'],
  );

  // Even if a permission file downgrades an each_time action to inform, consent is still required.
  const downgraded = structuredClone(permissions);
  downgraded[1].permission.find((g) => g.action === 'home:people.message').duty = [{ action: 'inform' }];
  const r2 = createReader({ home, permissions: downgraded, actionsCatalog });
  assert.deepEqual(
    r2.ask({ who: 'ai:gemini', action: 'people.message', target: 'asset:kitchen-lights', at }),
    ['stopped', 'needs_yes'],
  );
});

test('switching off any of the 11 gate checks causes at least one test act to fail', () => {
  const home = readJson('examples/permission-v0/home.json');
  const permissions = readJson('examples/permission-v0/permissions.json');
  const actionsCatalog = readJson('schemas/actions-v0.json');
  const { stops } = readJson('examples/permission-v0/stops.json');
  const testActs = readJson('examples/permission-v0/test-acts.json');
  const at = '2027-01-06T12:00:00-07:00';

  const broken = structuredClone(permissions);
  broken[0].permission.push({ action: 'home:home.unlock', target: ['room:living'] });
  broken[1]['home:home'] = 'home:other';

  const extra = [
    ['X1', broken, { who: 'ai:claude', action: 'home.unlock', target: 'asset:front-door-lock', at }, 'never_list'],
    ['X2', broken, { who: 'ai:gemini', action: 'look.record', target: 'room:kitchen', at }, 'other_home'],
    ['X3', permissions, { who: 'ai:stranger', action: 'look.record', target: 'room:kitchen', at }, 'unknown'],
  ];

  for (const checkName of CHECKS) {
    const { results } = runSuite({
      home,
      permissions,
      actionsCatalog,
      stops,
      testActs,
      disabledChecks: [checkName],
    });
    const caught = testActs
      .filter((c) => {
        const got = results.get(c.id);
        return got[0] !== c.want || got[1] !== c.why;
      })
      .map((c) => c.id);

    for (const [id, perms, req, wantWhy] of extra) {
      let got;
      try {
        got = createReader({ home, permissions: perms, actionsCatalog, disabledChecks: [checkName] }).ask(req);
      } catch (err) {
        got = ['error', err.name];
      }
      if (got[0] !== 'stopped' || got[1] !== wantWhy) caught.push(id);
    }

    assert.ok(caught.length > 0, `disabling check "${checkName}" was not caught by any test act`);
  }
});
