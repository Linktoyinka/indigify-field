/** Programs inside a Nation's Child & Family Services or Family Wellness department. */
export const PROGRAMS = ['prevention', 'fnr', 'pms'] as const;
export type Program = (typeof PROGRAMS)[number];

export const PROGRAM_LABEL: Record<Program, string> = {
  prevention: 'Prevention',
  fnr: 'First Nation Representative',
  pms: 'Post Majority Support',
};

/**
 * Every action is its own permission. Program-scoped permissions are granted per program,
 * written as "family.view:prevention"; department-wide ones have no suffix.
 */
export const SCOPED_PERMISSIONS = ['family.view', 'activity.create', 'activity.approve', 'allowance.pay'] as const;
export const GLOBAL_PERMISSIONS = ['person.sensitive.view', 'roles.manage', 'audit.view', 'access.approve'] as const;
export type ScopedPermission = (typeof SCOPED_PERMISSIONS)[number];
export type GlobalPermission = (typeof GLOBAL_PERMISSIONS)[number];
export type Permission = GlobalPermission | `${ScopedPermission}:${Program}`;

export interface Role {
  id: string;
  name: string;
  permissions: Permission[];
}

export interface User {
  id: string;
  name: string;
  title: string;
  roleIds: string[];
  /** Indigify staff: no general access, only time-limited grants a Nation approver signs off. */
  vendorStaff?: boolean;
}

export interface Person {
  id: string;
  name: string;
  relation: string;
  birthYear: number;
  /** Sensitive details. The API strips them unless the user holds person.sensitive.view. */
  sin?: string;
  healthCard?: string;
}

export interface SensitiveMask {
  sin: boolean;
  healthCard: boolean;
}

export interface Goal {
  id: string;
  text: string;
  done: boolean;
}

export const ACTIVITY_KINDS = ['home-visit', 'phone-call', 'office-visit', 'direct-support', 'court-date'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  'home-visit': 'Home visit',
  'phone-call': 'Phone call',
  'office-visit': 'Office visit',
  'direct-support': 'Direct support',
  'court-date': 'Court date',
};

export const SUPPORT_CATEGORIES = ['groceries', 'transportation', 'clothing', 'utilities', 'cultural-activity'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const FUNDING_SOURCES = ['Prevention (ISC)', 'Band support', 'Jordan’s Principle'] as const;
export type FundingSource = (typeof FUNDING_SOURCES)[number];

export type ActivityStatus = 'recorded' | 'needs-approval' | 'approved' | 'declined' | 'scheduled';

export interface Activity {
  id: string;
  /** Set by the phone that created it, so a retried upload never records twice. */
  clientId?: string;
  familyId: string;
  program: Program;
  kind: ActivityKind;
  /** ISO date-time the activity happened, or is planned for. */
  at: string;
  note: string;
  amount?: number;
  category?: SupportCategory;
  funding?: FundingSource;
  status: ActivityStatus;
  by: string;
  approvedBy?: string;
}

export interface Family {
  id: string;
  name: string;
  community: string;
  programs: Program[];
  members: Person[];
  plan?: { program: Program; goals: Goal[]; nextReview: string };
}

export const ALLOWANCE_AREAS = ['education', 'housing', 'transportation', 'living'] as const;
export type AllowanceArea = (typeof ALLOWANCE_AREAS)[number];

export interface Allowance {
  area: AllowanceArea;
  budget: number;
  paid: number;
}

export interface YoungAdult {
  id: string;
  familyId: string;
  name: string;
  age: number;
  city: string;
  goals: Goal[];
  allowances: Allowance[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  action: string;
  target: string;
  /** Before and after values, readable only by audit viewers (stored encrypted on the server). */
  before?: string;
  after?: string;
  reason?: string;
}

export type AccessStatus = 'pending' | 'approved' | 'denied' | 'expired';

export interface AccessRequest {
  id: string;
  requestedBy: string;
  familyId: string;
  reason: string;
  minutes: number;
  status: AccessStatus;
  createdAt: string;
  decidedBy?: string;
  expiresAt?: string;
}

/** What the API returns for a family: sensitive fields removed and other programs' activities hidden. */
export interface FamilyView extends Omit<Family, 'members'> {
  members: (Omit<Person, 'sin' | 'healthCard'> & { has: SensitiveMask; sin?: string; healthCard?: string })[];
  timeline: Activity[];
  hiddenEntries: number;
  canSeeSensitive: boolean;
  canLog: Program[];
}

export interface Session {
  user: User;
  permissions: Permission[];
  users: User[];
}

export interface NewActivityInput {
  clientId: string;
  familyId: string;
  program: Program;
  kind: ActivityKind;
  at: string;
  note: string;
  amount?: number;
  category?: SupportCategory;
  funding?: FundingSource;
  /** When logging a visit that was planned in My Day, the planned activity it completes. */
  scheduledId?: string;
}

export interface MyDayItem extends Activity {
  familyName: string;
}

export interface FamilySummary {
  id: string;
  name: string;
  community: string;
  programs: Program[];
  members: number;
  next?: { at: string; kind: ActivityKind };
  grantExpiresAt?: string;
}

export interface RolesView {
  roles: Role[];
  users: { id: string; name: string; title: string; roleIds: string[] }[];
}

export interface AuditView extends Omit<AuditEntry, 'before' | 'after'> {
  actorName: string;
  before?: unknown;
  after?: unknown;
}
