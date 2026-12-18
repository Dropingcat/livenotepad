import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'.',testMatch:'*.spec.mjs',timeout:45000,workers:1,retries:0,use:{browserName:'chromium',baseURL:process.env.LN_URL||'http://127.0.0.1:4173/',trace:'retain-on-failure',screenshot:'only-on-failure'},reporter:[['list'],['html',{open:'never'}]]});
