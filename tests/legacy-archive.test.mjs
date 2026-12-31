import { restoreLegacyArchive } from '../js/legacy-archive.js';
import { assertSingleArchiveWindow } from '../js/legacy-archive.js';
import { revalidateLegacyArchive } from '../js/legacy-archive.js';
import { createClient } from '../js/core/github.js';
import {
  createLegacyArchivePath,
  uploadLegacyArchive,
} from '../js/legacy-archive.js';
import { prepareVerifiedArchive } from '../js/legacy-archive.js';
import { verifyLegacyRecovery } from '../js/legacy-archive.js';
import { validateLegacyContents } from '../js/legacy-archive.js';
import { buildLegacyArchive } from '../js/legacy-archive.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inspectLegacyArchive,
} from '../js/legacy-archive.js';

function createStorage(values = {}) {
  return {
    getItem(key) {
      return Object.hasOwn(values, key)
        ? values[key]
        : null;
    },
    setItem() {
      throw new Error('Storage write forbidden');
    },
    removeItem() {
      throw new Error('Storage removal forbidden');
    },
  };
}

test('complete legacy storage', () => {
  const storage = createStorage({
    'cpt.lock': 'lock',
    'cpt.vault': 'vault',
    'cpt.vcharts': 'charts',
  });

  const result = inspectLegacyArchive(storage);

  assert.equal(result.complete, true);
  assert.equal(result.entries.length, 3);
  assert.equal(result.totalBytes, 15);
  assert.equal(result.removableBytes, 11);
});

test('missing legacy vault', () => {
  const result = inspectLegacyArchive(
    createStorage({
      'cpt.lock': 'lock',
      'cpt.vcharts': 'charts',
    })
  );

  assert.equal(result.complete, false);
});

test('empty legacy chart history', () => {
  const result = inspectLegacyArchive(
    createStorage({
      'cpt.lock': 'lock',
      'cpt.vault': 'vault',
      'cpt.vcharts': '',
    })
  );

  assert.equal(result.complete, false);
});

test('active Core storage is excluded', () => {
  const result = inspectLegacyArchive(
    createStorage({
      'cpt:vault': 'active-vault',
      'cpt:device': 'active-device',
      'cpt:charts': 'active-charts',
    })
  );

  assert.equal(result.totalBytes, 0);
  assert.equal(result.removableBytes, 0);
  assert.equal(result.complete, false);
});

test('storage contents are not returned', () => {
  const result = inspectLegacyArchive(
    createStorage({
      'cpt.vault': 'synthetic-secret',
    })
  );

  assert.equal(
    JSON.stringify(result).includes('synthetic-secret'),
    false
  );
});

test('UTF-8 byte count', () => {
  const result = inspectLegacyArchive(
    createStorage({
      'cpt.vault': '€',
    })
  );

  assert.equal(result.totalBytes, 3);
});

test('archive preserves original values', async () => {
  const values = {
    'cpt.lock': 'synthetic-lock',
    'cpt.vault': 'synthetic-vault',
    'cpt.vcharts': 'synthetic-charts',
  };

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  assert.equal(
    archive.format,
    'cryptotracker-legacy-archive'
  );
  assert.equal(archive.version, 1);
  assert.equal(archive.entries.length, 3);

  for (const entry of archive.entries) {
    assert.equal(entry.value, values[entry.key]);
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
  }
});

test('archive rejects incomplete storage', async () => {
  await assert.rejects(
    buildLegacyArchive(createStorage({
      'cpt.lock': 'lock',
      'cpt.vault': 'vault',
    })),
    /onvolledig/
  );
});

test('archive excludes active Core storage', async () => {
  const archive = await buildLegacyArchive(
    createStorage({
      'cpt.lock': 'lock',
      'cpt.vault': 'vault',
      'cpt.vcharts': 'charts',
      'cpt:vault': 'active-core-vault',
      'cpt:device': 'active-core-device',
    })
  );

  assert.equal(archive.entries.length, 3);
  assert.equal(
    JSON.stringify(archive).includes('active-core'),
    false
  );
});

test('archive calculates correct SHA-256', async () => {
  const archive = await buildLegacyArchive(
    createStorage({
      'cpt.lock': 'lock',
      'cpt.vault': 'abc',
      'cpt.vcharts': 'charts',
    })
  );

  const entry = archive.entries.find(
    (item) => item.key === 'cpt.vault'
  );

  assert.equal(entry.bytes, 3);
  assert.equal(
    entry.sha256,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
});

test('archive rejects changing storage', async () => {
  let reads = 0;

  const storage = {
    getItem(key) {
      if (key === 'cpt.vault') {
        return ++reads === 1
          ? 'original'
          : 'changed';
      }
      return 'synthetic-value';
    },
  };

  await assert.rejects(
    buildLegacyArchive(storage),
    /gewijzigd/
  );
});

test('valid historical financial data', () => {
  for (const version of [undefined, 1, 2]) {
    const data = {
      txs: [],
      deleted: [],
      updated: 0,
    };

    if (version !== undefined) {
      data.v = version;
    }

    assert.equal(
      validateLegacyContents({ data }, {}),
      true
    );
  }
});

test('invalid vault is rejected', () => {
  assert.throws(
    () => validateLegacyContents(null, {}),
    /kluis/
  );
});

test('invalid financial data is rejected', () => {
  assert.throws(
    () => validateLegacyContents({
      data: { txs: 'invalid' },
    }, {}),
    /financiële gegevens/
  );
});

test('unsupported data version is rejected', () => {
  assert.throws(
    () => validateLegacyContents({
      data: { v: 999, txs: [] },
    }, {}),
    /financiële gegevens/
  );
});

test('valid chart cache is accepted', () => {
  assert.equal(
    validateLegacyContents(
      { data: { txs: [] } },
      {
        'synthetic-coin': {
          ts: 1700000000000,
          pts: [
            [1699999000000, 100],
            [1700000000000, 110],
          ],
        },
      }
    ),
    true
  );
});

test('invalid chart cache is rejected', () => {
  assert.throws(
    () => validateLegacyContents(
      { data: { txs: [] } },
      []
    ),
    /grafiekcache/
  );
});

test('invalid chart point is rejected', () => {
  assert.throws(
    () => validateLegacyContents(
      { data: { txs: [] } },
      {
        'synthetic-coin': {
          ts: 1700000000000,
          pts: [[1700000000000, 'invalid']],
        },
      }
    ),
    /koerspunten/
  );
});

test('validation does not modify or expose contents', () => {
  const vault = {
    data: { txs: [], v: 1 },
    gh: { token: 'synthetic-secret' },
    unknownField: { preserve: true },
  };

  const charts = {};
  const before = JSON.stringify({ vault, charts });

  assert.equal(
    validateLegacyContents(vault, charts),
    true
  );

  assert.equal(
    JSON.stringify({ vault, charts }),
    before
  );
});

/**
 * Verify legacy archive recovery without changing app state.
 * Uses the existing legacy cryptographic functions.
 */
const testLegacyCrypto = {
  kdfRounds(value) {
    const rounds = value ?? 250000;

    if (![250000, 600000].includes(rounds)) {
      throw new Error('Unsupported KDF');
    }

    return rounds;
  },

  b64ToBuf(value) {
    return Uint8Array.from(
      atob(value),
      (char) => char.charCodeAt(0)
    );
  },

  async deriveKey(password, salt, iterations) {
    const base = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256',
      },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  },

  importAes(raw) {
    return crypto.subtle.importKey(
      'raw',
      raw,
      'AES-GCM',
      false,
      ['encrypt', 'decrypt']
    );
  },

  async aesDec(key, box) {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: this.b64ToBuf(box.iv),
        },
        key,
        this.b64ToBuf(box.ct)
      )
    );
  },
};

const testPassword = 'synthetic-test-password';

async function testEncrypt(key, bytes) {
  const iv = crypto.getRandomValues(
    new Uint8Array(12)
  );

  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    bytes
  );

  const toB64 = (value) => Buffer
    .from(value)
    .toString('base64');

  return {
    iv: toB64(iv),
    ct: toB64(ct),
  };
}

async function createEncryptedStorage(
  iterations = 600000
) {
  const encoder = new TextEncoder();
  const raw = crypto.getRandomValues(
    new Uint8Array(32)
  );

  const salt = crypto.getRandomValues(
    new Uint8Array(16)
  );

  const key = await testLegacyCrypto.importAes(raw);

  const wrappingKey =
    await testLegacyCrypto.deriveKey(
      testPassword,
      salt,
      iterations
    );

  const wrapped = await testEncrypt(
    wrappingKey,
    raw
  );

  const vault = await testEncrypt(
    key,
    encoder.encode(JSON.stringify({
      data: { txs: [], v: 1 },
      gh: { token: 'synthetic-secret' },
    }))
  );

  const charts = await testEncrypt(
    key,
    encoder.encode(JSON.stringify({}))
  );

  raw.fill(0);

  return {
    'cpt.lock': JSON.stringify({
      pw: {
        ...wrapped,
        salt: Buffer.from(salt).toString('base64'),
        it: iterations,
      },
      pks: [],
      autoLock: 5,
    }),
    'cpt.vault': JSON.stringify(vault),
    'cpt.vcharts': JSON.stringify(charts),
  };
}

test('recovery with 600000 iterations', async () => {
  const values = await createEncryptedStorage(600000);
  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  assert.equal(
    await verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    true
  );
});

test('recovery with 250000 iterations', async () => {
  const values = await createEncryptedStorage(250000);
  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  assert.equal(
    await verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    true
  );
});

test('recovery rejects incorrect password', async () => {
  const values = await createEncryptedStorage();
  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      'incorrect-password',
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects modified archive', async () => {
  const values = await createEncryptedStorage();
  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  archive.entries.find(
    (entry) => entry.key === 'cpt.vault'
  ).value = 'modified';

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /integriteitscontrole/
  );
});


function damageEncryptedValue(value) {
  const box = JSON.parse(value);
  const bytes = Buffer.from(box.ct, 'base64');

  bytes[0] ^= 1;

  box.ct = bytes.toString('base64');
  return JSON.stringify(box);
}

test('recovery rejects corrupted vault ciphertext', async () => {
  const values = await createEncryptedStorage();

  values['cpt.vault'] = damageEncryptedValue(
    values['cpt.vault']
  );

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects corrupted chart ciphertext', async () => {
  const values = await createEncryptedStorage();

  values['cpt.vcharts'] = damageEncryptedValue(
    values['cpt.vcharts']
  );

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects unsupported KDF settings', async () => {
  const values = await createEncryptedStorage();
  const lock = JSON.parse(values['cpt.lock']);

  lock.pw.it = 1000;
  values['cpt.lock'] = JSON.stringify(lock);

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects duplicate archive entries', async () => {
  const values = await createEncryptedStorage();
  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  archive.entries[2] = {
    ...archive.entries[1],
  };

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /integriteitscontrole/
  );
});

test('recovery rejects missing archive entries', async () => {
  const values = await createEncryptedStorage();
  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  archive.entries.pop();

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Ongeldig herstelarchief/
  );
});


test('recovery rejects unexpected lock metadata', async () => {
  const values = await createEncryptedStorage();
  const lock = JSON.parse(values['cpt.lock']);

  lock.token = 'synthetic-plaintext-token';
  values['cpt.lock'] = JSON.stringify(lock);

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects unexpected vault fields', async () => {
  const values = await createEncryptedStorage();
  const vault = JSON.parse(values['cpt.vault']);

  vault.plaintext = 'synthetic-sensitive-data';
  values['cpt.vault'] = JSON.stringify(vault);

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects invalid initialization vector', async () => {
  const values = await createEncryptedStorage();
  const vault = JSON.parse(values['cpt.vault']);

  vault.iv = 'YWJj';
  values['cpt.vault'] = JSON.stringify(vault);

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery accepts historical implicit KDF settings', async () => {
  const values = await createEncryptedStorage(250000);
  const lock = JSON.parse(values['cpt.lock']);

  delete lock.pw.it;
  values['cpt.lock'] = JSON.stringify(lock);

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  assert.equal(
    await verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    true
  );
});


function addSyntheticPasskey(values, salt) {
  const lock = JSON.parse(values['cpt.lock']);

  lock.pks.push({
    id: 'synthetic-passkey-id',
    name: 'Windows-pc',
    salt,
    iv: lock.pw.iv,
    ct: lock.pw.ct,
    created: 1700000000000,
  });

  values['cpt.lock'] = JSON.stringify(lock);
}

test('recovery accepts historical random passkey salt', async () => {
  const values = await createEncryptedStorage();

  addSyntheticPasskey(
    values,
    Buffer.alloc(32, 7).toString('base64')
  );

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  assert.equal(
    await verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    true
  );
});

test('recovery accepts fixed passkey salt', async () => {
  const values = await createEncryptedStorage();

  addSyntheticPasskey(
    values,
    btoa('cpt-passkey-prf-v2')
  );

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  assert.equal(
    await verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    true
  );
});

test('recovery rejects unknown passkey salt', async () => {
  const values = await createEncryptedStorage();

  addSyntheticPasskey(
    values,
    btoa('unknown-salt')
  );

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});


test('recovery uses a stable archive snapshot', async () => {
  const values = await createEncryptedStorage();

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  const recovery = verifyLegacyRecovery(
    archive,
    testPassword,
    testLegacyCrypto
  );

  archive.entries[1].value = 'modified-during-recovery';
  archive.entries[2].value = 'modified-during-recovery';

  assert.equal(await recovery, true);

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /integriteitscontrole/
  );
});

test('prepared archive is immutable', async () => {
  const values = await createEncryptedStorage();

  const prepared = await prepareVerifiedArchive(
    createStorage(values),
    testPassword,
    testLegacyCrypto
  );

  assert.equal(Object.isFrozen(prepared), true);
  assert.equal(Object.isFrozen(prepared.archive), true);
  assert.equal(
    Object.isFrozen(prepared.archive.entries),
    true
  );

  for (const entry of prepared.archive.entries) {
    assert.equal(Object.isFrozen(entry), true);
  }

  assert.throws(() => {
    prepared.archive.entries[1].value = 'modified';
  }, TypeError);
});

test('prepared archive text matches verified contents', async () => {
  const values = await createEncryptedStorage();

  const prepared = await prepareVerifiedArchive(
    createStorage(values),
    testPassword,
    testLegacyCrypto
  );

  assert.equal(
    prepared.text,
    JSON.stringify(prepared.archive, null, 2)
  );

  assert.deepEqual(
    JSON.parse(prepared.text),
    prepared.archive
  );
});

test('archive preparation rejects incorrect password', async () => {
  const values = await createEncryptedStorage();

  await assert.rejects(
    prepareVerifiedArchive(
      createStorage(values),
      'incorrect-password',
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});


test('archive preparation rejects storage changes during recovery', async () => {
  const values = await createEncryptedStorage();

  const changingCrypto = {
    ...testLegacyCrypto,

    async deriveKey(password, salt, iterations) {
      values['cpt.vault'] = 'modified-during-recovery';

      return testLegacyCrypto.deriveKey(
        password,
        salt,
        iterations
      );
    },
  };

  await assert.rejects(
    prepareVerifiedArchive(
      createStorage(values),
      testPassword,
      changingCrypto
    ),
    /De oude opslag is tijdens de herstelcontrole gewijzigd/
  );
});


function createMockArchiveClient({
  privateRepo = true,
  existing = null,
  corruptReadback = false,
} = {}) {
  const sha = 'a'.repeat(40);
  let uploaded = null;

  const calls = {
    checkRepo: 0,
    getText: 0,
    putFile: 0,
  };

  const client = {
    async checkRepo() {
      calls.checkRepo++;
      return { private: privateRepo };
    },

    async getText() {
      calls.getText++;

      if (uploaded === null) {
        return existing;
      }

      return {
        sha,
        text: corruptReadback
          ? uploaded + 'modified'
          : uploaded,
      };
    },

    async putFile(archive, previousSha) {
      calls.putFile++;

      assert.equal(previousSha, undefined);

      uploaded = JSON.stringify(
        archive,
        null,
        2
      );

      return sha;
    },
  };

  return {
    client,
    calls,
    getUploaded: () => uploaded,
  };
}

test('archive paths are unique and correctly scoped', () => {
  const first = createLegacyArchivePath();
  const second = createLegacyArchivePath();

  assert.notEqual(first, second);

  assert.match(
    first,
    /^Archive\/Cryptotracker\/legacy-[\w-]+\.enc\.json$/
  );
});

test('archive upload succeeds with verified readback', async () => {
  const values = await createEncryptedStorage();
  const original = { ...values };
  const mock = createMockArchiveClient();

  const result = await uploadLegacyArchive(
    createStorage(values),
    testPassword,
    testLegacyCrypto,
    () => mock.client
  );

  assert.equal(result.verified, true);
  assert.equal(result.sha, 'a'.repeat(40));
  assert.equal(mock.calls.checkRepo, 3);
  assert.equal(mock.calls.putFile, 1);
  assert.equal(mock.calls.getText, 2);

  assert.deepEqual(values, original);
});

test('archive upload rejects public repository', async () => {
  const values = await createEncryptedStorage();

  const mock = createMockArchiveClient({
    privateRepo: false,
  });

  await assert.rejects(
    uploadLegacyArchive(
      createStorage(values),
      testPassword,
      testLegacyCrypto,
      () => mock.client
    ),
    /private repository/
  );

  assert.equal(mock.calls.putFile, 0);
});

test('archive upload refuses existing file', async () => {
  const values = await createEncryptedStorage();

  const mock = createMockArchiveClient({
    existing: {
      sha: 'b'.repeat(40),
      text: 'existing-archive',
    },
  });

  await assert.rejects(
    uploadLegacyArchive(
      createStorage(values),
      testPassword,
      testLegacyCrypto,
      () => mock.client
    ),
    /bestaat al/
  );

  assert.equal(mock.calls.putFile, 0);
});

test('archive upload rejects corrupted readback', async () => {
  const values = await createEncryptedStorage();
  const original = { ...values };

  const mock = createMockArchiveClient({
    corruptReadback: true,
  });

  await assert.rejects(
    uploadLegacyArchive(
      createStorage(values),
      testPassword,
      testLegacyCrypto,
      () => mock.client
    ),
    /terugleescontrole/
  );

  assert.equal(mock.calls.putFile, 1);
  assert.deepEqual(values, original);
});

test('Core archive client creates files without previous SHA', async (t) => {
  let request;

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = {
      url,
      method: options.method,
      body: JSON.parse(options.body),
    };

    return new Response(
      JSON.stringify({
        content: { sha: 'a'.repeat(40) },
      }),
      { status: 201 }
    );
  });

  const client = createClient({
    owner: 'synthetic-owner',
    repo: 'synthetic-repo',
    branch: 'main',
    path: 'Archive/Cryptotracker/test.enc.json',
    token: 'synthetic-test-token',
  });

  const archive = { synthetic: true };

  const sha = await client.putFile(
    archive,
    undefined,
    'Synthetic archive test'
  );

  assert.equal(sha, 'a'.repeat(40));
  assert.equal(request.method, 'PUT');
  assert.equal(Object.hasOwn(request.body, 'sha'), false);
  assert.equal(request.body.branch, 'main');

  assert.equal(
    Buffer.from(
      request.body.content,
      'base64'
    ).toString('utf8'),
    JSON.stringify(archive, null, 2)
  );

  assert.equal(
    request.url,
    'https://api.github.com/repos/synthetic-owner/' +
    'synthetic-repo/contents/Archive/Cryptotracker/test.enc.json'
  );
});

test('Core archive client rejects creation conflicts', async (t) => {
  let requests = 0;

  t.mock.method(globalThis, 'fetch', async () => {
    requests++;

    return new Response(
      JSON.stringify({ message: 'Conflict' }),
      { status: 409 }
    );
  });

  const client = createClient({
    owner: 'synthetic-owner',
    repo: 'synthetic-repo',
    branch: 'main',
    path: 'Archive/Cryptotracker/test.enc.json',
    token: 'synthetic-test-token',
  });

  await assert.rejects(
    client.putFile(
      { synthetic: true },
      undefined,
      'Synthetic archive test'
    ),
    { name: 'ConflictError' }
  );

  assert.equal(requests, 1);
});

test('Core archive client rejects network failure', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('Synthetic network failure');
  });

  const client = createClient({
    owner: 'synthetic-owner',
    repo: 'synthetic-repo',
    branch: 'main',
    path: 'Archive/Cryptotracker/test.enc.json',
    token: 'synthetic-test-token',
  });

  await assert.rejects(
    client.putFile(
      { synthetic: true },
      undefined,
      'Synthetic archive test'
    ),
    /Geen verbinding met GitHub/
  );
});


test('Core archive client reads files larger than 1 MiB', async (t) => {
  const sha = 'a'.repeat(40);

  const original = JSON.stringify({
    synthetic: 'x'.repeat(2 * 1024 * 1024),
  }, null, 2);

  const requests = [];

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(url);

    assert.equal(options.method, 'GET');

    if (url.includes('/contents/')) {
      return new Response(
        JSON.stringify({
          sha,
          size: Buffer.byteLength(original),
          encoding: 'none',
          content: '',
        }),
        { status: 200 }
      );
    }

    if (url.endsWith('/git/blobs/' + sha)) {
      return new Response(
        JSON.stringify({
          sha,
          encoding: 'base64',
          content: Buffer.from(original, 'utf8')
            .toString('base64'),
        }),
        { status: 200 }
      );
    }

    throw new Error('Unexpected synthetic request');
  });

  const client = createClient({
    owner: 'synthetic-owner',
    repo: 'synthetic-repo',
    branch: 'main',
    path: 'Archive/Cryptotracker/test.enc.json',
    token: 'synthetic-test-token',
  });

  const remote = await client.getText();

  assert.equal(remote.sha, sha);
  assert.equal(remote.text, original);
  assert.equal(requests.length, 2);

  assert.equal(
    requests[1],
    'https://api.github.com/repos/synthetic-owner/' +
    'synthetic-repo/git/blobs/' + sha
  );
});

test('Core archive client rejects missing SHA on update conflict', async (t) => {
  let requests = 0;

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests++;

    const body = JSON.parse(options.body);
    assert.equal(Object.hasOwn(body, 'sha'), false);

    return new Response(
      JSON.stringify({
        message: 'sha was not supplied',
      }),
      { status: 422 }
    );
  });

  const client = createClient({
    owner: 'synthetic-owner',
    repo: 'synthetic-repo',
    branch: 'main',
    path: 'Archive/Cryptotracker/test.enc.json',
    token: 'synthetic-test-token',
  });

  await assert.rejects(
    client.putFile(
      { synthetic: true },
      undefined,
      'Synthetic archive test'
    ),
    { name: 'ConflictError' }
  );

  assert.equal(requests, 1);
});


test('recovery rejects duplicate JSON fields', async () => {
  const values = await createEncryptedStorage();

  values['cpt.vault'] =
    '{"iv":"synthetic-hidden-value",' +
    values['cpt.vault'].slice(1);

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('recovery rejects noncanonical JSON storage', async () => {
  const values = await createEncryptedStorage();

  values['cpt.vault'] = JSON.stringify(
    JSON.parse(values['cpt.vault']),
    null,
    2
  );

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  await assert.rejects(
    verifyLegacyRecovery(
      archive,
      testPassword,
      testLegacyCrypto
    ),
    /Herstelcontrole mislukt/
  );
});

test('archive upload rejects privacy change before upload', async () => {
  const values = await createEncryptedStorage();
  const mock = createMockArchiveClient();

  let checks = 0;

  mock.client.checkRepo = async () => ({
    private: ++checks === 1,
  });

  await assert.rejects(
    uploadLegacyArchive(
      createStorage(values),
      testPassword,
      testLegacyCrypto,
      () => mock.client
    ),
    /niet meer private/
  );

  assert.equal(mock.calls.putFile, 0);
});

test('archive upload rejects privacy change after upload', async () => {
  const values = await createEncryptedStorage();
  const original = { ...values };
  const mock = createMockArchiveClient();

  let checks = 0;

  mock.client.checkRepo = async () => ({
    private: ++checks < 3,
  });

  await assert.rejects(
    uploadLegacyArchive(
      createStorage(values),
      testPassword,
      testLegacyCrypto,
      () => mock.client
    ),
    /niet meer private/
  );

  assert.equal(mock.calls.putFile, 1);
  assert.deepEqual(values, original);
});

test('archive upload rejects unauthorized session at start', async () => {
  const values = await createEncryptedStorage();
  const storage = createStorage(values);
  const mock = createMockArchiveClient();

  await assert.rejects(
    uploadLegacyArchive(
      storage,
      testPassword,
      testLegacyCrypto,
      () => mock.client,
      () => {
        throw new Error('Session expired');
      }
    ),
    /Session expired/
  );

  assert.equal(mock.calls.putFile, 0);
});

test('archive upload rejects session expiry before upload', async () => {
  const values = await createEncryptedStorage();
  const storage = createStorage(values);
  const mock = createMockArchiveClient();
  let checks = 0;

  await assert.rejects(
    uploadLegacyArchive(
      storage,
      testPassword,
      testLegacyCrypto,
      () => mock.client,
      () => {
        if (++checks >= 3) {
          throw new Error('Session expired');
        }
      }
    ),
    /Session expired/
  );

  assert.equal(mock.calls.putFile, 0);
});

test('archive upload rejects session expiry after upload', async () => {
  const values = await createEncryptedStorage();
  const storage = createStorage(values);
  const original = { ...values };
  const mock = createMockArchiveClient();
  let checks = 0;

  await assert.rejects(
    uploadLegacyArchive(
      storage,
      testPassword,
      testLegacyCrypto,
      () => mock.client,
      () => {
        if (++checks >= 4) {
          throw new Error('Session expired');
        }
      }
    ),
    /Session expired/
  );

  assert.equal(mock.calls.putFile, 1);
  assert.deepEqual(values, original);
});
async function createRevalidationFixture() {
  const storage = createStorage(
  await createEncryptedStorage()
);
  const mock = createMockArchiveClient();

  const receipt = await uploadLegacyArchive(
    storage,
    testPassword,
    testLegacyCrypto,
    () => mock.client,
    () => {}
  );

  return { storage, mock, receipt };
}

test('archive receipt contains immutable fingerprints only', async () => {
  const { receipt } = await createRevalidationFixture();

  assert.equal(receipt.entries.length, 3);
  assert.ok(Object.isFrozen(receipt));
  assert.ok(Object.isFrozen(receipt.entries));

  for (const entry of receipt.entries) {
    assert.ok(Object.isFrozen(entry));
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert.ok(entry.bytes > 0);
    assert.equal(Object.hasOwn(entry, 'value'), false);
  }
});

test('archive revalidation accepts unchanged storage', async () => {
  const { storage, mock, receipt } =
    await createRevalidationFixture();

  const snapshot = await revalidateLegacyArchive(
    storage,
    receipt,
    testPassword,
    testLegacyCrypto,
    () => mock.client,
    () => {}
  );

  assert.equal(snapshot.length, 3);
  assert.ok(Object.isFrozen(snapshot));

  for (const entry of snapshot) {
    assert.equal(storage.getItem(entry.key), entry.value);
  }
});

test('archive revalidation rejects changed local storage', async () => {
  const { storage, mock, receipt } =
    await createRevalidationFixture();

  const changedStorage = {
    getItem(key) {
      return key === 'cpt.vault'
        ? 'changed'
        : storage.getItem(key);
    },
  };

  await assert.rejects(() =>
    revalidateLegacyArchive(
      changedStorage,
      receipt,
      testPassword,
      testLegacyCrypto,
      () => mock.client,
      () => {}
    )
  );
});

test('archive revalidation rejects changed remote SHA', async () => {
  const { storage, mock, receipt } =
    await createRevalidationFixture();

  await assert.rejects(() =>
    revalidateLegacyArchive(
      storage,
      { ...receipt, sha: 'b'.repeat(40) },
      testPassword,
      testLegacyCrypto,
      () => mock.client,
      () => {}
    )
  );
});

test('archive revalidation rejects expired session', async () => {
  const { storage, mock, receipt } =
    await createRevalidationFixture();

  let checks = 0;

  await assert.rejects(() =>
    revalidateLegacyArchive(
      storage,
      receipt,
      testPassword,
      testLegacyCrypto,
      () => mock.client,
      () => {
        if (++checks > 1) {
          throw new Error('Session expired');
        }
      }
    ),
    /Session expired/
  );
});

test('archive revalidation rejects wrong password', async () => {
  const { storage, mock, receipt } =
    await createRevalidationFixture();

  await assert.rejects(() =>
    revalidateLegacyArchive(
      storage,
      receipt,
      'incorrect-test-password',
      testLegacyCrypto,
      () => mock.client,
      () => {}
    )
  );
});
function createWindowCheckWorker(result) {
  return {
    controller: {
      postMessage(message, ports) {
        assert.equal(
          message.type,
          'CPT_ARCHIVE_CHECK_WINDOWS'
        );

        ports[0].postMessage(result);
        ports[0].close();
      },
    },
  };
}

test('window check accepts single app window', async () => {
  const worker = createWindowCheckWorker({
    type: 'CPT_ARCHIVE_WINDOWS_RESULT',
    ok: true,
    otherWindows: 0,
  });

  assert.equal(
    await assertSingleArchiveWindow(worker),
    true
  );
});

test('window check rejects other app windows', async () => {
  const worker = createWindowCheckWorker({
    type: 'CPT_ARCHIVE_WINDOWS_RESULT',
    ok: true,
    otherWindows: 1,
  });

  await assert.rejects(
    () => assertSingleArchiveWindow(worker),
    /Sluit alle andere/
  );
});

test('window check rejects missing controller', async () => {
  await assert.rejects(
    () => assertSingleArchiveWindow({}),
    /niet beschikbaar/
  );
});

test('window check rejects failed confirmation', async () => {
  const worker = createWindowCheckWorker({
    type: 'CPT_ARCHIVE_WINDOWS_RESULT',
    ok: false,
    otherWindows: 0,
  });

  await assert.rejects(
    () => assertSingleArchiveWindow(worker),
    /niet worden bevestigd/
  );
});

test('window check rejects invalid window count', async () => {
  for (const count of [-1, 0.5, '0', null]) {
    const worker = createWindowCheckWorker({
      type: 'CPT_ARCHIVE_WINDOWS_RESULT',
      ok: true,
      otherWindows: count,
    });

    await assert.rejects(
      () => assertSingleArchiveWindow(worker),
      /niet worden bevestigd/
    );
  }
});

test('window check rejects timeout', async () => {
  const worker = {
    controller: {
      postMessage() {},
    },
  };

  await assert.rejects(
    () => assertSingleArchiveWindow(worker, 20),
    /reageert niet/
  );
});

test('window check rejects controller replacement', async () => {
  const worker = {
    controller: {
      postMessage(message, ports) {
        worker.controller = {};

        ports[0].postMessage({
          type: 'CPT_ARCHIVE_WINDOWS_RESULT',
          ok: true,
          otherWindows: 0,
        });

        ports[0].close();
      },
    },
  };

  await assert.rejects(
    () => assertSingleArchiveWindow(worker),
    /niet worden bevestigd/
  );
});

test('window check rejects communication failure', async () => {
  const worker = {
    controller: {
      postMessage() {
        throw new Error('Synthetic communication failure');
      },
    },
  };

  await assert.rejects(
    () => assertSingleArchiveWindow(worker),
    /niet beschikbaar/
  );
});
async function createRestoreFixture() {
  const values = await createEncryptedStorage();

  const archive = await buildLegacyArchive(
    createStorage(values)
  );

  const local = new Map([
    ['cpt.lock', values['cpt.lock']],
    ['other-app', 'unchanged']
  ]);

  const writes = [];
  let failKey = null;

  const storage = {
    getItem(key) {
      return local.get(key) ?? null;
    },

    setItem(key, value) {
      if (key === failKey) {
        throw new DOMException(
          'Storage full',
          'QuotaExceededError'
        );
      }

      writes.push(key);
      local.set(key, value);
    },

    removeItem() {
      throw new Error('Unexpected removal');
    }
  };

  return {
    values,
    archive,
    local,
    writes,
    storage,

    failOn(key) {
      failKey = key;
    },

    restore(
      password = testPassword,
      authorize = () => {},
      checkWindow = async () => true
    ) {
      return restoreLegacyArchive(
        storage,
        archive,
        password,
        testLegacyCrypto,
        authorize,
        checkWindow
      );
    }
  };
}

test('restore writes charts before vault', async () => {
  const f = await createRestoreFixture();

  const result = await f.restore();

  assert.equal(result.restored, true);

  assert.deepEqual(f.writes, [
    'cpt.vcharts',
    'cpt.vault'
  ]);

  for (const [key, value] of Object.entries(f.values)) {
    assert.equal(f.local.get(key), value);
  }

  assert.equal(f.local.get('other-app'), 'unchanged');
});

test('restore rejects incorrect password', async () => {
  const f = await createRestoreFixture();

  await assert.rejects(f.restore('incorrect'));

  assert.deepEqual(f.writes, []);
});

test('restore rejects different lock metadata', async () => {
  const f = await createRestoreFixture();

  f.local.set('cpt.lock', 'different');

  await assert.rejects(f.restore());

  assert.deepEqual(f.writes, []);
  assert.equal(f.local.get('cpt.lock'), 'different');
});

test('restore refuses existing vault', async () => {
  const f = await createRestoreFixture();

  f.local.set('cpt.vault', 'existing');

  await assert.rejects(f.restore());

  assert.deepEqual(f.writes, []);
  assert.equal(f.local.get('cpt.vault'), 'existing');
});

test('restore refuses different chart cache', async () => {
  const f = await createRestoreFixture();

  f.local.set('cpt.vcharts', 'different');

  await assert.rejects(f.restore());

  assert.deepEqual(f.writes, []);
  assert.equal(f.local.get('cpt.vcharts'), 'different');
});

test('restore fails safely when chart storage is full', async () => {
  const f = await createRestoreFixture();

  f.failOn('cpt.vcharts');

  await assert.rejects(f.restore());

  assert.deepEqual(f.writes, []);
  assert.equal(f.local.has('cpt.vault'), false);
  assert.equal(f.local.has('cpt.vcharts'), false);
});

test('partial restore can be retried', async () => {
  const f = await createRestoreFixture();

  f.failOn('cpt.vault');

  await assert.rejects(f.restore());

  assert.equal(f.local.has('cpt.vault'), false);

  assert.equal(
    f.local.get('cpt.vcharts'),
    f.values['cpt.vcharts']
  );

  f.failOn(null);

  const result = await f.restore();

  assert.equal(result.restored, true);

  assert.deepEqual(f.writes, [
    'cpt.vcharts',
    'cpt.vault'
  ]);
});

test('restore rejects other open windows', async () => {
  const f = await createRestoreFixture();

  await assert.rejects(
    f.restore(
      testPassword,
      () => {},
      async () => {
        throw new Error('Other window');
      }
    )
  );

  assert.deepEqual(f.writes, []);
});

test('restore rejects expired authorization', async () => {
  const f = await createRestoreFixture();

  let calls = 0;

  await assert.rejects(
    f.restore(testPassword, () => {
      if (++calls >= 2) {
        throw new Error('Session expired');
      }
    })
  );

  assert.deepEqual(f.writes, []);
});
import { removeVerifiedLegacyArchive } from '../js/legacy-archive.js';

async function createRemovalFixture() {
  const values = await createEncryptedStorage();

  values['cpt:vault'] = 'synthetic-core-vault';
  values['cpt:device'] = 'synthetic-core-device';
  values['cpt:charts'] = 'synthetic-core-charts';
  values['other-app'] = 'synthetic-other-app';

  const removed = [];

  const storage = {
    ...createStorage(values),

    removeItem(key) {
      removed.push(key);
      delete values[key];
    },
  };

  const mock = createMockArchiveClient();

  const receipt = await uploadLegacyArchive(
    storage,
    testPassword,
    testLegacyCrypto,
    () => mock.client
  );

  const remove = ({
    password = testPassword,
    authorize = () => {},
    checkWindow = async () => true,
  } = {}) => removeVerifiedLegacyArchive(
    storage,
    receipt,
    password,
    testLegacyCrypto,
    () => mock.client,
    authorize,
    checkWindow
  );

  return {
    values,
    removed,
    storage,
    mock,
    receipt,
    remove,
  };
}

test('removal preserves lock and all Core storage', async () => {
  const f = await createRemovalFixture();
  const expected = { ...f.values };

  const bytes = new TextEncoder()
    .encode(expected['cpt.vault']).byteLength +
    new TextEncoder()
      .encode(expected['cpt.vcharts']).byteLength;

  delete expected['cpt.vault'];
  delete expected['cpt.vcharts'];

  const result = await f.remove();

  assert.equal(result.removed, true);
  assert.equal(result.removedBytes, bytes);
  assert.deepEqual(f.values, expected);

  assert.deepEqual(f.removed, [
    'cpt.vault',
    'cpt.vcharts',
  ]);

  assert.equal(f.mock.calls.putFile, 1);
});

test('removal rejects incorrect password', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  await assert.rejects(
    f.remove({ password: 'incorrect-password' })
  );

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects changed local storage', async () => {
  const f = await createRemovalFixture();

  f.values['cpt.vault'] += 'changed';

  const before = { ...f.values };

  await assert.rejects(f.remove());

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects changed remote SHA', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  f.mock.client.getText = async () => ({
    sha: 'b'.repeat(40),
    text: f.mock.getUploaded(),
  });

  await assert.rejects(f.remove());

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects missing remote archive', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  f.mock.client.getText = async () => null;

  await assert.rejects(f.remove());

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects public repository', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  f.mock.client.checkRepo = async () => ({
    private: false,
  });

  await assert.rejects(f.remove());

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects other open windows', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  await assert.rejects(f.remove({
    checkWindow: async () => {
      throw new Error('Other window open');
    },
  }));

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal requires positive window confirmation', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  await assert.rejects(f.remove({
    checkWindow: async () => false,
  }));

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects expired authorization', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  let authorized = true;

  await assert.rejects(f.remove({
    authorize: () => {
      if (!authorized) {
        throw new Error('Session expired');
      }
    },
    checkWindow: async () => {
      authorized = false;
      return true;
    },
  }));

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, []);
});

test('removal rejects storage changes during window check', async () => {
  const f = await createRemovalFixture();

  await assert.rejects(f.remove({
    checkWindow: async () => {
      f.values['cpt.vcharts'] += 'changed';
      return true;
    },
  }));

  assert.deepEqual(f.removed, []);
});

test('removal stops after first storage failure', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  f.storage.removeItem = key => {
    f.removed.push(key);
    throw new Error('Storage failure');
  };

  await assert.rejects(f.remove());

  assert.deepEqual(f.values, before);
  assert.deepEqual(f.removed, ['cpt.vault']);
});

test('partial removal preserves recovery metadata', async () => {
  const f = await createRemovalFixture();
  const before = { ...f.values };

  f.storage.removeItem = key => {
    f.removed.push(key);

    if (key === 'cpt.vcharts') {
      throw new Error('Storage failure');
    }

    delete f.values[key];
  };

  await assert.rejects(f.remove());

  delete before['cpt.vault'];

  assert.deepEqual(f.values, before);

  assert.deepEqual(f.removed, [
    'cpt.vault',
    'cpt.vcharts',
  ]);

  assert.equal(f.mock.calls.putFile, 1);
});
import {
  prepareArchiveUpdateGuard
} from '../js/legacy-archive.js';

function createUpdateFixture() {
  const controller = { state: 'activated' };

  const registration = {
    active: controller,
    installing: null,
    waiting: null
  };

  const worker = {
    controller,
    async getRegistration() {
      return registration;
    }
  };

  let updateReady = false;

  return {
    worker,
    controller,
    registration,
    isUpdateReady: () => updateReady,
    setUpdateReady: value => {
      updateReady = value;
    }
  };
}

test('archive update guard accepts active current worker',
  async () => {
    const f = createUpdateFixture();

    const guard = await prepareArchiveUpdateGuard(
      f.worker, f.isUpdateReady
    );

    assert.doesNotThrow(guard);
  }
);

test('archive update guard rejects available update',
  async () => {
    const f = createUpdateFixture();

    f.setUpdateReady(true);

    await assert.rejects(
      () => prepareArchiveUpdateGuard(
        f.worker, f.isUpdateReady
      ),
      /Vernieuw eerst/
    );
  }
);

test('archive update guard rejects installing worker',
  async () => {
    const f = createUpdateFixture();

    f.registration.installing = {};

    await assert.rejects(
      () => prepareArchiveUpdateGuard(
        f.worker, f.isUpdateReady
      ),
      /Vernieuw eerst/
    );
  }
);

test('archive update guard rejects waiting worker',
  async () => {
    const f = createUpdateFixture();

    f.registration.waiting = {};

    await assert.rejects(
      () => prepareArchiveUpdateGuard(
        f.worker, f.isUpdateReady
      ),
      /Vernieuw eerst/
    );
  }
);

test('archive update guard rejects controller replacement',
  async () => {
    const f = createUpdateFixture();

    const guard = await prepareArchiveUpdateGuard(
      f.worker, f.isUpdateReady
    );

    f.worker.controller = {
      state: 'activated'
    };

    assert.throws(guard, /Vernieuw eerst/);
  }
);

test('archive update guard rejects later available update',
  async () => {
    const f = createUpdateFixture();

    const guard = await prepareArchiveUpdateGuard(
      f.worker, f.isUpdateReady
    );

    f.setUpdateReady(true);

    assert.throws(guard, /Vernieuw eerst/);
  }
);

test('archive update guard rejects registration failure',
  async () => {
    const f = createUpdateFixture();

    f.worker.getRegistration = async () => {
      throw new Error('synthetic failure');
    };

    await assert.rejects(
      () => prepareArchiveUpdateGuard(
        f.worker, f.isUpdateReady
      ),
      /updatecontrole is mislukt/
    );
  }
);

test('archive update guard rejects missing controller',
  async () => {
    await assert.rejects(
      () => prepareArchiveUpdateGuard(
        {}, () => false
      ),
      /updatecontrole is niet beschikbaar/
    );
  }
);

test('archive update guard rejects redundant worker',
  async () => {
    const f = createUpdateFixture();

    const guard = await prepareArchiveUpdateGuard(
      f.worker, f.isUpdateReady
    );

    f.controller.state = 'redundant';

    assert.throws(guard, /Vernieuw eerst/);
  }
);
for (const failedKey of ['cpt.lock','cpt.vcharts','cpt.vault']) {
  test('empty profile resumes after quota failure at '+failedKey, async () => {
    const f = await createRestoreFixture();
    f.local.delete('cpt.lock');
    f.failOn(failedKey);
    await assert.rejects(f.restore(), /niet volledig/);
    assert.equal(f.local.has('cpt.vault'), false);
    f.failOn(null);
    await f.restore();
    assert.deepEqual(f.writes, ['cpt.lock','cpt.vcharts','cpt.vault']);
    for (const [key,value] of Object.entries(f.values)) assert.equal(f.local.get(key),value);
  });
}

test('disappearing lock cannot switch restore to empty profile', async () => {
  const f = await createRestoreFixture();
  await assert.rejects(f.restore(undefined, undefined, async () => {
    f.local.delete('cpt.lock');
    return true;
  }), /gewijzigd/);
  assert.deepEqual(f.writes, []);
});

test('empty profile requires positive window confirmation', async () => {
  const f = await createRestoreFixture();
  f.local.delete('cpt.lock');
  await assert.rejects(f.restore(undefined, undefined, async () => false), /venstercontrole/);
  assert.deepEqual(f.writes, []);
});
