// Module: bench/run
// Responsibility: Measure what a long-time user feels (opening the app, switching
// chats, a long reply arriving, typing, searching) on a production build.
//
//   bun run bench                 build into dist/ first, then measure it
//   bun run bench -- --dist DIR   measure a build that is already there
//   bun run bench -- --json FILE  also write the numbers, to compare two builds
//   bun run bench -- --trace FILE also save a trace of the long reply, for DevTools
//   bun run bench -- --quick      one pass of each step, to check the script itself

import { chromium, type CDPSession, type Page } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildEndpointModelId } from '@/lib/transport/endpoints';
import { chatId, HEAVY_USER, seedHistory } from './seed';
import { serveBuild, serveModel } from './servers';

/** Roughly a mid-range phone on a current laptop. */
const CPU_SLOWDOWN = 4;
const quick = process.argv.includes('--quick');
const BOOTS = quick ? 1 : 5;
const SWITCHES = quick ? 1 : 9;
const SETTLE_MS = quick ? 3_000 : 12_000;
const KEYSTROKES = 60;

const arg = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? undefined : process.argv[at + 1];
};
const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1];

const COSTS = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration'] as const;
type Cost = Record<(typeof COSTS)[number], number>;

/** Main-thread time spent while `run` ran, in ms. */
async function mainThread(cdp: CDPSession, run: () => Promise<unknown>): Promise<Cost> {
  const read = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    return new Map(metrics.map(({ name, value }) => [name, value * 1000]));
  };
  const before = await read();
  await run();
  const after = await read();
  return Object.fromEntries(
    COSTS.map((name) => [name, (after.get(name) ?? 0) - (before.get(name) ?? 0)]),
  ) as Cost;
}

/** Counts what a page did that a person cannot see: preference writes, late frames. */
function installProbes() {
  const probe = { prefWrites: 0, longTasks: [] as number[], firstReplyAt: 0 };
  (window as unknown as { __probe: typeof probe }).__probe = probe;
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (this === localStorage && key === 'dialogia-ui') probe.prefWrites += 1;
    return setItem.call(this, key, value);
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) probe.longTasks.push(entry.duration);
  }).observe({ type: 'longtask', buffered: true });
  const seen = new MutationObserver(() => {
    if (!document.querySelector('[data-mid] .markdown:not(.markdown-fallback) h2')) return;
    seen.disconnect();
    requestAnimationFrame(() => setTimeout(() => (probe.firstReplyAt = performance.now())));
  });
  seen.observe(document, { childList: true, subtree: true });
}
type Probe = { prefWrites: number; longTasks: number[]; firstReplyAt: number };
const readProbe = (page: Page) =>
  page.evaluate(() => (window as unknown as { __probe: Probe }).__probe);

async function connect(page: Page, modelUrl: string) {
  await page.getByRole('button', { name: 'Other ways to connect' }).click();
  await page.getByRole('button', { name: /Your own server/ }).click();
  await page.getByRole('textbox', { name: 'Server address' }).fill(`${modelUrl}/v1`);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await page.getByRole('textbox', { name: 'Ask anything' }).waitFor();
}

/** From the click on a chat's row until its messages have been painted. */
const switchChat = (page: Page, id: string) =>
  page.evaluate(
    (id) =>
      new Promise<number>((done) => {
        const started = performance.now();
        document.querySelector<HTMLElement>(`.chat-item[data-chat-id="${id}"]`)?.click();
        const check = () => {
          if (document.querySelector(`[data-mid^="${id}-"] .markdown h2`)) {
            requestAnimationFrame(() => setTimeout(() => done(performance.now() - started)));
          } else requestAnimationFrame(check);
        };
        check();
      }),
    id,
  );

/** The page being measured, for a picture of it when a step fails (`--shot FILE`). */
let current: Page | undefined;

async function main() {
  const dist = resolve(arg('dist') ?? 'dist');
  if (!existsSync(`${dist}/index.html`)) throw new Error(`No build in ${dist}`);
  const [app, model] = await Promise.all([serveBuild(dist), serveModel()]);
  const browser = await chromium.launch();
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 1280, height: 860 },
  });
  // tsx names the functions it compiles through a helper the page does not have.
  await context.addInitScript('globalThis.__name ??= (fn) => fn');
  await context.route(/^https?:\/\/(?!localhost[:/])/, (route) =>
    route.fulfill({ json: { data: [] } }),
  );

  context.setDefaultTimeout(15_000);

  const setup = await context.newPage();
  await setup.goto(app.url);
  await connect(setup, model.url);
  // The app names a server's models after the endpoint it made for it.
  const endpoint = await setup.evaluate(
    () => JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}').state.customEndpoints[0].id,
  );
  const modelId = buildEndpointModelId(endpoint, 'bench');
  await seedHistory(setup, HEAVY_USER, modelId);
  await setup.evaluate((id) => {
    const saved = JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}');
    saved.state.selectedChatId = id;
    localStorage.setItem('dialogia-ui', JSON.stringify(saved));
  }, chatId(0));
  await setup.close();

  const open = async () => {
    const page = await context.newPage();
    current = page;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
    await page.addInitScript(installProbes);
    return { page, cdp };
  };

  const firstReply: number[] = [];
  const bootScript: number[] = [];
  for (let i = 0; i < BOOTS; i += 1) {
    const { page, cdp } = await open();
    const cost = await mainThread(cdp, async () => {
      await page.goto(app.url);
      await page.waitForFunction(
        () => (window as unknown as { __probe: Probe }).__probe.firstReplyAt > 0,
      );
    });
    firstReply.push((await readProbe(page)).firstReplyAt);
    bootScript.push(cost.TaskDuration);
    await page.close();
  }

  const { page, cdp } = await open();
  const settling = await mainThread(cdp, async () => {
    await page.goto(app.url);
    await page.waitForTimeout(SETTLE_MS);
  });
  const settled = await readProbe(page);
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = (await cdp.send('Performance.getMetrics')).metrics.find(
    ({ name }) => name === 'JSHeapUsedSize',
  )!.value;

  const switches: number[] = [];
  for (let i = 0; i < SWITCHES; i += 1) switches.push(await switchChat(page, chatId(i + 45)));
  // Back to the first chat, whose history the long reply is written under.
  await switchChat(page, chatId(0));

  const composer = page.getByRole('textbox', { name: 'Ask anything' });
  await composer.click();
  const typing = await mainThread(cdp, () =>
    composer.pressSequentially('x'.repeat(KEYSTROKES), { delay: 20 }),
  );
  await composer.fill('');

  // The shortcut is Cmd on Apple and Ctrl elsewhere, by the browser's own word.
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('dialog').getByRole('combobox');
  await box.waitFor();
  const askedAt = Date.now();
  await box.fill('zanzibar');
  await page.getByRole('dialog').getByRole('option').first().waitFor({ timeout: 60_000 });
  const searchMs = Date.now() - askedAt;
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  const beforeStream = await readProbe(page);
  const trace = arg('trace');
  if (trace) {
    await browser.startTracing(page, {
      path: trace,
      categories: ['devtools.timeline', 'disabled-by-default-v8.cpu_profiler', 'v8'],
    });
  }
  const streaming = await mainThread(cdp, async () => {
    await composer.fill('Tell me everything.');
    await composer.press('Enter');
    // Asked of the last message alone, twice a second: a locator would search the whole
    // page for the text over and over, and that work would count as the app's.
    await page.waitForFunction(
      () => {
        const last = [...document.querySelectorAll('[data-mid]')].at(-1);
        return (
          last?.textContent?.includes('The end.') && last.querySelector('[data-action="copy"]')
        );
      },
      undefined,
      { polling: 500, timeout: 30_000 },
    );
  });
  if (trace) await browser.stopTracing();
  const afterStream = await readProbe(page);
  const streamTasks = afterStream.longTasks.slice(beforeStream.longTasks.length);

  const round = (n: number) => Math.round(n * 10) / 10;
  const results = {
    'open: saved chat on screen (ms)': round(median(firstReply)),
    'open: main thread until then (ms)': round(median(bootScript)),
    'open: main thread, first 12 s (ms)': round(settling.TaskDuration),
    'open: preference writes, first 12 s': settled.prefWrites,
    'open: heap once settled (MB)': round(heap / 1024 / 1024),
    'switch chat (ms)': round(median(switches)),
    'type a character (ms)': round(typing.TaskDuration / KEYSTROKES),
    'search 9,600 messages (ms)': round(searchMs),
    'long reply: main thread (ms)': round(streaming.TaskDuration),
    'long reply: script (ms)': round(streaming.ScriptDuration),
    'long reply: layout + style (ms)': round(
      streaming.LayoutDuration + streaming.RecalcStyleDuration,
    ),
    'long reply: tasks over 50 ms': streamTasks.length,
    'long reply: longest task (ms)': round(Math.max(0, ...streamTasks)),
    'long reply: preference writes': afterStream.prefWrites - beforeStream.prefWrites,
  };
  for (const [name, value] of Object.entries(results)) {
    console.log(`${name.padEnd(40)} ${String(value).padStart(10)}`);
  }
  const out = arg('json');
  if (out) writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);

  await browser.close();
  app.close();
  model.close();
}

main().then(
  () => process.exit(0),
  async (error) => {
    console.error(error);
    const shot = arg('shot');
    if (shot) await current?.screenshot({ path: shot }).catch(() => undefined);
    process.exit(1);
  },
);
