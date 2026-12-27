import type {
  AccessRequest,
  Activity,
  AllowanceArea,
  AuditView,
  FamilySummary,
  FamilyView,
  MyDayItem,
  NewActivityInput,
  Permission,
  Role,
  RolesView,
  Session,
  YoungAdult,
} from '../shared/models';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Thrown when the request never reached the server, so the caller can keep the work for later. */
export class OfflineError extends Error {}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? 'GET',
      headers: init?.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: 'same-origin',
    });
  } catch {
    throw new OfflineError('No connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong.', res.status, data.fields);
  return data as T;
}

export const api = {
  session: () => call<Session>('/session'),
  signInAs: (userId: string) => call<Session>('/session', { method: 'POST', body: { userId } }),
  reset: () => call<Session>('/reset', { method: 'POST' }),

  myDay: (from: Date, to: Date) =>
    call<{ today: MyDayItem[]; approvals: MyDayItem[]; waiting: MyDayItem[] }>(`/my-day?from=${from.toISOString()}&to=${to.toISOString()}`),
  families: (q = '') => call<FamilySummary[]>(`/families${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  family: (id: string) => call<FamilyView>(`/families/${encodeURIComponent(id)}`),
  reveal: (familyId: string, personId: string, field: 'sin' | 'healthCard') =>
    call<{ value: string }>(`/families/${encodeURIComponent(familyId)}/reveal`, { method: 'POST', body: { personId, field } }),

  record: (input: NewActivityInput) => call<{ activity: Activity; duplicate: boolean }>('/activities', { method: 'POST', body: input }),
  decide: (id: string, decision: 'approve' | 'decline') => call<Activity>(`/activities/${id}/decision`, { method: 'POST', body: { decision } }),

  youngAdult: (id: string) => call<YoungAdult & { canPay: boolean }>(`/young-adults/${id}`),
  pay: (id: string, area: AllowanceArea, amount: number) =>
    call<YoungAdult & { canPay: boolean }>(`/young-adults/${id}/payments`, { method: 'POST', body: { area, amount } }),

  roles: () => call<RolesView>('/roles'),
  setPermission: (roleId: string, permission: Permission, granted: boolean) =>
    call<{ role: Role; permissions: Permission[] }>(`/roles/${roleId}`, { method: 'PATCH', body: { permission, granted } }),
  audit: () => call<AuditView[]>('/audit'),

  accessRequests: () => call<AccessRequest[]>('/access-requests'),
  requestAccess: (familyId: string, reason: string, minutes: number) =>
    call<AccessRequest>('/access-requests', { method: 'POST', body: { familyId, reason, minutes } }),
  decideAccess: (id: string, decision: 'approve' | 'deny') =>
    call<AccessRequest>(`/access-requests/${id}/decision`, { method: 'POST', body: { decision } }),
};
