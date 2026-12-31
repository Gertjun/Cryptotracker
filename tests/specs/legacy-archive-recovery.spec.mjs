import { test, expect } from '@playwright/test';

const password = 'synthetic-test-password';

async function prepareRecovery(page) {
  await page.addInitScript(() => {
  if (localStorage.getItem('cpt.lock') === null) {
    localStorage.setItem('cpt.lock', JSON.stringify({
      pw: null,
      pks: [],
      autoLock: 5
    }));
  }
});

  await page.route('https://api.github.com/**', route =>
    route.abort()
  );

  await page.goto('/index.html');

  await expect(page.locator('#core-gate')).toContainText(
    'Crypto Portfolio herstellen'
  );

  const archive = await page.evaluate(async password => {
    const { buildLegacyArchive } =
      await import('/js/legacy-archive.js');

    const raw = crypto.getRandomValues(new Uint8Array(32));
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await importAes(raw);

    try {
      const wrapped = await aesEnc(
        await deriveKey(password, salt, 600000),
        raw
      );

      const vault = await aesEnc(
        key,
        new TextEncoder().encode(JSON.stringify({
          data: { v: 1, txs: [] }
        }))
      );

      const charts = await aesEnc(
        key,
        new TextEncoder().encode('{}')
      );

      const values = {
        'cpt.lock': JSON.stringify({
          pw: {
            ...wrapped,
            salt: bufToB64(salt),
            it: 600000
          },
          pks: [],
          autoLock: 5
        }),
        'cpt.vault': JSON.stringify(vault),
        'cpt.vcharts': JSON.stringify(charts)
      };

      return buildLegacyArchive({
        getItem: key => values[key] ?? null
      });
    } finally {
      raw.fill(0);
    }
  }, password);

  await page.getByText(
    'Oud versleuteld archief herstellen',
    { exact: true }
  ).click();

  return archive;
}

async function selectArchive(page, archive) {
  await page.locator('#core-archive-file').setInputFiles({
    name: 'synthetic-archive.enc.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(archive))
  });
}

async function readStorage(page) {
  return page.evaluate(() =>
    Object.fromEntries(
      Object.keys(localStorage).sort().map(key => [
        key, localStorage.getItem(key)
      ])
    )
  );
}

test('geldig archief controleren zonder opslagwijziging',
  async ({ page }) => {
    const archive = await prepareRecovery(page);
    const before = await readStorage(page);

    await selectArchive(page, archive);
    await page.locator('#core-archive-password').fill(password);
    await page.locator('[data-core-action=verify-archive]').click();

    await expect(
      page.locator('#core-archive-result')
    ).toContainText('Archief gecontroleerd');

    await expect(
      page.locator('#core-archive-password')
    ).toHaveValue('');

    expect(await readStorage(page)).toEqual(before);
  }
);

test('verkeerd wachtwoord wijzigt geen opslag',
  async ({ page }) => {
    const archive = await prepareRecovery(page);
    const before = await readStorage(page);

    await selectArchive(page, archive);
    await page.locator('#core-archive-password').fill('incorrect');
    await page.locator('[data-core-action=verify-archive]').click();

    await expect(
      page.locator('#core-gate-error')
    ).not.toBeEmpty();

    await expect(
      page.locator('#core-archive-result')
    ).toBeEmpty();

    await expect(
      page.locator('#core-archive-password')
    ).toHaveValue('');

    expect(await readStorage(page)).toEqual(before);
  }
);

test('beschadigd archief wijzigt geen opslag',
  async ({ page }) => {
    const archive = await prepareRecovery(page);
    const before = await readStorage(page);

    archive.entries.find(
      entry => entry.key === 'cpt.vault'
    ).value += 'corrupt';

    await selectArchive(page, archive);
    await page.locator('#core-archive-password').fill(password);
    await page.locator('[data-core-action=verify-archive]').click();

    await expect(
      page.locator('#core-gate-error')
    ).toContainText('integriteitscontrole');

    expect(await readStorage(page)).toEqual(before);
  }
);
async function prepareRestorableArchive(page) {
  const archive = await prepareRecovery(page);

  await page.evaluate(archive => {
    const lock = archive.entries.find(
      entry => entry.key === 'cpt.lock'
    );

    localStorage.setItem('cpt.lock', lock.value);
  }, archive);

  await page.evaluate(async () => {
  await navigator.serviceWorker.register('/sw.js', {
    updateViaCache: 'none'
  });
});

await expect.poll(
  () => page.evaluate(
    () => Boolean(navigator.serviceWorker.controller)
  ),
  { timeout: 10000 }
).toBe(true);

  await selectArchive(page, archive);

  return archive;
}
test('archief herstellen na expliciete bevestiging',
  async ({ page }) => {
    const archive = await prepareRestorableArchive(page);
    const before = await readStorage(page);

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#core-archive-password').fill(password);

    await page.locator(
      '[data-core-action=restore-archive]'
    ).click();

    await expect(
      page.locator('#core-archive-result')
    ).toContainText('De oude versleutelde kluis is hersteld');

    const expected = { ...before };

    for (const entry of archive.entries) {
      expected[entry.key] = entry.value;
    }

    expect(await readStorage(page)).toEqual(expected);

    await expect(
      page.locator('#core-archive-password')
    ).toHaveValue('');

    await expect(
      page.locator('[data-core-action=restore-archive]')
    ).toBeHidden();
  }
);

test('annuleren van herstel wijzigt geen opslag',
  async ({ page }) => {
    await prepareRestorableArchive(page);

    const before = await readStorage(page);

    page.once('dialog', dialog => dialog.dismiss());

    await page.locator('#core-archive-password').fill(password);

    const button = page.locator(
      '[data-core-action=restore-archive]'
    );

    await button.click();

    await expect(button).toBeEnabled();

    expect(await readStorage(page)).toEqual(before);

    await expect(
      page.locator('#core-archive-password')
    ).toHaveValue('');
  }
);

test('herstel met verkeerd wachtwoord wordt geblokkeerd',
  async ({ page }) => {
    await prepareRestorableArchive(page);

    const before = await readStorage(page);

    await page.locator('#core-archive-password').fill('incorrect');

    await page.locator(
      '[data-core-action=restore-archive]'
    ).click();

    await expect(
      page.locator('#core-gate-error')
    ).not.toBeEmpty();

    expect(await readStorage(page)).toEqual(before);
  }
);

test('herstel met afwijkende sleutelgegevens wordt geblokkeerd',
  async ({ page }) => {
    const archive = await prepareRecovery(page);

    await selectArchive(page, archive);

    await page.evaluate(async () => {
  await navigator.serviceWorker.register('/sw.js', {
    updateViaCache: 'none'
  });
});

await expect.poll(
  () => page.evaluate(
    () => Boolean(navigator.serviceWorker.controller)
  ),
  { timeout: 10000 }
).toBe(true);

    const before = await readStorage(page);

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#core-archive-password').fill(password);

    await page.locator(
      '[data-core-action=restore-archive]'
    ).click();

    await expect(
      page.locator('#core-gate-error')
    ).toContainText('sleutelgegevens');

    expect(await readStorage(page)).toEqual(before);
  }
);
test('tweede appvenster blokkeert herstel en sluiten maakt herstel mogelijk',
  async ({ page, context }) => {
    const archive = await prepareRestorableArchive(page);
    const before = await readStorage(page);

    const secondWindow = await context.newPage();

    try {
      await secondWindow.goto('/index.html');

      page.once('dialog', dialog => dialog.accept());

      await page.locator('#core-archive-password').fill(password);

      await page.locator(
        '[data-core-action=restore-archive]'
      ).click();

      await expect(
        page.locator('#core-gate-error')
      ).toContainText('Sluit alle andere');

      expect(await readStorage(page)).toEqual(before);
    } finally {
      await secondWindow.close();
    }

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#core-archive-password').fill(password);

    await page.locator(
      '[data-core-action=restore-archive]'
    ).click();

    await expect(
      page.locator('#core-archive-result')
    ).toContainText('De oude versleutelde kluis is hersteld');

    const expected = { ...before };

    for (const entry of archive.entries) {
      expected[entry.key] = entry.value;
    }

    expect(await readStorage(page)).toEqual(expected);
  }
);

test('herstelsessie wordt na succes vrijgegeven',
  async ({ page }) => {
    await prepareRestorableArchive(page);

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#core-archive-password').fill(password);

    await page.locator(
      '[data-core-action=restore-archive]'
    ).click();

    await expect(
      page.locator('#core-archive-result')
    ).toContainText('De oude versleutelde kluis is hersteld');

    await expect.poll(
      () => page.evaluate(async () => {
        const state = await navigator.locks.query();

        return state.held.filter(lock =>
          lock.name.startsWith('pwa-core:') &&
          lock.name.endsWith(':unlocked-session')
        ).length;
      })
    ).toBe(0);
  }
);
test('herstelde kluis blijft behouden na herladen',
  async ({ page }) => {
    const archive = await prepareRestorableArchive(page);
    const before = await readStorage(page);

    page.once('dialog', dialog => dialog.accept());

    await page.locator('#core-archive-password').fill(password);

    await page.locator(
      '[data-core-action=restore-archive]'
    ).click();

    await expect(
      page.locator('#core-archive-result')
    ).toContainText('De oude versleutelde kluis is hersteld');

    const expected = { ...before };

    for (const entry of archive.entries) {
      expected[entry.key] = entry.value;
    }

    expect(await readStorage(page)).toEqual(expected);

    await page.reload();

    await expect(
     page.locator('#pwForm')
    ).toBeVisible();

    await expect(
     page.getByRole('button', {
      name: 'Ontgrendel met wachtwoord'
    })
    ).toBeVisible();

    const after = await readStorage(page);

    for (const entry of archive.entries) {
      expect(after[entry.key]).toBe(entry.value);
    }

    expect(after['cpt:vault']).toBeUndefined();
    await page.locator('#l_pw').fill(password);

await page.getByRole('button', {
  name: 'Ontgrendel met wachtwoord'
}).click();

await expect(
  page.locator('#core-gate')
).toBeVisible();

await expect(
  page.locator('#pwForm')
).toHaveCount(0);

const unlocked = await readStorage(page);

for (const entry of archive.entries) {
  expect(unlocked[entry.key]).toBe(entry.value);
}

expect(unlocked['cpt:vault']).toBeUndefined();
  }
);
test('leeg profiel herstelt offline met originele sleutelmetadata', async ({page, browser}) => {
  const archive = await prepareRecovery(page);
  const target = await browser.newContext();
  try {
    const fresh = await target.newPage();
    const requests = [];
    await target.route('https://api.github.com/**', route => {
      requests.push(route.request().method());
      return route.abort();
    });
    await fresh.goto('/index.html');
    await fresh.evaluate(() => navigator.serviceWorker.register('/sw.js'));
    await expect.poll(() => fresh.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await fresh.getByText('Oud versleuteld archief herstellen', {exact:true}).click();
    await target.setOffline(true);
    await selectArchive(fresh, archive);
    await fresh.locator('#core-archive-password').fill(password);
    fresh.once('dialog', dialog => dialog.accept());
    await fresh.locator('[data-core-action=restore-archive]').click();
    await expect(fresh.locator('#core-archive-result')).toContainText('is hersteld');
    await fresh.reload();
    const stored = await readStorage(fresh);
    for (const {key,value} of archive.entries) expect(stored[key]).toBe(value);
    expect(stored['cpt:vault']).toBeUndefined();
    expect(requests).toEqual([]);
  } finally { await target.close(); }
});

test('wachtende update blokkeert herstel vóór alle writes', async ({page}) => {
  await prepareRestorableArchive(page);
  const before = await readStorage(page);
  await page.evaluate(() => { updReady = true; });
  await page.locator('#core-archive-password').fill(password);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-core-action=restore-archive]').click();
  await expect(page.locator('#core-gate-error')).toContainText('Vernieuw');
  expect(await readStorage(page)).toEqual(before);
});
