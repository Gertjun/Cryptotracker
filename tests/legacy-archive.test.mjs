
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
