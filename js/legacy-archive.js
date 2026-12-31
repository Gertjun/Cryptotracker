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


/**
 * Verify legacy archive recovery without changing app state.
 * Uses the existing legacy cryptographic functions.
 */
export async function verifyLegacyRecovery(
  archive,
  password,
  legacyCrypto
) {
  if (
    archive?.format !== ARCHIVE_FORMAT ||
    archive.version !== ARCHIVE_VERSION ||
    !Array.isArray(archive.entries) ||
    archive.entries.length !== LEGACY_KEYS.length
  ) {
    throw new Error('Ongeldig herstelarchief.');
  }

  const values = new Map();

  for (const entry of archive.entries) {
    if (
      !entry ||
      !LEGACY_KEYS.includes(entry.key) ||
      values.has(entry.key) ||
      typeof entry.value !== 'string' ||
      entry.value.length === 0 ||
      entry.bytes !== new TextEncoder()
        .encode(entry.value).byteLength ||
      entry.sha256 !== await sha256Text(entry.value)
    ) {
      throw new Error(
        'De integriteitscontrole van het archief is mislukt.'
      );
    }

    values.set(entry.key, entry.value);
  }

  if (typeof password !== 'string' || !password.length) {
    throw new Error('Voer het oude herstelwachtwoord in.');
  }

  let raw;

  try {
    const lock = JSON.parse(values.get('cpt.lock'));
    const vault = JSON.parse(values.get('cpt.vault'));
    const charts = JSON.parse(values.get('cpt.vcharts'));

    const wrapped = lock.pw;

    if (!wrapped) {
      throw new Error('Herstelmetadata ontbreekt.');
    }

    const rounds = legacyCrypto.kdfRounds(
      wrapped.it
    );

    const wrappingKey = await legacyCrypto.deriveKey(
      password,
      legacyCrypto.b64ToBuf(wrapped.salt),
      rounds
    );

    raw = await legacyCrypto.aesDec(
      wrappingKey,
      wrapped
    );

    if (!(raw instanceof Uint8Array) || raw.length !== 32) {
      throw new Error('Ongeldige datasleutel.');
    }

    const key = await legacyCrypto.importAes(raw);
    const decoder = new TextDecoder('utf-8', {
      fatal: true,
    });

    const vaultContents = JSON.parse(
      decoder.decode(
        await legacyCrypto.aesDec(key, vault)
      )
    );

    const chartContents = JSON.parse(
      decoder.decode(
        await legacyCrypto.aesDec(key, charts)
      )
    );

    return validateLegacyContents(
      vaultContents,
      chartContents
    );
  } catch {
    throw new Error(
      'Herstelcontrole mislukt. Controleer het oude ' +
      'herstelwachtwoord en de geldigheid van het archief.'
    );
  } finally {
    if (raw instanceof Uint8Array) {
      raw.fill(0);
    }
  }
}
