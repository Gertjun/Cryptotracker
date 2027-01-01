// Independent teardown experiment. Uses only the pinned factory and blank pages.
// A refusal immediately after close is an observation, never retried or erased.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {chromium} from '@playwright/test';

const source = readFileSync(new URL('../js/core/session-lock-factory.js', import.meta.url));
const server = createServer((req, res) => {
  if (req.url === '/lock.js') {
    res.writeHead(200, {'Content-Type':'text/javascript'}).end(source);
  } else {
    res.writeHead(200, {'Content-Type':'text/html'}).end('<title>W70</title>');
  }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const origin = 'http://127.0.0.1:'+server.address().port;
  const context = await browser.newContext();
  async function open() {
    const page = await context.newPage();
    await page.goto(origin);
    await page.evaluate(async () => {
      const {createSessionLock} = await import('/lock.js');
      window.session = createSessionLock({storagePrefix:'cpt'});
    });
    return page;
  }
  const acquire = page => page.evaluate(async () => {
    window.handle = await window.session.acquireSessionLock();
    return !!window.handle;
  });
  const release = page => page.evaluate(() => window.handle.release());
  const other = await open();
  const busyAfterClose = [];
  for (let round=1; round<=50; round++) {
    const owner = await open();
    assert(await acquire(owner));
    assert.equal(await acquire(other), false);
    if (round % 2 === 1) {
      await release(owner);
      assert(await acquire(other));
      await release(other);
      assert(await acquire(owner));
    }
    await owner.close();
    if (await acquire(other)) await release(other);
    else busyAfterClose.push(round);

    // Independent new owner. Confirm the browser finished releasing before
    // requesting the lock via Core. A stuck lock must fail the experiment.
    const control = await open();
    assert(await acquire(control));
    await control.close();
    await other.evaluate(() => navigator.locks.request('pwa-core:cpt:unlocked-session',
      {mode:'exclusive', signal:AbortSignal.timeout(5000)}, () => {}));
    assert(await acquire(other));
    await release(other);
  }
  console.log(JSON.stringify({browser:browser.version(), rounds:50,
    explicitReleases:25, confirmedReleases:50, busyAfterClose}));
} finally {
  server.close();
  await browser.close();
}
