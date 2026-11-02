const {defineConfig} = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/ui',
  fullyParallel: false,
  workers: 1,
  timeout: 20_000,
  expect: {timeout: 6_000},
  reporter: [['line']],
  use: {
    baseURL: 'http://127.0.0.1:18081',
    browserName: 'chromium',
    channel: 'msedge',
    viewport: {width: 390, height: 844},
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node tests/ui/mock-server.js',
    url: 'http://127.0.0.1:18081/__test__/health',
    reuseExistingServer: false,
    timeout: 10_000,
  },
});
