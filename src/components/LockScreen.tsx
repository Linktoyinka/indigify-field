import { useState, type FormEvent } from 'react';
import { useApp } from '../context';

export function LockScreen() {
  const { unlock, hasPin } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const problem = await unlock(pin);
    setBusy(false);
    if (problem) {
      setError(problem);
      setPin('');
    }
  }

  return (
    <main className="lock">
      <form onSubmit={submit} className="lock-card" aria-describedby="lock-help">
        <span className="logo big" aria-hidden="true" />
        <h1>{hasPin ? 'Unlock Field Companion' : 'Choose a PIN for this phone'}</h1>
        <p id="lock-help" className="muted">
          {hasPin
            ? 'Visits saved on this phone are encrypted with your PIN. The app locks itself after 5 quiet minutes.'
            : 'Visits you save without signal are encrypted on the phone with this PIN. For the demo, any 4 digits will do.'}
        </p>
        <label htmlFor="pin">4-digit PIN</label>
        <input
          id="pin"
          className="pin"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          pattern="\d{4}"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          aria-invalid={!!error}
          aria-describedby={error ? 'pin-error' : undefined}
          autoFocus
        />
        {error && (
          <p id="pin-error" className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" type="submit" disabled={busy || pin.length !== 4}>
          {busy ? 'Checking…' : hasPin ? 'Unlock' : 'Set PIN and continue'}
        </button>
      </form>
    </main>
  );
}
