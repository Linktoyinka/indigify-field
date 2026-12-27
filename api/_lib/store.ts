import { randomUUID } from 'node:crypto';
import type { AuditEntry } from '../../shared/models.js';
import { buildSeed, type SeedData } from './seed.js';

/** Audit entries as stored: before and after are sealed strings. */
export type StoredAudit = AuditEntry;

export interface Sandbox extends SeedData {
  id: string;
  lastSeen: number;
  audit: StoredAudit[];
  seq: number;
}

const MAX_SANDBOXES = 500;
const IDLE_MS = 6 * 60 * 60 * 1000;

/**
 * One in-memory sandbox per visitor, so everyone can try every role without seeing anyone
 * else's changes. Serverless instances may be recycled; a missing sandbox is simply reseeded.
 */
export class SandboxStore {
  private sandboxes = new Map<string, Sandbox>();

  constructor(private clock: () => Date = () => new Date()) {}

  get size(): number {
    return this.sandboxes.size;
  }

  create(id: string = randomUUID()): Sandbox {
    const sandbox: Sandbox = { id, lastSeen: this.clock().getTime(), audit: [], seq: 1, ...buildSeed(this.clock()) };
    this.sandboxes.set(id, sandbox);
    this.evict();
    return sandbox;
  }

  get(id: string | undefined): { sandbox: Sandbox; created: boolean } {
    if (id) {
      const existing = this.sandboxes.get(id);
      if (existing) {
        existing.lastSeen = this.clock().getTime();
        this.sandboxes.delete(id);
        this.sandboxes.set(id, existing);
        return { sandbox: existing, created: false };
      }
      if (/^[0-9a-f-]{36}$/.test(id)) return { sandbox: this.create(id), created: true };
    }
    return { sandbox: this.create(), created: true };
  }

  reset(id: string): Sandbox {
    this.sandboxes.delete(id);
    return this.create(id);
  }

  private evict(): void {
    const now = this.clock().getTime();
    for (const [id, s] of this.sandboxes) if (now - s.lastSeen > IDLE_MS) this.sandboxes.delete(id);
    while (this.sandboxes.size > MAX_SANDBOXES) {
      const oldest = this.sandboxes.keys().next().value;
      if (oldest === undefined) break;
      this.sandboxes.delete(oldest);
    }
  }
}
