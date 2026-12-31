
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
