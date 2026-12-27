import { useState } from 'react';
import { GLOBAL_PERMISSIONS, PROGRAMS, SCOPED_PERMISSIONS, type AuditView, type Permission } from '../../shared/models';
import { can, PERMISSION_LABEL } from '../../shared/permissions';
import { api } from '../api';
import { shortProgram, time, when } from '../format';
import { useApp } from '../context';
import { useResource } from '../useResource';

type Tab = 'roles' | 'requests' | 'audit';

function show(value: unknown): string {
  if (value === undefined) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object')
    return Object.entries(value)
      .map(([k, v]) => `${k}: ${typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? when(v) : String(v)}`)
      .join(' · ');
  return String(value);
}

/** Shows only what changed between two permission lists. */
function Change({ e }: { e: AuditView }) {
  if (Array.isArray(e.before) && Array.isArray(e.after)) {
    const added = (e.after as string[]).filter((p) => !(e.before as string[]).includes(p));
    const removed = (e.before as string[]).filter((p) => !(e.after as string[]).includes(p));
    return (
      <div className="small diff">
        {added.map((p) => (
          <span key={p} className="add">
            + {p}
          </span>
        ))}
        {removed.map((p) => (
          <span key={p} className="del">
            − {p}
          </span>
        ))}
      </div>
    );
  }
  if (e.before === undefined && e.after === undefined) return null;
  return (
    <div className="small diff">
      {e.before !== undefined && <span className="del">Before: {show(e.before)}</span>}
      {e.after !== undefined && <span className="add">After: {show(e.after)}</span>}
    </div>
  );
}

function Roles() {
  const { say, refresh, session } = useApp();
  const data = useResource(() => api.roles(), []);
  const [busy, setBusy] = useState<string | null>(null);
  // Switches move at once; if the server refuses, they move back and say why.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  if (!data.data) return <p className="muted">{data.error ?? 'Loading…'}</p>;
  const { roles, users } = data.data;

  async function toggle(roleId: string, p: Permission, granted: boolean) {
    const id = `${roleId}|${p}`;
    setBusy(id);
    setPending((x) => ({ ...x, [id]: granted }));
    try {
      await api.setPermission(roleId, p, granted);
      data.reload();
      refresh();
    } catch (err) {
      say((err as Error).message);
    } finally {
      setPending(({ [id]: _drop, ...rest }) => rest);
      setBusy(null);
    }
  }

  const rows: { p: Permission; label: string; group: string }[] = [
    ...SCOPED_PERMISSIONS.flatMap((sp) => PROGRAMS.map((prog) => ({ p: `${sp}:${prog}` as Permission, label: PERMISSION_LABEL[sp], group: shortProgram[prog] }))),
    ...GLOBAL_PERMISSIONS.map((gp) => ({ p: gp as Permission, label: PERMISSION_LABEL[gp], group: 'Whole department' })),
  ];

  return (
    <>
      <p className="muted small">
        Each action is its own permission. Turn one on or off and it applies at once, to everyone with that role. Every change goes in the audit trail.
      </p>
      {roles.map((r) => (
        <details key={r.id} className="card role" open={r.id === 'prevention-worker'}>
          <summary>
            <span className="title">{r.name}</span>
            <span className="muted small">
              {' '}
              · {users.filter((u) => u.roleIds.includes(r.id)).map((u) => u.name).join(', ') || 'nobody yet'}
            </span>
          </summary>
          <ul className="perm-list">
            {rows.map(({ p, label, group }) => {
              const on = pending[`${r.id}|${p}`] ?? r.permissions.includes(p);
              const id = `${r.id}-${p}`.replace(/[^\w-]/g, '-');
              return (
                <li key={p}>
                  <label htmlFor={id}>
                    <span>
                      {label}
                      <small>{group}</small>
                    </span>
                    <input id={id} type="checkbox" role="switch" checked={on} disabled={busy === `${r.id}|${p}` || !session || !can(session.permissions, 'roles.manage')} onChange={() => toggle(r.id, p, !on)} />
                  </label>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </>
  );
}

function Requests() {
  const { say } = useApp();
  const data = useResource(() => api.accessRequests(), []);
  const [busy, setBusy] = useState<string | null>(null);
  if (!data.data) return <p className="muted">{data.error ?? 'Loading…'}</p>;
  if (data.data.length === 0)
    return <p className="empty">No requests. When Indigify support needs to see a record to help, the request comes here with a reason and a time limit.</p>;

  return (
    <ul className="list">
      {data.data.map((r) => (
        <li key={r.id} className="card">
          <div className="row">
            <span className="title">Indigify support · {r.minutes} minutes</span>
            <span className={`chip ${r.status === 'approved' ? 'green' : r.status === 'pending' ? 'amber' : 'plain'}`}>{r.status}</span>
          </div>
          <p className="note">“{r.reason}”</p>
          <div className="muted small">
            Asked {when(r.createdAt)}
            {r.expiresAt && r.status === 'approved' && ` · Ends ${time(r.expiresAt)}`}
          </div>
          {r.status === 'pending' && (
            <div className="row gap">
              <button
                type="button"
                className="primary"
                disabled={busy === r.id}
                onClick={async () => {
                  setBusy(r.id);
                  try {
                    await api.decideAccess(r.id, 'approve');
                    say(`Approved for ${r.minutes} minutes. It ends on its own.`);
                    data.reload();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busy === r.id}
                onClick={async () => {
                  setBusy(r.id);
                  try {
                    await api.decideAccess(r.id, 'deny');
                    say('Denied.');
                    data.reload();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                Deny
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Audit() {
  const data = useResource(() => api.audit(), []);
  if (!data.data) return <p className="muted">{data.error ?? 'Loading…'}</p>;
  if (data.data.length === 0) return <p className="empty">Nothing yet. Reveal a SIN, change a permission or record a visit, and it shows up here.</p>;
  return (
    <>
      <p className="muted small">Who did what, and when. Before and after values are stored encrypted and only shown to people who can read the audit trail.</p>
      <ol className="list audit">
        {data.data.map((e) => (
          <li key={e.id} className="card">
            <div className="row">
              <span className="title">{e.action}</span>
              <span className="muted small">{when(e.at)}</span>
            </div>
            <div className="small">
              {e.actorName} · {e.target}
            </div>
            {e.reason && <div className="small muted">Reason: {e.reason}</div>}
            <Change e={e} />
          </li>
        ))}
      </ol>
    </>
  );
}

export function Admin() {
  const { session } = useApp();
  const perms = session?.permissions ?? [];
  const tabs: { id: Tab; label: string; allowed: boolean }[] = [
    { id: 'roles', label: 'Roles', allowed: can(perms, 'roles.manage') },
    { id: 'requests', label: 'Support access', allowed: can(perms, 'access.approve') },
    { id: 'audit', label: 'Audit trail', allowed: can(perms, 'audit.view') },
  ];
  const allowed = tabs.filter((t) => t.allowed);
  const [tab, setTab] = useState<Tab>(allowed[0]?.id ?? 'roles');

  return (
    <>
      <h1 tabIndex={-1}>Access</h1>
      <div className="seg-tabs" role="tablist" aria-label="Access">
        {allowed.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'roles' && <Roles />}
        {tab === 'requests' && <Requests />}
        {tab === 'audit' && <Audit />}
      </div>
    </>
  );
}
