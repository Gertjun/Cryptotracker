
import { test, expect } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const sw = fs.readFileSync(
  new URL('../../sw.js', import.meta.url),
  'utf8'
);

const archiveModule = fs.readFileSync(
  new URL('../../js/legacy-archive.js', import.meta.url),
  'utf8'
);

test('archive window detection respects app scope', async ({ browser }) => {
  const server = http.createServer((req, res) => {
    const path = new URL(
      req.url,
      'http://localhost'
    ).pathname;

    if (path === '/cryptotracker/sw.js') {
      res.writeHead(200, {
        'content-type': 'text/javascript',
      });
      return res.end(sw);
    }

    if (path === '/cryptotracker/js/legacy-archive.js') {
      res.writeHead(200, {
        'content-type': 'text/javascript',
      });
      return res.end(archiveModule);
    }

    if (path === '/cryptotracker/js/payload-validation.js') {
      res.writeHead(200, {
        'content-type': 'text/javascript',
      });
      return res.end(
        'export function validateCryptotrackerPayload(){return false;}'
      );
    }

    if (
      path === '/cryptotracker/' ||
      path === '/cryptotracker/index.html' ||
      path === '/other-app/'
    ) {
      res.writeHead(200, {
        'content-type': 'text/html',
      });
      return res.end('<!doctype html><title>Synthetic test</title>');
    }

    res.writeHead(200, {
      'content-type': 'application/octet-stream',
    });
    res.end('synthetic');
  });

  await new Promise(resolve =>
    server.listen(0, '127.0.0.1', resolve)
  );

  const base =
    'http://127.0.0.1:' + server.address().port;

  const context = await browser.newContext();

  try {
    const page = await context.newPage();

    await page.goto(base + '/cryptotracker/');

    await page.evaluate(() =>
      navigator.serviceWorker.register('sw.js')
        .then(() => true)
    );

    await page.waitForFunction(
      () => !!navigator.serviceWorker.controller
    );

    const check = () => page.evaluate(async () => {
      const { assertSingleArchiveWindow } =
        await import('/cryptotracker/js/legacy-archive.js');

      try {
        await assertSingleArchiveWindow();
        return true;
      } catch {
        return false;
      }
    });

    // Only the requesting app window exists.
    expect(await check()).toBe(true);

    // Another PWA must not block Cryptotracker.
    const otherApp = await context.newPage();
    await otherApp.goto(base + '/other-app/');
    expect(await check()).toBe(true);

    // Another Cryptotracker window must block.
    const secondWindow = await context.newPage();
    await secondWindow.goto(base + '/cryptotracker/');
    expect(await check()).toBe(false);

    // Closing the second window permits another check.
    await secondWindow.close();
    expect(await check()).toBe(true);

    // Reopening another window must block again.
    const reopened = await context.newPage();
    await reopened.goto(base + '/cryptotracker/');
    expect(await check()).toBe(false);

    await reopened.close();
    await otherApp.close();

    expect(await check()).toBe(true);
  } finally {
    await context.close();
    await new Promise(resolve => server.close(resolve));
  }
});
