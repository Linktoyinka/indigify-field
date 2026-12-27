import { ACTIVITY_LABEL, PROGRAM_LABEL, type ActivityKind, type Program } from '../shared/models';

export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });

export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86_400_000);
  const t = time(iso);
  if (days === 0) return `Today, ${t}`;
  if (days === -1) return `Yesterday, ${t}`;
  if (days === 1) return `Tomorrow, ${t}`;
  return `${d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })}, ${t}`;
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Value for a datetime-local input, in the phone's own time zone. */
export function localInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const kindLabel = (k: ActivityKind) => ACTIVITY_LABEL[k];
export const programLabel = (p: Program) => PROGRAM_LABEL[p];
export const shortProgram: Record<Program, string> = { prevention: 'Prevention', fnr: 'Representative', pms: 'Post Majority' };

export function newClientId(): string {
  return `dev-${crypto.randomUUID()}`;
}
