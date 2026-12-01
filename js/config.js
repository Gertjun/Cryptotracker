import { validateCryptotrackerPayload } from './payload-validation.js';
// App-configuratie voor Cryptotracker 5.3.0 en de vastgepinde PWA-Core v1.5.0.
export const APP = {
  name: 'Crypto Portfolio',
  version: '5.3.0',
  coreVersion: '1.5.0',
  coreCommit: '25706c975e82766f9e91d6627a750aca8a125cde',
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
