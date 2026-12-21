import { test, expect, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';

test.use({ hasTouch: true });

test.beforeEach(async ({ page }) => {
  const code = randomBytes(18).toString('hex');
  const endpoint = 'http://127.0.0.1:18080/v1/projects/demo-sports-day/databases/(default)/documents/';
  const seed = await fetch(endpoint + 'days/' + code, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { open: { booleanValue: true } } }),
  });
  expect(seed.ok).toBe(true);
  await page.setViewportSize({ width: 375, height: 667 });
  page.on('pageerror', (error) => { throw error; });
  await page.goto('./#join=' + code);
  await expect(page.locator('.status')).toHaveText('报名进行中');
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// 模拟只改变可视区域的软键盘。保留完整布局高度，使测试能发现 100vh 遮挡。
async function viewport(page: Page, height: number, top: number) {
  await page.evaluate(([height, offsetTop]) => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: height }, offsetTop: { configurable: true, value: offsetTop },
    });
    viewport.dispatchEvent(new Event('resize'));
    viewport.dispatchEvent(new Event('scroll'));
  }, [height, top]);
}

async function visibleControls(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const v = window.visualViewport!;
    const scroller = document.querySelector('.sheet-body')!.getBoundingClientRect();
    const controls = [document.activeElement!, document.querySelector('dialog [type="submit"]')!];
    const action = controls[1].getBoundingClientRect();
    return controls.map((el, index) => {
      const box = el.getBoundingClientRect();
      const top = Math.max(v.offsetTop, index ? 0 : scroller.top);
      const bottom = Math.min(v.offsetTop + v.height, index ? Infinity : scroller.bottom);
      const separate = index === 1 || box.bottom <= action.top || box.right <= action.left;
      return separate && box.top >= top - 1 && box.bottom <= bottom + 1 && box.height >= 40 &&
        box.left >= 0 && box.right <= window.innerWidth;
    });
  })).toEqual([true, true]);
}

test('first screen starts signup, changes project, submits and opens the saved record', async ({ page }) => {
  const start = button(page, '选项目报名');
  await expect(start).toBeInViewport({ ratio: 1 });
  expect((await start.boundingBox())!.y).toBeLessThan(260);
  await start.click();
  await expect(page.locator('dialog .picker-item')).toHaveCount(10);
  await page.locator('dialog .picker-item').filter({ hasText: '爬爬乐' }).click();
  await page.getByLabel('孩子姓名').fill('王星星');
  await button(page, '重选项目').click();
  await page.locator('dialog .picker-item').filter({ hasText: '扁担接力赛' }).click();
  await expect(page.getByLabel('孩子姓名')).toHaveValue('王星星');
  await button(page, '确认报名').click();
  await expect(page.locator('.toast')).toContainText('王星星');
  await button(page, '查看报名').click();
  await expect(page.locator('.records').first()).toContainText('王星星');
  await expect(button(page, '取消 扁担接力赛 报名')).toBeInViewport();
});

test('empty or whitespace-only names prompt next to the focused field and never create a record', async ({ page }) => {
  await page.getByRole('button', { name: /爬爬乐.*报名$/ }).tap();
  const field = page.getByLabel('孩子姓名');
  for (const text of ['', '   ']) {
    await field.fill(text);
    await button(page, '确认报名').tap();
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert')).toHaveText('请填写孩子姓名');
    await expect(page.locator('.hero-stats b').first()).toHaveText('0');
  }
  await field.fill('乐乐');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await button(page, '确认报名').tap();
  await expect(page.locator('.my-name')).toHaveText('乐乐');
});

test('signed rows and picker options are disabled while editing remains in my records', async ({ page }) => {
  const row = page.locator('.signup').filter({ hasText: '爬爬乐' });
  await row.tap();
  await page.getByLabel('孩子姓名').fill('王小米');
  await expect(page.locator('dialog input')).toHaveCount(1);
  await button(page, '确认报名').tap();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(row).toContainText('已报名');
  await expect(row).toBeDisabled();
  await row.evaluate((node: HTMLButtonElement) => node.click());
  await expect(page.locator('dialog')).toHaveCount(0);
  await button(page, '选项目报名').tap();
  const picker = page.locator('dialog .picker-item');
  const enrolled = picker.filter({ hasText: '爬爬乐' });
  await expect(enrolled).toContainText('已报名');
  await expect(enrolled).toBeDisabled();
  await picker.filter({ hasText: '剥玉米' }).tap();
  await expect(page.locator('dialog input')).toHaveCount(0);
  await expect(page.locator('.signup-question')).toHaveText('王小米要报名「剥玉米」吗？');
  await expect(page.locator('dialog button')).toHaveCount(2);
  const panel = page.locator('dialog .sheet');
  await expect.poll(() => panel.evaluate(el => {
    const box = el.getBoundingClientRect();
    return Math.abs(box.top + box.height / 2 - innerHeight / 2);
  })).toBeLessThan(2);
  await button(page, '取消').tap();
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.locator('nav button').nth(1).tap();
  await expect(page.locator('.card-panel input')).toHaveCount(0);
  await button(page, '修改姓名').tap();
  await page.locator('.card-panel input').fill('王小米粒');
  await button(page, '保存修改').tap();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.locator('.records li')).toHaveCount(1);
  await expect(page.locator('.records li')).toContainText('王小米粒');
});

test('partial capacity disables repeat signup and switching children requires logout', async ({ page }) => {
  await button(page, '选项目报名').tap();
  await page.locator('.picker-item').filter({ hasText: '剥玉米' }).tap();
  await page.getByLabel('孩子姓名').fill('王秋秋');
  await button(page, '确认报名').tap();
  await expect(page.locator('dialog')).toHaveCount(0);
  const corn = page.locator('.signup').filter({ hasText: '剥玉米' });
  await expect(corn).toBeDisabled();
  await expect(corn.locator('.seat-progress')).toHaveAttribute('aria-valuenow', '1');
  await expect(corn.locator('.seat-progress')).toHaveAttribute('aria-valuemax', '5');
  await expect(page.locator('.catalog .seat-progress')).toHaveCount(1);
  await button(page, '选项目报名').tap();
  await expect(page.locator('.picker-item').filter({ hasText: '剥玉米' })).toBeDisabled();
  await button(page, '关闭弹窗').tap();
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.locator('nav button').nth(1).tap();
  await expect(page.locator('.mine')).not.toContainText(/为另一个孩子|只是同名/);
  await button(page, '退出当前姓名').tap();
  await button(page, '确认退出').tap();
  await page.locator('nav button').first().tap();
  await corn.tap();
  await page.getByLabel('孩子姓名').fill('王麦麦');
  await button(page, '确认报名').tap();
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.locator('nav button').nth(2).tap();
  const row = page.locator('.summary-group li').filter({hasText:'剥玉米'});
  await expect(row.locator('.summary-names')).toHaveText('王秋秋、王麦麦');
  await expect(row.locator('small')).toContainText('2/5');
});

test('all ten illustrations are distinct and category height interpolates in both directions', async ({ page }) => {
  const icons = page.locator('.signup .event-icon');
  await expect(icons).toHaveCount(10);
  expect(await icons.evaluateAll((items) => new Set(items.map((el) => getComputedStyle(el).backgroundPosition)).size)).toBe(10);
  await page.evaluate(async () => {
    const img = new Image();
    img.src = './media/games.webp';
    await img.decode();
  });
  for (const label of ['幼儿拔河', '接力赛']) {
    const heights = await page.evaluate(async (name) => {
      const host = document.querySelector<HTMLElement>('.catalog > .view-host')!;
      const frames = [host.offsetHeight];
      [...document.querySelectorAll<HTMLButtonElement>('.filter button')].find((b) => b.textContent === name)!.click();
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        frames.push(host.offsetHeight);
      } while (performance.now() - start < 620);
      return frames;
    }, label);
    const first = heights[0], last = heights[heights.length - 1];
    expect(label === '接力赛' ? last - first : first - last).toBeGreaterThan(200);
    expect(heights.filter((height) => height > Math.min(first,last) && height < Math.max(first,last)).length).toBeGreaterThan(2);
  }
});

test('keyboard with visual-only resize and pan keeps the active field and submit in view', async ({ page }) => {
  await page.getByText('剥玉米', { exact: true }).first().click();
  const field = page.getByLabel('孩子姓名');
  await field.fill('王小满');
  for (const [height, top] of [[428, 0], [323, 0], [287, 97], [316, 158]]) {
    await viewport(page, height, top);
    await visibleControls(page);
  }
  await expect(page.locator('dialog input')).toHaveCount(1);
  await visibleControls(page);
  await viewport(page, 667, 0);
  await visibleControls(page);
  await button(page, '确认报名').click();
  await expect(page.locator('.my-name')).toContainText('王小满');
});

test('one touch submits while the keyboard still covers the lower half of the layout', async ({ page }) => {
  await page.getByRole('button', { name: /爬爬乐.*报名$/ }).tap();
  const field = page.getByLabel('孩子姓名');
  await field.tap();
  await field.fill('王果果');
  await viewport(page, 323, 0);
  await visibleControls(page);
  await expect(field).toBeFocused();
  await button(page, '确认报名').tap();
  await viewport(page, 667, 0);
  await expect(page.locator('.toast')).toContainText('报名成功');
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.locator('.my-name')).toHaveText('王果果');
  await expect(page.locator('.hero-stats b').first()).toHaveText('1');
});

test('landscape keyboard leaves space for the name and action', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await button(page, '选项目报名').tap();
  await page.locator('.picker-item').filter({ hasText: '剥玉米' }).tap();
  await page.getByLabel('孩子姓名').fill('王贝贝');
  for (const height of [208, 154, 128]) {
    await viewport(page, height, 116);
    await visibleControls(page);
  }
  await expect(page.locator('dialog input')).toHaveCount(1);
  await visibleControls(page);
  await viewport(page, 390, 0);
  await button(page, '确认报名').tap();
  await expect(page.locator('.toast')).toContainText('报名成功');
});

test('returning from my records preserves the position of the project list', async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, 550));
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(500);
  await button(page, '我的报名').tap();
  await expect(page.locator('.my-records')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await button(page, '项目报名').tap();
  await expect(page.locator('.my-records')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, 0);
  await expect(button(page, '亲子项目')).toBeInViewport({ ratio: 1 });
});

test('switching from a long list to a short one keeps sticky filters under the finger', async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, 720));
  const filter = page.locator('.filter');
  const top = () => filter.evaluate((node) => Math.abs(node.getBoundingClientRect().top));
  await expect.poll(top).toBeLessThan(2);
  for (const label of ['亲子项目', '幼儿拔河', '接力赛', '全部']) {
    await button(page, label).tap();
    await expect(page.locator('.view[inert]')).toHaveCount(0);
    await expect.poll(top).toBeLessThan(2);
    await expect(page.locator('.signup').first()).toBeInViewport({ ratio: 1 });
  }
});

test('tapping back before the exit animation finishes cannot shift the entire catalogue', async ({ page }) => {
  const expected = await page.evaluate(async () => {
    window.scrollTo(0, 700);
    const initial = document.querySelector('.hero')!.getBoundingClientRect().top;
    const tabs = document.querySelectorAll<HTMLButtonElement>('nav button');
    tabs[1].click();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    tabs[0].click();
    return initial;
  });
  await expect(page.locator('.my-records')).toHaveCount(0);
  await expect.poll(() => page.locator('.hero').evaluate((hero) => hero.getBoundingClientRect().top)).toBeCloseTo(expected, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(button(page, '选项目报名')).toBeInViewport({ ratio: 1 });
});

test('bottom navigation returns when the soft keyboard closes even if the input stays focused', async ({ page }) => {
  await button(page, '我的报名').tap();
  const field = page.getByLabel('孩子姓名');
  await field.fill('王豆豆');
  await viewport(page, 320, 0);
  await expect(page.locator('nav')).toHaveCSS('opacity', '0');
  await viewport(page, 667, 0);
  await expect(field).toBeFocused();
  await expect(page.locator('nav')).toHaveCSS('opacity', '1');
  await button(page, '项目报名').tap();
  await expect(button(page, '选项目报名')).toBeVisible();
});

test('layout resizing keyboard, touch-sized project rows and closing return to the original position', async ({ page }) => {
  const item = page.getByRole('button', { name: /贪吃蛇.*报名$/ });
  await item.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const before = await page.evaluate(() => scrollY);
  const area = (await item.boundingBox())!;
  expect(area.width).toBeGreaterThan(274);
  expect(area.height).toBeGreaterThan(64);
  await item.click({ position: { x: 24, y: 30 } });
  await page.getByLabel('孩子姓名').fill('王小满');
  await page.setViewportSize({ width: 375, height: 305 });
  await visibleControls(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await button(page, '关闭弹窗').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, 0);
});

test('only editable fields show a focus ring on touch, keyboard and after returning', async ({ page }) => {
  const opener = page.getByRole('button', { name: /爬爬乐.*报名$/ });
  await opener.focus();
  await expect(opener).toHaveCSS('outline-style', 'none');
  await opener.click();
  const field = page.getByLabel('孩子姓名');
  await field.fill('王豆豆');
  await expect(field).not.toHaveCSS('box-shadow', 'none');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, '确认报名')).toHaveCSS('outline-style', 'none');
  await expect(field).toHaveCSS('box-shadow', 'none');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(opener).toHaveCSS('outline-style', 'none');
});
