import { validateCryptotrackerPayload } from './payload-validation.js';
// App-configuratie voor Cryptotracker 5.8.2 en de vastgepinde PWA-Core v1.6.2.
export const APP = {
  name: 'Crypto Portfolio',
  version: '5.8.2',
  coreVersion: '1.6.2',
  coreCommit: 'bd18d3fd196cb6d489e1d54f151257113fffeb94',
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
