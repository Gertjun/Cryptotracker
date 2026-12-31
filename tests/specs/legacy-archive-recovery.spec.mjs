import { test, expect } from '@playwright/test';

const password = 'synthetic-test-password';

async function prepareRecovery(page) {
  await page.addInitScript(() => {
    localStorage.setItem('cpt.lock', JSON.stringify({
      pw: null,
      pks: [],
      autoLock: 5
    }));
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