import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';

const password = 'synthetic-legacy-password';
const corePassword = 'synthetic-core-password-123';

const legacyKeys = [
  'cpt.lock',
  'cpt.vault',
  'cpt.vcharts',
];

async function readLegacy(page) {
  return page.evaluate(keys =>
    Object.fromEntries(
      keys.map(key => [key, localStorage.getItem(key)])
    ), legacyKeys
  );
}

async function prepareApp(page) {
  const files = new Map();
  const archiveWrites = [];

  await page.addInitScript(() => {
    if (localStorage.getItem('cpt.data') === null) {
      localStorage.setItem('cpt.data', JSON.stringify({
        v: 1,
        updated: 1,
        deleted: [],
        txs: []
      }));
    }
  });

  await page.route(
    'https://api.coingecko.com/**',
    route => route.fulfill({ json: {} })
  );

  await page.route(
    'https://api.alternative.me/**',
    route => route.fulfill({ json: { data: [] } })
  );

  await page.context().route(
    'https://api.github.com/**',
    async route => {
      const request = route.request();
      const url = new URL(request.url());
      const method = request.method();

      const base = '/repos/synthetic-owner/synthetic-repo';

      if (url.pathname === base && method === 'GET') {
        return route.fulfill({
          json: {
            private: true,
            default_branch: 'main'
          }
        });
      }

      if (!url.pathname.startsWith(base + '/contents/')) {
        return route.fulfill({
          status: 404,
          json: { message: 'Not Found' }
        });
      }

      const path = decodeURIComponent(
        url.pathname.slice((base + '/contents/').length)
      );

      const existing = files.get(path);

      if (method === 'GET') {
        if (!existing) {
          return route.fulfill({
            status: 404,
            json: { message: 'Not Found' }
          });
        }

        return route.fulfill({
          json: {
            sha: existing.sha,
            content: existing.content,
            encoding: 'base64'
          }
        });
      }

      if (method === 'PUT') {
        const body = request.postDataJSON();

        if (
          (existing && body.sha !== existing.sha) ||
          (!existing && body.sha)
        ) {
          return route.fulfill({
            status: 409,
            json: { message: 'Conflict' }
          });
        }

        const bytes = Buffer.from(body.content, 'base64');

        const sha = createHash('sha1')
          .update(`blob ${bytes.length}\0`)
          .update(bytes)
          .digest('hex');

        const file = {
          sha,
          content: body.content
        };

        files.set(path, file);

        if (path.startsWith('Archive/Cryptotracker/')) {
          archiveWrites.push({
            path,
            previousSha: body.sha
          });
        }

        return route.fulfill({
          status: existing ? 200 : 201,
          json: {
            content: { sha },
            commit: { sha }
          }
        });
      }

      return route.fulfill({
        status: 405,
        json: { message: 'Method Not Allowed' }
      });
    }
  );

  await page.goto('/index.html');

  await page.locator('#core-password').fill(corePassword);
  await page.locator('#core-password-confirm').fill(corePassword);

  await page.locator('[data-core-action=migrate]').click();
  await page.locator('[data-core-action=confirm-migrate]').click();

  await page.waitForFunction(() =>
    window.PWACoreV1?.runtime?.isActive() === true
  );

  expect(await page.evaluate(() =>
    window.PWACoreV1.runtime.isLegacyMigrationVerified()
  )).toBe(true);

  await page.evaluate(async password => {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const salt = crypto.getRandomValues(new Uint8Array(16));

    try {
      const key = await importAes(raw);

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

      localStorage.setItem('cpt.lock', JSON.stringify({
        pw: {
          ...wrapped,
          salt: bufToB64(salt),
          it: 600000
        },
        pks: [],
        autoLock: 5
      }));

      localStorage.setItem(
        'cpt.vault', JSON.stringify(vault)
      );

      localStorage.setItem(
        'cpt.vcharts', JSON.stringify(charts)
      );
    } finally {
      raw.fill(0);
    }
  }, password);

  await page.evaluate(async () => {
    await window.PWACoreV1.runtime.updateGitHub({
      owner: 'synthetic-owner',
      repo: 'synthetic-repo',
      branch: 'main',
      token: 'synthetic-token'
    });

    await window.PWACoreV1.runtime.syncNow(true);

    await navigator.serviceWorker.register('/sw.js', {
      updateViaCache: 'none'
    });
  });

  await expect.poll(
    () => page.evaluate(() =>
      Boolean(navigator.serviceWorker.controller)
    ),
    { timeout: 10000 }
  ).toBe(true);

  return { files, archiveWrites };
}

async function openStorage(page) {
  await page.evaluate(() => {
    openSettings();
    showSetSec('sec');
  });

  await page.locator('[data-act=corearchive]').click();
}

async function archiveStorage(page) {
  await openStorage(page);

  await page.locator('#legacy-archive-password')
    .fill(password);

  page.once('dialog', dialog => dialog.accept());

  await page.locator('[data-act=corearchive-save]').click();

  await expect.poll(() =>
    page.evaluate(() =>
      window.PWACoreV1.runtime.hasVerifiedLegacyArchive()
    )
  ).toBe(true);

  await expect(page.locator('#sheet')).not.toBeVisible();
}

async function requestRemoval(page, {
  accept = true,
  enteredPassword = password
} = {}) {
  await openStorage(page);

  await page.locator('#legacy-remove-password')
    .fill(enteredPassword);

  page.once('dialog', dialog =>
    accept ? dialog.accept() : dialog.dismiss()
  );

  await page.locator('[data-act=corearchive-remove]').click();
}

test('archivering verwijdert geen lokale gegevens',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    expect(await readLegacy(page)).toEqual(before);
    expect(archiveWrites).toHaveLength(1);
    expect(archiveWrites[0].previousSha).toBeUndefined();
  }
);

test('geverifieerde verwijdering bewaart de actieve Core-kluis',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

     const coreBefore = await page.evaluate(() =>
      window.PWACoreV1.vault.getData()
    );

    await requestRemoval(page);

    await expect.poll(() => readLegacy(page)).toEqual({
      'cpt.lock': before['cpt.lock'],
      'cpt.vault': null,
      'cpt.vcharts': null
    });

    expect(await page.evaluate(() =>
      window.PWACoreV1.vault.getData()
    )).toEqual(coreBefore);

    expect(await page.evaluate(() =>
      localStorage.getItem('cpt:vault')
    )).not.toBeNull();

    expect(archiveWrites).toHaveLength(1);
  }
);

test('annuleren van verwijdering bewaart de oude opslag',
  async ({ page }) => {
    await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);
    await requestRemoval(page, { accept: false });

    expect(await readLegacy(page)).toEqual(before);

    await expect(
      page.locator('#legacy-remove-password')
    ).toHaveValue('');
  }
);

test('verkeerd herstelwachtwoord blokkeert verwijdering',
  async ({ page }) => {
    await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    await requestRemoval(page, {
      enteredPassword: 'incorrect'
    });

    await expect(
      page.locator('[data-act=corearchive-remove]')
    ).toBeEnabled();

    expect(await readLegacy(page)).toEqual(before);

    expect(await page.evaluate(() =>
      window.PWACoreV1.runtime.hasVerifiedLegacyArchive()
    )).toBe(false);
  }
);

test('gewijzigd GitHub-archief blokkeert verwijdering',
  async ({ page }) => {
    const { files, archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    const path = archiveWrites[0].path;
    const file = files.get(path);

    files.set(path, {
      ...file,
      sha: 'f'.repeat(40)
    });

    await requestRemoval(page);

    await expect(
      page.locator('[data-act=corearchive-remove]')
    ).toBeEnabled();

    expect(await readLegacy(page)).toEqual(before);
  }
);

test('ontbrekend GitHub-archief blokkeert verwijdering',
  async ({ page }) => {
    const { files, archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    files.delete(archiveWrites[0].path);

    await requestRemoval(page);

    await expect(
      page.locator('[data-act=corearchive-remove]')
    ).toBeEnabled();

    expect(await readLegacy(page)).toEqual(before);
  }
);
test('tweede appvenster blokkeert verwijdering',
  async ({ page, context }) => {
    await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    const secondWindow = await context.newPage();

    try {
      await secondWindow.goto('/index.html');

      await requestRemoval(page);

      await expect(page.locator('#toast'))
        .toContainText('Sluit alle andere');

      await expect(
        page.locator('[data-act=corearchive-remove]')
      ).toBeEnabled();

      expect(await readLegacy(page)).toEqual(before);
    } finally {
      await secondWindow.close();
    }
  }
);

test('vergrendeling maakt het archiefbewijs ongeldig',
  async ({ page }) => {
    await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    await page.evaluate(() =>
      window.PWACoreV1.runtime.lock()
    );

    expect(await page.evaluate(() =>
      window.PWACoreV1.runtime.hasVerifiedLegacyArchive()
    )).toBe(false);

    expect(await readLegacy(page)).toEqual(before);
  }
);

test('nieuwe synchronisatie maakt het archiefbewijs ongeldig',
  async ({ page }) => {
    await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    await page.evaluate(() =>
      window.PWACoreV1.runtime.syncNow(true)
    );

    expect(await page.evaluate(() =>
      window.PWACoreV1.runtime.hasVerifiedLegacyArchive()
    )).toBe(false);

    await openStorage(page);

    await expect(
      page.locator('[data-act=corearchive-remove]')
    ).toHaveCount(0);

    expect(await readLegacy(page)).toEqual(before);
  }
);

test('verwijderde oude opslag blijft weg na herladen',
  async ({ page }) => {
    await prepareApp(page);

    const before = await readLegacy(page);

    const coreBefore = await page.evaluate(() =>
      window.PWACoreV1.vault.getData()
    );

    await archiveStorage(page);
    await requestRemoval(page);

    const expected = {
      'cpt.lock': before['cpt.lock'],
      'cpt.vault': null,
      'cpt.vcharts': null
    };

    await expect.poll(() => readLegacy(page))
      .toEqual(expected);

    await page.evaluate(() =>
      window.PWACoreV1.runtime.lock()
    );

    await page.reload();

    await expect(
      page.locator('#core-unlock-password')
    ).toBeVisible();

    expect(await readLegacy(page)).toEqual(expected);

    await page.locator('#core-unlock-password')
      .fill(corePassword);

    await page.getByRole('button', {
      name: 'Ontgrendel',
      exact: true
    }).click();

    await page.waitForFunction(() =>
      window.PWACoreV1?.runtime?.isActive() === true
    );

    expect(await page.evaluate(() =>
      window.PWACoreV1.vault.getData()
    )).toEqual(coreBefore);

    expect(await readLegacy(page)).toEqual(expected);

    expect(await page.evaluate(() =>
      localStorage.getItem('cpt:vault')
    )).not.toBeNull();

    expect(await page.evaluate(() =>
      window.PWACoreV1.runtime.hasVerifiedLegacyArchive()
    )).toBe(false);
  }
);
async function simulateFullStorage(page, enabled) {
  await page.evaluate(enabled => {
    if (enabled) {
      window.syntheticOriginalSetItem =
        Storage.prototype.setItem;

      Storage.prototype.setItem = function(key, value) {
        if (key === 'cpt:vault') {
          throw new DOMException(
            'synthetic quota failure',
            'QuotaExceededError'
          );
        }

        return window.syntheticOriginalSetItem.call(
          this, key, value
        );
      };
    } else {
      Storage.prototype.setItem =
        window.syntheticOriginalSetItem;

      delete window.syntheticOriginalSetItem;
    }
  }, enabled);
}

async function triggerFailedSave(page) {
  const result = await page.evaluate(async () => {
    try {
      await window.PWACoreV1.runtime.save(
        window.CryptoPortfolioLegacy.snapshot()
      );

      return { failed: false };
    } catch (error) {
      return {
        failed: true,
        message: error.message
      };
    }
  });

  expect(result.failed).toBe(true);
  expect(result.message).toContain('opslag');
}

test('volle opslag blokkeert archivering niet bij bevestigde Core-kluis',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await simulateFullStorage(page, true);

    try {
      await archiveStorage(page);

      expect(await readLegacy(page)).toEqual(before);
      expect(archiveWrites).toHaveLength(1);
    } finally {
      await simulateFullStorage(page, false);
    }
  }
);

test('volle opslag blokkeert veilige verwijdering niet bij bevestigde Core-kluis',
  async ({ page }) => {
    await prepareApp(page);

    const before = await readLegacy(page);

    await simulateFullStorage(page, true);

    try {
      await archiveStorage(page);
      await requestRemoval(page);

      await expect.poll(() => readLegacy(page)).toEqual({
        'cpt.lock': before['cpt.lock'],
        'cpt.vault': null,
        'cpt.vcharts': null
      });

      expect(await page.evaluate(() =>
        localStorage.getItem('cpt:vault')
      )).not.toBeNull();

      expect(await page.evaluate(() =>
        window.PWACoreV1.vault.isUnlocked()
      )).toBe(true);
    } finally {
      await simulateFullStorage(page, false);
    }
  }
);

test('mislukte Core-opslag blokkeert archivering',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await simulateFullStorage(page, true);

    try {
      await triggerFailedSave(page);
      await openStorage(page);

      await page.locator('#legacy-archive-password')
        .fill(password);

      page.once('dialog', dialog => dialog.accept());

      await page.locator(
        '[data-act=corearchive-save]'
      ).click();

      await expect(page.locator('#toast'))
        .toContainText('opslag');

      await expect(page.locator(
        '[data-act=corearchive-save]'
      )).toBeEnabled();

      expect(archiveWrites).toHaveLength(0);
      expect(await readLegacy(page)).toEqual(before);

      expect(await page.evaluate(() =>
        window.PWACoreV1.runtime.hasVerifiedLegacyArchive()
      )).toBe(false);
    } finally {
      await simulateFullStorage(page, false);
    }
  }
);

test('mislukte Core-opslag blokkeert verwijdering',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);
    await simulateFullStorage(page, true);

    try {
      await triggerFailedSave(page);
      await requestRemoval(page);

      await expect(page.locator('#toast'))
        .toContainText('opslag');

      await expect(page.locator(
        '[data-act=corearchive-remove]'
      )).toBeEnabled();

      expect(await readLegacy(page)).toEqual(before);
      expect(archiveWrites).toHaveLength(1);

      expect(await page.evaluate(() =>
        window.PWACoreV1.vault.isUnlocked()
      )).toBe(true);
    } finally {
      await simulateFullStorage(page, false);
    }
  }
);
test('beschikbare appupdate blokkeert lokale verwijdering',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await archiveStorage(page);

    await page.evaluate(() => showUpdate());

    await requestRemoval(page);

    await expect(page.locator('#toast'))
      .toContainText('Vernieuw eerst');

    await expect(page.locator(
      '[data-act=corearchive-remove]'
    )).toBeEnabled();

    expect(await readLegacy(page)).toEqual(before);
    expect(archiveWrites).toHaveLength(1);

    expect(await page.evaluate(() =>
      window.PWACoreV1.vault.isUnlocked()
    )).toBe(true);
  }
);

test('beschikbare appupdate blokkeert archivering niet',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);
    const before = await readLegacy(page);

    await page.evaluate(() => showUpdate());

    await archiveStorage(page);

    expect(await readLegacy(page)).toEqual(before);
    expect(archiveWrites).toHaveLength(1);
  }
);
test('werkelijke browserquota: archivering maakt opslagruimte vrij',
  async ({ page }) => {
    const { archiveWrites } = await prepareApp(page);

    // Maak een grotere, geldig versleutelde oude grafiekcache.
    await page.evaluate(async password => {
      const lock = JSON.parse(
        localStorage.getItem('cpt.lock')
      );

      const wrapped = lock.pw;

      const key = await deriveKey(
        password,
        b64ToBuf(wrapped.salt),
        kdfRounds(wrapped.it)
      );

      const raw = await aesDec(key, wrapped);

      try {
        const dek = await importAes(raw);

        const charts = {
          synthetic: {
            ts: 1700000000000,
            pts: Array.from(
              { length: 20000 },
              (_, i) => [
                1700000000000 + i * 60000,
                100 + i / 100
              ]
            )
          }
        };

        const encrypted = await aesEnc(
          dek,
          new TextEncoder().encode(
            JSON.stringify(charts)
          )
        );

        localStorage.setItem(
          'cpt.vcharts',
          JSON.stringify(encrypted)
        );
      } finally {
        raw.fill(0);
      }
    }, password);

    const before = await readLegacy(page);

        // Normaliseer de synthetische administratie.
    await page.evaluate(async () => {
      await window.PWACoreV1.runtime.save(
        window.CryptoPortfolioLegacy.snapshot()
      );

      await window.PWACoreV1.runtime.syncNow(true);
    });

    expect(await page.evaluate(() =>
      window.PWACoreV1.vault.getStorageStatus().pending
    )).toBe(false);

    const coreBefore = await page.evaluate(() =>
      window.PWACoreV1.vault.getData()
    );

    expect(coreBefore).toMatchObject({
      adminUpdated: 0,
      hist: {},
      watch: [],
      alerts: [],
      goals: [],
      plans: [],
      portfolios: [],
      allocs: []
    });

    // Bereik de echte browserlimiet.
    const quota = await page.evaluate(() => {
      let count = 0;
      let reached = false;

      for (let i = 0; i < 256; i++) {
        try {
          localStorage.setItem(
            'synthetic-quota-' + i,
            'x'.repeat(65536)
          );

          count++;
        } catch (error) {
          if (error.name !== 'QuotaExceededError') {
            throw error;
          }

          reached = true;
          break;
        }
      }

      return { count, reached };
    });

    expect(quota.count).toBeGreaterThan(0);
    expect(quota.reached).toBe(true);

    try {
      // Archivering mag lokaal niets verwijderen.
      await archiveStorage(page);

      expect(await readLegacy(page)).toEqual(before);
      expect(archiveWrites).toHaveLength(1);

      // Verwijder uitsluitend de geverifieerde oude opslag.
      await requestRemoval(page);

      await expect.poll(async () =>
        page.evaluate(() =>
          localStorage.getItem('cpt.vault')
        )
      ).toBeNull();

      const after = await readLegacy(page);

      expect(after['cpt.vault']).toBeNull();
      expect(after['cpt.vcharts']).toBeNull();

      expect(after['cpt.lock'])
        .toBe(before['cpt.lock']);

      // De eerder geweigerde opslagomvang past nu wel.
      const probe = await page.evaluate(() => {
        const key = 'synthetic-quota-probe';

        try {
          localStorage.setItem(
            key,
            'x'.repeat(65536)
          );

          return localStorage.getItem(key).length;
        } finally {
          localStorage.removeItem(key);
        }
      });

      expect(probe).toBe(65536);

      // Core kan weer opslaan en synchroniseren.
      await page.evaluate(async () => {
        await window.PWACoreV1.runtime.save(
          window.CryptoPortfolioLegacy.snapshot()
        );

        await window.PWACoreV1.runtime.syncNow(true);
      });

      expect(await page.evaluate(() =>
        window.PWACoreV1.vault.getData()
      )).toEqual(coreBefore);

      expect(await page.evaluate(() =>
        window.PWACoreV1.vault.getStorageStatus().pending
      )).toBe(false);

      expect(archiveWrites).toHaveLength(1);

    } finally {
      // Ruim uitsluitend de synthetische vulgegevens op.
      await page.evaluate(() => {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith('synthetic-quota-')) {
            localStorage.removeItem(key);
          }
        }
      });
    }
  }
);
for (const [key,value] of [['cpt:vault',null],['cpt:vault','{}'],['cpt:device',null],['cpt:device','{}']]) {
  test('verwijdering stopt bij externe wijziging '+key+' '+value, async ({page}) => {
    await prepareApp(page);
    const before = await readLegacy(page);
    await archiveStorage(page);
    const rejected = await page.evaluate(async ({key,value,password}) => {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key,value);
      try { await window.PWACoreV1.runtime.removeLegacyArchive(password); }
      catch (error) { return error.message; }
    }, {key,value,password});
    expect(rejected).toMatch(/Core/);
    expect(await readLegacy(page)).toEqual(before);
    expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(value);
  });
}

for (const change of ['vault','save','sync','lock','connection','update']) {
  test('laatste externe verificatie tijdens '+change, async ({page}) => {
    const {archiveWrites,files} = await prepareApp(page);
    const before = await readLegacy(page);
    await archiveStorage(page);
    const ref = await page.evaluate(() => window.PWACoreV1.runtime.archiveReference());
    expect(ref.path).toBe(archiveWrites[0].path);
    expect(ref.sha).toBe(files.get(ref.path).sha);
    const result = await page.evaluate(async ({change,password}) => {
      const {runtime,vault} = window.PWACoreV1;
      const fetchOriginal = window.fetch;
      let reads = 0;
      let saved;
      window.fetch = async (...args) => {
        const response = await fetchOriginal(...args);
        if (decodeURIComponent(String(args[0])).includes('Archive/Cryptotracker/') && ++reads === 2) {
          if (change === 'vault') localStorage.removeItem('cpt:vault');
          if (change === 'save') saved = runtime.saveChartCache({synthetic:true});
          if (change === 'sync') await runtime.syncNow(false);
          if (change === 'lock') await runtime.lock();
          if (change === 'update') updReady = true;
          if (change === 'connection') {
            try { await runtime.updateGitHub({owner:'synthetic',repo:'other',token:'synthetic'}); }
            catch (error) {
              if (!error.message.includes('koppelhandeling')) throw error;
              // De geweigerde wijziging heeft geen effect op de geldige bestemming.
              return response;
            }
            throw new Error('Bestemmingswijziging niet geweigerd');
          }
        }
        return response;
      };
      let removed = false;
      try { removed = (await runtime.removeLegacyArchive(password)).removed; }
      catch { /* controleer de feitelijke opslag hieronder */ }
      finally { window.fetch = fetchOriginal; }
      await saved;
      return {reads,removed,saved:change === 'save' &&
        (await vault.getDeviceSettings()).app.chartCache.synthetic};
    }, {change,password});
    expect(result.reads).toBe(2);
    expect(result.removed).toBe(change === 'connection');
    if (change !== 'connection') expect(await readLegacy(page)).toEqual(before);
    if (change === 'save') expect(result.saved).toBe(true);
  });
}
