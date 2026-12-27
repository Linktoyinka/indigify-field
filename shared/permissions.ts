import {
  GLOBAL_PERMISSIONS,
  PROGRAMS,
  SCOPED_PERMISSIONS,
  type GlobalPermission,
  type Permission,
  type Program,
  type Role,
  type ScopedPermission,
  type User,
} from './models.js';

export const PERMISSION_LABEL: Record<ScopedPermission | GlobalPermission, string> = {
  'family.view': 'View families and their timeline',
  'activity.create': 'Record visits, notes and direct support',
  'activity.approve': 'Approve direct support over the limit',
  'allowance.pay': 'Pay allowances',
  'person.sensitive.view': 'See SIN and health card numbers',
  'roles.manage': 'Change roles and permissions',
  'audit.view': 'Read the audit trail',
  'access.approve': 'Approve Indigify support access',
};

/** Every permission a role can hold, in display order. */
export const ALL_PERMISSIONS: Permission[] = [
  ...SCOPED_PERMISSIONS.flatMap((p) => PROGRAMS.map((prog) => `${p}:${prog}` as Permission)),
  ...GLOBAL_PERMISSIONS,
];

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (ALL_PERMISSIONS as string[]).includes(value);
}

export function permissionsFor(user: User, roles: Role[]): Permission[] {
  const set = new Set<Permission>();
  for (const id of user.roleIds) roles.find((r) => r.id === id)?.permissions.forEach((p) => set.add(p));
  return [...set];
}

export function can(perms: readonly Permission[], permission: GlobalPermission): boolean;
export function can(perms: readonly Permission[], permission: ScopedPermission, program: Program): boolean;
export function can(perms: readonly Permission[], permission: ScopedPermission | GlobalPermission, program?: Program): boolean {
  return perms.includes((program ? `${permission}:${program}` : permission) as Permission);
}

/** Programs in which the user holds a scoped permission. */
export function programsWith(perms: readonly Permission[], permission: ScopedPermission): Program[] {
  return PROGRAMS.filter((p) => can(perms, permission, p));
}

/** Direct support at or above this amount needs a second person to approve it. */
export const APPROVAL_LIMIT = 250;
