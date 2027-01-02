import { defineConfig, devices } from '@playwright/test'

// Its own ports, so a running dev server is left alone. Start it with `make e2e`,
// which builds the API and prepares an empty database in DATABASE_URL.
const API = 'http://127.0.0.1:18090'
const WEB = 'http://localhost:5190'

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: { baseURL: WEB, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: [
    {
      command: '../../.dev/api-e2e',
      url: `${API}/health`,
      env: {
        PORT: '18090',
        HOST: '127.0.0.1',
        EXTRACTOR: 'fake',
        ALLOWED_EMAILS: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].flatMap((n) => [`${n}-desktop@e2e.test`, `${n}-phone@e2e.test`]).join(','),
      },
    },
    { command: 'pnpm dev --port 5190 --strictPort --bypass-lock', url: WEB, env: { API_URL: API } },
  ],
})
