// @vitest-environment node
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { open, seal } from './audit.js';
import { SandboxStore } from './store.js';

let current = new Date('2026-12-27T15:00:00Z');
const clock = () => current;

function agent() {
  const store = new SandboxStore(clock);
  const app = createApp({ store, clock, secureCookies: false });
  const a = request.agent(app);
  const as = (userId: string) => a.post('/api/session').send({ userId }).expect(200);
  return { a, as };
}

const dayBounds = () => {
  const from = new Date(current);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return `from=${from.toISOString()}&to=${to.toISOString()}`;
};

const visit = (over: Record<string, unknown> = {}) => ({
  clientId: `dev-${Math.random().toString(36).slice(2, 12)}`,
  familyId: 'f-morin',
  program: 'prevention',
  kind: 'home-visit',
  at: new Date(current.getTime() - 3600_000).toISOString(),
  note: 'Dropped off the school forms.',
  ...over,
});

beforeEach(() => {
  current = new Date('2026-12-27T15:00:00Z');
});

describe('audit sealing', () => {
  it('round-trips and does not store the plain value', () => {
    const sealed = seal({ sin: '046 454 286' });
    expect(sealed).not.toContain('046');
    expect(open(sealed)).toEqual({ sin: '046 454 286' });
  });
});

describe('who sees what', () => {
  it('shows a Prevention worker only Prevention families and entries', async () => {
    const { a, as } = agent();
    await as('u-dana');
    const list = await a.get('/api/families').expect(200);
    expect(list.body.map((f: { id: string }) => f.id).sort()).toEqual(['f-morin', 'f-thomas']);

    const morin = await a.get('/api/families/f-morin').expect(200);
    expect(morin.body.programs).toEqual(['prevention']);
    expect(morin.body.timeline.every((t: { program: string }) => t.program === 'prevention')).toBe(true);
    expect(morin.body.hiddenEntries).toBe(1); // the court date belongs to the Representative program
  });

  it('reports families outside your programs as missing', async () => {
    const { a, as } = agent();
    await as('u-dana');
    await a.get('/api/families/f-hansen').expect(404);
  });

  it('never sends SIN or health card numbers in the family record', async () => {
    const { a, as } = agent();
    await as('u-lee');
    const res = await a.get('/api/families/f-morin').expect(200);
    expect(JSON.stringify(res.body)).not.toContain('046 454 286');
    expect(res.body.members[0].has).toEqual({ sin: true, healthCard: true });
  });

  it('reveals a number only with the permission, and records the look', async () => {
    const { a, as } = agent();
    await as('u-dana');
    await a.post('/api/families/f-morin/reveal').send({ personId: 'p-jessica', field: 'sin' }).expect(403);

    await as('u-lee');
    const res = await a.post('/api/families/f-morin/reveal').send({ personId: 'p-jessica', field: 'sin' }).expect(200);
    expect(res.body.value).toBe('046 454 286');
    const audit = await a.get('/api/audit').expect(200);
    expect(audit.body[0]).toMatchObject({ action: 'Viewed SIN', target: 'Jessica Morin (Morin family)', actorName: 'Lee M.' });
  });

  it('lets the director turn a permission on for a role, with before and after recorded', async () => {
    const { a, as } = agent();
    await as('u-lee');
    await a.patch('/api/roles/prevention-worker').send({ permission: 'person.sensitive.view', granted: true }).expect(200);
    const audit = await a.get('/api/audit').expect(200);
    expect(audit.body[0].action).toBe('Turned on a permission');
    expect(audit.body[0].after).toContain('person.sensitive.view');
    expect(audit.body[0].before).not.toContain('person.sensitive.view');

    await as('u-dana');
    await a.post('/api/families/f-morin/reveal').send({ personId: 'p-jessica', field: 'sin' }).expect(200);
  });

  it('will not let the last role manager lock everyone out', async () => {
    const { a, as } = agent();
    await as('u-lee');
    const res = await a.patch('/api/roles/director').send({ permission: 'roles.manage', granted: false }).expect(409);
    expect(res.body.error).toMatch(/manage roles/);
  });

  it('keeps roles and audit away from workers', async () => {
    const { a, as } = agent();
    await as('u-dana');
    await a.get('/api/roles').expect(403);
    await a.get('/api/audit').expect(403);
    await a.patch('/api/roles/prevention-worker').send({ permission: 'audit.view', granted: true }).expect(403);
  });
});

describe('recording activities', () => {
  it('records a visit once, even when the phone retries the upload', async () => {
    const { a, as } = agent();
    await as('u-dana');
    const body = visit();
    const first = await a.post('/api/activities').send(body).expect(201);
    const retry = await a.post('/api/activities').send(body).expect(200);
    expect(retry.body.duplicate).toBe(true);
    expect(retry.body.activity.id).toBe(first.body.activity.id);
    const fam = await a.get('/api/families/f-morin');
    expect(fam.body.timeline.filter((t: { clientId?: string }) => t.clientId === body.clientId)).toHaveLength(1);
  });

  it('completes the planned visit from My Day instead of adding a second one', async () => {
    const { a, as } = agent();
    current = new Date();
    await as('u-dana');
    const day = await a.get(`/api/my-day?${dayBounds()}`).expect(200);
    const planned = day.body.today.find((t: { familyId: string }) => t.familyId === 'f-morin');
    await a.post('/api/activities').send(visit({ scheduledId: planned.id, at: new Date(current.getTime() - 60_000).toISOString() })).expect(201);
    const after = await a.get(`/api/my-day?${dayBounds()}`).expect(200);
    expect(after.body.today.find((t: { id: string }) => t.id === planned.id)).toBeUndefined();
  });

  it('rejects invalid input with field messages', async () => {
    const { a, as } = agent();
    await as('u-dana');
    const res = await a.post('/api/activities').send(visit({ kind: 'direct-support', amount: 0, note: '' })).expect(422);
    expect(Object.keys(res.body.fields).sort()).toEqual(['amount', 'category', 'funding']);
  });

  it('blocks recording for a program you are not in', async () => {
    const { a, as } = agent();
    await as('u-sam');
    await a.post('/api/activities').send(visit()).expect(404);
    await as('u-dana');
    await a.post('/api/activities').send(visit({ program: 'fnr', kind: 'court-date' })).expect(403);
  });

  it('sends direct support at the limit for approval, and needs a second person', async () => {
    const { a, as } = agent();
    await as('u-lee');
    const res = await a
      .post('/api/activities')
      .send(visit({ kind: 'direct-support', amount: 250, category: 'utilities', funding: 'Band support', note: 'Power bill.' }))
      .expect(201);
    expect(res.body.activity.status).toBe('needs-approval');
    const own = await a.post(`/api/activities/${res.body.activity.id}/decision`).send({ decision: 'approve' }).expect(403);
    expect(own.body.error).toMatch(/Someone else/);

    // Dana's $310 request from the seed can be approved by Lee.
    const approved = await a.post('/api/activities/a7/decision').send({ decision: 'approve' }).expect(200);
    expect(approved.body).toMatchObject({ status: 'approved', approvedBy: 'u-lee' });
    await a.post('/api/activities/a7/decision').send({ decision: 'decline' }).expect(409);
  });
});

describe('Post Majority Support allowances', () => {
  it('pays within budget and blocks going over', async () => {
    const { a, as } = agent();
    await as('u-sam');
    const ok = await a.post('/api/young-adults/ya-kayla/payments').send({ area: 'transportation', amount: 100 }).expect(201);
    expect(ok.body.allowances.find((x: { area: string }) => x.area === 'transportation').paid).toBe(700);
    const over = await a.post('/api/young-adults/ya-kayla/payments').send({ area: 'transportation', amount: 900 }).expect(422);
    expect(over.body.error).toMatch(/Only \$800 is left/);
  });

  it('is hidden from Prevention workers', async () => {
    const { a, as } = agent();
    await as('u-dana');
    await a.get('/api/young-adults/ya-kayla').expect(404);
  });
});

describe('Indigify support access', () => {
  it('sees nothing until an approver grants time-limited access', async () => {
    const { a, as } = agent();
    await as('u-alex');
    expect((await a.get('/api/families').expect(200)).body).toEqual([]);
    await a.get('/api/families/f-morin').expect(404);

    const req = await a.post('/api/access-requests').send({ familyId: 'f-morin', reason: 'Plan PDF will not open for the worker.', minutes: 30 }).expect(201);

    await as('u-lee');
    await a.post(`/api/access-requests/${req.body.id}/decision`).send({ decision: 'approve' }).expect(200);

    await as('u-alex');
    const fam = await a.get('/api/families/f-morin').expect(200);
    expect(fam.body.canLog).toEqual([]);
    expect(fam.body.canSeeSensitive).toBe(false);
    await a.post('/api/activities').send(visit()).expect(403);

    current = new Date(current.getTime() + 31 * 60_000);
    await a.get('/api/families/f-morin').expect(404);
    const mine = await a.get('/api/access-requests').expect(200);
    expect(mine.body[0].status).toBe('expired');

    await as('u-lee');
    const audit = await a.get('/api/audit').expect(200);
    expect(audit.body.map((e: { action: string }) => e.action)).toEqual(
      expect.arrayContaining(['Asked for support access', 'Approved support access', 'Opened family under support access']),
    );
  });

  it('needs a real reason', async () => {
    const { a, as } = agent();
    await as('u-alex');
    const res = await a.post('/api/access-requests').send({ familyId: 'f-morin', reason: 'help', minutes: 45 }).expect(422);
    expect(Object.keys(res.body.fields).sort()).toEqual(['minutes', 'reason']);
  });
});
