import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3100';
const testAuth = process.env.ATLAS_TEST_AUTH === '1';
const authEnv = {
  ATLAS_E2E: '1',
  APP_ORIGIN: baseURL,
  SUPABASE_URL: 'http://127.0.0.1:3101',
  SUPABASE_PUBLISHABLE_KEY: testAuth ? 'sb_publishable_playwright_only' : '',
  AUTH_PROVIDERS: testAuth ? 'google,facebook' : '',
};

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev -- --hostname 127.0.0.1 --port 3100',
    url: baseURL,
    env: authEnv,
    timeout: 120_000,
  },
});
