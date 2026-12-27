import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ALLOWANCE_AREAS, type AllowanceArea } from '../../shared/models';
import { checkAllowancePayment, money } from '../../shared/validation';
import { ApiError, api } from '../api';
import { useApp } from '../context';
import { useResource } from '../useResource';
import { NotFound } from './NotFound';

const AREA_LABEL: Record<AllowanceArea, string> = { education: 'Education', housing: 'Housing', transportation: 'Transportation', living: 'Living' };

export function YoungAdultPage() {
  const { id = '' } = useParams();
  const { say, refresh, online } = useApp();
  const ya = useResource(() => api.youngAdult(id), [id]);
  const [area, setArea] = useState<AllowanceArea | ''>('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (ya.status === 404) return <NotFound what="plan" />;
  if (!ya.data) return <p className="muted">Loading…</p>;
  const y = ya.data;

  async function pay(e: FormEvent) {
    e.preventDefault();
    const allowance = y.allowances.find((a) => a.area === area);
    const problem = area ? checkAllowancePayment(allowance, Number(amount)) : 'Choose an allowance.';
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await api.pay(y.id, area as AllowanceArea, Number(amount));
      say(`${money(Number(amount))} ${AREA_LABEL[area as AllowanceArea].toLowerCase()} allowance recorded.`);
      setAmount('');
      setArea('');
      refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No signal. Payments need a connection, so try again when you have one.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Link to={`/families/${y.familyId}`} className="back">
        ‹ Delorme family
      </Link>
      <h1 tabIndex={-1}>{y.name}</h1>
      <p className="muted">
        {y.age}, living in {y.city} · Post Majority Support
      </p>

      <section aria-labelledby="goals-h">
        <h2 id="goals-h">Goals</h2>
        <ul className="goals">
          {y.goals.map((g) => (
            <li key={g.id} className={g.done ? 'done' : ''}>
              <span aria-hidden="true">{g.done ? '✓' : '○'}</span> {g.text}
              <span className="sr-only">{g.done ? ' (done)' : ' (in progress)'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="allow-h">
        <h2 id="allow-h">Allowances this year</h2>
        <ul className="list">
          {y.allowances.map((a) => {
            const pct = Math.min(100, Math.round((a.paid / a.budget) * 100));
            return (
              <li key={a.area} className="card allowance">
                <div className="row">
                  <span className="title">{AREA_LABEL[a.area]}</span>
                  <span>
                    {money(a.paid)} of {money(a.budget)}
                  </span>
                </div>
                <div className="bar" role="progressbar" aria-label={`${AREA_LABEL[a.area]} allowance used`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <span style={{ width: `${pct}%` }} className={pct >= 90 ? 'high' : ''} />
                </div>
                <div className="muted small">{money(a.budget - a.paid)} left</div>
              </li>
            );
          })}
        </ul>
      </section>

      {y.canPay && (
        <section aria-labelledby="pay-h" className="card">
          <h2 id="pay-h">Record a payment</h2>
          <form onSubmit={pay} noValidate className="form">
            <div className="field">
              <label htmlFor="area">Allowance</label>
              <select id="area" value={area} onChange={(e) => setArea(e.target.value as AllowanceArea)}>
                <option value="">Choose…</option>
                {ALLOWANCE_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {AREA_LABEL[a]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pay-amount">Amount (CAD)</label>
              <input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} aria-invalid={!!error} aria-describedby={error ? 'pay-err' : undefined} />
            </div>
            {error && (
              <p id="pay-err" className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="primary" disabled={busy || !online}>
              {online ? 'Record payment' : 'Needs signal'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
