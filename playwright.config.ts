import { defineConfig, devices, type ReporterDescription } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3100';
const testAuth = process.env.ATLAS_TEST_AUTH === '1';
const authEnv = {
  ATLAS_E2E: '1',
  APP_ORIGIN: baseURL,
  SUPABASE_URL: 'http://127.0.0.1:3101',
  SUPABASE_PUBLISHABLE_KEY: testAuth ? 'sb_publishable_playwright_only' : '',
  AUTH_PROVIDERS: testAuth ? 'google,facebook' : '',
};

// Under GitHub Actions, also emit the `github` reporter: it turns every failed assertion into a
// check annotation on the commit, which is the only way a failing run can be read from the API —
// the job log itself lives on blob storage. Locally the plain list output stays.
const reporters: ReporterDescription[] | undefined = process.env.GITHUB_ACTIONS
  ? [['list'], ['github']]
  : undefined;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  reporter: reporters,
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
