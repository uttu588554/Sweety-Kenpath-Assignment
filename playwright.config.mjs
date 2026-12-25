import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:5173', viewport: { width: 1440, height: 1100 }, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npm run dev:server', url: 'http://127.0.0.1:4000/api/health', reuseExistingServer: !process.env.CI },
    { command: 'npm run dev:client', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI }
  ],
  workers: 1
});
