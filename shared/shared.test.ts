import { describe, expect, it } from 'vitest';
import { can, permissionsFor, programsWith } from './permissions.js';
import { checkAllowancePayment, maskNumber, validateActivity } from './validation.js';

const now = new Date('2026-12-27T15:00:00Z');
const base = {
  clientId: 'dev-abcdefgh',
  familyId: 'f-morin',
  program: 'prevention' as const,
  kind: 'home-visit' as const,
  at: '2026-12-27T14:00:00Z',
  note: 'Visit went well.',
};

describe('validateActivity', () => {
  it('accepts a normal visit', () => {
    expect(validateActivity(base, now)).toEqual({});
  });

  it('refuses visits in the future but allows planned court dates', () => {
    expect(validateActivity({ ...base, at: '2026-12-28T10:00:00Z' }, now).at).toMatch(/future/);
    expect(validateActivity({ ...base, kind: 'court-date', at: '2026-12-28T10:00:00Z' }, now)).toEqual({});
  });

  it('requires amount, category and funding for direct support', () => {
    const e = validateActivity({ ...base, kind: 'direct-support', note: '' }, now);
    expect(Object.keys(e).sort()).toEqual(['amount', 'category', 'funding']);
    expect(validateActivity({ ...base, kind: 'direct-support', amount: 12.345, category: 'groceries', funding: 'Band support' }, now).amount).toMatch(/cents/);
    expect(validateActivity({ ...base, kind: 'direct-support', amount: 9000, category: 'groceries', funding: 'Band support' }, now).amount).toMatch(/limited/);
  });

  it('needs a device reference so uploads can be retried safely', () => {
    expect(validateActivity({ ...base, clientId: '' }, now).form).toBeDefined();
  });
});

describe('allowances', () => {
  it('blocks a payment over what is left', () => {
    expect(checkAllowancePayment({ area: 'housing', budget: 9600, paid: 7800 }, 1800)).toBeNull();
    expect(checkAllowancePayment({ area: 'housing', budget: 9600, paid: 7800 }, 1801)).toMatch(/\$1,800/);
  });
});

describe('permissions', () => {
  const roles = [
    { id: 'a', name: 'A', permissions: ['family.view:prevention' as const, 'audit.view' as const] },
    { id: 'b', name: 'B', permissions: ['family.view:pms' as const] },
  ];
  it('combines roles and checks scoped and global permissions', () => {
    const perms = permissionsFor({ id: 'u', name: 'U', title: '', roleIds: ['a', 'b'] }, roles);
    expect(can(perms, 'family.view', 'pms')).toBe(true);
    expect(can(perms, 'family.view', 'fnr')).toBe(false);
    expect(can(perms, 'audit.view')).toBe(true);
    expect(programsWith(perms, 'family.view')).toEqual(['prevention', 'pms']);
  });
});

describe('maskNumber', () => {
  it('keeps only the last three digits', () => {
    expect(maskNumber('046 454 286')).toBe('*** *** 286');
  });
});
