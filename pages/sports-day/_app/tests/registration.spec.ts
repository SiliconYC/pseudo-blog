import { test, expect, type Page, type Locator } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { AxeBuilder } from '@axe-core/playwright';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const db = 'http://127.0.0.1:18080/v1/projects/demo-sports-day/databases/(default)/documents/';
const manager = 'organizer@example.test';
let invite = '';

async function seed(path: string, fields: Record<string, object>) {
  const response = await fetch(db + path, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  expect(response.ok, await response.text()).toBe(true);
}

test.beforeEach(async ({ page }) => {
  const code = randomBytes(18).toString('hex');
  invite = './#join=' + code;
  await seed('days/' + code, { open: { booleanValue: true } });
  await seed('settings/organizer', { email: { stringValue: manager }, code: { stringValue: code } });
  page.on('pageerror', (error) => { throw error; });
});

const button = (target: Page | Locator, name: string) => name.includes(' · ')
  ? target.getByRole('button', { name: new RegExp(name.replace(' · ', '.*\\s') + '$') })
  : target.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const nav = (page: Page, label: string) => page.locator('nav button').filter({ hasText: label });

async function start(page: Page) {
  await page.goto(invite);
  await expect(page.locator('.status')).toHaveText('报名进行中');
}

async function signup(page: Page, item: string, name: string) {
  await button(page, item + ' · 报名').click();
  await expect(dialog(page)).toBeVisible();
  if (await dialog(page).locator('input').count()) await dialog(page).getByLabel('孩子姓名').fill(name);
  else await expect(dialog(page).locator('.confirmed-name')).toContainText(name);
  await button(dialog(page), '确认报名').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.roster').filter({ hasText: name }).first()).toBeVisible();
}

async function login(page: Page, email = manager) {
  await page.goto('./#admin');
  const [popup] = await Promise.all([page.waitForEvent('popup'), button(page, '使用 Google 登录').click()]);
  await popup.waitForLoadState();
  if (await popup.getByText(email, { exact: true }).count()) {
    await popup.getByText(email, { exact: true }).first().click();
  } else {
    await popup.getByText('Add new account').click();
    await popup.locator('#email-input').fill(email);
    await popup.getByText('Sign in with Google.com', { exact: true }).click();
  }
}

test('public practice never touches a real class; family card survives reload', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('link[rel="preconnect"]')).toHaveCount(0);
  await expect(page).toHaveTitle(/阳光田园亲子运动会 · 报名接龙/);
  await expect(page.locator('.notice')).toContainText('试填');
  await button(page, '亲子项目').click();
  await button(page, '扁担接力赛 · 试报名').click();
  await dialog(page).getByLabel('孩子姓名').fill('陈示例');
  await expect(dialog(page).locator('input')).toHaveCount(1);
  await button(dialog(page), '保存试填').click();
  await expect(page.locator('.roster').getByText('陈示例')).toBeVisible();
  await page.reload();
  await expect(page.locator('.profile-button')).toContainText('陈示例');
  await button(page, '剥玉米 · 试报名').click();
  await expect(dialog(page).locator('.confirmed-name')).toContainText('陈示例');
  await expect(dialog(page).locator('input')).toHaveCount(0);
  await button(dialog(page), '关闭弹窗').click();
  await expect(dialog(page)).toHaveCount(0);
  await nav(page, '接龙汇总').click();
  await expect(page.locator('.summary')).toContainText('非正式名单');
  await expect(page.locator('.summary-group .event-icon')).toHaveCount(10);
  await start(page);
  await expect(page.locator('.hero-stats b').first()).toHaveText('0');
  await expect(page.locator('.profile-button')).toHaveText('报名须知');
});

test('two-seat progress is shared with both names and disappears at capacity', async ({ page, browser }) => {
  const other = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  try {
    await Promise.all([start(page), start(other)]);
    await expect(page.locator('.seat-progress')).toHaveCount(0);
    await expect(page.locator('.filter-active')).toHaveCSS('border-radius', '11px');
    await signup(page, '扛甘蔗', '林晓云');
    for (const p of [page, other]) {
      const bar = p.locator('.catalog .seat-progress');
      await expect(bar).toBeVisible();
      await expect(bar).toHaveAttribute('aria-valuenow', '1');
      await expect(bar).toHaveAttribute('aria-valuemax', '2');
    }
    await expect(other.locator('.roster')).toContainText('林晓云');
    await signup(other, '扛甘蔗', '许晓明');
    await expect(page.locator('.catalog .seat-progress')).toHaveCount(0);
    await expect(page.locator('.roster')).toContainText('许晓明');
    await expect(other.locator('.catalog .seat-progress')).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test('concurrent last seat has one owner; class aliases cannot take over even with identical names', async ({ browser, page }) => {
  const other = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  try {
    await Promise.all([start(page), start(other)]);
    const pages = [page, other];
    await Promise.all(pages.map(async (p, i) => {
      await button(p, '爬爬乐 · 报名').click();
      await dialog(p).getByLabel('孩子姓名').fill(['林小云', '王小风'][i]);
    }));
    // 等两个面板都入场再同时提交，避免慢的一端等动画时已经收到另一端的满员通知。
    const submit = pages.map((p) => button(dialog(p), '确认报名'));
    await Promise.all(submit.map((item) => item.click({ trial: true })));
    await Promise.all(submit.map((item) => item.evaluate((el: HTMLButtonElement) => el.click())));
    for (const p of pages) await expect(p.locator('.hero-stats b').first()).toHaveText('1');
    await expect.poll(async () => (await page.locator('.my-name').count()) + (await other.locator('.my-name').count())).toBe(1);
    const winner = await page.locator('.my-name').count() ? page : other;
    const loser = winner === page ? other : page;
    const alias = await winner.locator('.my-name').innerText();
    await expect(dialog(loser)).toContainText(/报满|名额/);
    await button(loser, '关闭弹窗').click();
    await expect(dialog(loser)).toHaveCount(0);
    await expect(button(loser, '爬爬乐 · 已满')).toBeDisabled();
    await nav(loser, '我的报名').click();
    await loser.getByLabel('孩子姓名').fill(alias);
    await expect(loser.locator('.card-panel')).toContainText('已有同名');
    await button(loser, '确认登记').click();
    await expect(loser.locator('.confirmed-name')).toContainText('已登记');
    await expect(loser.locator('.card-panel input')).toHaveCount(0);
    await expect(loser.locator('.records button')).toHaveCount(0);
    for (const p of pages) {
      await nav(p, '接龙汇总').click();
      await expect(p.locator('.summary')).toContainText('1/1');
      await expect(p.locator('.summary')).toContainText(alias);
    }
  } finally {
    await other.close();
  }
});

test('profile save, edit, undo, synchronized rename, parent-only and batch clear', async ({ page }) => {
  await start(page);
  await signup(page, '爬爬乐', '陈小禾');
  await signup(page, '剥玉米', '陈小禾');
  await signup(page, '幼儿拔河（全班）', '陈小禾');
  await button(page, '贪吃蛇 · 报名').click();
  await expect(dialog(page)).not.toContainText(/教师|陪同|备注/);
  await expect(dialog(page).locator('input')).toHaveCount(0);
  await button(dialog(page), '确认报名').click();
  await expect(dialog(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.profile-button')).toHaveText('陈小禾');
  await nav(page, '我的报名').click();
  await expect(page.locator('.records li')).toHaveCount(4);
  await button(page, '修改姓名').click();
  await page.getByLabel('孩子姓名').fill('陈小米');
  await button(page, '保存修改').click();
  await expect(page.locator('.records')).toContainText('陈小米');
  await expect(page.locator('.records')).not.toContainText('陈小禾');
  await expect(page.locator('.card-panel input')).toHaveCount(0);
  await button(page, '取消 爬爬乐 报名').click();
  await button(page, '确认退出').click();
  await expect(page.locator('.records li')).toHaveCount(3);
  await button(page, '撤销').click();
  await expect(page.locator('.records li')).toHaveCount(4);
  await expect(page.locator('.records')).toContainText('陈小米');
  await button(page, '清空我的 4 项报名').click();
  await button(page, '确认清空').click();
  await expect(page.locator('.records li')).toHaveCount(0);
  await nav(page, '项目报名').click();
  await expect(page.locator('.hero-stats b').first()).toHaveText('0');
});

test('a family can clear nine registrations across transaction boundaries and release every seat', async ({ page }) => {
  await start(page);
  for (const item of ['爬爬乐', '播种小达人', '五谷丰收', '推车运粮', '扛甘蔗', '幼儿拔河（全班）', '扁担接力赛', '剥玉米']) {
    await signup(page, item, '批量测试');
  }
  await button(page, '贪吃蛇 · 报名').click();
  await button(dialog(page), '确认报名').click();
  await expect(dialog(page)).toHaveCount(0);
  await nav(page, '我的报名').click();
  await button(page, '清空我的 9 项报名').click();
  await button(page, '确认清空').click();
  await expect(page.locator('.records li')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.hero-stats b').first()).toHaveText('0');
  await expect(page.locator('.hero-stats b').last()).toHaveText('35');
});

test('authorized organizer can export Chinese CSV, close, correct, supplement and reopen; signing out keeps the parent session', async ({ page }) => {
  await start(page);
  await signup(page, '五谷丰收', '陈小云');
  await login(page);
  await expect(button(page, '退出登录')).toBeVisible();
  await expect(page.locator('.records')).toContainText('陈小云');
  await page.getByRole('searchbox').fill('陈小云');
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, '导出 CSV').click()]);
  const text = await readFile(await download.path(), 'utf8');
  expect(text).toContain('陈小云');
  expect(text).toContain('孩子姓名');
  await button(page, '截止报名').click();
  await button(page, '确认截止').click();
  await expect(button(page, '重新开放报名')).toBeVisible();
  await button(page, '修改 五谷丰收 报名').click();
  await dialog(page).getByLabel('孩子姓名').fill('陈小风');
  await button(dialog(page), '保存修改').click();
  await expect(dialog(page)).toHaveCount(0);
  await button(page, '查看全部').click();
  await expect(page.locator('.records')).toContainText('陈小风');
  await page.locator('.admin-events button').filter({ hasText: '扛甘蔗' }).click();
  await button(page, '补录报名').click();
  await dialog(page).getByLabel('孩子姓名').fill('陈小雨');
  await button(dialog(page), '确认补录').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.records')).toContainText('陈小雨');
  await button(page, '重新开放报名').click();
  await button(page, '确认开放').click();
  await expect(button(page, '截止报名')).toBeVisible();
  await button(page, '退出登录').click();
  await expect(button(page, '使用 Google 登录')).toBeVisible();
  await start(page);
  await expect(page.locator('.my-name')).toHaveText('陈小风');
  await expect(page.locator('.roster').filter({ hasText: '陈小雨' })).toHaveCount(1);
});

test('unlisted Google user is denied and an invalid link never appears live', async ({ page }) => {
  await login(page, 'not-a-manager@example.test');
  await expect(page.getByRole('alert')).toContainText('没有管理权限');
  await expect(button(page, '导出 CSV')).toHaveCount(0);
  await page.goto('./#join=invalid');
  await expect(page.locator('.notice')).toContainText('班级链接不完整');
  await expect(page.locator('.status.live')).toHaveCount(0);
});

test('families may start typing during sign-in, keeping the same form until capacity is checked', async ({ page }) => {
  const endpoint = 'http://127.0.0.1:19099/**';
  let release!: () => void;
  const pause = new Promise<void>((resolve) => { release = resolve; });
  await page.route(endpoint, async (route) => { await pause; await route.continue(); });
  await page.goto(invite);
  try {
    await button(page, '推车运粮 · 报名').click();
    await dialog(page).getByLabel('孩子姓名').fill('陈小萌');
    await expect(button(dialog(page), '正在核实名额…')).toBeDisabled();
  } finally {
    release();
  }
  await expect(dialog(page).getByLabel('孩子姓名')).toHaveValue('陈小萌');
  await button(dialog(page), '确认报名').click();
  await expect(page.locator('.roster .my-name')).toHaveText('陈小萌');
});

test('a failed anonymous sign-in offers a message only, then reconnects without sending it', async ({ page }) => {
  const endpoint = 'http://127.0.0.1:19099/**';
  await page.route(endpoint, (request) => request.abort());
  await page.goto(invite);
  await expect(page.locator('.notice')).toContainText('私发老师', { timeout: 13000 });
  await button(page, '播种小达人 · 填信息').click();
  await dialog(page).getByLabel('孩子姓名').fill('陈小星');
  await button(page, '生成报名信息').click();
  await expect(dialog(page)).toContainText('待老师确认');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.execCommand = () => false;
  });
  await button(dialog(page), '复制报名信息').click();
  await expect(dialog(page).getByLabel('手动复制')).toHaveValue(/播种小达人[\s\S]*陈小星/);
  await expect(page.locator('.roster')).toHaveCount(0);
  await button(page, '关闭弹窗').click();
  await expect(dialog(page)).toHaveCount(0);
  await page.unroute(endpoint);
  await button(page, '重试').click();
  await expect(page.locator('.status')).toHaveText('报名进行中');
  await expect(page.locator('.hero-stats b').first()).toHaveText('0');
});

test('both invitation posters decode to the same class, with the correct hosting paths', async ({ page }) => {
  await login(page);
  await button(page, '报名海报').click();
  const image = dialog(page).getByRole('img');
  const hash = invite.slice(2);
  async function check(prefix: string) {
    await expect(image).toBeVisible();
    const data = (await image.getAttribute('src'))!;
    const png = PNG.sync.read(Buffer.from(data.split(',')[1], 'base64'));
    const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    expect(qr?.data).toBe(prefix + hash);
  }
  await check('http://127.0.0.1:4189/');
  const previous = await image.getAttribute('src');
  await button(dialog(page), '备用链接').click();
  await expect.poll(async () => image.evaluate((img: HTMLImageElement) => img.src).then((src) => src !== previous)).toBe(true);
  await check('http://127.0.0.1:4189/pseudo-blog/pages/sports-day/');
});

test('class link preloads the cloud module and retains the manual fallback without scripts', async ({ page }) => {
  await page.route('**/bundle/*.js', (request) => request.abort());
  await page.goto(invite);
  await page.locator('summary').click();
  await expect(page.locator('details')).toContainText('私发老师');
  await expect(page.locator('details')).toContainText('推车运粮');
  await expect(page.locator('details')).toContainText('贪吃蛇');
  const total = await page.locator('link[rel="modulepreload"]').count();
  await page.goto('./index.html');
  await expect(page.locator('link[rel="modulepreload"]')).toHaveCount(total - 1);
});

test('signup sheet fades both in and out between frames', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await expect(button(page, '爬爬乐 · 试报名')).toBeEnabled();
  const samples = await page.evaluate(async () => {
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const opener = document.querySelector<HTMLButtonElement>('.relay .signup')!;
    opener.click();
    const start = performance.now();
    const entering: number[] = [], leaving: number[] = [];
    let closing = false;
    while (performance.now() - start < 2500) {
      await frame();
      const dialog = document.querySelector('dialog');
      if (!dialog) {
        if (closing) break;
        continue;
      }
      const opacity = Number(getComputedStyle(dialog).opacity);
      (closing ? leaving : entering).push(opacity);
      if (!closing && opacity === 1) {
        closing = true;
        dialog.querySelector<HTMLButtonElement>('.close')!.click();
      }
    }
    return { entering, leaving };
  });
  for (const frames of [samples.entering, samples.leaving]) {
    expect(frames.some((value) => value > 0 && value < 1), JSON.stringify(frames)).toBe(true);
  }
  await expect(dialog(page)).toHaveCount(0);
});

test('subdirectory assets, responsive widths, modal focus, keyboard, reduced motion and accessibility', async ({ page }) => {
  await start(page);
  await expect(page.locator('link[rel="icon"]')).toHaveCount(2);
  await expect.poll(() => page.evaluate(() => Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
  for (const width of [320, 375, 390, 430, 600, 760, 768, 830, 912, 1024, 1366]) {
    await page.setViewportSize({ width, height: 830 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'width ' + width).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const opener = button(page, '扁担接力赛 · 报名');
  await opener.focus();
  await opener.click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(opener).toBeFocused();
  if (test.info().project.name === 'chromium') {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }
});
