import type { NewActivityInput } from '../../shared/models';
import { ApiError, OfflineError } from '../api';
import { open, seal, type Sealed } from './vault';

export const OUTBOX_KEY = 'field:outbox';

export interface OutboxEntry {
  id: string;
  savedAt: string;
  /** The visit itself, encrypted. Only the id and time are readable without the PIN. */
  sealed: Sealed;
  /** Set when the server refused it, so the worker can fix it instead of losing it. */
  problem?: string;
}

export interface FlushResult {
  sent: number;
  failed: number;
  offline: boolean;
}

export type Send = (input: NewActivityInput) => Promise<unknown>;

/**
 * Visits are written to this encrypted outbox first and uploaded when there is signal.
 * Each carries the id the phone gave it, so the server records it once however often it is retried.
 */
export class Outbox {
  constructor(private storage: Storage = localStorage) {}

  list(): OutboxEntry[] {
    try {
      return JSON.parse(this.storage.getItem(OUTBOX_KEY) ?? '[]') as OutboxEntry[];
    } catch {
      return [];
    }
  }

  private write(entries: OutboxEntry[]) {
    this.storage.setItem(OUTBOX_KEY, JSON.stringify(entries));
  }

  async add(key: CryptoKey, input: NewActivityInput, savedAt = new Date()): Promise<void> {
    this.write([...this.list(), { id: input.clientId, savedAt: savedAt.toISOString(), sealed: await seal(key, input) }]);
  }

  async read(key: CryptoKey, id: string): Promise<NewActivityInput | undefined> {
    const entry = this.list().find((e) => e.id === id);
    return entry && open<NewActivityInput>(key, entry.sealed);
  }

  remove(id: string) {
    this.write(this.list().filter((e) => e.id !== id));
  }

  /** Sends oldest first. Stops at the first sign of no connection; keeps refused items with the reason. */
  async flush(key: CryptoKey, send: Send): Promise<FlushResult> {
    let sent = 0;
    let failed = 0;
    for (const entry of this.list()) {
      if (entry.problem) continue;
      try {
        await send(await open<NewActivityInput>(key, entry.sealed));
        this.remove(entry.id);
        sent++;
      } catch (err) {
        if (err instanceof OfflineError || (err instanceof ApiError && err.status >= 500)) return { sent, failed, offline: true };
        failed++;
        const message = err instanceof Error ? err.message : 'Could not be saved.';
        this.write(this.list().map((e) => (e.id === entry.id ? { ...e, problem: message } : e)));
      }
    }
    return { sent, failed, offline: false };
  }
}
