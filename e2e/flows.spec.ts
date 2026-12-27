import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function unlock(page: Page, path = '/') {
  await page.goto(path);
  await page.getByLabel('4-digit PIN').fill('2468');
  await page.getByRole('button', { name: /Set PIN and continue|Unlock/ }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name });

async function signInAs(page: Page, name: RegExp) {
  await page.getByRole('button', { name: /Switch role/ }).click();
  await page.getByRole('group', { name: 'Try the demo as' }).getByRole('button', { name }).click();
}

test('a visit logged with no signal is kept encrypted and uploads once the signal is back @desktop', async ({ page }) => {
  await unlock(page);
  await expect(page.getByRole('heading', { name: 'Hello, Dana' })).toBeVisible();

  await page.getByRole('button', { name: 'Signal' }).click();
  await expect(page.getByRole('button', { name: 'No signal' })).toBeVisible();

  const thomas = page.getByRole('listitem').filter({ hasText: 'Thomas family' }).first();
  await thomas.getByRole('link', { name: 'Log it' }).click();
  await page.getByLabel('Note').fill('Rent plan agreed with the landlord; first payment Friday.');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('status').filter({ hasText: '1 visit is saved on this phone, encrypted' })).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('field:outbox'));
  expect(stored).not.toContain('landlord');

  await page.getByRole('button', { name: 'No signal' }).click();
  await expect(page.getByText('Your saved visit was uploaded.')).toBeVisible();
  await expect(page.getByText('Rent plan agreed with the landlord; first payment Friday.')).toBeVisible();
  await nav(page, 'My Day').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Thomas family' })).toHaveCount(1); // only the approval request remains
});

test('the app locks, and a wrong PIN is refused', async ({ page }) => {
  await unlock(page);
  await page.getByRole('button', { name: 'Lock the app' }).click();
  await page.getByLabel('4-digit PIN').fill('1111');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('alert')).toContainText('That PIN didn’t match. 4 tries left.');
  await page.getByLabel('4-digit PIN').fill('2468');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Dana' })).toBeVisible();
});

test('a worker sees only their program; the director turns on SIN access and it is audited @desktop', async ({ page }) => {
  await unlock(page, '/families');
  await expect(page.getByRole('link', { name: /Hansen family/ })).toHaveCount(0);
  await page.getByRole('link', { name: /Morin family/ }).click();
  await expect(page.getByText('Hidden for your role').first()).toBeVisible();
  await expect(page.getByText(/1 entry belongs to a program you’re not part of/)).toBeVisible();

  await signInAs(page, /Lee M\./);
  await nav(page, 'Access').click();
  const sinSwitch = page.getByRole('switch', { name: /See SIN and health card numbers/ }).first();
  await sinSwitch.click();
  await expect(sinSwitch).toBeChecked();
  await page.getByRole('tab', { name: 'Audit trail' }).click();
  await expect(page.getByRole('listitem').first()).toContainText('Turned on a permission');
  await expect(page.getByRole('listitem').first()).toContainText('+ person.sensitive.view');

  await signInAs(page, /Dana R\./);
  await nav(page, 'Families').click();
  await page.getByRole('link', { name: /Morin family/ }).click();
  await page.getByRole('button', { name: 'Show SIN' }).click();
  await expect(page.getByText('046 454 286')).toBeVisible();
});

test('Indigify support sees nothing until the director approves time-limited access', async ({ page }) => {
  await unlock(page);
  await signInAs(page, /Alex P\./);
  await nav(page, 'Families').click();
  await expect(page.getByText(/Indigify staff can’t browse records/)).toBeVisible();

  await nav(page, 'Support').click();
  const ticket = page.getByRole('listitem').filter({ hasText: 'Ticket #1042' });
  await ticket.getByRole('button', { name: 'Ask for access to this record' }).click();
  await ticket.getByLabel('Why you need to see it').fill('Worker reports the signed plan PDF will not open.');
  await ticket.getByRole('button', { name: 'Ask for access' }).click();
  await expect(ticket.getByText('Access pending')).toBeVisible();

  await signInAs(page, /Lee M\./);
  await nav(page, 'Access').click();
  await page.getByRole('tab', { name: 'Support access' }).click();
  await page.getByRole('button', { name: 'Approve' }).click();

  await signInAs(page, /Alex P\./);
  await page.getByRole('listitem').filter({ hasText: 'Ticket #1042' }).getByRole('link', { name: 'Open the record' }).click();
  await expect(page.getByRole('heading', { name: 'Morin family' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Log a visit/ })).toHaveCount(0);
});

test('allowance payments cannot go over the year’s budget', async ({ page }) => {
  await unlock(page);
  await signInAs(page, /Sam T\./);
  await nav(page, 'Families').click();
  await page.getByRole('link', { name: /Delorme family/ }).click();
  await page.getByRole('link', { name: /Plan and allowances for Kayla/ }).click();
  await page.getByLabel('Allowance', { exact: true }).selectOption('transportation');
  await page.getByLabel('Amount (CAD)').fill('1000');
  await page.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByRole('alert')).toContainText('Only $900 is left');
  await page.getByLabel('Amount (CAD)').fill('150');
  await page.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('$750 of $1,500')).toBeVisible();
});

for (const [name, path, who] of [
  ['My Day', '/', null],
  ['family', '/families/f-morin', null],
  ['log form', '/families/f-morin/log', null],
  ['access', '/admin', /Lee M\./],
  ['allowances', '/young-adults/ya-kayla', /Sam T\./],
] as const) {
  test(`no accessibility violations: ${name} @desktop`, async ({ page }) => {
    await unlock(page);
    if (who) await signInAs(page, who);
    await unlock(page, path);
    await page.locator('h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}
