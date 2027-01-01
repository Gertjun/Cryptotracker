// Runtimebrug tussen de bestaande Cryptotracker-UI en de PWA-Core-kluis.
// Legacy-opslag blijft behouden; het oude SyncData-bestand wordt alleen-lezen geïmporteerd en nooit gewijzigd.
import * as vault from './vault.js';
import * as sync from './sync.js';
import * as github from './github.js';
import * as biometric from './biometric.js';
import * as pairUi from './pairing-ui.js';
import { createLegacyStorageAdapter } from './legacy-adapter.js';
import * as sessionLock from './session-lock.js';
import { APP } from '../config.js';

let core;
let adapter;
let deviceSettings = { github: {}, app: {} };
let releaseSession = null;
let sessionTask = null;
let active = false;
let syncPromise = null;
let syncAgain = false;
let connectionTask = null;
let restoring = false;
let dataSaveSequence = 0;
// Ook apparaat- en grafiekwrites kunnen nog vóór de Core-queue wachten.
let adapterSequence = 0;
let lastHiddenAt = 0;
let lockTimer = null;
let pendingMigration = null;
let incomingPair = null;
let gateBusy = false;
let pairingOutBusy = false;
let pairingGeneration = 0;
let locking = false;
let archivingLegacy = false;
let verifiedArchiveReceipt = null;
let archiveGeneration = 0;
let securityOperations = 0;

async function runSecurityOperation(operation) {
  if (archivingLegacy) {
    throw new Error('Wacht totdat de archivering is afgerond.');
  }

  securityOperations++;
  try {
    return await operation();
  } finally {
    securityOperations--;
  }
}

const $ = (selector) => document.querySelector(selector);
const clone = (value) => structuredClone(value ?? {});
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function show(title, message, body, error = '') {
  document.body.classList.add('locked');
  document.body.classList.remove('private');
  $('#topbar').innerHTML = '';
  $('#view').innerHTML = `<section class="lock" id="core-gate" aria-labelledby="core-gate-title">
    <div class="lock-ic" aria-hidden="true">🔐</div>
    <h2 id="core-gate-title">${escapeHtml(title)}</h2>
    <p class="hint">${escapeHtml(message)}</p>
    <div id="core-gate-body">${body}</div>
    <p class="err" id="core-gate-error" role="alert">${escapeHtml(error)}</p>
  </section>`;
}

function setError(error) {
  const node = $('#core-gate-error');
  if (node) node.textContent = error?.message || String(error || 'Er is iets misgegaan.');
}

function formField(id, label, type = 'text', value = '', autocomplete = '') {
  return `<div class="field"><label for="${id}">${escapeHtml(label)}</label>
    <input id="${id}" type="${type}" value="${escapeHtml(value)}" autocomplete="${autocomplete}" required></div>`;
}

function githubFields(initial = {}) {
  return `${formField('core-owner', 'GitHub-eigenaar', 'text', initial.owner || 'Gertjun', 'username')}
    ${formField('core-repo', 'Repository', 'text', initial.repo || 'SyncData')}
    ${formField('core-token', 'GitHub-token', 'password', initial.token || '', 'off')}
    ${formField('core-branch', 'Branch', 'text', initial.branch || 'main')}`;
}

function updatePairingFields() {
  const input = $('#core-pair-code');
  if (!input) return;
  const code = pairUi.extractPairCode(input.value);
  $('#core-pair-legacy').hidden = !code || pairUi.isFullPairCode(code);
  $('#core-manual-setup').hidden = Boolean(code);
}

// Alleen een schoon profiel of een afgebroken herstel met lokale lock.
function canRecoverArchive() {
  const keys = Object.keys(localStorage).filter(key => key !== 'cpt:nav-collapsed' && /^cpt[.:]/.test(key));
  return !hasLocalCoreVault() && (keys.length === 0 ||
    (window.CryptoPortfolioLegacy.legacyRecoveryRequired() &&
     keys.every(key => key === 'cpt.lock' || key === 'cpt.vcharts')));
}

function setupScreen(error = '') {
  const incoming = incomingPair;
  incomingPair = null;
  if (incoming?.invalid) error = 'Deze koppellink is ongeldig. Maak een nieuwe koppelcode.';
    const recoveryRequired =
    window.CryptoPortfolioLegacy.legacyRecoveryRequired();

  const hasLegacy =
    !recoveryRequired &&
    core.legacyAdapter &&
    window.CryptoPortfolioLegacy.hasLegacyData();
  const oldGh = hasLegacy ? window.CryptoPortfolioLegacy.snapshot().settings?.gh || {} : {};
  const repo = typeof oldGh.repo === 'string' ? oldGh.repo.split('/') : [];
  const initial = {
    owner: repo.length === 2 ? repo[0] : 'Gertjun',
    repo: repo.length === 2 ? repo[1] : 'SyncData',
    token: oldGh.token || '',
    branch: oldGh.branch || 'main',
  };
  const legacyChoice = hasLegacy ? `<button class="btn" type="button" data-core-action="migrate">Bestaande gegevens op dit apparaat overzetten</button>` : '';
    show(
    recoveryRequired
      ? 'Crypto Portfolio herstellen'
      : 'PWA-Core instellen',
    recoveryRequired
      ? 'Herstel een bestaande kluis of controleer een oud versleuteld archiefbestand.'
      : 'De nieuwe kluis staat los van de oude opslag. De bestaande gegevens en het oude synchronisatiebestand blijven behouden.',
    `<div class="core-actions">
      <div class="field"><label for="core-pair-code">Koppelcode of QR-link</label><textarea id="core-pair-code" class="pair-code" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea></div>
      <div id="core-pair-legacy" hidden>
        ${formField('core-pair-pin', 'Pincode (oude koppelcode)', 'text', '', 'one-time-code')}
        ${formField('core-pair-password', 'Core-wachtwoord', 'password', '', 'current-password')}
      </div>
      <button class="btn" type="button" data-core-action="pair">Koppelen en ophalen</button>
      <div class="core-actions" id="core-manual-setup">
      ${legacyChoice}
            ${canRecoverArchive() ? `
        <details>
          <summary>Oud versleuteld archief herstellen</summary>
          <div class="mt-2">
            <p class="hint">
              Selecteer het versleutelde archiefbestand
              dat je eerder vanaf GitHub hebt gedownload.
            </p>
            <div class="field">
              <label for="core-archive-file">Archiefbestand</label>
              <input id="core-archive-file" type="file"
                accept=".json,application/json">
            </div>
            ${formField(
              'core-archive-password',
              'Oud kluiswachtwoord',
              'password',
              '',
              'current-password'
            )}
            <button class="btn sec" type="button"
              data-core-action="verify-archive">
              Archief controleren
            </button>
              <p id="core-archive-result"
              class="hint" role="status"></p>
              <button class="btn sec" type="button"
               data-core-action="restore-archive">
               Archief herstellen
              </button>
              <p class="hint">
               Voor herstel moet je het oude kluiswachtwoord
               opnieuw invoeren. Bestaande gegevens worden
               niet overschreven.
              </p>
          </div>
        </details>` : ''}
      <button class="btn sec" type="button" data-core-action="import">Bestaande Core-kluis van GitHub openen</button>
      <details><summary>GitHub-instellingen</summary><div class="mt-2">${githubFields(initial)}</div></details>
      <p class="hint">Gebruik een nieuw Core-wachtwoord van minimaal 12 tekens. Dit is niet het oude synchronisatiewachtwoord.</p>
      ${formField('core-password', 'Core-wachtwoord (nieuw bij migratie, bestaand bij koppelen)', 'password', '', 'current-password')}
      ${formField('core-password-confirm', 'Herhaal Core-wachtwoord', 'password', '', 'new-password')}
      ${recoveryRequired
  ? '<p class="hint">Herstel eerst een bestaande kluis. Het aanmaken van een lege kluis is geblokkeerd.</p>'
  : '<button class="btn sec" type="button" data-core-action="empty">Nieuwe lege kluis maken</button>'}
      </div>
    </div>`, error);
  const input = $('#core-pair-code');
  if (incoming?.code) input.value = incoming.code;
  input.addEventListener('input', updatePairingFields);
  updatePairingFields();
}

function unlockScreen(error = '', recovery = false) {
  const hasPasskey = biometric.isEnrolled();
  show('Crypto Portfolio ontgrendelen',
    'Open de PWA-Core-kluis. De oude lokale gegevens blijven onaangeraakt.',
    `<form id="core-unlock-form">
      ${formField('core-unlock-password', 'Core-wachtwoord', 'password', '', 'current-password')}
      <button class="btn" type="submit">Ontgrendel</button>
    </form>
    ${hasPasskey ? '<button class="btn sec" type="button" data-core-action="passkey">Ontgrendel met passkey</button>' : ''}
    ${recovery ? '<p class="hint">De kluis bevat ongeldige gegevens en blijft gesloten. Vul het Core-wachtwoord in om de oorspronkelijke versleutelde kluis veilig te stellen.</p><button class="btn sec" type="button" data-core-action="invalid-recovery">Versleutelde herstelkopie downloaden</button>' : ''}
    <button class="btn sec" type="button" data-core-action="lock-info">Waarom is dit nodig?</button>`, error);
}

function githubConfigFromForm({ required = true } = {}) {
  const owner = $('#core-owner')?.value.trim();
  const repo = $('#core-repo')?.value.trim();
  const token = $('#core-token')?.value.trim();
  const branch = $('#core-branch')?.value.trim() || 'main';
  if (required && (!owner || !repo || !token)) throw new Error('Vul GitHub-eigenaar, repository en token in.');
  return { owner, repo, token, branch, path: 'crypto-portfolio.pwa-core-v1.json' };
}

async function acquireSession() {
  if (releaseSession) return;
  if (sessionTask) return sessionTask;
  sessionTask = (async () => {
    const handle = await sessionLock.acquireSessionLock();
    if (!handle) throw new sessionLock.SessionLockBusyError();
    releaseSession = () => handle.release();
  })().finally(() => { sessionTask = null; });
  return sessionTask;
}

async function installAppSettings(settingsBox) {
  deviceSettings = settingsBox && typeof settingsBox === 'object'
    ? {
      autoLockMinutes: 5,
      ...settingsBox,
      // Synchronisatie is opt-in: ontbrekende of oudere instellingen betekenen uit.
      syncEnabled: settingsBox.syncEnabled === true,
      github: settingsBox.github || {},
      app: settingsBox.app || {},
    }
    : { autoLockMinutes: 5, syncEnabled: false, github: {}, app: {} };
  adapter = createLegacyStorageAdapter(vault);
}

function appGithubSettings() {
  const g = deviceSettings.github || {};
  return {
    owner: g.owner || '',
    repo: g.repo || '',
    token: g.token || '',
    branch: g.branch || 'main',
    path: 'crypto-portfolio.pwa-core-v1.json',
  };
}

async function activate() {
  await installAppSettings(await vault.getDeviceSettings());
  active = true;
  const g = appGithubSettings();
  window.CryptoPortfolioLegacy.setRuntime(runtime);
  window.CryptoPortfolioLegacy.activateCore(vault.getData(), deviceSettings);
  if (deviceSettings.syncEnabled === true && g.owner && g.repo && g.token) {
    void syncNow(true).catch(() => {});
  }
  scheduleAutoLock();
}

async function createFromLegacy() {
    if (window.CryptoPortfolioLegacy.legacyRecoveryRequired()) {
    throw new Error('Herstel eerst de bestaande kluis.');
  }
  const pw = $('#core-password')?.value || '';
  const confirm = $('#core-password-confirm')?.value || '';
  if (pw.length < 12) throw new Error('Kies een Core-wachtwoord van minimaal 12 tekens.');
  if (pw !== confirm) throw new Error('De wachtwoorden zijn niet gelijk.');
  const snapshot = window.CryptoPortfolioLegacy.snapshot();
  if (!snapshot.data || typeof snapshot.data !== 'object') throw new Error('De bestaande gegevens zijn niet beschikbaar.');

  // Alleen lezen en samenvoegen in geheugen. Er wordt nog niets naar Core of GitHub geschreven.
  const legacyRemote = await window.CryptoPortfolioLegacy.readLegacyRemote();
  const migrationData = legacyRemote
    ? window.CryptoPortfolioLegacy.merge(snapshot.data, legacyRemote)
    : snapshot.data;
  const counts = core.legacyAdapter.summarizeLegacyData(migrationData);
  const owner = $('#core-owner')?.value.trim() || '';
  const repo = $('#core-repo')?.value.trim() || '';
  const token = $('#core-token')?.value.trim() || '';
  const branch = $('#core-branch')?.value.trim() || 'main';

  pendingMigration = { pw, snapshot, migrationData, owner, repo, token, branch };
  const remoteNote = legacyRemote
    ? 'Het bestaande SyncData-bestand is gevonden en alleen-lezen samengevoegd met de lokale gegevens.'
    : 'Er is geen bestaand SyncData-bestand ingelezen. Dit kan betekenen dat het bestand ontbreekt of dat repository, branch, pad of toegang niet klopt. Controleer die instellingen; bevestig alleen lokale migratie als je dat bewust wilt.';
  const confirmLabel = legacyRemote ? 'Bevestig migratie naar Core' : 'Bevestig lokale migratie zonder remote data';
  show('Controleer de gegevens vóór migratie',
    'Dit overzicht toont uitsluitend aantallen. Er zijn nog geen gegevens naar de nieuwe Core-kluis geschreven.',
    `<p>${escapeHtml(remoteNote)}</p>
      <dl class="core-migration-summary">
        <div><dt>Transacties</dt><dd>${counts.transactions}</dd></div>
        <div><dt>Collectie-items</dt><dd>${counts.collections}</dd></div>
        <div><dt>Koershistoriepunten</dt><dd>${counts.history}</dd></div>
        <div><dt>Verwijdermarkeringen</dt><dd>${counts.deletionMarkers}</dd></div>
      </dl>
      <p class="hint">De oude lokale opslag en het oude remote bestand blijven onaangeroerd. Core-synchronisatie blijft uit totdat je die later zelf inschakelt.</p>
      <div class="core-actions">
        <button class="btn" type="button" data-core-action="confirm-migrate">${confirmLabel}</button>
        <button class="btn sec" type="button" data-core-action="cancel-migrate">Annuleren</button>
      </div>`);
}

async function confirmLegacyMigration() {
    if (window.CryptoPortfolioLegacy.legacyRecoveryRequired()) {
    throw new Error('Herstel eerst de bestaande kluis.');
  }
  if (!pendingMigration) throw new Error('Er staat geen migratie ter bevestiging klaar. Begin opnieuw.');
  const pending = pendingMigration;
  await acquireSession();
    if (window.CryptoPortfolioLegacy.legacyRecoveryRequired()) {
    throw new Error('Herstel eerst de bestaande kluis.');
  }
  const migrationSnapshot = {
    ...pending.snapshot,
    data: pending.migrationData,
    settings: { ...pending.snapshot.settings, gh: {
      repo: pending.owner && pending.repo ? `${pending.owner}/${pending.repo}` : '',
      token: pending.token,
      branch: pending.branch,
    } },
    coreDeviceSettings: { autoLockMinutes: 5, syncEnabled: false, legacyMigrationVerified: true },
  };
  const migrationAdapter = createLegacyStorageAdapter(vault);
  await migrationAdapter.create(pending.pw, migrationSnapshot);
  // De adapter heeft data én versleutelde apparaatinstellingen teruggelezen en vergeleken.
  await vault.flush();
  const storedSettings = await vault.getDeviceSettings();
  const storageStatus = vault.getStorageStatus?.();
  if (!vault.isUnlocked() || !vault.getData() ||
      storedSettings?.legacyMigrationVerified !== true ||
      storageStatus?.pending === true ||
      (Number.isInteger(storageStatus?.requestedRevision) && Number.isInteger(storageStatus?.persistedRevision) &&
       storageStatus.persistedRevision < storageStatus.requestedRevision)) {
    throw new Error('De controle van de nieuwe Core-kluis is niet geslaagd. De oude gegevens blijven behouden; probeer het later opnieuw.');
  }
  await installAppSettings(storedSettings);
  await activate();
  pendingMigration = null;
}

async function createEmpty() {
    if (window.CryptoPortfolioLegacy.legacyRecoveryRequired()) {
    throw new Error('Herstel eerst de bestaande kluis.');
  }
  const pw = $('#core-password')?.value || '';
  const confirm = $('#core-password-confirm')?.value || '';
  if (pw.length < 12) throw new Error('Kies een Core-wachtwoord van minimaal 12 tekens.');
  if (pw !== confirm) throw new Error('De wachtwoorden zijn niet gelijk.');
    await acquireSession();
  if (window.CryptoPortfolioLegacy.legacyRecoveryRequired()) {
    throw new Error('Herstel eerst de bestaande kluis.');
  }
  const settingsBox = {
    autoLockMinutes: 5,
    syncEnabled: false,
    github: githubConfigFromForm({ required: false }),
    app: { settings: {}, prices: {}, visit: null },
  };
  await vault.create(pw, { schema: 1, v: 1, txs: [], deleted: [], updated: Date.now() });
  await vault.setDeviceSettings(settingsBox);
  await vault.flush();
  await installAppSettings(settingsBox);
  await activate();
}

async function importFromGitHub() {
  const pw = $('#core-password')?.value || '';
  if (!pw) throw new Error('Vul het Core-wachtwoord in om de bestaande kluis te openen.');
  const config = githubConfigFromForm();
  await acquireSession();
  const client = github.createClient(config);
  await client.checkRepo();
  const remote = await client.getFile();
  if (!remote) throw new Error('Geen Core-kluis gevonden op het opgegeven pad. Controleer repository en branch.');
  await vault.importEnvelope(remote.envelope, pw);
  const current = await vault.getDeviceSettings();
  const next = current || { autoLockMinutes: 5, github: config, app: {} };
  next.github = config;
  next.syncEnabled = true;
  await vault.setDeviceSettings(next);
  await vault.flush();
  await activate();
}

// Een bestaande kluis mag door een QR-link of geplakte code nooit worden vervangen.
const hasLocalCoreVault = () => vault.isUnlocked() || vault.hasVault() || localStorage.getItem(vault.KEYS.vault) !== null;

async function importFromPairing() {
  if (hasLocalCoreVault()) throw new Error('Op dit apparaat bestaat al een kluis.');
  const pairing = await pairUi.openPairing({
    input: $('#core-pair-code')?.value,
    pin: $('#core-pair-pin')?.value,
    context: APP.storagePrefix,
  });
  const config = pairing.syncConfig;
  if (config.path !== APP.defaultDataPath) throw new Error('Deze koppelcode verwijst niet naar het Cryptotracker Core-bestand.');
  const password = $('#core-pair-password')?.value || '';
  if (!pairing.dataKey && !password) throw new Error('Vul ook het wachtwoord van je kluis in.');
  await acquireSession();
  try {
    if (hasLocalCoreVault()) throw new Error('Op dit apparaat bestaat al een kluis.');
    const client = github.createClient(config);
    await client.checkRepo();
    const remote = await client.getFile();
    if (!remote) throw new Error('Geen Core-kluis gevonden op het opgegeven pad.');
    const settingsBox = { autoLockMinutes: 5, syncEnabled: true, github: config, app: {} };
    const syncMeta = { sha: remote.sha, dirty: false, lastSyncAt: Date.now() };
    if (pairing.dataKey) {
      if (Date.now() >= pairing.expiresAt) throw new Error('Deze koppelcode is verlopen. Maak een nieuwe code.');
      await vault.importEnvelopeWithKey(remote.envelope, pairing.dataKey, { deviceSettings: settingsBox, syncMeta });
    } else {
      await vault.importEnvelope(remote.envelope, password);
      vault.setSyncMeta(syncMeta);
      await vault.setDeviceSettings(settingsBox);
    }
    await vault.flush();
    // Pas na duurzame import verbruiken. Een fout wachtwoord kan opnieuw worden geprobeerd.
    let replayWarning = '';
    try { pairing.markUsed(); } catch (error) { replayWarning = 'Gekoppeld, maar de replaybescherming kon niet worden bijgewerkt: ' + error.message; }
    await activate();
    window.CryptoPortfolioLegacy.toast(replayWarning || 'Kluis opgehaald van GitHub.');
  } catch (error) {
    // Bij een fout blijft een eventueel al opgeslagen kluis behouden; nooit resetten.
    if (active) {
      active = false;
      adapter = null;
      deviceSettings = { github: {}, app: {} };
      window.CryptoPortfolioLegacy.lockCore();
    }
    vault.lock();
    const release = releaseSession;
    releaseSession = null;
    if (release) await release();
    if (hasLocalCoreVault()) unlockScreen(error.message);
    throw error;
  }
}

function receivePairLink() {
  const incoming = pairUi.takeIncomingPairCode();
  if (!incoming) return;
  if (hasLocalCoreVault()) {
    const message = 'Op dit apparaat bestaat al een kluis. Er is niets gewijzigd.';
    if (active) window.CryptoPortfolioLegacy.toast(message);
    else unlockScreen(message);
    return;
  }
  if (gateBusy) { setError('Er loopt al een handeling. Open de koppellink opnieuw zodra deze klaar is.'); return; }
  incomingPair = incoming;
    if (
    window.CryptoPortfolioLegacy.legacyRecoveryRequired() ||
    !window.CryptoPortfolioLegacy.legacyLocked()
  ) setupScreen();
}

async function openPairOut() {
    if (archivingLegacy) {
    throw new Error('Wacht totdat de archivering is afgerond.');
  }
  if (!active || locking || !vault.isUnlocked()) throw new Error('Ontgrendel eerst de Core-kluis.');
  if (connectionTask) throw new Error('Synchronisatie-instellingen worden bijgewerkt.');
  if (!getSyncInfo().enabled || !getSyncInfo().configured) throw new Error('Activeer eerst Core-synchronisatie.');
  if (pairingOutBusy || $('#dlg-pair')?.open) return;
  pairingOutBusy = true;
  const generation = pairingGeneration;
  const session = releaseSession;
  const isAuthorized = () => active && !locking && vault.isUnlocked() && releaseSession === session && pairingGeneration === generation;
  try {
    await syncNow(true);
    if (!isAuthorized()) throw new Error('De kluis is vergrendeld.');
    return await pairUi.openPairOutDialog({
      syncConfig: appGithubSettings(), dataKey: vault.getDataKey(), context: APP.storagePrefix,
      appName: APP.name, toast: (message) => window.CryptoPortfolioLegacy.toast(message), isAuthorized,
    });
  } finally { pairingOutBusy = false; }
}

async function unlockLocal(password) {
  await acquireSession();
  await vault.unlockWithPassword(password);
  await activate();
}

async function unlockPasskey() {
  await acquireSession();
  const key = await biometric.unlock();
  await vault.unlockWithKey(key);
  await activate();
}

async function enrollExistingPasskey() {
  return runSecurityOperation(async () => {
    if (!active) throw new Error('Ontgrendel eerst de Core-kluis.');
    await adapter.enrollExistingPasskey(biometric);
    window.CryptoPortfolioLegacy.toast('Bestaande passkey aan Core gekoppeld');
  });
}

async function enrollNewPasskey() {
  return runSecurityOperation(async () => {
    if (!active) throw new Error('Ontgrendel eerst de Core-kluis.');
    if (!(await biometric.isSupported())) throw new Error('Passkeys met PRF worden niet door deze browser of dit apparaat ondersteund.');
    await biometric.enroll(vault.getDataKey());
    window.CryptoPortfolioLegacy.toast('Nieuwe Core-passkey toegevoegd');
  });
}

async function changePassword(current, next) {
  return runSecurityOperation(async () => {
    if (!active) throw new Error('Ontgrendel eerst de Core-kluis.');
    if (typeof next !== 'string' || next.length < 12) throw new Error('Kies een nieuw wachtwoord van minimaal 12 tekens.');
    await vault.changePassword(current, next);
    await vault.flush();
    await syncNow(false);
  });
}

function getSyncInfo() {
  const settings = appGithubSettings();
  const meta = vault.getSyncMeta();
  return {
    enabled: deviceSettings.syncEnabled === true,
    configured: Boolean(settings.owner && settings.repo && settings.token),
    lastSyncAt: Number.isFinite(meta?.lastSyncAt) ? meta.lastSyncAt : null,
    dirty: meta?.dirty === true,
  };
}

function getInfo() {
  return { coreVersion: APP.coreVersion, coreCommit: APP.coreCommit };
}

function assertSyncEnabled() {
  if (deviceSettings.syncEnabled !== true) {
    throw new Error('Activeer eerst Core-synchronisatie om GitHub-versies te openen.');
  }
}

async function githubApi(url) {
  assertSyncEnabled();
  const settings = appGithubSettings();
  if (!settings.owner || !settings.repo || !settings.token) throw new Error('Stel eerst Core-synchronisatie in.');
  let response;
  try {
    response = await fetch(url, { headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${settings.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    }, cache: 'no-store' });
  } catch {
    throw new Error('Geen verbinding met GitHub.');
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('GitHub-token ongeldig of onvoldoende bevoegd.');
    if (response.status === 404) throw new Error('Core-versie niet gevonden. Controleer repository en branch.');
    throw new Error(`GitHub gaf fout ${response.status}.`);
  }
  return response.json();
}

async function listVersions() {
  if (!active) throw new Error('Ontgrendel eerst de Core-kluis.');
  await syncNow(true); // Bewaar de huidige stand voordat de geschiedenis wordt getoond.
  const settings = appGithubSettings();
  const base = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
  const query = new URLSearchParams({ path: settings.path, sha: settings.branch, per_page: '40' });
  const commits = await githubApi(`${base}/commits?${query}`);
  return commits.map(commit => ({
    sha: commit.sha,
    ts: Date.parse(commit.commit?.committer?.date || commit.commit?.author?.date),
  })).filter(version => version.sha && Number.isFinite(version.ts));
}

async function readVersionEnvelope(sha) {
  if (!active) throw new Error('Ontgrendel eerst de Core-kluis.');
  if (!/^[a-f0-9]{7,40}$/i.test(sha)) throw new Error('Ongeldige versie-id.');
  const settings = appGithubSettings();
  const base = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
  const path = settings.path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const file = await githubApi(`${base}/contents/${path}?ref=${encodeURIComponent(sha)}`);
  let encoded = file.content;
  if (file.encoding !== 'base64' || !encoded) {
    const blob = await githubApi(`${base}/git/blobs/${file.sha}`);
    encoded = blob.content;
  }
  if (!encoded) throw new Error('De Core-versie bevat geen leesbare kluisinhoud.');
  const bytes = Uint8Array.from(atob(encoded.replace(/\s/g, '')), char => char.charCodeAt(0));
  const envelope = JSON.parse(new TextDecoder().decode(bytes));
  vault.validateEnvelope(envelope);
  return envelope;
}

async function previewVersion(sha) {
  const envelope = await readVersionEnvelope(sha);
  return vault.decryptRemote(envelope);
}

async function restoreVersion(sha, password) {
    if (archivingLegacy) {
    throw new Error('Wacht totdat de archivering is afgerond.');
  }
  if (!active || locking) throw new Error('Ontgrendel eerst de Core-kluis.');
  if (connectionTask || restoring) throw new Error('Er loopt al een synchronisatie- of herstelhandeling.');
  restoring = true;
  try { return await restoreVersionInternal(sha, password); }
  finally { restoring = false; }
}

async function restoreVersionInternal(sha, password) {
  assertSyncEnabled();
  // Synchroniseer eerst de actuele payload en verwijderledger. De Core-sync
  // blijft ongewijzigd; bij een andere datasleutel uploaden we de restore met
  // een compare-and-swap op de vooraf gecontroleerde GitHub-bestandsha.
  await syncNow(true);
  const settings = appGithubSettings();
  const client = github.createClient(settings);
  const current = await client.getFile();
  const meta = vault.getSyncMeta();
  if (!current || !meta.sha || current.sha !== meta.sha) {
    throw new Error('Het Core-bestand op GitHub is intussen gewijzigd. Herstel is gestopt om overschrijven te voorkomen. Synchroniseer opnieuw en probeer daarna nogmaals.');
  }
  const envelope = await readVersionEnvelope(sha);
  const result = await vault.restoreBackup(envelope, password);
  if (!result.sameKey) {
    biometric.disable(); // Oude passkey kan een andere datasleutel niet meer ontgrendelen.
    await vault.flush();
    const uploadedRevision = vault.getPersistedRevision();
    const nextSha = await client.putFile(vault.getEnvelope(), current.sha, 'Crypto Portfolio: Core-back-up hersteld');
    vault.markSynced(nextSha, uploadedRevision);
  }
  await vault.flush();
  window.CryptoPortfolioLegacy.applyCoreData(vault.getData());
  await syncNow(false);
  return { sameKey: result.sameKey };
}

async function updateGitHub(config) {
  if (!active || locking) throw new Error('De Core-kluis is vergrendeld.');
  // Wacht niet blind op een lopend verzoek: een upload naar de oude
  // bestemming kan al door GitHub zijn ontvangen. Laat die eerst eindigen
  // en laat de gebruiker daarna de bestemmingswissel opnieuw bevestigen.
  if (archivingLegacy || connectionTask || syncPromise || restoring || pairingOutBusy || $('#dlg-pair')?.open) {
    throw new Error('Er loopt nog een synchronisatie- of koppelhandeling. Probeer de instellingen daarna opnieuw op te slaan.');
  }
  const previous = appGithubSettings();
  const nextGithub = {
    owner: config.owner,
    repo: config.repo,
    token: config.token,
    branch: config.branch || 'main',
    path: 'crypto-portfolio.pwa-core-v1.json',
  };
  if (!nextGithub.owner || !nextGithub.repo || !nextGithub.token) throw new Error('De GitHub-instellingen zijn onvolledig.');
  const moved = ['owner', 'repo', 'branch', 'path'].some(key => previous[key] !== nextGithub[key]);
  connectionTask = (async () => {
    // De adapter is de enige schrijfwachtrij voor legacy-snapshots. Eerst
    // uitdrainen en daarna de laatst duurzaam opgeslagen instellingen lezen.
    await adapter.flush();
    const meta = vault.getSyncMeta();
    if (moved && meta.force) throw new Error('Rond eerst het openstaande kluisherstel af op de huidige synchronisatiebestemming.');
    const stored = await vault.getDeviceSettings();
    const next = { ...deviceSettings, ...stored, syncEnabled: true, github: nextGithub };
    // Reset vóór de nieuwe bestemming duurzaam wordt: bij een opslagfout
    // liever onbevestigd op de oude bestemming dan een valse nieuwe bevestiging.
    if (moved) vault.updateSyncMeta({ sha: null, dirty: true, lastSyncAt: null });
    await vault.setDeviceSettings(next);
    await vault.flush();
    deviceSettings = next;
    if (moved) window.CryptoPortfolioLegacy.setSyncStatus('pending', 'Nieuwe synchronisatiebestemming nog niet bevestigd');
  })();
  try { await connectionTask; }
  finally { connectionTask = null; }
  window.CryptoPortfolioLegacy.toast('Core-synchronisatie-instellingen opgeslagen');
  await syncNow(false);
}

function syncNow(silent = true) {
  if (!active || locking) return Promise.resolve();
  if (connectionTask) return connectionTask.then(() => syncNow(silent));
  // De legacy-app roept syncNow ook aan bij het starten en periodiek.
  // Core-synchronisatie blijft uit totdat de gebruiker die expliciet activeert.
  if (deviceSettings.syncEnabled !== true) {
    window.CryptoPortfolioLegacy.setSyncStatus('off', '');
    return Promise.resolve();
  }
  if (syncPromise) {
    syncAgain = true;
    return syncPromise;
  }
  archiveGeneration++;
  syncPromise = (async () => {
    do {
      syncAgain = false;
      const settings = appGithubSettings();
      if (!settings.owner || !settings.repo || !settings.token) {
        window.CryptoPortfolioLegacy.setSyncStatus('off', '');
        return;
      }
      window.CryptoPortfolioLegacy.setSyncStatus('busy', '');
      try {
        // Wacht ook op nog niet naar de vault doorgestuurde app-writes.
        // vault.flush() alleen ziet uitsluitend writes die al in de vault-wachtrij staan.
        await adapter.flush();
        const sequenceBeforeSync = dataSaveSequence;
        await sync.syncNow({
          settings,
          merge: (local, remote) => window.CryptoPortfolioLegacy.merge(local, remote),
          migrate: (payload) => payload,
          schemaVersion: 1,
        });
        await adapter.flush();
        if (sequenceBeforeSync !== dataSaveSequence || vault.getSyncMeta().dirty) {
          syncAgain = true;
          continue;
        }
        const next = vault.getData();
        window.CryptoPortfolioLegacy.applyCoreData(next);
        await vault.flush();
        if (sequenceBeforeSync !== dataSaveSequence || vault.getSyncMeta().dirty) { syncAgain = true; continue; }
        window.CryptoPortfolioLegacy.setSyncStatus('ok', '');
        if (!silent) window.CryptoPortfolioLegacy.toast('Core-synchronisatie voltooid');
      } catch (error) {
        window.CryptoPortfolioLegacy.setSyncError(error?.message || 'Core-synchronisatie mislukt');
        if (!silent) window.CryptoPortfolioLegacy.toast(error?.message || 'Core-synchronisatie mislukt');
        throw error;
      }
    } while (syncAgain && active);
  })().finally(() => { syncPromise = null; });
  return syncPromise;
}


async function archiveLegacyStorage(password) {
  if (!active || locking || !vault.isUnlocked()) {
    throw new Error('Ontgrendel eerst de Core-kluis.');
  }

  if (!releaseSession || !adapter ||
      deviceSettings.legacyMigrationVerified !== true) {
    throw new Error('De eerdere migratie is niet bevestigd.');
  }

    if (archivingLegacy || restoring || connectionTask ||
        pairingOutBusy || syncPromise || securityOperations > 0 ||
        $('#dlg-pair')?.open) {
    throw new Error('Er loopt al een andere handeling.');
  }

  const settings = appGithubSettings();

  if (!settings.owner || !settings.repo || !settings.token ||
      deviceSettings.syncEnabled !== true) {
    throw new Error('Stel eerst Core-synchronisatie in.');
  }

  const session = releaseSession;
  const generation = pairingGeneration;
  const archiveEpoch = archiveGeneration;

  const assertAuthorized = () => {
    const current = appGithubSettings();

    if (!active || locking || !vault.isUnlocked() ||
        releaseSession !== session ||
        pairingGeneration !== generation ||
        archiveGeneration !== archiveEpoch ||
        securityOperations > 0 ||
        restoring || connectionTask || pairingOutBusy ||
        syncPromise ||
        deviceSettings.legacyMigrationVerified !== true ||
        deviceSettings.syncEnabled !== true ||
        current.owner !== settings.owner ||
        current.repo !== settings.repo ||
        current.branch !== settings.branch ||
        current.token !== settings.token) {
      throw new Error(
        'De kluissessie of synchronisatie-instellingen zijn gewijzigd.'
      );
    }
  };

  archivingLegacy = true;
  verifiedArchiveReceipt = null;

  try {
    assertAuthorized();

    await adapter.flush();
    await vault.flush();

    assertAuthorized();

          const receipt =
      await window.CryptoPortfolioLegacy.archiveLegacyStorage(
        password,
        path => github.createClient({ ...settings, path }),
        assertAuthorized
      );

    assertAuthorized();

    if (receipt?.verified !== true) {
      throw new Error(
        'Het archiefbewijs kon niet worden bevestigd.'
      );
    }

    verifiedArchiveReceipt = Object.freeze({
      receipt,
      session,
      generation,
      archiveEpoch,
      destination: Object.freeze({
        owner: settings.owner,
        repo: settings.repo,
        branch: settings.branch,
      }),
    });

    return receipt;
  } finally {
    archivingLegacy = false;
  }
}

async function removeLegacyArchive(password) {
  const proof = verifiedArchiveReceipt;

  if (!proof || !active || locking ||
      !vault.isUnlocked() || !releaseSession || !adapter) {
    throw new Error(
      'Archiveer eerst de oude opslag binnen deze kluissessie.'
    );
  }

  if (archivingLegacy || restoring || connectionTask ||
      pairingOutBusy || syncPromise || securityOperations > 0 ||
      $('#dlg-pair')?.open) {
    throw new Error('Er loopt al een andere handeling.');
  }

  const settings = appGithubSettings();
  const currentAdapter = adapter;
  const sequence = adapterSequence;
  const revision = vault.getRevision();
  const envelope = vault.getEnvelope();
  vault.validateEnvelope(envelope);
  const storedEnvelope = JSON.stringify(envelope);
  const deviceBox = localStorage.getItem(vault.KEYS.device);

  const assertAuthorized = () => {
    const current = appGithubSettings();

    if (
      verifiedArchiveReceipt !== proof ||
      !active || locking || !vault.isUnlocked() ||
      releaseSession !== proof.session ||
      adapter !== currentAdapter ||
      sequence !== adapterSequence ||
      revision !== vault.getRevision() ||
      pairingGeneration !== proof.generation ||
      archiveGeneration !== proof.archiveEpoch ||
      restoring || connectionTask || pairingOutBusy ||
      syncPromise || securityOperations > 0 ||
      $('#dlg-pair')?.open ||
      deviceSettings.legacyMigrationVerified !== true ||
      deviceSettings.syncEnabled !== true ||
      !settings.token ||
      current.token !== settings.token ||
      current.owner !== proof.destination.owner ||
      current.repo !== proof.destination.repo ||
      current.branch !== proof.destination.branch
    ) {
      throw new Error(
        'Het archiefbewijs of de kluissessie is niet meer geldig.'
      );
    }
  };

  archivingLegacy = true;

  try {
    assertAuthorized();

    await adapter.flush();
    await vault.flush();

    assertAuthorized();

    const storedSettings = await vault.getDeviceSettings();

    assertAuthorized();

    if (
      !storedSettings ||
      storedSettings.legacyMigrationVerified !== true ||
      storedSettings.syncEnabled !== true ||
      !storedSettings.app ||
      ['owner', 'repo', 'branch', 'token'].some(key =>
        storedSettings.github?.[key] !== settings[key]) ||
      !vault.getData()
    ) {
      throw new Error(
        'De actieve Core-kluis kon niet worden bevestigd.'
      );
    }

    const assertReady = () => {
      assertAuthorized();

      const status = vault.getStorageStatus();

      if (
        !deviceBox ||
        localStorage.getItem(vault.KEYS.device) !== deviceBox ||
        localStorage.getItem(vault.KEYS.vault) !== storedEnvelope ||
        JSON.stringify(vault.getEnvelope()) !== storedEnvelope ||
        status.requestedRevision !== revision ||
        status.pending !== false ||
        status.lastError !== null ||
        !Number.isInteger(status.requestedRevision) ||
        !Number.isInteger(status.persistedRevision) ||
        status.requestedRevision !== status.persistedRevision
      ) {
        throw new Error(
          'De Core-opslag is niet volledig bevestigd. ' +
          'Er worden geen verdere gegevens verwijderd.'
        );
      }
    };

    assertReady();

    return await window.CryptoPortfolioLegacy.removeLegacyArchive(
      proof.receipt,
      password,
      path => github.createClient({ ...settings, path }),
      assertReady
    );
  } finally {
    verifiedArchiveReceipt = null;
    archivingLegacy = false;
  }
}
async function cleanupLegacyStorage() {
  return runSecurityOperation(cleanupLegacyStorageInternal);
}

async function cleanupLegacyStorageInternal() {
  if (archivingLegacy) {
    throw new Error('Wacht totdat de archivering is afgerond.');
  }
  if (!active || !adapter || deviceSettings.legacyMigrationVerified !== true) {
    throw new Error('Opruimen is alleen beschikbaar na een gecontroleerde migratie op dit apparaat.');
  }
  await adapter.flush();
  await vault.flush();
  const status = vault.getStorageStatus?.();
  const storedSettings = await vault.getDeviceSettings();
  if (!vault.isUnlocked() || !vault.getData() || !storedSettings ||
      storedSettings.legacyMigrationVerified !== true || status?.pending === true ||
      (Number.isInteger(status?.requestedRevision) && Number.isInteger(status?.persistedRevision) &&
       status.persistedRevision < status.requestedRevision)) {
    throw new Error('De Core-opslag is niet volledig bevestigd. De oude opslag is niet opgeruimd.');
  }
  const legacyChartCache = localStorage.getItem('cpt:charts');
  const expectedChartCache = window.CryptoPortfolioLegacy.getCoreChartCache?.();
  if (legacyChartCache !== null && (!storedSettings.app?.chartCache || JSON.stringify(storedSettings.app.chartCache) !== JSON.stringify(expectedChartCache))) {
    throw new Error('De lokale grafiekcache is niet bevestigd in de versleutelde Core-opslag. De oude opslag is niet opgeruimd.');
  }
  const keys = ['cpt.data', 'cpt.settings', 'cpt.prices', 'cpt.charts'];
  let removed = 0;
  for (const key of keys) {
    if (localStorage.getItem(key) !== null) {
      localStorage.removeItem(key);
      removed++;
    }
  }
  return { removed, keys };
}

async function saveChartCache(chartCache) {
  adapterSequence++;
  if (connectionTask) await connectionTask.catch(() => {});
  if (!active || !adapter) return;
  try {
    await adapter.saveChartCache(chartCache);
  } catch (error) {
    window.CryptoPortfolioLegacy.setSyncError(error?.message || 'Grafiekcache opslaan in Core mislukt');
    throw error;
  }
}

async function save(snapshot, {dataChanged = true} = {}) {
  adapterSequence++;
  // Bewaar de snapshot ook bij een mislukte bestemmingswijziging; gebruik
  // steeds de daadwerkelijk geïnstalleerde configuratie ná de overgang.
  if (connectionTask) await connectionTask.catch(() => {});
  if (!active || !adapter) return;
  if (dataChanged) { dataSaveSequence++; if (syncPromise) syncAgain = true; else window.CryptoPortfolioLegacy.setSyncStatus('pending', 'Lokale wijzigingen nog niet gesynchroniseerd'); }
  try {
    await adapter.save({
      ...snapshot,
      coreDeviceSettings: {
        autoLockMinutes: deviceSettings.autoLockMinutes ?? 5,
        syncEnabled: deviceSettings.syncEnabled,
        legacyMigrationVerified: deviceSettings.legacyMigrationVerified === true,
      },
      settings: { ...snapshot.settings, gh: {
        repo: `${deviceSettings.github?.owner || ''}/${deviceSettings.github?.repo || ''}`,
        token: deviceSettings.github?.token || '',
        branch: deviceSettings.github?.branch || 'main',
        path: 'crypto-portfolio.pwa-core-v1.json',
      } },
    }, {dataChanged, merge: (local, incoming) => window.CryptoPortfolioLegacy.merge(local, incoming)});
  } catch (error) {
    window.CryptoPortfolioLegacy.setSyncError(error?.message || 'Opslaan in de Core-kluis mislukt');
    throw error;
  }
}

function scheduleAutoLock() {
  clearTimeout(lockTimer);
  if (!active) return;
  const minutes = Number(deviceSettings.autoLockMinutes ?? 5);
  if (minutes < 0) return;
  lockTimer = setTimeout(() => {
    if (!active) return;
    if (document.hidden) void lock();
    else scheduleAutoLock();
  }, Math.max(1, minutes) * 60_000);
}

async function lock() {
  if (!active || locking) return;
  locking = true;
  verifiedArchiveReceipt = null;
  archiveGeneration++;
  pairingGeneration++;
  $('#dlg-pair')?.close();
  clearTimeout(lockTimer);
  try {
    if (connectionTask) await connectionTask.catch(() => {});
    if (syncPromise) await syncPromise.catch(() => {});
    await adapter.flush();
    await vault.flush();
  } catch (error) {
    // Vergrendel nooit na een mislukte opslag: de enige actuele kopie kan
    // nog in het geheugen staan. Laat de sessie actief zodat opnieuw opslaan kan.
    window.CryptoPortfolioLegacy.setSyncError(error?.message || 'Opslagcontrole vóór vergrendelen mislukt');
    locking = false;
    throw error;
  }

  active = false;
  adapter = null;
  deviceSettings = { autoLockMinutes: 5, github: {}, app: {} };
  await vault.lock();
  window.CryptoPortfolioLegacy.lockCore();
  const release = releaseSession;
  releaseSession = null;
  try { if (release) await release(); }
  finally { locking = false; unlockScreen(); }
}

function hasVerifiedLegacyArchive() {
  const proof = verifiedArchiveReceipt;

  if (!proof || !active || locking ||
      !vault.isUnlocked() || !releaseSession) {
    return false;
  }

  const current = appGithubSettings();

  return (
    releaseSession === proof.session &&
    pairingGeneration === proof.generation &&
    archiveGeneration === proof.archiveEpoch &&
    deviceSettings.legacyMigrationVerified === true &&
    deviceSettings.syncEnabled === true &&
    current.owner === proof.destination.owner &&
    current.repo === proof.destination.repo &&
    current.branch === proof.destination.branch
  );
}
const runtime = Object.freeze({
  save,
  saveChartCache,
  cleanupLegacyStorage,
  archiveLegacyStorage,
  hasVerifiedLegacyArchive,
  archiveReference() {
    if (!hasVerifiedLegacyArchive()) return null;
    const { destination, receipt } = verifiedArchiveReceipt;
    return { ...destination, path: receipt.path, sha: receipt.sha };
  },
  removeLegacyArchive,
  isLegacyMigrationVerified: () => active && deviceSettings.legacyMigrationVerified === true,
  getInfo,
  getSyncInfo,
  syncNow,
  updateGitHub,
  openPairOut,
  enrollExistingPasskey,
  enrollNewPasskey,
  changePassword,
  listVersions,
  previewVersion,
  restoreVersion,
  lock,
  isActive: () => active,
});

async function exportInvalidRecovery() {
  if (active || vault.isUnlocked()) throw new Error('Vergrendel eerst de Core-kluis.');
  await acquireSession();
  const field = $('#core-unlock-password');
  const password = field?.value || '';
  if (field) field.value = '';
  if (!password) throw new Error('Vul het Core-wachtwoord in.');
  const envelope = await vault.exportInvalidLocalEnvelope(password);
  const url = URL.createObjectURL(new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'crypto-portfolio-versleuteld-herstel.json';
  document.body.append(link);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  setError('Versleutelde herstelkopie aangeboden. De kluis blijft gesloten.');
}

function handleGateError(error) {
  if (error instanceof vault.PayloadValidationError && !active && vault.hasVault() && !vault.isUnlocked()) {
    unlockScreen(error.message, true);
  } else setError(error);
}

async function verifyArchiveFile() {
  const assertRecoveryAllowed = () => {
    if (
      active ||
      hasLocalCoreVault() ||
      !canRecoverArchive()
    ) {
      throw new Error(
        'Archiefherstel is in deze toestand niet toegestaan.'
      );
    }
  };

  assertRecoveryAllowed();

  const fileInput = $('#core-archive-file');
  const passwordInput = $('#core-archive-password');
  const result = $('#core-archive-result');

  const file = fileInput?.files?.[0];
  const password = passwordInput?.value || '';

  if (result) result.textContent = '';
  if (passwordInput) passwordInput.value = '';

  if (!file) {
    throw new Error('Selecteer eerst een archiefbestand.');
  }

  if (!password) {
    throw new Error('Voer het oude kluiswachtwoord in.');
  }

  if (file.size === 0 || file.size > 16 * 1024 * 1024) {
    throw new Error(
      'Het archiefbestand is leeg of te groot.'
    );
  }

  let archive;

  try {
    archive = JSON.parse(await file.text());
  } catch {
    throw new Error(
      'Het geselecteerde bestand is geen geldig archiefbestand.'
    );
  }

  assertRecoveryAllowed();

  await window.CryptoPortfolioLegacy.verifyLegacyArchive(
    archive,
    password
  );

  assertRecoveryAllowed();

  if (
    !result?.isConnected ||
    fileInput.files?.[0] !== file
  ) {
    throw new Error(
      'De bestandsselectie is tijdens de controle gewijzigd.'
    );
  }

  result.textContent =
    'Archief gecontroleerd. De oude kluis en grafiekcache ' +
    'zijn leesbaar met het opgegeven wachtwoord. ' +
    'Er zijn nog geen gegevens teruggezet.';

  $('#core-gate-error').textContent = '';
}
async function restoreArchiveFile() {
  const generation = pairingGeneration;
  const controller = navigator.serviceWorker?.controller;
  const assertRecoveryAllowed = () => {
    if (
      active ||
      hasLocalCoreVault() ||
      !canRecoverArchive()
    ) {
      throw new Error(
        'Archiefherstel is in deze toestand niet toegestaan.'
      );
    }
  };

  assertRecoveryAllowed();

  const fileInput = $('#core-archive-file');
  const passwordInput = $('#core-archive-password');
  const result = $('#core-archive-result');

  const file = fileInput?.files?.[0];
  const password = passwordInput?.value || '';

  if (result) result.textContent = '';
  if (passwordInput) passwordInput.value = '';

  if (!file || !password) {
    throw new Error(
      'Selecteer het archief en voer het oude kluiswachtwoord in.'
    );
  }

  if (file.size === 0 || file.size > 16 * 1024 * 1024) {
    throw new Error(
      'Het archiefbestand is leeg of te groot.'
    );
  }

  let archive;

  try {
    archive = JSON.parse(await file.text());
  } catch {
    throw new Error('Ongeldig archiefbestand.');
  }

  assertRecoveryAllowed();

  await window.CryptoPortfolioLegacy.verifyLegacyArchive(
    archive,
    password
  );

  assertRecoveryAllowed();

  if (!confirm(
    'Wil je de oude versleutelde kluis en grafiekcache ' +
    'terugplaatsen op dit apparaat? ' +
    'Bestaande gegevens worden niet overschreven.'
  )) {
    return;
  }

  if (releaseSession || sessionTask) {
    throw new Error('Er is al een andere sessie actief.');
  }

  await acquireSession();

  const recoverySession = releaseSession;

  try {
    const assertAuthorized = () => {
      assertRecoveryAllowed();

      if (
        !controller || navigator.serviceWorker?.controller !== controller ||
        generation !== pairingGeneration ||
        !recoverySession ||
        releaseSession !== recoverySession ||
        !result?.isConnected ||
        fileInput.files?.[0] !== file
      ) {
        throw new Error(
          'De herstelsessie is niet meer geldig.'
        );
      }
    };

    assertAuthorized();

    const restored =
      await window.CryptoPortfolioLegacy.restoreLegacyArchive(
        archive,
        password,
        assertAuthorized
      );

    if (restored?.restored !== true) {
      throw new Error('Het herstel is niet bevestigd.');
    }

    result.textContent =
      'De oude versleutelde kluis is hersteld. ' +
      'Herlaad de app om verder te gaan.';

    $('#core-gate-error').textContent = '';

    // Een schoon profiel bood ook lege setup aan. Na herstel eerst herladen.
    for (const control of document.querySelectorAll('#core-gate [data-core-action]')) {
      if (control.dataset.coreAction !== 'restore-archive') control.disabled = true;
    }
    fileInput.disabled = true;

    const button = $(
      '[data-core-action="restore-archive"]'
    );

    if (button) button.hidden = true;

  } finally {
  if (releaseSession === recoverySession) {
    releaseSession = null;
    await recoverySession?.();
  }
  }
}
async function handleAction(action) {
  if (action === 'verify-archive') return verifyArchiveFile();
  if (action === 'restore-archive') return restoreArchiveFile();
  if (action === 'invalid-recovery') return exportInvalidRecovery();
  if (action === 'migrate') return createFromLegacy();
  if (action === 'confirm-migrate') return confirmLegacyMigration();
  if (action === 'cancel-migrate') { pendingMigration = null; return setupScreen(); }
  if (action === 'empty') return createEmpty();
  if (action === 'import') return importFromGitHub();
  if (action === 'pair') return importFromPairing();
  if (action === 'passkey') return unlockPasskey();
  if (action === 'corelock') return lock();
  if (action === 'lock-info') {
    setError('De Core-kluis gebruikt een eigen datasleutel. Op elk apparaat moet dezelfde bestaande kluis worden geopend.');
    return;
  }
}

export async function initialize(coreModules) {
  core = coreModules;
  if (!window.CryptoPortfolioLegacy) throw new Error('De bestaande app-brug ontbreekt.');
  incomingPair = pairUi.takeIncomingPairCode();
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-core-action]');
    if (!button || gateBusy) return;
    gateBusy = true;
    const action = button.dataset.coreAction;
    button.disabled = true;
    try { await handleAction(action); }
    catch (error) { handleGateError(error); }
    finally { gateBusy = false; if (button.isConnected) button.disabled = false; }
  });
  document.addEventListener('submit', async (event) => {
    if (event.target.id !== 'core-unlock-form') return;
    event.preventDefault();
    if (gateBusy) return;
    gateBusy = true;
    const button = event.target.querySelector('button[type="submit"]');
    button.disabled = true;
    try { await unlockLocal($('#core-unlock-password').value); }
    catch (error) { handleGateError(error); }
    finally { gateBusy = false; if (button.isConnected) button.disabled = false; }
  });
  window.addEventListener('hashchange', receivePairLink);
  window.addEventListener('cpt-legacy-unlocked', () => setupScreen());
    window.addEventListener('pagehide', () => {
    verifiedArchiveReceipt = null;
    pairingGeneration++;
    $('#dlg-pair')?.close();
    if (active) {
      void adapter?.flush().catch(() => {});
      void vault.flush().catch(() => {});
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      lastHiddenAt = Date.now();
      if (active) void syncNow(true).catch(() => {});
    } else if (active) {
      const minutes = Number(deviceSettings.autoLockMinutes ?? 5);
      if (lastHiddenAt && minutes >= 0 && Date.now() - lastHiddenAt >= minutes * 60_000) void lock();
      else { scheduleAutoLock(); void syncNow(true).catch(() => {}); }
    }
  });
  if (hasLocalCoreVault()) {
    const message = incomingPair ? 'Op dit apparaat bestaat al een kluis. Er is niets gewijzigd.' : '';
    incomingPair = null;
    unlockScreen(message);
  }
    else if (window.CryptoPortfolioLegacy.legacyRecoveryRequired()) {
    setupScreen('De oude lokale kluis ontbreekt. Herstel een bestaande kluis.');
  }
  else if (window.CryptoPortfolioLegacy.legacyLocked()) window.CryptoPortfolioLegacy.startLegacy({ allowSync: false, coreHandoff: true });
  else setupScreen();
}

export { runtime };
