import { validateCryptotrackerPayload } from './payload-validation.js';
// App-configuratie voor Cryptotracker 5.8.1 en de vastgepinde PWA-Core v1.6.1.
export const APP = {
  name: 'Crypto Portfolio',
  version: '5.8.1',
  coreVersion: '1.6.1',
  coreCommit: '2ad6c6db9eb578568f93f2795d79b3550a94b18a',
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
