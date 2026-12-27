// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { NewActivityInput } from '../../shared/models';
import { ApiError, OfflineError } from '../api';
import { Outbox, OUTBOX_KEY } from './outbox';
import { checkKey, deriveKey, makeCheck, newSalt } from './vault';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

const visit = (id: string): NewActivityInput => ({
  clientId: id,
  familyId: 'f-morin',
  program: 'prevention',
  kind: 'home-visit',
  at: '2026-12-27T14:00:00Z',
  note: 'Jessica starts the new job Monday.',
});

const salt = newSalt();
const keyPromise = deriveKey('2468', salt);

describe('vault', () => {
  it('tells the right PIN from a wrong one', async () => {
    const key = await keyPromise;
    const check = await makeCheck(key);
    expect(await checkKey(key, check)).toBe(true);
    expect(await checkKey(await deriveKey('1111', salt), check)).toBe(false);
  });
});

describe('outbox', () => {
  it('stores visits encrypted, never as readable text', async () => {
    const storage = new MemoryStorage();
    const box = new Outbox(storage as unknown as Storage);
    await box.add(await keyPromise, visit('dev-aaaaaaaa'));
    const raw = storage.getItem(OUTBOX_KEY)!;
    expect(raw).not.toContain('Jessica');
    expect(raw).not.toContain('f-morin');
    expect(await box.read(await keyPromise, 'dev-aaaaaaaa')).toEqual(visit('dev-aaaaaaaa'));
    await expect(box.read(await deriveKey('9999', salt), 'dev-aaaaaaaa')).rejects.toThrow();
  });

  it('sends oldest first and keeps the rest when the signal drops', async () => {
    const storage = new MemoryStorage();
    const box = new Outbox(storage as unknown as Storage);
    const key = await keyPromise;
    await box.add(key, visit('dev-11111111'));
    await box.add(key, visit('dev-22222222'));
    await box.add(key, visit('dev-33333333'));
    const send = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new OfflineError('No connection.'));
    expect(await box.flush(key, send)).toEqual({ sent: 1, failed: 0, offline: true });
    expect(send.mock.calls[0][0].clientId).toBe('dev-11111111');
    expect(box.list().map((e) => e.id)).toEqual(['dev-22222222', 'dev-33333333']);
  });

  it('keeps a refused visit with the reason instead of losing it, and moves on', async () => {
    const storage = new MemoryStorage();
    const box = new Outbox(storage as unknown as Storage);
    const key = await keyPromise;
    await box.add(key, visit('dev-44444444'));
    await box.add(key, visit('dev-55555555'));
    const send = vi.fn().mockRejectedValueOnce(new ApiError('Your role can’t record activities for this program.', 403)).mockResolvedValueOnce({});
    expect(await box.flush(key, send)).toEqual({ sent: 1, failed: 1, offline: false });
    expect(box.list()).toHaveLength(1);
    expect(box.list()[0]).toMatchObject({ id: 'dev-44444444', problem: 'Your role can’t record activities for this program.' });
    // Already-flagged items are skipped on the next run.
    send.mockClear();
    await box.flush(key, send);
    expect(send).not.toHaveBeenCalled();
  });

  it('treats a server error as "try again later"', async () => {
    const storage = new MemoryStorage();
    const box = new Outbox(storage as unknown as Storage);
    const key = await keyPromise;
    await box.add(key, visit('dev-66666666'));
    const result = await box.flush(key, vi.fn().mockRejectedValue(new ApiError('Something went wrong on our side.', 503)));
    expect(result.offline).toBe(true);
    expect(box.list()[0].problem).toBeUndefined();
  });
});
