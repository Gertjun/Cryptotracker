import { validateCryptotrackerPayload } from './payload-validation.js';
/**
 * Cryptotracker legacy archive.
 * App-specific archive preparation.
 * Scope: A-CPT-ARCHIVE.
 */

const LEGACY_KEYS = Object.freeze([
  'cpt.lock',
  'cpt.vault',
  'cpt.vcharts',
]);

/**
 * Inspect legacy storage without modifying it.
 * Never return encrypted contents or credentials.
 */
export function inspectLegacyArchive(storage) {
  const entries = LEGACY_KEYS.map((key) => {
    const value = storage.getItem(key);

    return {
      key,
      present: value !== null,
      bytes: value === null
        ? 0
        : new TextEncoder().encode(value).byteLength,
    };
  });

  return {
    entries,
    complete: entries.every(
      (entry) => entry.present && entry.bytes > 0
    ),
    totalBytes: entries.reduce(
      (total, entry) => total + entry.bytes,
      0
    ),
    removableBytes: entries
      .filter((entry) => entry.key !== 'cpt.lock')
      .reduce(
        (total, entry) => total + entry.bytes,
        0
      ),
  };
}

const ARCHIVE_FORMAT = 'cryptotracker-legacy-archive';
const ARCHIVE_VERSION = 1;

async function sha256Text(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    bytes
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Prepare an archive from the original legacy values.
 * Does not decrypt, upload or modify storage.
 */
export async function buildLegacyArchive(storage) {
  const snapshot = LEGACY_KEYS.map((key) => ({
    key,
    value: storage.getItem(key),
  }));

  if (snapshot.some(
    ({ value }) =>
      typeof value !== 'string' || value.length === 0
  )) {
    throw new Error(
      'De oude versleutelde opslag is onvolledig.'
    );
  }

  const entries = await Promise.all(
    snapshot.map(async ({ key, value }) => ({
      key,
      bytes: new TextEncoder().encode(value).byteLength,
      sha256: await sha256Text(value),
      value,
    }))
  );

  if (snapshot.some(
    ({ key, value }) => storage.getItem(key) !== value
  )) {
    throw new Error(
      'De oude opslag is tijdens de voorbereiding gewijzigd.'
    );
  }

  return {
    format: ARCHIVE_FORMAT,
    version: ARCHIVE_VERSION,
    createdAt: new Date().toISOString(),
    entries,
  };
}

/**
 * Validate decrypted legacy contents without changing app state.
 * Never return decrypted contents or synchronization settings.
 */
export function validateLegacyContents(vault, charts) {
  const isObject = (value) =>
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value);

  if (!isObject(vault)) {
    throw new Error('De oude kluis is ongeldig.');
  }

  if (!validateCryptotrackerPayload(vault.data)) {
    throw new Error(
      'De oude financiële gegevens zijn ongeldig.'
    );
  }

  if (!isObject(charts)) {
    throw new Error('De oude grafiekcache is ongeldig.');
  }

  for (const [key, chart] of Object.entries(charts)) {
    if (
      !key.trim() ||
      ['__proto__', 'constructor', 'prototype'].includes(key) ||
      !isObject(chart) ||
      !Number.isFinite(chart.ts) ||
      chart.ts < 0 ||
      !Array.isArray(chart.pts)
    ) {
      throw new Error(
        'De oude grafiekcache bevat ongeldige gegevens.'
      );
    }

    for (const point of chart.pts) {
      if (
        !Array.isArray(point) ||
        point.length !== 2 ||
        !Number.isFinite(point[0]) ||
        point[0] < 0 ||
        !Number.isFinite(point[1])
      ) {
        throw new Error(
          'De oude grafiekcache bevat ongeldige koerspunten.'
        );
      }
    }
  }

  return true;
}
