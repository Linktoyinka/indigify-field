import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { kindLabel, shortProgram, time, when } from '../format';
import { useApp } from '../context';
import { useResource } from '../useResource';

export function Families() {
  const { session } = useApp();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q.trim());
  const list = useResource(() => api.families(query), [query]);
  const vendor = !!session?.user.vendorStaff;

  return (
    <>
      <h1 tabIndex={-1}>Families</h1>
      {!vendor && (
        <div className="field">
          <label htmlFor="q">Search by family or person</label>
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </div>
      )}
      {list.error && <p className="error">{list.error}</p>}
      {list.data && list.data.length === 0 &&
        (vendor ? (
          <p className="empty">
            Indigify staff can’t browse records. To help with a ticket, ask the Nation’s approver for time-limited access from{' '}
            <Link to="/">Support</Link>.
          </p>
        ) : (
          <p className="empty">No families match.</p>
        ))}
      <ul className="list">
        {list.data?.map((f) => (
          <li key={f.id}>
            <Link to={`/families/${f.id}`} className="card item link-card">
              <div className="grow">
                <span className="title">{f.name}</span>
                <div className="chips">
                  {f.programs.map((p) => (
                    <span key={p} className={`chip ${p}`}>
                      {shortProgram[p]}
                    </span>
                  ))}
                </div>
                <div className="muted small">
                  {f.members} {f.members === 1 ? 'person' : 'people'} · {f.community}
                  {f.next && ` · Next: ${kindLabel(f.next.kind)} ${when(f.next.at)}`}
                </div>
                {f.grantExpiresAt && <div className="muted small">Your access ends at {time(f.grantExpiresAt)}</div>}
              </div>
              <span aria-hidden="true" className="chev">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
