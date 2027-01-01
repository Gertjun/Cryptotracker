import {test, expect} from '@playwright/test';

// The original offline sync test deliberately keeps its immediate reopen.
// These independent controls separate browser teardown from app unlock.
const lockName = 'pwa-core:cpt:unlocked-session';
const password = 'Synthetic W70 session test only';

async function openPair(context, baseURL) {
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin
      ? route.continue() : route.abort());
  const owner = await context.newPage();
  await owner.goto('/index.html');
  await owner.locator('#core-password').fill(password);
  await owner.locator('#core-password-confirm').fill(password);
  await owner.locator('[data-core-action=empty]').click();
  await owner.waitForFunction(() => window.PWACoreV1?.runtime?.isActive() === true);
  await owner.evaluate(() => window.PWACoreV1.vault.flush());
  const other = await context.newPage();
  await other.goto('/index.html');
  await other.locator('#core-unlock-password').fill(password);
  return {owner, other};
}

async function counts(page) {
  return page.evaluate(async name => {
    const {held, pending} = await navigator.locks.query();
    return [held, pending].map(list => list.filter(lock => lock.name === name).length);
  }, lockName);
}

async function unlockOnce(page) {
  await page.locator('#core-unlock-form button[type=submit]').click();
  await page.waitForFunction(() => window.PWACoreV1.runtime.isActive() ||
    document.querySelector('#core-gate-error')?.textContent.trim());
  expect(await page.evaluate(() => window.PWACoreV1.runtime.isActive())).toBe(true);
  expect(await counts(page)).toEqual([1, 0]);
}

test('W70: een bezette sessie weigert een tweede schrijver', async ({context, baseURL}) => {
  const {owner, other} = await openPair(context, baseURL);
  const before = await owner.evaluate(() => localStorage.getItem('cpt:vault') !== null);
  expect(before).toBe(true);
  await other.locator('#core-unlock-form button[type=submit]').click();
  await expect(other.locator('#core-gate-error')).toContainText('ander tabblad');
  expect(await other.evaluate(() => window.PWACoreV1.runtime.isActive())).toBe(false);
  expect(await owner.evaluate(() => window.PWACoreV1.runtime.isActive())).toBe(true);
  expect(await counts(owner)).toEqual([1, 0]);
});

test('W70: expliciet vergrendelen geeft de sessie vrij', async ({context, baseURL}) => {
  const {owner, other} = await openPair(context, baseURL);
  expect(await counts(other)).toEqual([1, 0]);
  await owner.evaluate(() => window.PWACoreV1.runtime.lock());
  expect(await counts(other)).toEqual([0, 0]);
  await unlockOnce(other);
});

test('W70: browser geeft de sessie vrij na sluiten zonder expliciete lock', async ({context, baseURL}) => {
  const {owner, other} = await openPair(context, baseURL);
  expect(await counts(other)).toEqual([1, 0]);
  await owner.close();
  // Test-only witness. No force, polling, sleeps, repeated unlock or app writes.
  // Timeout or a permanently held lock must fail this control.
  const heldAtClose = await other.evaluate(async name => {
    const {held} = await navigator.locks.query();
    await navigator.locks.request(name, {
      mode: 'exclusive', signal: AbortSignal.timeout(5000)
    }, () => {});
    return held.filter(lock => lock.name === name).length;
  }, lockName);
  console.log('W70_LOCK_AT_CLOSE', heldAtClose);
  expect([0, 1]).toContain(heldAtClose);
  expect(await counts(other)).toEqual([0, 0]);
  await unlockOnce(other);
});
