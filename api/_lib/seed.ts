import type { AccessRequest, Activity, Family, Role, User, YoungAdult } from '../../shared/models.js';
import { ALL_PERMISSIONS } from '../../shared/permissions.js';

export interface SeedData {
  roles: Role[];
  users: User[];
  families: Family[];
  activities: Activity[];
  youngAdults: YoungAdult[];
  accessRequests: AccessRequest[];
}

export const DEMO_USER_IDS = ['u-dana', 'u-sam', 'u-lee', 'u-alex'] as const;

/** All people, families and numbers here are made up. */
export function buildSeed(now: Date): SeedData {
  const day = (offset: number, h: number, m = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  const roles: Role[] = [
    { id: 'prevention-worker', name: 'Prevention worker', permissions: ['family.view:prevention', 'activity.create:prevention'] },
    { id: 'pms-worker', name: 'Post Majority Support worker', permissions: ['family.view:pms', 'activity.create:pms', 'allowance.pay:pms'] },
    { id: 'representative', name: 'First Nation Representative', permissions: ['family.view:fnr', 'activity.create:fnr'] },
    { id: 'director', name: 'Director', permissions: [...ALL_PERMISSIONS] },
  ];

  const users: User[] = [
    { id: 'u-dana', name: 'Dana R.', title: 'Prevention worker', roleIds: ['prevention-worker'] },
    { id: 'u-sam', name: 'Sam T.', title: 'Post Majority Support worker', roleIds: ['pms-worker'] },
    { id: 'u-lee', name: 'Lee M.', title: 'Director, Child & Family Services', roleIds: ['director'] },
    { id: 'u-alex', name: 'Alex P.', title: 'Indigify support', roleIds: [], vendorStaff: true },
  ];

  const families: Family[] = [
    {
      id: 'f-morin',
      name: 'Morin family',
      community: 'Demo First Nation',
      programs: ['prevention', 'fnr'],
      members: [
        { id: 'p-jessica', name: 'Jessica Morin', relation: 'Mom', birthYear: 1994, sin: '046 454 286', healthCard: '771 204 539' },
        { id: 'p-mary', name: 'Mary Morin', relation: 'Grandma', birthYear: 1961, healthCard: '563 118 920' },
        { id: 'p-tyler', name: 'Tyler', relation: 'Son', birthYear: 2015, healthCard: '904 337 612' },
        { id: 'p-ava', name: 'Ava', relation: 'Daughter', birthYear: 2018, healthCard: '904 337 640' },
        { id: 'p-noah', name: 'Noah', relation: 'Son', birthYear: 2022, healthCard: '904 337 688' },
      ],
      plan: {
        program: 'prevention',
        nextReview: day(21, 10),
        goals: [
          { id: 'g1', text: 'Kids at school every day this term', done: false },
          { id: 'g2', text: 'Mom starts the parenting circle on Thursdays', done: true },
          { id: 'g3', text: 'Grocery support until the new job’s first pay', done: false },
        ],
      },
    },
    {
      id: 'f-thomas',
      name: 'Thomas family',
      community: 'Demo First Nation',
      programs: ['prevention'],
      members: [
        { id: 'p-rachel', name: 'Rachel Thomas', relation: 'Mom', birthYear: 1989, sin: '130 692 544', healthCard: '612 845 301' },
        { id: 'p-eli', name: 'Eli', relation: 'Son', birthYear: 2012, healthCard: '612 845 329' },
      ],
      plan: {
        program: 'prevention',
        nextReview: day(9, 13),
        goals: [
          { id: 'g4', text: 'Eli joins the after-school culture program', done: true },
          { id: 'g5', text: 'Rent back on track by spring', done: false },
        ],
      },
    },
    {
      id: 'f-delorme',
      name: 'Delorme family',
      community: 'Demo First Nation',
      programs: ['pms'],
      members: [{ id: 'p-kayla', name: 'Kayla Delorme', relation: 'Young adult', birthYear: 2006, sin: '527 965 120', healthCard: '480 112 776' }],
    },
    {
      id: 'f-hansen',
      name: 'Hansen family',
      community: 'Demo First Nation',
      programs: ['fnr'],
      members: [{ id: 'p-joe', name: 'Joe Hansen', relation: 'Dad', birthYear: 1986, sin: '193 456 787', healthCard: '305 778 214' }],
    },
  ];

  const activities: Activity[] = [
    { id: 'a1', familyId: 'f-morin', program: 'prevention', kind: 'home-visit', at: day(-14, 10), note: 'First visit with Jessica and Mary. Talked through what support would help most.', status: 'recorded', by: 'u-dana' },
    { id: 'a2', familyId: 'f-morin', program: 'prevention', kind: 'direct-support', at: day(-7, 11), note: 'Groceries for the week.', amount: 150, category: 'groceries', funding: 'Prevention (ISC)', status: 'recorded', by: 'u-dana' },
    { id: 'a3', familyId: 'f-morin', program: 'fnr', kind: 'court-date', at: day(3, 13, 30), note: 'Hearing, child protection matter. Representative attending for the Nation.', status: 'scheduled', by: 'u-lee' },
    { id: 'a4', familyId: 'f-morin', program: 'prevention', kind: 'phone-call', at: day(-2, 15), note: 'Jessica starts the new job Monday. Kids doing well at school.', status: 'recorded', by: 'u-dana' },
    { id: 'a5', familyId: 'f-morin', program: 'prevention', kind: 'home-visit', at: day(0, 10), note: 'Check in on school attendance and groceries.', status: 'scheduled', by: 'u-dana' },
    { id: 'a6', familyId: 'f-thomas', program: 'prevention', kind: 'phone-call', at: day(0, 14), note: 'Follow up on the rent arrears plan.', status: 'scheduled', by: 'u-dana' },
    { id: 'a7', familyId: 'f-thomas', program: 'prevention', kind: 'direct-support', at: day(-4, 16), note: 'Winter boots and jacket for Eli.', amount: 310, category: 'clothing', funding: 'Band support', status: 'needs-approval', by: 'u-dana' },
    { id: 'a8', familyId: 'f-delorme', program: 'pms', kind: 'phone-call', at: day(0, 11, 30), note: 'Monthly check-in: classes, rent and the bus pass.', status: 'scheduled', by: 'u-sam' },
    { id: 'a9', familyId: 'f-hansen', program: 'fnr', kind: 'court-date', at: day(8, 9, 30), note: 'Case conference with the agency.', status: 'scheduled', by: 'u-lee' },
  ];

  const youngAdults: YoungAdult[] = [
    {
      id: 'ya-kayla',
      familyId: 'f-delorme',
      name: 'Kayla Delorme',
      age: 20,
      city: 'Saskatoon',
      goals: [
        { id: 'g6', text: 'Finish first year of the business admin diploma', done: false },
        { id: 'g7', text: 'Own lease in her name', done: true },
        { id: 'g8', text: 'Part-time job near campus', done: false },
      ],
      allowances: [
        { area: 'education', budget: 6000, paid: 4200 },
        { area: 'housing', budget: 9600, paid: 7800 },
        { area: 'transportation', budget: 1500, paid: 600 },
        { area: 'living', budget: 3000, paid: 1750 },
      ],
    },
  ];

  return { roles, users, families, activities, youngAdults, accessRequests: [] };
}
