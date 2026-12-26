import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'testler/tarayici',
  globalSetup: './testler/tarayici/hazirla.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  reporter: 'list',
  outputDir: 'test-results',
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'masaustu', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
})
