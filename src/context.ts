import { createContext, useContext } from 'react';
import type { NewActivityInput, Session } from '../shared/models';
import type { OutboxEntry } from './offline/outbox';

export interface AppState {
  session: Session | null;
  sessionError: string | null;
  switchUser: (id: string) => Promise<void>;
  resetDemo: () => Promise<void>;
  /** Bumped whenever server data may have changed, so screens reload. */
  version: number;
  refresh: () => void;

  locked: boolean;
  hasPin: boolean;
  unlock: (pin: string) => Promise<string | null>;
  lock: () => void;

  online: boolean;
  noSignal: boolean;
  setNoSignal: (value: boolean) => void;

  outbox: OutboxEntry[];
  saveVisit: (input: NewActivityInput) => Promise<'uploaded' | 'queued'>;
  syncNow: () => Promise<void>;
  discard: (id: string) => void;

  toast: string | null;
  say: (message: string) => void;
}

export const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const value = useContext(Ctx);
  if (!value) throw new Error('useApp must be used inside <AppProvider>');
  return value;
}
