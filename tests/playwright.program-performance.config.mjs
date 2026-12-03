import {defineConfig} from '@playwright/test';
import base from './playwright.config.mjs';

export default defineConfig({
  ...base, testDir:'./benchmarks', fullyParallel:false, workers:1,
  retries:0, timeout:180_000,
  use:{...base.use,trace:'retain-on-failure'},
  reporter:[['list'],['html',{open:'never',outputFolder:'playwright-report-program-performance'}]],
});
