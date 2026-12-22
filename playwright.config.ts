import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 5199);
const preinstalledBrowser = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'e2e',
  // Software rendering is CPU bound; parallel pages only slow each other down.
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}/`,
    locale: 'de-DE',
    viewport: { width: 960, height: 540 },
    trace: 'off',
    launchOptions: {
      executablePath: existsSync(preinstalledBrowser) ? preinstalledBrowser : undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
