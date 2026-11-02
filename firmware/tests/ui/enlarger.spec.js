const {test, expect} = require('@playwright/test');

let pageErrors;

async function controller(request) {
  return (await request.get('/__test__/state')).json();
}

async function setOffline(request, enabled) {
  await request.post('/__test__/offline', {form: {enabled: enabled ? '1' : '0'}});
}

async function openSection(page, id) {
  await page.locator('#' + id).evaluate(node => node.open = true);
}

async function fillAndBlur(locator, value) {
  await locator.fill(String(value));
  await locator.blur();
}

async function configureSweep(page, options = {}) {
  const config = {
    varying: 'red',
    seconds: 0.02,
    red: 10,
    green: 40,
    blue: 60,
    end: 30,
    count: 3,
    gap: 0.01,
    best: 2,
    compensate: false,
    brightness: 100,
    ...options,
  };
  await openSection(page, 'testSection');
  await page.locator(`[data-test-vary="${config.varying}"]`).click();
  const starts = {exposureMs: config.seconds, red: config.red, green: config.green, blue: config.blue};
  await fillAndBlur(page.locator('#testFrom'), starts[config.varying]);
  if (config.varying !== 'exposureMs') await fillAndBlur(page.locator('#testSeconds'), config.seconds);
  if (config.varying !== 'red') await fillAndBlur(page.locator('#testRed'), config.red);
  if (config.varying !== 'green') await fillAndBlur(page.locator('#testGreen'), config.green);
  if (config.varying !== 'blue') await fillAndBlur(page.locator('#testBlue'), config.blue);
  await fillAndBlur(page.locator('#testEnd'), config.end);
  await fillAndBlur(page.locator('#testCount'), config.count);
  await fillAndBlur(page.locator('#testGap'), config.gap);
  await fillAndBlur(page.locator('#testBrightness'), config.brightness);
  if (config.compensate) await page.locator('#testCompensate').check();
  else await page.locator('#testCompensate').uncheck();
  await page.locator(`[data-test-band="${config.best}"]`).click();
  return config;
}

test.beforeEach(async ({page, request}) => {
  await request.post('/__test__/reset');
  pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    window.__wakeRequests = 0;
    window.__fullscreenRequests = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {request: async () => { window.__wakeRequests++; return {release() {}}; }},
    });
    Element.prototype.requestFullscreen = async function () { window.__fullscreenRequests++; };
  });
  await page.goto('/');
  await expect(page.locator('#connection')).toHaveText('Connected');
});

test.afterEach(async () => {
  expect(pageErrors).toEqual([]);
});

test('mobile header, brightness, sections, preview, fullscreen, and wake lock', async ({page}) => {
  await expect(page.locator('#connection')).toBeVisible();
  const layout = await page.evaluate(() => {
    const header = document.querySelector('.topbar').getBoundingClientRect();
    const first = document.querySelector('.workflow').getBoundingClientRect();
    return {position: getComputedStyle(document.querySelector('.topbar')).position, top: header.top, bottom: header.bottom, firstTop: first.top};
  });
  expect(layout.position).toBe('fixed');
  expect(layout.top).toBe(0);
  expect(layout.firstTop).toBeGreaterThan(layout.bottom);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => page.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().top)).toBe(0);

  await page.locator('#brightness').evaluate(input => { input.value = '25'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dim').trim())).toBe('0.75');
  await page.locator('#brightness').evaluate(input => { input.value = '100'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dim').trim())).toBe('0');

  await page.locator('#previewSection summary').click();
  await expect(page.locator('#previewSection')).not.toHaveAttribute('open', '');
  await page.locator('#previewSection summary').click();
  await page.locator('#align').click();
  await expect(page.locator('#align')).toHaveText('Turn preview light off');
  await page.locator('#align').click();
  await expect(page.locator('#align')).toHaveText('Turn preview light on');
  expect(await page.locator('#previewSection').evaluate(node => node.open)).toBe(true);

  await expect(page.locator('#fullscreen')).toBeVisible();
  await page.locator('#fullscreen').click();
  expect(await page.evaluate(() => window.__fullscreenRequests)).toBe(1);
  expect(await page.evaluate(() => window.__wakeRequests)).toBeGreaterThan(0);
});

test('header timer starts, stops, and resets', async ({page}) => {
  await page.locator('#timerStart').click();
  await expect(page.locator('#timerStart')).toHaveText('Stop');
  await expect(page.locator('#clock')).toHaveText('0:01', {timeout: 2500});
  await page.locator('#timerStart').click();
  const stopped = await page.locator('#clock').textContent();
  await page.waitForTimeout(300);
  await expect(page.locator('#clock')).toHaveText(stopped);
  await page.locator('#timerReset').click();
  await expect(page.locator('#clock')).toHaveText('0:00');
});

test('RGB accepts fractions, displays two decimals, and fine rollers drag both ways', async ({page, request}) => {
  const redNumber = page.locator('#redN');
  await redNumber.fill('1.34');
  await redNumber.blur();
  await expect(redNumber).toHaveValue('1.34');
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(55);
  expect((await redNumber.inputValue()).split('.')[1].length).toBeLessThanOrEqual(2);
  await expect(page.locator('[data-nudge]')).toHaveCount(0);

  const pad = page.locator('[data-fine="red"]');
  const range = page.locator('#red');
  const box = await pad.boundingBox();
  const start = Number(await range.inputValue());
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 15);
  await page.mouse.up();
  expect(Number(await range.inputValue())).toBe(start + 5);

  const afterUp = Number(await range.inputValue());
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 12);
  await page.mouse.up();
  expect(Number(await range.inputValue())).toBe(afterUp - 4);

  const beforeTap = Number(await range.inputValue());
  await pad.click();
  expect(Number(await range.inputValue())).toBe(beforeTap);
  await pad.press('ArrowUp');
  expect(Number(await range.inputValue())).toBe(beforeTap + 1);
  await pad.press('PageDown');
  expect(Number(await range.inputValue())).toBe(beforeTap - 15);
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(beforeTap - 15);
});

test('exposure brightness scales independently from screen brightness and syncs', async ({page, request}) => {
  await expect(page.locator('#lightBrightness')).toHaveValue('100');
  await expect(page.locator('#lightBrightnessValue')).toHaveText('100%');
  await page.locator('#lightBrightness').evaluate(input => {
    input.value = '12';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await expect(page.locator('#lightBrightnessValue')).toHaveText('12%');
  await expect(page.locator('#brightness')).toHaveValue('100');
  await expect.poll(async () => (await controller(request)).state.working.brightness).toBe(12);
});

test('print/light inversion and roller wheel preserve the underlying PWM value', async ({page, request}) => {
  await expect(page.locator('#redN')).toHaveValue('25.01');
  const original = (await controller(request)).state.working.red;
  await page.getByRole('button', {name: 'Print'}).click();
  await expect(page.locator('#redN')).toHaveValue('74.99');
  await expect(page.locator('#redN')).toHaveAttribute('aria-label', 'Red in print percent');
  expect((await controller(request)).state.working.red).toBe(original);
  await page.locator('#redN').fill('10');
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(3685);
  await page.getByRole('button', {name: 'Light', exact: true}).click();
  await expect(page.locator('#redN')).toHaveValue('89.99');

  await page.locator('#red').evaluate(input => { input.value = '4095'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  const pad = page.locator('[data-fine="red"]');
  await pad.hover();
  await page.mouse.wheel(0, -100);
  await expect(page.locator('#red')).toHaveValue('4095');
  await page.mouse.wheel(0, 100);
  await expect(page.locator('#red')).toHaveValue('4094');
});

test('coarse RGB and exposure controls lock safely and persist the lock', async ({page}) => {
  await page.locator('#lock').click();
  await expect(page.locator('#lock')).toHaveText('Unlock controls');
  await expect(page.locator('#red')).toBeDisabled();
  await expect(page.locator('#seconds')).toBeDisabled();
  await expect(page.locator('#lightBrightness')).toBeDisabled();
  await expect(page.locator('[data-fine="red"]')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#expose')).toBeEnabled();
  await page.reload();
  await expect(page.locator('#connection')).toHaveText('Connected');
  await expect(page.locator('#lock')).toHaveText('Unlock controls');
  await expect(page.locator('#red')).toBeDisabled();
  await page.locator('#lock').click();
  await expect(page.locator('#red')).toBeEnabled();
});

test('compensated result updates live and 1 ms exposure remains valid', async ({page, request}) => {
  await page.locator('#compensate').uncheck();
  await fillAndBlur(page.locator('#seconds'), '4');
  await page.locator('#redN').fill('20');
  await page.locator('#greenN').fill('70');
  await page.locator('#blueN').fill('40');
  await expect(page.locator('#actual')).toBeHidden();
  await page.locator('#compensate').check();
  await expect(page.locator('#actual')).toContainText('Timer will run');
  const before = await page.locator('#actual').textContent();
  await page.locator('#redN').fill('30');
  await expect.poll(() => page.locator('#actual').textContent()).not.toBe(before);
  await fillAndBlur(page.locator('#seconds'), '0.001');
  await expect.poll(async () => (await controller(request)).state.working.exposureMs).toBe(1);
  await page.locator('#compensate').uncheck();
  await expect(page.locator('#actual')).toBeHidden();
});

test('offline drafts survive reload and replace stale controller values after reconnect', async ({page, request}) => {
  await setOffline(request, true);
  await page.locator('#redN').fill('12.34');
  await page.locator('#lightBrightness').evaluate(input => { input.value = '35'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await fillAndBlur(page.locator('#seconds'), '1.234');
  await expect(page.locator('#connection')).toHaveText('Offline');
  expect(await page.evaluate(() => localStorage.getItem('enlarger-settings-draft-v1'))).not.toBeNull();
  await page.reload();
  await expect(page.locator('#redN')).toHaveValue('12.33');
  await expect(page.locator('#seconds')).toHaveValue('1.234');
  await expect(page.locator('#lightBrightness')).toHaveValue('35');
  await setOffline(request, false);
  await expect(page.locator('#connection')).toHaveText('Connected', {timeout: 4000});
  await expect.poll(async () => (await controller(request)).state.working).toMatchObject({red: 505, exposureMs: 1234, brightness: 35});
  expect(await page.evaluate(() => localStorage.getItem('enlarger-settings-draft-v1'))).toBeNull();
});

test('exposure countdown, cancellation, history notes, restore, and delete work', async ({page, request}) => {
  await page.locator('#compensate').uncheck();
  await fillAndBlur(page.locator('#seconds'), '0.5');
  await page.locator('#redN').fill('22.22');
  await page.locator('#lightBrightness').evaluate(input => { input.value = '30'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await page.locator('#expose').click();
  await expect(page.locator('#expose')).toContainText('STOP EXPOSURE');
  await page.locator('#expose').click();
  await expect(page.locator('#expose')).toHaveText('EXPOSE');
  await openSection(page, 'historySection');
  await expect(page.locator('.historyitem')).toHaveCount(1);
  await expect(page.locator('.historyitem')).not.toContainText('Running');
  await expect(page.locator('.historydetails')).not.toContainText('actual');
  await expect(page.locator('.historydetails')).toContainText('30% light');
  await page.locator('.historynote').fill('grade 2, first print');
  await page.reload();
  await openSection(page, 'historySection');
  await expect(page.locator('.historynote')).toHaveValue('grade 2, first print');

  await page.locator('#redN').fill('80');
  await page.locator('#lightBrightness').evaluate(input => { input.value = '90'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(3276);
  await page.locator('.historyaction.restore').click();
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(910);
  await expect.poll(async () => (await controller(request)).state.working.brightness).toBe(30);
  const buttons = await page.locator('.historyactions button').evaluateAll(nodes => nodes.map(node => ({text: node.textContent, x: node.getBoundingClientRect().x})));
  expect(Math.abs(buttons[0].x - buttons[1].x)).toBeGreaterThan(100);
  await page.locator('.historyaction.delete').click();
  await expect(page.locator('.historyitem')).toHaveCount(0);
});

test('completed compensated exposure records actual time and history can be cleared', async ({page}) => {
  await fillAndBlur(page.locator('#seconds'), '0.02');
  await page.locator('#compensate').check();
  await page.locator('#expose').click();
  await expect(page.locator('#expose')).toContainText('STOP EXPOSURE');
  await expect(page.locator('#expose')).toHaveText('EXPOSE', {timeout: 3000});
  await openSection(page, 'historySection');
  await expect(page.locator('.historyitem')).toHaveCount(1);
  await expect(page.locator('.historydetails')).toContainText('actual');
  await expect(page.locator('.historyitem')).not.toContainText('Running');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#clearHistory').click();
  await expect(page.locator('.historyitem')).toHaveCount(0);
  await expect(page.locator('.historyempty')).toBeVisible();
});

test('brightness and collapsed workflow state persist after reload', async ({page}) => {
  await page.locator('#brightness').evaluate(input => { input.value = '40'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await page.locator('#previewSection summary').click();
  await openSection(page, 'testSection');
  await page.waitForTimeout(50);
  await page.reload();
  await expect(page.locator('#connection')).toHaveText('Connected');
  await expect(page.locator('#brightness')).toHaveValue('40');
  expect(await page.locator('#previewSection').evaluate(node => node.open)).toBe(false);
  expect(await page.locator('#testSection').evaluate(node => node.open)).toBe(true);
});

test('presets save, filter, lock, load, and delete', async ({page, request}) => {
  await openSection(page, 'presetsSection');
  await page.locator('#lightBrightness').evaluate(input => { input.value = '42'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await page.locator('.preset.empty .save').first().click();
  await page.locator('#presetName').fill('Portrait 120');
  await page.locator('#presetFormat').selectOption('120');
  await page.locator('#presetForm button[type="submit"]').click();
  await expect(page.getByText('Portrait 120')).toBeVisible();
  await expect(page.locator('.preset', {hasText: 'Portrait 120'})).toContainText('42% light');
  await page.getByRole('button', {name: '35 mm'}).click();
  await expect(page.locator('.preset h3', {hasText: 'Portrait 120'})).toHaveCount(0);
  await page.getByRole('button', {name: '120'}).click();
  await expect(page.getByText('Portrait 120')).toBeVisible();

  await page.locator('#redN').fill('80');
  await page.locator('#lightBrightness').evaluate(input => { input.value = '88'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(3276);
  await page.locator('#lock').click();
  await page.getByRole('button', {name: 'Load'}).click();
  await expect(page.locator('#toast')).toContainText('Unlock controls first');
  expect((await controller(request)).state.working.red).toBe(3276);
  await page.locator('#lock').click();
  await page.getByRole('button', {name: 'Load'}).click();
  await expect.poll(async () => (await controller(request)).state.working.red).toBe(1024);
  await expect.poll(async () => (await controller(request)).state.working.brightness).toBe(42);
  await page.getByRole('button', {name: '×'}).click();
  await page.locator('#deleteForm button[type="submit"]').click();
  await expect(page.locator('.preset h3', {hasText: 'Portrait 120'})).toHaveCount(0);
});

for (const sweep of [
  {varying: 'exposureMs', end: 0.06, expected: {exposureMs: 40}},
  {varying: 'red', end: 30, expected: {red: 820}},
  {varying: 'green', end: 80, expected: {green: 2457}},
  {varying: 'blue', end: 90, expected: {blue: 3072}},
]) {
  test(`${sweep.varying} sweep previews and applies the exact middle strip`, async ({page, request}) => {
    await configureSweep(page, {...sweep, best: 2});
    await expect(page.locator('.testband')).toHaveCount(3);
    await expect(page.locator('.testband.selected')).toContainText('#2');
    await expect(page.locator('#testApply')).toContainText('strip #2');
    await page.locator('#testApply').click();
    await expect.poll(async () => (await controller(request)).state.working).toMatchObject(sweep.expected);
  });
}

test('test setup copies workspace and persists independently on the phone', async ({page}) => {
  await page.locator('#redN').fill('33.33');
  await page.locator('#greenN').fill('44.44');
  await fillAndBlur(page.locator('#seconds'), '1.234');
  await page.locator('#lightBrightness').evaluate(input => { input.value = '27'; input.dispatchEvent(new Event('input', {bubbles: true})); });
  await openSection(page, 'testSection');
  await page.locator('#testCopy').click();
  await expect(page.locator('#testRed')).toHaveValue('33.33');
  await expect(page.locator('#testGreen')).toHaveValue('44.44');
  await expect(page.locator('#testSeconds')).toHaveValue('1.234');
  await expect(page.locator('#testBrightness')).toHaveValue('27');
  await page.locator('[data-test-vary="green"]').click();
  await fillAndBlur(page.locator('#testEnd'), '55.55');
  await fillAndBlur(page.locator('#testCount'), '7');
  await page.reload();
  await openSection(page, 'testSection');
  await expect(page.locator('#testVary')).toHaveValue('green');
  await expect(page.locator('#testEnd')).toHaveValue('55.56');
  await expect(page.locator('#testCount')).toHaveValue('7');
  await expect(page.locator('#testBrightness')).toHaveValue('27');
  await expect(page.locator('#redN')).toHaveValue('33.33');
});

test('invalid sweep settings cannot start and test compensation is explicit', async ({page}) => {
  await configureSweep(page, {varying: 'red', end: 30, count: 3, compensate: false});
  await expect(page.locator('.testband').first()).not.toContainText('timer');
  await fillAndBlur(page.locator('#testEnd'), '101');
  await expect(page.locator('#testStart')).toBeDisabled();
  await expect(page.locator('#testSummary')).toHaveText('Check settings');
  await fillAndBlur(page.locator('#testEnd'), '30');
  await fillAndBlur(page.locator('#testCount'), '10');
  await expect(page.locator('#testStart')).toBeDisabled();
  await fillAndBlur(page.locator('#testCount'), '3');
  await page.locator('#testCompensate').check();
  await expect(page.locator('.testband').first()).toContainText('timer');
  await page.locator('#lock').click();
  await expect(page.locator('#testApply')).toBeDisabled();
});

test('colour sweep runs independent settings, shows move-card pause, and restores workspace', async ({page, request}) => {
  await configureSweep(page, {varying: 'red', seconds: 0.02, end: 30, count: 3, gap: 0.3});
  const original = (await controller(request)).state.working;
  await page.locator('#testStart').click();
  await expect(page.locator('#testStart')).toContainText('strip 1/3');
  await expect(page.locator('#testStart')).toContainText('move card', {timeout: 2500});
  await expect(page.locator('#testStart')).toContainText('Start 3-strip', {timeout: 5000});
  const result = await controller(request);
  const settings = result.requests.filter(item => item.method === 'PUT' && item.path === '/api/settings').map(item => item.body);
  const starts = result.requests.filter(item => item.method === 'POST' && item.path === '/api/exposure/start');
  expect(starts).toHaveLength(3);
  expect(settings.slice(-4).map(item => Number(item.red))).toEqual([410, 820, 1229, original.red]);
  expect(settings.slice(-4, -1).map(item => Number(item.exposureMs))).toEqual([20, 20, 20]);
  expect(result.state.working).toEqual(original);
  expect(await page.evaluate(() => localStorage.getItem('enlarger-test-run-v1'))).toBeNull();
});

test('test sweep can be cancelled and restores the workspace', async ({page, request}) => {
  await configureSweep(page, {varying: 'blue', seconds: 0.5, end: 90, count: 4, gap: 0.1});
  const original = (await controller(request)).state.working;
  await page.locator('#testStart').click();
  await expect(page.locator('#testStart')).toContainText('strip 1/4');
  await page.locator('#testStart').click();
  await expect(page.locator('#testStart')).toContainText('Start 4-strip');
  await expect.poll(async () => (await controller(request)).state.working).toEqual(original);
  expect((await controller(request)).state.mode).toBe('idle');
});

test('interrupted test sweep restores the workspace after reload', async ({page, request}) => {
  await configureSweep(page, {varying: 'green', seconds: 0.2, end: 80, count: 3, gap: 0.1});
  const original = (await controller(request)).state.working;
  await page.locator('#testStart').click();
  await expect(page.locator('#testStart')).toContainText('strip 1/3');
  await page.reload();
  await expect(page.locator('#connection')).toHaveText('Connected');
  await expect.poll(async () => (await controller(request)).state.working, {timeout: 5000}).toEqual(original);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('enlarger-test-run-v1'))).toBeNull();
});

test('mobile controls fit without horizontal overflow', async ({page}) => {
  await openSection(page, 'exposureSection');
  await openSection(page, 'testSection');
  const metrics = await page.evaluate(() => ({scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth}));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  for (const id of ['redN', 'greenN', 'blueN', 'testEnd', 'testCount', 'testGap']) {
    const box = await page.locator('#' + id).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
});

test('capture mobile states for visual audit', async ({page}, testInfo) => {
  const scrollBelowHeader = async locator => {
    await locator.evaluate(node => {
      const header = document.querySelector('.topbar').getBoundingClientRect().height;
      scrollTo(0, node.getBoundingClientRect().top + scrollY - header - 10);
    });
    await page.waitForTimeout(100);
  };
  await openSection(page, 'exposureSection');
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({path: testInfo.outputPath('01-exposure.png')});

  await configureSweep(page, {varying: 'red', seconds: 0.05, end: 35, count: 5, gap: 1, best: 3});
  await scrollBelowHeader(page.locator('#testSection'));
  await page.screenshot({path: testInfo.outputPath('02-test-sweep-top.png')});
  await scrollBelowHeader(page.locator('#testBands'));
  await page.screenshot({path: testInfo.outputPath('02-test-sweep-results.png')});

  await page.locator('#testStart').click();
  await expect(page.locator('#testStart')).toContainText('move card', {timeout: 3000});
  await scrollBelowHeader(page.locator('#testBands'));
  await page.screenshot({path: testInfo.outputPath('03-test-running.png')});
  await page.locator('#testStart').click();
  await expect(page.locator('#testStart')).toContainText('Start 5-strip');
  await expect(page.locator('#toast')).not.toHaveClass(/show/, {timeout: 3000});

  await page.locator('#compensate').uncheck();
  await fillAndBlur(page.locator('#seconds'), '0.03');
  await page.locator('#expose').click();
  await expect(page.locator('#expose')).toContainText('STOP EXPOSURE');
  await expect(page.locator('#expose')).toHaveText('EXPOSE', {timeout: 3000});
  await openSection(page, 'historySection');
  await scrollBelowHeader(page.locator('#historySection'));
  await page.screenshot({path: testInfo.outputPath('04-history.png')});
});
