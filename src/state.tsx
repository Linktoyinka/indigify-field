import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { NewActivityInput, Session } from '../shared/models';
import { api } from './api';
import { Ctx, type AppState } from './context';
import { Outbox, type OutboxEntry } from './offline/outbox';
import { checkKey, deriveKey, makeCheck, newSalt, type Sealed } from './offline/vault';

const LOCK_KEY = 'field:lock';
const IDLE_MS = 5 * 60_000;
const MAX_TRIES = 5;
const LOCKOUT_MS = 30_000;

interface LockConfig {
  salt: string;
  check: Sealed;
}

const readLock = (): LockConfig | null => {
  try {
    return JSON.parse(localStorage.getItem(LOCK_KEY) ?? 'null') as LockConfig | null;
  } catch {
    return null;
  }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const say = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  // ---------------------------------------------------------------- session
  useEffect(() => {
    api.session().then(setSession, () => setSessionError('Could not reach the server. Check your connection and reload.'));
  }, []);

  const switchUser = useCallback(
    async (id: string) => {
      setSession(await api.signInAs(id));
      refresh();
    },
    [refresh],
  );

  // ---------------------------------------------------------------- PIN lock
  const keyRef = useRef<CryptoKey | null>(null);
  const [locked, setLocked] = useState(true);
  const [hasPin, setHasPin] = useState(() => readLock() !== null);
  const tries = useRef(0);
  const lockedUntil = useRef(0);

  const lock = useCallback(() => {
    keyRef.current = null;
    setLocked(true);
  }, []);

  const unlock = useCallback(async (pin: string): Promise<string | null> => {
    if (!/^\d{4}$/.test(pin)) return 'Enter 4 digits.';
    if (Date.now() < lockedUntil.current) return 'Too many tries. Wait 30 seconds.';
    const config = readLock();
    if (!config) {
      const salt = newSalt();
      const key = await deriveKey(pin, salt);
      localStorage.setItem(LOCK_KEY, JSON.stringify({ salt, check: await makeCheck(key) }));
      keyRef.current = key;
      setHasPin(true);
      setLocked(false);
      return null;
    }
    const key = await deriveKey(pin, config.salt);
    if (!(await checkKey(key, config.check))) {
      tries.current += 1;
      if (tries.current >= MAX_TRIES) {
        tries.current = 0;
        lockedUntil.current = Date.now() + LOCKOUT_MS;
        return 'Too many tries. Wait 30 seconds.';
      }
      return `That PIN didn’t match. ${MAX_TRIES - tries.current} tries left.`;
    }
    tries.current = 0;
    keyRef.current = key;
    setLocked(false);
    return null;
  }, []);

  // Lock after five quiet minutes.
  useEffect(() => {
    if (locked) return;
    let timer = window.setTimeout(lock, IDLE_MS);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(lock, IDLE_MS);
    };
    const events = ['pointerdown', 'keydown', 'scroll'] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [locked, lock]);

  // ---------------------------------------------------------------- connection and outbox
  const outboxStore = useMemo(() => new Outbox(), []);
  const [outbox, setOutbox] = useState<OutboxEntry[]>(() => outboxStore.list());
  const [noSignal, setNoSignal] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);
  const online = browserOnline && !noSignal;
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  useEffect(() => {
    const up = () => setBrowserOnline(true);
    const down = () => setBrowserOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const syncing = useRef(false);
  const syncNow = useCallback(async () => {
    const key = keyRef.current;
    if (!key || syncing.current || !onlineRef.current) return;
    syncing.current = true;
    try {
      const result = await outboxStore.flush(key, api.record);
      setOutbox(outboxStore.list());
      if (result.sent) {
        say(result.sent === 1 ? 'Your saved visit was uploaded.' : `${result.sent} saved visits were uploaded.`);
        refresh();
      }
      if (result.failed) say('A saved visit needs your attention before it can upload.');
    } finally {
      syncing.current = false;
    }
  }, [outboxStore, refresh, say]);

  useEffect(() => {
    if (online && !locked) void syncNow();
  }, [online, locked, syncNow]);

  const saveVisit = useCallback(
    async (input: NewActivityInput): Promise<'uploaded' | 'queued'> => {
      const key = keyRef.current;
      if (!key) throw new Error('Unlock the app first.');
      await outboxStore.add(key, input);
      setOutbox(outboxStore.list());
      if (!onlineRef.current) return 'queued';
      await syncNow();
      return outboxStore.list().some((e) => e.id === input.clientId) ? 'queued' : 'uploaded';
    },
    [outboxStore, syncNow],
  );

  const discard = useCallback(
    (id: string) => {
      outboxStore.remove(id);
      setOutbox(outboxStore.list());
    },
    [outboxStore],
  );

  const resetDemo = useCallback(async () => {
    setSession(await api.reset());
    localStorage.removeItem('field:outbox');
    setOutbox([]);
    refresh();
  }, [refresh]);

  const value: AppState = {
    session,
    sessionError,
    switchUser,
    resetDemo,
    version,
    refresh,
    locked,
    hasPin,
    unlock,
    lock,
    online,
    noSignal,
    setNoSignal,
    outbox,
    saveVisit,
    syncNow,
    discard,
    toast,
    say,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
