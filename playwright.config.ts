import { defineConfig } from '@playwright/test'
export default defineConfig({
    testDir: './e2e', timeout: 60000, workers: 1,
    use: { baseURL: 'http://127.0.0.1:4175', channel:process.env.PLAYWRIGHT_CHANNEL, headless: true, viewport: { width:1280, height:900 } },
    webServer: {
        command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
        url: 'http://127.0.0.1:4175', reuseExistingServer: false, timeout:60000,
        env: { VITE_SUPABASE_URL:'https://alchimica-fixture.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture_without_real_credentials' },
    },
})

