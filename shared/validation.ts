import {
  ACTIVITY_KINDS,
  FUNDING_SOURCES,
  PROGRAMS,
  SUPPORT_CATEGORIES,
  type Allowance,
  type NewActivityInput,
} from './models.js';

export const LIMITS = { note: 2000, amount: 5000 } as const;

export type Errors = Partial<Record<keyof NewActivityInput | 'form', string>>;

/** Shared by the phone (before saving) and the API (before recording), so both say the same thing. */
export function validateActivity(input: Partial<NewActivityInput>, now: Date = new Date()): Errors {
  const errors: Errors = {};
  if (!input.clientId || !/^[\w-]{8,64}$/.test(input.clientId)) errors.form = 'Missing a device reference. Try again.';
  if (!input.familyId) errors.familyId = 'Choose a family.';
  if (!input.program || !PROGRAMS.includes(input.program)) errors.program = 'Choose a program.';
  if (!input.kind || !ACTIVITY_KINDS.includes(input.kind)) errors.kind = 'Choose what happened.';

  const at = input.at ? new Date(input.at) : null;
  if (!at || Number.isNaN(at.getTime())) errors.at = 'Enter when it happened.';
  else if (input.kind !== 'court-date' && at.getTime() > now.getTime() + 5 * 60_000) errors.at = 'This can’t be in the future.';

  const note = (input.note ?? '').trim();
  if (input.kind !== 'direct-support' && note.length < 3) errors.note = 'Add a short note about what happened.';
  if (note.length > LIMITS.note) errors.note = `Keep the note under ${LIMITS.note} characters.`;

  if (input.kind === 'direct-support') {
    const amount = input.amount;
    if (amount === undefined || !Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter the amount.';
    else if (amount > LIMITS.amount) errors.amount = `Direct support is limited to $${LIMITS.amount.toLocaleString('en-CA')} at a time.`;
    else if (Math.round(amount * 100) !== amount * 100) errors.amount = 'Use dollars and cents only.';
    if (!input.category || !SUPPORT_CATEGORIES.includes(input.category)) errors.category = 'Choose what the support is for.';
    if (!input.funding || !FUNDING_SOURCES.includes(input.funding)) errors.funding = 'Choose the funding source.';
  }
  return errors;
}

export const hasErrors = (e: Errors) => Object.keys(e).length > 0;

/** Returns an error when a payment would take an allowance over its budget for the year. */
export function checkAllowancePayment(allowance: Allowance | undefined, amount: number): string | null {
  if (!allowance) return 'That allowance is not on this plan.';
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter the amount.';
  const left = allowance.budget - allowance.paid;
  if (amount > left) return `Only $${left.toLocaleString('en-CA')} is left in this allowance for the year.`;
  return null;
}

/** Masks all but the last three digits, e.g. "*** *** 789". */
export function maskNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.slice(0, -3).replace(/\d/g, '*').replace(/(.{3})/g, '$1 ').trimEnd() + ' ' + digits.slice(-3);
}

export function money(value: number): string {
  return value.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: value % 1 ? 2 : 0 });
}
