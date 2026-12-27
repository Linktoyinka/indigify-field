import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ACTIVITY_KINDS,
  FUNDING_SOURCES,
  SUPPORT_CATEGORIES,
  type ActivityKind,
  type FundingSource,
  type NewActivityInput,
  type Program,
  type SupportCategory,
} from '../../shared/models';
import { APPROVAL_LIMIT } from '../../shared/permissions';
import { hasErrors, LIMITS, validateActivity, type Errors } from '../../shared/validation';
import { api } from '../api';
import { kindLabel, localInput, newClientId, programLabel } from '../format';
import { useApp } from '../context';
import { useResource } from '../useResource';
import { NotFound } from './NotFound';

const CATEGORY_LABEL: Record<SupportCategory, string> = {
  groceries: 'Groceries',
  transportation: 'Transportation',
  clothing: 'Clothing',
  utilities: 'Utilities',
  'cultural-activity': 'Cultural activity',
};

export function LogActivity() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { saveVisit, say } = useApp();
  const fam = useResource(() => api.family(id), [id]);

  const planned = params.get('planned') ?? undefined;
  const kinds = useMemo(() => ACTIVITY_KINDS.filter((k) => k !== 'court-date'), []);
  const [program, setProgram] = useState<Program | ''>((params.get('program') as Program) ?? '');
  const [kind, setKind] = useState<ActivityKind>((params.get('kind') as ActivityKind) ?? 'home-visit');
  const [at, setAt] = useState(() => localInput(new Date()));
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<SupportCategory | ''>('');
  const [funding, setFunding] = useState<FundingSource | ''>('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  // One id per form, kept across retries, so the server never records it twice.
  const [clientId] = useState(newClientId);

  if (fam.status === 404) return <NotFound what="family" />;
  if (!fam.data) return <p className="muted">Loading…</p>;
  const f = fam.data;
  if (f.canLog.length === 0) return <NotFound what="form" />;
  const chosenProgram = program || (f.canLog.length === 1 ? f.canLog[0] : '');
  const support = kind === 'direct-support';

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input: NewActivityInput = {
      clientId,
      familyId: f.id,
      program: chosenProgram as Program,
      kind,
      at: new Date(at).toISOString(),
      note,
      ...(support ? { amount: amount === '' ? undefined : Number(amount), category: category || undefined, funding: funding || undefined } : {}),
      ...(planned ? { scheduledId: planned } : {}),
    };
    const found = validateActivity(input);
    setErrors(found);
    if (hasErrors(found)) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setSaving(true);
    try {
      const result = await saveVisit(input);
      say(result === 'uploaded' ? 'Saved and uploaded.' : 'Saved on this phone, encrypted. It will upload when you have signal.');
      navigate(`/families/${f.id}`);
    } catch (err) {
      say((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const err = (key: keyof Errors) =>
    errors[key] ? (
      <p id={`${key}-err`} className="error">
        {errors[key]}
      </p>
    ) : null;
  const invalid = (key: keyof Errors) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `${key}-err` : undefined });

  return (
    <>
      <Link to={`/families/${f.id}`} className="back">
        ‹ {f.name}
      </Link>
      <h1 tabIndex={-1}>Log for {f.name}</h1>
      <p className="muted small">Saved to this phone first, encrypted with your PIN, then uploaded. It works without signal.</p>

      <form onSubmit={submit} noValidate className="form">
        {err('form')}
        {f.canLog.length > 1 && (
          <div className="field">
            <label htmlFor="program">Program</label>
            <select id="program" value={chosenProgram} onChange={(e) => setProgram(e.target.value as Program)} {...invalid('program')}>
              <option value="">Choose…</option>
              {f.canLog.map((p) => (
                <option key={p} value={p}>
                  {programLabel(p)}
                </option>
              ))}
            </select>
            {err('program')}
          </div>
        )}

        <fieldset className="field">
          <legend>What happened</legend>
          <div className="segmented">
            {kinds.map((k) => (
              <label key={k} className={kind === k ? 'on' : ''}>
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
                {kindLabel(k)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="at">When</label>
          <input id="at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} {...invalid('at')} />
          {err('at')}
        </div>

        {support && (
          <div className="support-box">
            <div className="field">
              <label htmlFor="amount">Amount (CAD)</label>
              <input id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} {...invalid('amount')} />
              {err('amount')}
              {Number(amount) >= APPROVAL_LIMIT && !errors.amount && (
                <p className="hint">${APPROVAL_LIMIT} or more goes to a second person for approval before it’s paid.</p>
              )}
            </div>
            <div className="field">
              <label htmlFor="category">For</label>
              <select id="category" value={category} onChange={(e) => setCategory(e.target.value as SupportCategory)} {...invalid('category')}>
                <option value="">Choose…</option>
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
              {err('category')}
            </div>
            <div className="field">
              <label htmlFor="funding">Funding source</label>
              <select id="funding" value={funding} onChange={(e) => setFunding(e.target.value as FundingSource)} {...invalid('funding')}>
                <option value="">Choose…</option>
                {FUNDING_SOURCES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {err('funding')}
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="note">{support ? 'Note (optional)' : 'Note'}</label>
          <textarea id="note" rows={5} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} {...invalid('note')} />
          {err('note')}
        </div>

        <button type="submit" className="primary wide" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
    </>
  );
}
