import { validateCryptotrackerPayload } from './payload-validation.js';
// App-configuratie voor Cryptotracker 5.8.0 en de vastgepinde PWA-Core v1.6.0.
export const APP = {
  name: 'Crypto Portfolio',
  version: '5.8.0',
  coreVersion: '1.6.0',
  coreCommit: '3cddf39ff1e145e9b6134449ab55f199d6a1c259',
  validatePayload: validateCryptotrackerPayload,
  storagePrefix: 'cpt',
  defaultDataPath: 'crypto-portfolio.pwa-core-v1.json',
  defaultBranch: 'main',
  autoLockMinutes: 5,
  autoBiometricUnlock: true,
  syncDelaySeconds: 20,
  minPasswordLength: 12,
  kdfIterations: 600_000,
};
