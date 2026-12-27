# Field Companion

A phone-first concept for Child and Family Services workers in the field, built around the way Indigify describes its own data protection: each action is its own permission, sensitive details stay hidden until someone allowed asks for them, every change is recorded with before and after values, Indigify staff can only see a record with time-limited approval, and visit notes work without signal.

**Live demo:** https://indigify-field-concept.vercel.app

Concept by Abdullahi Afolabi. Every family, person and number is made up. Not affiliated with or endorsed by Indigify.

## Try it

1. Choose any 4-digit PIN. It encrypts what the phone stores.
2. **Dana, Prevention worker:** tap **Signal** to pretend you're on a rural road with no coverage, then log the Morin family's home visit from My Day. It's saved on the phone, encrypted. Tap **No signal** again and it uploads, once, and the planned visit is marked done. Dana can't see the SIN numbers, the Hansen family (a First Nation Representative file), or the Morin family's court date.
3. **Lee, Director** (tap the initials to switch): approve Dana's $310 clothing support, show a SIN (each look is recorded), turn on "See SIN and health card numbers" for Prevention workers, and read the audit trail.
4. **Alex, Indigify support:** sees no families at all. Ask for 30 minutes of access to one record for a ticket; Lee approves it under Access; Alex gets a read-only view that ends on its own.
5. **Sam, Post Majority Support:** record allowance payments for Kayla. Payments can't go over the year's budget for that area.

## How it works

| Area | What it does |
| --- | --- |
| Permissions | Each action is a permission (`family.view:prevention`, `activity.approve:pms`, `person.sensitive.view` and so on), grouped into roles. The API checks every request; the screens only hide what the API would refuse anyway. A family outside your programs returns 404, so its existence isn't revealed. |
| Sensitive details | SIN and health card numbers never travel with the family record. Each one is a separate request that needs the permission, is written to the audit trail, and hides itself again after 20 seconds. |
| Audit trail | Who, what, when and why, with before and after values stored encrypted (AES-256-GCM) and only decrypted for people who can read the trail. Removing the last role manager is blocked. |
| Approvals | Direct support of $250 or more needs a second person; you can't approve your own. |
| Support access | Indigify staff hold no permissions. They ask for one record, with a reason and 30 minutes to 2 hours; the Nation's approver decides; access ends on its own and is read-only. |
| Offline | Visits go to an outbox on the phone first, encrypted with a key derived from the PIN (PBKDF2, 210,000 rounds, AES-GCM). The key is only kept in memory, so locking the app, reloading or 5 idle minutes makes stored notes unreadable without the PIN. Uploads go oldest first and carry an id the phone made, so a retry after a dropped connection never records twice. A visit the server refuses is kept with the reason, not lost. |

## Stack

- **Front end:** React 19 and TypeScript, React Router, Vite. No UI library: phone-first CSS with 48 px touch targets.
- **API:** Node.js and Express 5 in TypeScript, deployed as a Vercel function in the Montréal region. Each visitor gets their own in-memory sandbox, so the demo can be reset and nobody sees anyone else's changes. In a real build this would be PostgreSQL behind the API.
- **Shared code:** the models, permission checks and validation in `shared/` are used by both the phone and the API, so they always agree.

## Tests

- 35 Vitest tests (`npm test`): API permissions, hiding and audit (with supertest), idempotent uploads, approvals, support access expiry, the encrypted outbox and PIN check, and React Testing Library tests for the family and visit screens.
- 17 Playwright tests (`npm run test:e2e`): the offline visit flow, the PIN lock, permissions and audit, support access, allowance limits, and axe accessibility checks (WCAG 2.1 AA) on the main screens on phone and desktop.
- GitHub Actions runs the type check, lint, tests, build and Playwright on every push.

## Run it

```
npm install
npm run dev        # http://localhost:5180 (API on 4531)
npm test
npm run test:e2e   # run "npx playwright install chromium" once first
```
