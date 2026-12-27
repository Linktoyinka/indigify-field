import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError, api } from '../api';
import { time, when } from '../format';
import { useApp } from '../context';
import { useResource } from '../useResource';

/** Made-up tickets, as an Indigify support person would see them. */
const TICKETS = [
  { id: 1042, familyId: 'f-morin', from: 'Dana R., Prevention', text: 'The signed support plan PDF for the Morin family won’t open on my phone.' },
  { id: 1047, familyId: 'f-thomas', from: 'Dana R., Prevention', text: 'Thomas family timeline shows the clothing support twice on my tablet.' },
];

export function SupportDesk() {
  const { say } = useApp();
  const requests = useResource(() => api.accessRequests(), []);
  const [ticket, setTicket] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState(30);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function ask(e: FormEvent, familyId: string) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.requestAccess(familyId, reason, minutes);
      say('Request sent to the Nation’s approver.');
      setTicket(null);
      setReason('');
      setFields({});
      requests.reload();
    } catch (err) {
      setFields(err instanceof ApiError ? err.fields : {});
      if (!(err instanceof ApiError)) say('No connection.');
    } finally {
      setBusy(false);
    }
  }

  const latest = (familyId: string) => requests.data?.find((r) => r.familyId === familyId);

  return (
    <>
      <h1 tabIndex={-1}>Support desk</h1>
      <p className="muted">
        You’re signed in as Indigify staff. You can’t open any record on your own. To help with a ticket, ask the Nation’s approver for access to that one
        record, with a reason and a time limit. They decide, and it’s all in their audit trail.
      </p>

      <ul className="list">
        {TICKETS.map((t) => {
          const r = latest(t.familyId);
          return (
            <li key={t.id} className="card">
              <div className="row">
                <span className="title">Ticket #{t.id}</span>
                {r && <span className={`chip ${r.status === 'approved' ? 'green' : r.status === 'pending' ? 'amber' : 'plain'}`}>Access {r.status}</span>}
              </div>
              <p className="note">“{t.text}”</p>
              <div className="muted small">From {t.from}</div>
              {r?.status === 'approved' && (
                <p>
                  <Link to={`/families/${t.familyId}`}>Open the record</Link>
                  <span className="muted small"> · read-only, ends {time(r.expiresAt!)}</span>
                </p>
              )}
              {r?.status === 'pending' && <p className="muted small">Asked {when(r.createdAt)}. Waiting for the approver.</p>}
              {(!r || r.status === 'denied' || r.status === 'expired') &&
                (ticket === t.id ? (
                  <form className="form" onSubmit={(e) => ask(e, t.familyId)} noValidate>
                    <div className="field">
                      <label htmlFor={`reason-${t.id}`}>Why you need to see it</label>
                      <textarea id={`reason-${t.id}`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!fields.reason} aria-describedby={fields.reason ? `reason-err-${t.id}` : undefined} />
                      {fields.reason && (
                        <p id={`reason-err-${t.id}`} className="error">
                          {fields.reason}
                        </p>
                      )}
                    </div>
                    <div className="field">
                      <label htmlFor={`min-${t.id}`}>For how long</label>
                      <select id={`min-${t.id}`} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                        <option value={30}>30 minutes</option>
                        <option value={60}>1 hour</option>
                        <option value={120}>2 hours</option>
                      </select>
                    </div>
                    <div className="row gap">
                      <button type="submit" className="primary" disabled={busy}>
                        Ask for access
                      </button>
                      <button type="button" onClick={() => setTicket(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button type="button" onClick={() => setTicket(t.id)}>
                    Ask for access to this record
                  </button>
                ))}
            </li>
          );
        })}
      </ul>
    </>
  );
}
