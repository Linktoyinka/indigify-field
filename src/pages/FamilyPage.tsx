import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { FamilyView } from '../../shared/models';
import { money } from '../../shared/validation';
import { api } from '../api';
import { kindLabel, programLabel, shortProgram, when } from '../format';
import { useApp } from '../context';
import { useResource } from '../useResource';
import { NotFound } from './NotFound';

const HIDE_AFTER_MS = 20_000;

/** One sensitive number, hidden until asked for. Each "Show" is a separate, audited request, and it hides itself again. */
function Sensitive({ familyId, personId, field, label, allowed }: { familyId: string; personId: string; field: 'sin' | 'healthCard'; label: string; allowed: boolean }) {
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { say } = useApp();

  useEffect(() => {
    if (!value) return;
    const t = window.setTimeout(() => setValue(null), HIDE_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [value]);

  return (
    <div className="sensitive">
      <span className="muted small">{label}</span>
      {value ? (
        <span className="mono" aria-live="polite">
          {value}
        </span>
      ) : (
        <span className="mono muted" aria-label="hidden">
          *** *** ***
        </span>
      )}
      {allowed ? (
        value ? (
          <button type="button" className="link" onClick={() => setValue(null)}>
            Hide
          </button>
        ) : (
          <button
            type="button"
            className="link"
            disabled={busy}
            aria-label={`Show ${label}`}
            onClick={async () => {
              setBusy(true);
              try {
                setValue((await api.reveal(familyId, personId, field)).value);
              } catch (err) {
                say((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Show
          </button>
        )
      ) : (
        <span className="muted small">Hidden for your role</span>
      )}
    </div>
  );
}

function Timeline({ family }: { family: FamilyView }) {
  return (
    <section aria-labelledby="tl-h">
      <h2 id="tl-h">Timeline</h2>
      <ol className="timeline">
        {family.timeline.map((a) => (
          <li key={a.id} className={`t-${a.status}`}>
            <div className="small muted">
              {when(a.at)} · {shortProgram[a.program]}
            </div>
            <div className="title">
              {kindLabel(a.kind)}
              {a.amount !== undefined && ` · ${money(a.amount)}`}
              {a.status === 'scheduled' && <span className="chip plain">Planned</span>}
              {a.status === 'needs-approval' && <span className="chip amber">Waiting for approval</span>}
              {a.status === 'approved' && <span className="chip green">Approved</span>}
              {a.status === 'declined' && <span className="chip red">Declined</span>}
            </div>
            {a.note && <p className="note">{a.note}</p>}
            {a.funding && <div className="small muted">Funding: {a.funding}</div>}
          </li>
        ))}
      </ol>
      {family.hiddenEntries > 0 && (
        <p className="muted small private-note">
          {family.hiddenEntries === 1 ? '1 entry belongs' : `${family.hiddenEntries} entries belong`} to a program you’re not part of, so
          {family.hiddenEntries === 1 ? ' it is' : ' they are'} not shown. Each team sees what it needs.
        </p>
      )}
    </section>
  );
}

export function FamilyPage() {
  const { id = '' } = useParams();
  const fam = useResource(() => api.family(id), [id]);

  if (fam.status === 404) return <NotFound what="family" />;
  if (fam.error) return <p className="error">{fam.error}</p>;
  if (!fam.data) return <p className="muted">Loading…</p>;
  const f = fam.data;

  return (
    <>
      <Link to="/families" className="back">
        ‹ Families
      </Link>
      <h1 tabIndex={-1}>{f.name}</h1>
      <div className="chips">
        {f.programs.map((p) => (
          <span key={p} className={`chip ${p}`}>
            {programLabel(p)}
          </span>
        ))}
      </div>

      {f.canLog.length > 0 && (
        <Link to={`/families/${f.id}/log`} className="btn primary wide">
          Log a visit or support
        </Link>
      )}
      {f.programs.includes('pms') && f.id === 'f-delorme' && (
        <Link to="/young-adults/ya-kayla" className="btn wide">
          Plan and allowances for Kayla
        </Link>
      )}

      <section aria-labelledby="people-h">
        <h2 id="people-h">People</h2>
        <ul className="list">
          {f.members.map((m) => (
            <li key={m.id} className="card person">
              <div>
                <span className="title">{m.name}</span>
                <span className="muted small">
                  {' '}
                  · {m.relation}, born {m.birthYear}
                </span>
              </div>
              {m.has.sin && <Sensitive familyId={f.id} personId={m.id} field="sin" label="SIN" allowed={f.canSeeSensitive} />}
              {m.has.healthCard && <Sensitive familyId={f.id} personId={m.id} field="healthCard" label="Health card" allowed={f.canSeeSensitive} />}
            </li>
          ))}
        </ul>
      </section>

      {f.plan && (
        <section aria-labelledby="plan-h">
          <h2 id="plan-h">Support plan</h2>
          <ul className="goals">
            {f.plan.goals.map((g) => (
              <li key={g.id} className={g.done ? 'done' : ''}>
                <span aria-hidden="true">{g.done ? '✓' : '○'}</span> {g.text}
                <span className="sr-only">{g.done ? ' (done)' : ' (in progress)'}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">Next review {when(f.plan.nextReview)}</p>
        </section>
      )}

      <Timeline family={f} />
    </>
  );
}
