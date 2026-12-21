import { defineConfig } from '@playwright/test';

/**
 * Browser smoke test. Uses the system Chrome (no browser download) against the production
 * preview. Run: npm run build && npm run e2e
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:4319/premagnetted-base/',
    channel: 'chrome',
    acceptDownloads: true,
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npx vite preview --port 4319 --strictPort',
    url: 'http://localhost:4319/premagnetted-base/',
    reuseExistingServer: true,
  },
});
