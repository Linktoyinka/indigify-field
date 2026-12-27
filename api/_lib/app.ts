import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import {
  ALLOWANCE_AREAS,
  type Activity,
  type AllowanceArea,
  type AuditView,
  type Family,
  type FamilySummary,
  type FamilyView,
  type MyDayItem,
  type NewActivityInput,
  type Permission,
  type Program,
  type Session,
  type User,
} from '../../shared/models.js';
import { APPROVAL_LIMIT, can, isPermission, permissionsFor, programsWith } from '../../shared/permissions.js';
import { checkAllowancePayment, hasErrors, validateActivity } from '../../shared/validation.js';
import { open, seal } from './audit.js';
import { DEMO_USER_IDS } from './seed.js';
import { SandboxStore, type Sandbox } from './store.js';

export const SANDBOX_COOKIE = 'ind_sbx';
export const USER_COOKIE = 'ind_uid';

declare module 'express-serve-static-core' {
  interface Request {
    sandbox: Sandbox;
    user: User;
    perms: Permission[];
  }
}

export interface AppOptions {
  store?: SandboxStore;
  clock?: () => Date;
  secureCookies?: boolean;
}

const ACCESS_MINUTES = [30, 60, 120];

export function createApp(options: AppOptions = {}) {
  const clock = options.clock ?? (() => new Date());
  const store = options.store ?? new SandboxStore(clock);
  const secure = options.secureCookies ?? process.env.NODE_ENV === 'production';
  const cookieOpts = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/', maxAge: 7 * 24 * 3600 * 1000 };

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const { sandbox, created } = store.get(req.cookies?.[SANDBOX_COOKIE]);
    if (created || req.cookies?.[SANDBOX_COOKIE] !== sandbox.id) res.cookie(SANDBOX_COOKIE, sandbox.id, cookieOpts);
    req.sandbox = sandbox;
    req.user = sandbox.users.find((u) => u.id === req.cookies?.[USER_COOKIE]) ?? sandbox.users[0];
    req.perms = permissionsFor(req.user, sandbox.roles);
    next();
  });

  // ------------------------------------------------------------------ helpers

  const now = () => clock().toISOString();

  const record = (s: Sandbox, actor: User, action: string, target: string, change?: { before?: unknown; after?: unknown; reason?: string }) => {
    s.audit.push({
      id: `e${s.seq++}`,
      at: now(),
      actorId: actor.id,
      action,
      target,
      before: change?.before === undefined ? undefined : seal(change.before),
      after: change?.after === undefined ? undefined : seal(change.after),
      reason: change?.reason,
    });
  };

  /** Lazily expires grants whose time is up. */
  const activeGrant = (s: Sandbox, user: User, familyId: string) => {
    const t = clock().getTime();
    for (const r of s.accessRequests) {
      if (r.status === 'approved' && r.expiresAt && Date.parse(r.expiresAt) <= t) r.status = 'expired';
    }
    return s.accessRequests.find((r) => r.requestedBy === user.id && r.familyId === familyId && r.status === 'approved');
  };

  /** The programs of this family the user may see. Vendor staff see a family only under an approved, unexpired grant. */
  const visiblePrograms = (req: Request, family: Family): Program[] => {
    if (req.user.vendorStaff) return activeGrant(req.sandbox, req.user, family.id) ? family.programs : [];
    const allowed = programsWith(req.perms, 'family.view');
    return family.programs.filter((p) => allowed.includes(p));
  };

  const familyName = (s: Sandbox, id: string) => s.families.find((f) => f.id === id)?.name ?? 'Unknown family';

  const deny = (res: Response, message: string) => void res.status(403).json({ error: message });
  const notFound = (res: Response, what: string) => void res.status(404).json({ error: `${what} not found.` });

  const needs =
    (permission: 'roles.manage' | 'audit.view' | 'access.approve') =>
    (req: Request, res: Response, next: NextFunction) => {
      if (!can(req.perms, permission)) return deny(res, 'Your role doesn’t include this.');
      next();
    };

  const session = (req: Request): Session => ({
    user: req.user,
    permissions: req.perms,
    users: DEMO_USER_IDS.map((id) => req.sandbox.users.find((u) => u.id === id)!).filter(Boolean),
  });

  // ------------------------------------------------------------------ session

  app.get('/api/health', (_req, res) => void res.json({ ok: true }));

  app.get('/api/session', (req, res) => void res.json(session(req)));

  app.post('/api/session', (req, res) => {
    const user = req.sandbox.users.find((u) => u.id === req.body?.userId);
    if (!user) return void res.status(400).json({ error: 'Choose someone to sign in as.' });
    res.cookie(USER_COOKIE, user.id, cookieOpts);
    req.user = user;
    req.perms = permissionsFor(user, req.sandbox.roles);
    res.json(session(req));
  });

  app.post('/api/reset', (req, res) => {
    req.sandbox = store.reset(req.sandbox.id);
    req.user = req.sandbox.users.find((u) => u.id === req.user.id) ?? req.sandbox.users[0];
    req.perms = permissionsFor(req.user, req.sandbox.roles);
    res.json(session(req));
  });

  // ------------------------------------------------------------------ my day and families

  app.get('/api/my-day', (req, res) => {
    const from = Date.parse(String(req.query.from ?? ''));
    const to = Date.parse(String(req.query.to ?? ''));
    if (Number.isNaN(from) || Number.isNaN(to) || to <= from || to - from > 48 * 3600_000) {
      return void res.status(400).json({ error: 'Send the start and end of your day.' });
    }
    const s = req.sandbox;
    const visible = (a: Activity) => {
      const f = s.families.find((x) => x.id === a.familyId);
      return !!f && visiblePrograms(req, f).includes(a.program);
    };
    const withName = (a: Activity): MyDayItem => ({ ...a, familyName: familyName(s, a.familyId) });
    const today = s.activities
      .filter((a) => a.status === 'scheduled' && visible(a))
      .filter((a) => {
        const t = Date.parse(a.at);
        return t >= from && t < to;
      })
      .sort((a, b) => a.at.localeCompare(b.at))
      .map(withName);
    const approvals = s.activities
      .filter((a) => a.status === 'needs-approval' && can(req.perms, 'activity.approve', a.program) && a.by !== req.user.id)
      .map(withName);
    const waiting = s.activities.filter((a) => a.status === 'needs-approval' && a.by === req.user.id).map(withName);
    res.json({ today, approvals, waiting });
  });

  app.get('/api/families', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const s = req.sandbox;
    const list: FamilySummary[] = s.families
      .map((f) => ({ f, programs: visiblePrograms(req, f) }))
      .filter(({ programs }) => programs.length > 0)
      .filter(({ f }) => !q || f.name.toLowerCase().includes(q) || f.members.some((m) => m.name.toLowerCase().includes(q)))
      .map(({ f, programs }) => {
        const next = s.activities
          .filter((a) => a.familyId === f.id && a.status === 'scheduled' && programs.includes(a.program) && a.at >= now())
          .sort((a, b) => a.at.localeCompare(b.at))[0];
        return {
          id: f.id,
          name: f.name,
          community: f.community,
          programs,
          members: f.members.length,
          next: next && { at: next.at, kind: next.kind },
          grantExpiresAt: req.user.vendorStaff ? activeGrant(s, req.user, f.id)?.expiresAt : undefined,
        };
      });
    res.json(list);
  });

  app.get('/api/families/:id', (req, res) => {
    const s = req.sandbox;
    const f = s.families.find((x) => x.id === req.params.id);
    // A family the user cannot see is reported as missing, so its existence is not revealed.
    const programs = f ? visiblePrograms(req, f) : [];
    if (!f || programs.length === 0) return notFound(res, 'Family');
    if (req.user.vendorStaff) record(s, req.user, 'Opened family under support access', f.name);

    const canSeeSensitive = can(req.perms, 'person.sensitive.view');
    const all = s.activities.filter((a) => a.familyId === f.id);
    const timeline = all.filter((a) => programs.includes(a.program)).sort((a, b) => b.at.localeCompare(a.at));
    const view: FamilyView = {
      ...f,
      programs,
      plan: f.plan && programs.includes(f.plan.program) ? f.plan : undefined,
      members: f.members.map(({ sin, healthCard, ...m }) => ({ ...m, has: { sin: !!sin, healthCard: !!healthCard } })),
      timeline,
      hiddenEntries: all.length - timeline.length,
      canSeeSensitive,
      canLog: req.user.vendorStaff ? [] : programs.filter((p) => can(req.perms, 'activity.create', p)),
    };
    res.json(view);
  });

  /** Sensitive numbers come one at a time, on purpose, and every look is in the audit trail. */
  app.post('/api/families/:id/reveal', (req, res) => {
    const s = req.sandbox;
    const f = s.families.find((x) => x.id === req.params.id);
    if (!f || visiblePrograms(req, f).length === 0) return notFound(res, 'Family');
    if (!can(req.perms, 'person.sensitive.view')) return deny(res, 'Your role can’t see SIN or health card numbers.');
    const field: unknown = req.body?.field;
    if (field !== 'sin' && field !== 'healthCard') return void res.status(400).json({ error: 'Unknown field.' });
    const person = f.members.find((m) => m.id === req.body?.personId);
    const value = person?.[field];
    if (!person || !value) return notFound(res, 'Detail');
    record(s, req.user, field === 'sin' ? 'Viewed SIN' : 'Viewed health card number', `${person.name} (${f.name})`);
    res.json({ value });
  });

  // ------------------------------------------------------------------ activities

  app.post('/api/activities', (req, res) => {
    const s = req.sandbox;
    const input = req.body as Partial<NewActivityInput>;
    // Idempotent by the phone's id: an upload retried after a dropped connection returns the first result.
    const existing = input?.clientId ? s.activities.find((a) => a.clientId === input.clientId) : undefined;
    if (existing) return void res.status(200).json({ activity: existing, duplicate: true });

    const errors = validateActivity(input ?? {}, clock());
    if (hasErrors(errors)) return void res.status(422).json({ error: 'Check the highlighted fields.', fields: errors });
    const data = input as NewActivityInput;

    const f = s.families.find((x) => x.id === data.familyId);
    if (!f || visiblePrograms(req, f).length === 0) return notFound(res, 'Family');
    if (!f.programs.includes(data.program)) return void res.status(422).json({ error: 'This family is not in that program.', fields: { program: 'Not in this program.' } });
    if (req.user.vendorStaff || !can(req.perms, 'activity.create', data.program)) return deny(res, 'Your role can’t record activities for this program.');

    const fields = {
      program: data.program,
      kind: data.kind,
      at: new Date(data.at).toISOString(),
      note: data.note.trim(),
      ...(data.kind === 'direct-support' ? { amount: data.amount, category: data.category, funding: data.funding } : {}),
    };
    const status: Activity['status'] =
      data.kind === 'direct-support' && (data.amount ?? 0) >= APPROVAL_LIMIT ? 'needs-approval' : Date.parse(fields.at) > clock().getTime() ? 'scheduled' : 'recorded';

    const planned = data.scheduledId ? s.activities.find((a) => a.id === data.scheduledId && a.familyId === f.id && a.status === 'scheduled') : undefined;
    if (planned) {
      const before = { status: planned.status, note: planned.note };
      Object.assign(planned, fields, { status, clientId: data.clientId, by: req.user.id });
      record(s, req.user, `Completed planned ${planned.kind.replace('-', ' ')}`, f.name, { before, after: { status, note: planned.note } });
      return void res.status(201).json({ activity: planned, duplicate: false });
    }

    const activity: Activity = { id: `act-${s.seq++}`, clientId: data.clientId, familyId: f.id, ...fields, status, by: req.user.id };
    s.activities.push(activity);
    record(s, req.user, `Recorded ${data.kind.replace('-', ' ')}`, f.name, { after: fields });
    res.status(201).json({ activity, duplicate: false });
  });

  app.post('/api/activities/:id/decision', (req, res) => {
    const s = req.sandbox;
    const a = s.activities.find((x) => x.id === req.params.id);
    if (!a) return notFound(res, 'Activity');
    if (!can(req.perms, 'activity.approve', a.program)) return deny(res, 'Your role can’t approve support in this program.');
    if (a.by === req.user.id) return deny(res, 'Someone else has to approve support you recorded.');
    if (a.status !== 'needs-approval') return void res.status(409).json({ error: 'This has already been decided.' });
    const decision = req.body?.decision;
    if (decision !== 'approve' && decision !== 'decline') return void res.status(400).json({ error: 'Approve or decline.' });
    const before = a.status;
    a.status = decision === 'approve' ? 'approved' : 'declined';
    a.approvedBy = req.user.id;
    record(s, req.user, decision === 'approve' ? 'Approved direct support' : 'Declined direct support', familyName(s, a.familyId), {
      before: { status: before },
      after: { status: a.status, amount: a.amount },
    });
    res.json(a);
  });

  // ------------------------------------------------------------------ post majority support

  app.get('/api/young-adults/:id', (req, res) => {
    const s = req.sandbox;
    const ya = s.youngAdults.find((y) => y.id === req.params.id);
    const f = ya && s.families.find((x) => x.id === ya.familyId);
    if (!ya || !f || !visiblePrograms(req, f).includes('pms')) return notFound(res, 'Young adult');
    res.json({ ...ya, canPay: !req.user.vendorStaff && can(req.perms, 'allowance.pay', 'pms') });
  });

  app.post('/api/young-adults/:id/payments', (req, res) => {
    const s = req.sandbox;
    const ya = s.youngAdults.find((y) => y.id === req.params.id);
    const f = ya && s.families.find((x) => x.id === ya.familyId);
    if (!ya || !f || !visiblePrograms(req, f).includes('pms')) return notFound(res, 'Young adult');
    if (req.user.vendorStaff || !can(req.perms, 'allowance.pay', 'pms')) return deny(res, 'Your role can’t pay allowances.');
    const area = req.body?.area as AllowanceArea;
    const amount = Number(req.body?.amount);
    if (!ALLOWANCE_AREAS.includes(area)) return void res.status(422).json({ error: 'Choose an allowance.', fields: { area: 'Choose an allowance.' } });
    const allowance = ya.allowances.find((x) => x.area === area);
    const problem = checkAllowancePayment(allowance, amount);
    if (problem) return void res.status(422).json({ error: problem, fields: { amount: problem } });
    const before = allowance!.paid;
    allowance!.paid = Math.round((before + amount) * 100) / 100;
    s.activities.push({
      id: `act-${s.seq++}`,
      familyId: f.id,
      program: 'pms',
      kind: 'direct-support',
      at: now(),
      note: `${area[0].toUpperCase()}${area.slice(1)} allowance for ${ya.name}.`,
      amount,
      funding: 'Band support',
      status: 'recorded',
      by: req.user.id,
    });
    record(s, req.user, `Paid ${area} allowance`, ya.name, { before: { paid: before }, after: { paid: allowance!.paid } });
    res.status(201).json({ ...ya, canPay: true });
  });

  // ------------------------------------------------------------------ roles, audit and support access

  app.get('/api/roles', needs('roles.manage'), (req, res) => {
    res.json({ roles: req.sandbox.roles, users: req.sandbox.users.map(({ id, name, title, roleIds }) => ({ id, name, title, roleIds })) });
  });

  app.patch('/api/roles/:id', needs('roles.manage'), (req, res) => {
    const s = req.sandbox;
    const role = s.roles.find((r) => r.id === req.params.id);
    if (!role) return notFound(res, 'Role');
    const { permission, granted } = req.body ?? {};
    if (!isPermission(permission) || typeof granted !== 'boolean') return void res.status(400).json({ error: 'Send a permission and whether it is granted.' });
    if (!granted && permission === 'roles.manage') {
      const others = s.roles.filter((r) => r.id !== role.id && r.permissions.includes('roles.manage'));
      const holders = s.users.filter((u) => u.roleIds.some((id) => others.some((r) => r.id === id)));
      if (holders.length === 0) return void res.status(409).json({ error: 'Someone has to keep the right to manage roles.' });
    }
    const before = [...role.permissions];
    role.permissions = granted ? [...new Set([...role.permissions, permission])] : role.permissions.filter((p) => p !== permission);
    if (before.length !== role.permissions.length) {
      record(s, req.user, granted ? 'Turned on a permission' : 'Turned off a permission', `${role.name}: ${permission}`, { before, after: role.permissions });
    }
    req.perms = permissionsFor(req.user, s.roles);
    res.json({ role, permissions: req.perms });
  });

  app.get('/api/audit', needs('audit.view'), (req, res) => {
    const s = req.sandbox;
    const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? 'Unknown';
    const entries: AuditView[] = [...s.audit].reverse().map((e) => ({
      ...e,
      actorName: name(e.actorId),
      before: e.before ? open(e.before) : undefined,
      after: e.after ? open(e.after) : undefined,
    }));
    res.json(entries);
  });

  app.get('/api/access-requests', (req, res) => {
    const s = req.sandbox;
    s.families.forEach((f) => activeGrant(s, req.user, f.id)); // refresh expiries
    if (req.user.vendorStaff) return void res.json(s.accessRequests.filter((r) => r.requestedBy === req.user.id).reverse());
    if (!can(req.perms, 'access.approve')) return deny(res, 'Your role doesn’t include this.');
    res.json([...s.accessRequests].reverse());
  });

  app.post('/api/access-requests', (req, res) => {
    const s = req.sandbox;
    if (!req.user.vendorStaff) return void res.status(400).json({ error: 'Only Indigify staff request support access.' });
    const reason = String(req.body?.reason ?? '').trim();
    const minutes = Number(req.body?.minutes);
    const f = s.families.find((x) => x.id === req.body?.familyId);
    const fields: Record<string, string> = {};
    if (!f) fields.familyId = 'Choose the record you need.';
    if (reason.length < 10) fields.reason = 'Explain why you need access, so the approver can decide.';
    if (!ACCESS_MINUTES.includes(minutes)) fields.minutes = 'Choose how long you need.';
    if (Object.keys(fields).length) return void res.status(422).json({ error: 'Check the highlighted fields.', fields });
    const request = { id: `r${s.seq++}`, requestedBy: req.user.id, familyId: f!.id, reason, minutes, status: 'pending' as const, createdAt: now() };
    s.accessRequests.push(request);
    record(s, req.user, 'Asked for support access', f!.name, { after: { minutes }, reason });
    res.status(201).json(request);
  });

  app.post('/api/access-requests/:id/decision', needs('access.approve'), (req, res) => {
    const s = req.sandbox;
    const r = s.accessRequests.find((x) => x.id === req.params.id);
    if (!r) return notFound(res, 'Request');
    if (r.status !== 'pending') return void res.status(409).json({ error: 'This request has already been decided.' });
    const decision = req.body?.decision;
    if (decision !== 'approve' && decision !== 'deny') return void res.status(400).json({ error: 'Approve or deny.' });
    r.status = decision === 'approve' ? 'approved' : 'denied';
    r.decidedBy = req.user.id;
    if (r.status === 'approved') r.expiresAt = new Date(clock().getTime() + r.minutes * 60_000).toISOString();
    record(s, req.user, decision === 'approve' ? 'Approved support access' : 'Denied support access', familyName(s, r.familyId), {
      after: { status: r.status, expiresAt: r.expiresAt },
      reason: r.reason,
    });
    res.json(r);
  });

  app.use('/api', (_req, res) => void res.status(404).json({ error: 'Not found.' }));

  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') return void res.status(400).json({ error: 'That request could not be read.' });
    if (err.type === 'entity.too.large') return void res.status(413).json({ error: 'That request is too large.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side.' });
  });

  return app;
}
