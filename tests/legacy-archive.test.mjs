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
