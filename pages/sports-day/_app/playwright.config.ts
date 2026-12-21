import { defineConfig } from '@playwright/test';

// 在使用系统代理的 Windows 上，WebKit 也必须直连本机测试服务。
process.env.NO_PROXY = ['localhost', '127.0.0.1', process.env.NO_PROXY].filter(Boolean).join(',');

const port = 4189;
const baseURL = 'http://127.0.0.1:' + port + '/pseudo-blog/pages/sports-day/';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  outputDir: '../../../本地测试留痕/运动会/报名/playwright',
  reporter: 'line',
  // 每个用例使用独立班级，浏览器测试不再修改全局管理员配置。
  workers: 2,
  timeout: 45000,
  expect: { timeout: 7000 },
  use: { baseURL, locale: 'zh-CN', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', viewport: { width: 1320, height: 950 } } },
    { name: 'webkit-mobile', use: {
      browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    } },
  ],
  webServer: { command: 'node scripts/serve.mjs test-dist ' + port, url: baseURL, reuseExistingServer: false },
});
