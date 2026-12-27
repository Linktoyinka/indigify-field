import { useState } from 'react';
import { Link } from 'react-router';
import { money } from '../../shared/validation';
import { api } from '../api';
import { kindLabel, shortProgram, startOfDay, time, when } from '../format';
import { useApp } from '../context';
import { useResource } from '../useResource';

export function MyDay() {
  const { session, outbox, discard, say, refresh } = useApp();
  const [deciding, setDeciding] = useState<string | null>(null);
  const day = useResource(() => {
    const from = startOfDay(new Date());
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    return api.myDay(from, to);
  }, []);

  const first = session?.user.name.split(' ')[0];
  const problems = outbox.filter((e) => e.problem);

  async function decide(id: string, decision: 'approve' | 'decline') {
    setDeciding(id);
    try {
      await api.decide(id, decision);
      say(decision === 'approve' ? 'Approved. The worker can go ahead.' : 'Declined.');
      refresh();
    } catch (err) {
      say((err as Error).message);
    } finally {
      setDeciding(null);
    }
  }

  return (
    <>
      <h1 tabIndex={-1}>Hello, {first}</h1>
      <p className="muted">{new Date().toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}</p>

      {problems.length > 0 && (
        <section className="card warn" aria-labelledby="problems-h">
          <h2 id="problems-h">Saved visits that couldn’t upload</h2>
          {problems.map((p) => (
            <div key={p.id} className="row">
              <span>
                Saved {when(p.savedAt)}. {p.problem}
              </span>
              <button type="button" className="link" onClick={() => discard(p.id)}>
                Remove
              </button>
            </div>
          ))}
        </section>
      )}

      <section aria-labelledby="today-h">
        <h2 id="today-h">Today</h2>
        {day.loading && !day.data && <p className="muted">Loading your day…</p>}
        {day.error && <p className="error">{day.error}</p>}
        {day.data && day.data.today.length === 0 && <p className="empty">Nothing planned for today.</p>}
        <ul className="list">
          {day.data?.today.map((a) => (
            <li key={a.id} className="card item">
              <div className="when">{time(a.at)}</div>
              <div className="grow">
                <Link to={`/families/${a.familyId}`} className="title">
                  {a.familyName}
                </Link>
                <div className="muted small">
                  {kindLabel(a.kind)} · {shortProgram[a.program]}
                </div>
                <p className="note">{a.note}</p>
              </div>
              {a.kind !== 'court-date' && (
                <Link className="btn" to={`/families/${a.familyId}/log?planned=${a.id}&kind=${a.kind}&program=${a.program}`}>
                  Log it
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      {day.data && day.data.approvals.length > 0 && (
        <section aria-labelledby="approve-h">
          <h2 id="approve-h">Waiting for your approval</h2>
          <ul className="list">
            {day.data.approvals.map((a) => (
              <li key={a.id} className="card item">
                <div className="grow">
                  <span className="title">
                    {money(a.amount ?? 0)} for {a.category} · {a.familyName}
                  </span>
                  <div className="muted small">
                    {a.funding} · {when(a.at)}
                  </div>
                  <p className="note">{a.note}</p>
                </div>
                <div className="stack">
                  <button type="button" className="primary" disabled={deciding === a.id} onClick={() => decide(a.id, 'approve')}>
                    Approve
                  </button>
                  <button type="button" disabled={deciding === a.id} onClick={() => decide(a.id, 'decline')}>
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {day.data && day.data.waiting.length > 0 && (
        <section aria-labelledby="waiting-h">
          <h2 id="waiting-h">You asked for approval</h2>
          <ul className="list">
            {day.data.waiting.map((a) => (
              <li key={a.id} className="card item">
                <div className="grow">
                  <span className="title">
                    {money(a.amount ?? 0)} for {a.category} · {a.familyName}
                  </span>
                  <div className="muted small">Support of $250 or more needs a second person to approve it.</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
