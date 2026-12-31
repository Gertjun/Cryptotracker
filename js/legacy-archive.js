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

 const snapshot = archive.entries.map((entry) =>
  entry === null || typeof entry !== 'object'
    ? null
    : Object.freeze({
        key: entry.key,
        value: entry.value,
        bytes: entry.bytes,
        sha256: entry.sha256,
      })
);

Object.freeze(snapshot);

const values = new Map();

for (const entry of snapshot) {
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

const parseOriginal = (key) => {
  const original = values.get(key);
  const parsed = JSON.parse(original);

  if (JSON.stringify(parsed) !== original) {
    throw new Error(
      'De oorspronkelijke opslag heeft een afwijkend JSON-formaat.'
    );
  }

  return parsed;
};

const lock = parseOriginal('cpt.lock');
const vault = parseOriginal('cpt.vault');
const charts = parseOriginal('cpt.vcharts');


validateLegacyMetadata(lock, vault, charts);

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


function hasOnlyFields(value, allowed) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).every(
      (key) => allowed.includes(key)
    )
  );
}

function validBase64(value, minBytes, maxBytes = Infinity) {
  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value)
  ) {
    return false;
  }

  try {
    const decoded = atob(value);

    return (
      btoa(decoded) === value &&
      decoded.length >= minBytes &&
      decoded.length <= maxBytes
    );
  } catch {
    return false;
  }
}

function validEncryptedBox(box) {
  return (
    hasOnlyFields(box, ['iv', 'ct']) &&
    validBase64(box.iv, 12, 12) &&
    validBase64(box.ct, 17)
  );
}

/**
 * Reject unexpected plaintext or unsupported metadata.
 * Does not modify or decrypt the original values.
 */
export function validateLegacyMetadata(lock, vault, charts) {
  const validLock =
    hasOnlyFields(lock, ['pw', 'pks', 'autoLock']) &&
    hasOnlyFields(lock.pw, ['salt', 'it', 'iv', 'ct']) &&
    validBase64(lock.pw.salt, 16, 16) &&
    validBase64(lock.pw.iv, 12, 12) &&
    validBase64(lock.pw.ct, 48, 48) &&
    (
      lock.pw.it === undefined ||
      [250000, 600000].includes(lock.pw.it)
    ) &&
    (
      lock.autoLock === undefined ||
      [-1, 0, 1, 5, 15, 60].includes(lock.autoLock)
    ) &&
    (
      lock.pks === undefined ||
      Array.isArray(lock.pks)
    );

  if (!validLock) {
    throw new Error('Ongeldige herstelmetadata.');
  }

  for (const pk of lock.pks ?? []) {
    if (
      !hasOnlyFields(pk, [
        'id', 'name', 'salt', 'iv', 'ct', 'created',
      ]) ||
      typeof pk.id !== 'string' ||
      !/^[A-Za-z0-9_-]+$/.test(pk.id) ||
      ![
        'iPhone',
        'iPad',
        'Mac',
        'Windows-pc',
        'Android',
        'Passkey',
      ].includes(pk.name) ||
      !(
        validBase64(pk.salt, 32, 32) ||
        pk.salt === btoa('cpt-passkey-prf-v2')
        ) ||
      !validBase64(pk.iv, 12, 12) ||
      !validBase64(pk.ct, 48, 48) ||
      !Number.isSafeInteger(pk.created) ||
      pk.created < 0
    ) {
      throw new Error('Ongeldige passkeymetadata.');
    }
  }

  if (
    !validEncryptedBox(vault) ||
    !validEncryptedBox(charts)
  ) {
    throw new Error('Ongeldige versleutelde opslag.');
  }

  return true;
}

/**
 * Prepare an immutable, verified archive for upload.
 * No network or storage writes are performed.
 */
export async function prepareVerifiedArchive(
  storage,
  password,
  legacyCrypto
) {
  const archive = await buildLegacyArchive(storage);

  for (const entry of archive.entries) {
    Object.freeze(entry);
  }

  Object.freeze(archive.entries);
  Object.freeze(archive);

  await verifyLegacyRecovery(
    archive,
    password,
    legacyCrypto
  );

  for (const entry of archive.entries) {
    if (storage.getItem(entry.key) !== entry.value) {
      throw new Error(
        'De oude opslag is tijdens de herstelcontrole gewijzigd.'
      );
    }
  }

  return Object.freeze({
    archive,
    text: JSON.stringify(archive, null, 2),
  });
}


/**
 * Create a separate, unique archive path.
 */
export function createLegacyArchivePath() {
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-');

  return (
    'Archive/Cryptotracker/' +
    'legacy-' +
    timestamp +
    '-' +
    crypto.randomUUID() +
    '.enc.json'
  );
}

/**
 * Upload and verify a legacy archive.
 * Never modifies or removes local storage.
 */
export async function uploadLegacyArchive(
  storage,
  password,
  legacyCrypto,
  createArchiveClient,
  assertAuthorized = () => {}
) {
  assertAuthorized();
  const prepared = await prepareVerifiedArchive(
    storage,
    password,
    legacyCrypto
  );

  assertAuthorized();
  if (new TextEncoder().encode(prepared.text).byteLength > 16 * 1024 * 1024) {
    throw new Error('Het archief overschrijdt de herstelgrens van 16 MiB.');
  }
  const path = createLegacyArchivePath();
  const client = createArchiveClient(path);

  const repo = await client.checkRepo();

  if (repo?.private !== true) {
    throw new Error(
      'Archivering is uitsluitend toegestaan in een private repository.'
    );
  }

  const existing = await client.getText();

  if (existing !== null) {
    throw new Error(
      'Het archiefbestand bestaat al. Er wordt niets overschreven.'
    );
  }

  for (const entry of prepared.archive.entries) {
    if (storage.getItem(entry.key) !== entry.value) {
      throw new Error(
        'De oude opslag is vóór de upload gewijzigd.'
      );
    }
  }


if ((await client.checkRepo())?.private !== true) {
  throw new Error(
    'De archiefbestemming is niet meer private.'
  );
}

for (const entry of prepared.archive.entries) {
  if (storage.getItem(entry.key) !== entry.value) {
    throw new Error(
      'De oude opslag is vóór de upload gewijzigd.'
    );
  }
}

  assertAuthorized();
  const sha = await client.putFile(
    prepared.archive,
    undefined,
    'Archive encrypted Cryptotracker legacy storage'
  );

  const remote = await client.getText();

  if (
    typeof sha !== 'string' ||
    !/^[a-f0-9]{40}$/.test(sha) ||
    !remote ||
    remote.sha !== sha ||
    remote.text !== prepared.text
  ) {
    throw new Error(
      'De terugleescontrole van het archief is mislukt.'
    );
  }

  await verifyLegacyRecovery(
    JSON.parse(remote.text),
    password,
    legacyCrypto
  );

  for (const entry of prepared.archive.entries) {
    if (storage.getItem(entry.key) !== entry.value) {
      throw new Error(
        'De oude opslag is tijdens de archivering gewijzigd.'
      );
    }
  }


if ((await client.checkRepo())?.private !== true) {
  throw new Error(
    'De archiefbestemming is niet meer private.'
  );
}

for (const entry of prepared.archive.entries) {
  if (storage.getItem(entry.key) !== entry.value) {
    throw new Error(
      'De oude opslag is tijdens de archivering gewijzigd.'
    );
  }
}
  assertAuthorized();
    return Object.freeze({
    path,
    sha,
    verified: true,
    entries: Object.freeze(
      prepared.archive.entries.map((entry) =>
        Object.freeze({
          key: entry.key,
          bytes: entry.bytes,
          sha256: entry.sha256,
        })
      )
    ),
  });
}
/**
 * Revalidate a previously uploaded archive.
 * Never modifies local or remote storage.
 */
export async function revalidateLegacyArchive(
  storage,
  receipt,
  password,
  legacyCrypto,
  createArchiveClient,
  assertAuthorized
) {
  if (typeof assertAuthorized !== 'function') {
    throw new Error('Sessiecontrole ontbreekt.');
  }

  assertAuthorized();

  if (
    receipt?.verified !== true ||
    typeof receipt.path !== 'string' ||
    !/^Archive\/Cryptotracker\/legacy-[a-zA-Z0-9-]+\.enc\.json$/.test(receipt.path) ||
    !/^[a-f0-9]{40}$/.test(receipt.sha) ||
    !Array.isArray(receipt.entries) ||
    receipt.entries.length !== LEGACY_KEYS.length
  ) {
    throw new Error('Ongeldig archiefbewijs.');
  }

  const client = createArchiveClient(receipt.path);

  if ((await client.checkRepo())?.private !== true) {
    throw new Error('De archiefbestemming is niet private.');
  }

  const remote = await client.getText();

  if (!remote || remote.sha !== receipt.sha) {
    throw new Error('Het GitHub-archief ontbreekt of is gewijzigd.');
  }

  const archive = JSON.parse(remote.text);

  await verifyLegacyRecovery(
    archive,
    password,
    legacyCrypto
  );

  const snapshot = [];

  for (const key of LEGACY_KEYS) {
    const entry = archive.entries.find(
      (item) => item.key === key
    );

    const proof = receipt.entries.find(
      (item) => item.key === key
    );

    if (
      !entry ||
      !proof ||
      entry.sha256 !== proof.sha256 ||
      entry.bytes !== proof.bytes ||
      storage.getItem(key) !== entry.value
    ) {
      throw new Error(
        'De lokale opslag komt niet overeen met het archief.'
      );
    }

    snapshot.push(
      Object.freeze({
        key,
        value: entry.value,
      })
    );
  }

  if ((await client.checkRepo())?.private !== true) {
    throw new Error('De archiefbestemming is niet meer private.');
  }

  assertAuthorized();

  for (const entry of snapshot) {
    if (storage.getItem(entry.key) !== entry.value) {
      throw new Error(
        'De lokale opslag is tijdens de controle gewijzigd.'
      );
    }
  }

  return Object.freeze(snapshot);
}
/**
 * Check for other Cryptotracker windows.
 * Fail closed when the service worker cannot confirm.
 */
export async function prepareArchiveUpdateGuard(
  serviceWorker,
  isUpdateReady
) {
  const controller = serviceWorker?.controller;

  if (
    !controller ||
    typeof serviceWorker.getRegistration !== 'function' ||
    typeof isUpdateReady !== 'function'
  ) {
    throw new Error(
      'De updatecontrole is niet beschikbaar.'
    );
  }

  let registration;

  try {
    registration = await serviceWorker.getRegistration();
  } catch {
    throw new Error(
      'De updatecontrole is mislukt.'
    );
  }

  const assertCurrent = () => {
    if (
      !registration ||
      serviceWorker.controller !== controller ||
      registration.active !== controller ||
      controller.state !== 'activated' ||
      registration.installing ||
      registration.waiting ||
      isUpdateReady() !== false
    ) {
      throw new Error(
        'Vernieuw eerst de app voordat je lokale opslag verwijdert.'
      );
    }
  };

  assertCurrent();

  return assertCurrent;
}
export async function assertSingleArchiveWindow(
  serviceWorker = globalThis.navigator?.serviceWorker,
  timeoutMs = 3000
) {
  const controller = serviceWorker?.controller;

  if (!controller) {
    throw new Error(
      'De controle op andere appvensters is niet beschikbaar.'
    );
  }

  const channel = new MessageChannel();

  try {
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(
          'De controle op andere appvensters reageert niet.'
        ));
      }, timeoutMs);

      channel.port1.onmessage = event => {
        clearTimeout(timer);
        resolve(event.data);
      };

      channel.port1.onmessageerror = () => {
        clearTimeout(timer);
        reject(new Error(
          'De venstercontrole is mislukt.'
        ));
      };

      try {
        controller.postMessage(
          { type: 'CPT_ARCHIVE_CHECK_WINDOWS' },
          [channel.port2]
        );
      } catch {
        clearTimeout(timer);
        reject(new Error(
          'De venstercontrole is niet beschikbaar.'
        ));
      }
    });

    if (
      result?.type !== 'CPT_ARCHIVE_WINDOWS_RESULT' ||
      result.ok !== true ||
      !Number.isSafeInteger(result.otherWindows) ||
      result.otherWindows < 0 ||
      serviceWorker.controller !== controller
    ) {
      throw new Error(
        'De venstercontrole kon niet worden bevestigd.'
      );
    }

    if (result.otherWindows !== 0) {
      throw new Error(
        'Sluit alle andere Cryptotracker-vensters en probeer opnieuw.'
      );
    }

    return true;
  } finally {
    channel.port1.close();
    channel.port2.close();
  }
}
export async function restoreLegacyArchive(
  storage,
  archive,
  password,
  legacyCrypto,
  assertAuthorized,
  assertSingleWindow
) {
  if (
    typeof assertAuthorized !== 'function' ||
    typeof assertSingleWindow !== 'function'
  ) {
    throw new Error('De herstelbeveiliging ontbreekt.');
  }

  assertAuthorized();

  const initial = LEGACY_KEYS.map(key => storage.getItem(key));
  const candidate = structuredClone(archive);

  await verifyLegacyRecovery(
    candidate,
    password,
    legacyCrypto
  );

  const values = new Map(
    candidate.entries.map(entry => [
      entry.key,
      entry.value
    ])
  );

  if (await assertSingleWindow() !== true) {
    throw new Error('De venstercontrole kon niet worden bevestigd.');
  }
  assertAuthorized();

  const lock = values.get('cpt.lock');
  const vault = values.get('cpt.vault');
  const charts = values.get('cpt.vcharts');

  if (LEGACY_KEYS.some((key, index) => storage.getItem(key) !== initial[index])) {
    throw new Error('De lokale opslag is tijdens het herstel gewijzigd.');
  }
  const fresh = storage.getItem('cpt.lock') === null;
  if (!fresh && storage.getItem('cpt.lock') !== lock) {
    throw new Error(
      'De lokale sleutelgegevens komen niet overeen met het archief.'
    );
  }

  if (storage.getItem('cpt.vault') !== null) {
    throw new Error(
      'Er bestaat al een lokale kluis. Deze wordt niet overschreven.'
    );
  }

  const existingCharts = storage.getItem('cpt.vcharts');

  if (
    existingCharts !== null &&
    (fresh || existingCharts !== charts)
  ) {
    throw new Error(
      'Er bestaat al een afwijkende lokale grafiekcache.'
    );
  }

  try {
    // Schrijf de lock eerst. Bij uitval blijft de app in herstelmodus.
    if (fresh) {
      storage.setItem('cpt.lock', lock);
      assertAuthorized();
      if (storage.getItem('cpt.lock') !== lock ||
          storage.getItem('cpt.vault') !== null ||
          storage.getItem('cpt.vcharts') !== null) {
        throw new Error('De lokale opslag is gewijzigd.');
      }
    }
    if (existingCharts === null) {
      storage.setItem('cpt.vcharts', charts);
    }

    if (
      storage.getItem('cpt.vcharts') !== charts ||
      storage.getItem('cpt.lock') !== lock ||
      storage.getItem('cpt.vault') !== null
    ) {
      throw new Error('De lokale opslag is gewijzigd.');
    }

    assertAuthorized();

    storage.setItem('cpt.vault', vault);

    if (
      storage.getItem('cpt.vault') !== vault ||
      storage.getItem('cpt.vcharts') !== charts ||
      storage.getItem('cpt.lock') !== lock
    ) {
      throw new Error('De terugleescontrole is mislukt.');
    }
  } catch {
    throw new Error(
      'Het herstel kon niet volledig worden bevestigd. ' +
      'Bewaar het archiefbestand en controleer de lokale opslag. ' +
      'Er worden geen bestaande gegevens automatisch verwijderd.'
    );
  }

  return Object.freeze({ restored: true });
}
/**
 * Remove only the verified legacy vault and chart cache.
 * Never remove lock metadata or active Core storage.
 */
export async function removeVerifiedLegacyArchive(
  storage,
  receipt,
  password,
  legacyCrypto,
  createArchiveClient,
  assertAuthorized,
  assertSingleWindow
) {
  if (
    typeof assertAuthorized !== 'function' ||
    typeof assertSingleWindow !== 'function'
  ) {
    throw new Error('De verwijderingsbeveiliging ontbreekt.');
  }

  assertAuthorized();

  const candidate = structuredClone(receipt);

  const snapshot = await revalidateLegacyArchive(
    storage,
    candidate,
    password,
    legacyCrypto,
    createArchiveClient,
    assertAuthorized
  );

  const values = new Map(
    snapshot.map(entry => [
      entry.key,
      entry.value
    ])
  );

  const lock = values.get('cpt.lock');
  const vault = values.get('cpt.vault');
  const charts = values.get('cpt.vcharts');

  const client = createArchiveClient(candidate.path);

  const remote = await client.getText();

  if (
    !remote ||
    remote.sha !== candidate.sha
  ) {
    throw new Error(
      'Het GitHub-archief ontbreekt of is gewijzigd.'
    );
  }

  const archive = JSON.parse(remote.text);

  await verifyLegacyRecovery(
    archive,
    password,
    legacyCrypto
  );

  for (const entry of archive.entries) {
    if (values.get(entry.key) !== entry.value) {
      throw new Error(
        'Het GitHub-archief is gewijzigd.'
      );
    }
  }

  if ((await client.checkRepo())?.private !== true) {
    throw new Error(
      'De archiefbestemming is niet meer private.'
    );
  }

  if (await assertSingleWindow() !== true) {
    throw new Error(
      'De venstercontrole kon niet worden bevestigd.'
    );
  }

  assertAuthorized();

  if (
    storage.getItem('cpt.lock') !== lock ||
    storage.getItem('cpt.vault') !== vault ||
    storage.getItem('cpt.vcharts') !== charts
  ) {
    throw new Error(
      'De lokale opslag is tijdens de controle gewijzigd.'
    );
  }

  try {
    storage.removeItem('cpt.vault');

    if (
      storage.getItem('cpt.vault') !== null ||
      storage.getItem('cpt.lock') !== lock ||
      storage.getItem('cpt.vcharts') !== charts
    ) {
      throw new Error('De verwijderingscontrole is mislukt.');
    }

    assertAuthorized();

    storage.removeItem('cpt.vcharts');

    if (
      storage.getItem('cpt.vault') !== null ||
      storage.getItem('cpt.vcharts') !== null ||
      storage.getItem('cpt.lock') !== lock
    ) {
      throw new Error('De eindcontrole is mislukt.');
    }
  } catch {
    throw new Error(
      'De verwijdering kon niet volledig worden bevestigd. ' +
      'Bewaar het versleutelde GitHub-archief. ' +
      'Er worden geen verdere gegevens automatisch verwijderd.'
    );
  }

  return Object.freeze({
    removed: true,
    removedBytes:
      new TextEncoder().encode(vault).byteLength +
      new TextEncoder().encode(charts).byteLength,
  });
}