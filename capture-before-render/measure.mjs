// 언제 캡처하느냐에 따라 빈 그림이 몇 번 나오는지 센다.
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { PNG } from 'pngjs';
import puppeteer from 'puppeteer';

const html = await readFile(new URL('./page.html', import.meta.url));
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/route') return res.writeHead(url.pathname === '/' ? 200 : 404, { 'content-type': 'text/html' }).end(url.pathname === '/' ? html : '');
  await sleep(Number(url.searchParams.get('delay')));
  res.writeHead(Number(url.searchParams.get('status')), { 'content-type': 'application/json' }).end('[[80,460],[400,460],[400,120],[880,120]]');
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

const TIMEOUT = 5000;
const waits = {
  '페이지 로드만': (page, url) => page.goto(url, { waitUntil: 'load' }),
  '로드 뒤 0.5초 쉬기': async (page, url) => { await page.goto(url, { waitUntil: 'load' }); await sleep(500); },
  '네트워크가 조용해질 때까지': (page, url) => page.goto(url, { waitUntil: 'networkidle0' }),
  '화면이 보낸 완료 신호': async (page, url) => {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('body[data-render="done"]', { timeout: TIMEOUT });
  },
  '완료 또는 실패 신호': async (page, url) => {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('body[data-render]', { timeout: TIMEOUT });
    const error = await page.$eval('body', (body) => body.dataset.error);
    if (error) throw new Error(error);
  },
};

/** 주황색 선이 한 점이라도 있으면 그려진 그림이다. */
const drawn = (png) => {
  const { data } = PNG.sync.read(Buffer.from(png));
  for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] > 140 && data[i + 2] < 120) return true;
  return false;
};

async function capture(browser, wait, query) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 960, height: 540 });
    await wait(page, `${base}?${query}`);
    return await (await page.$('#canvas')).screenshot();
  } finally {
    await page.close();
  }
}

await mkdir('out', { recursive: true });
const browser = await puppeteer.launch();
console.log(`브라우저: ${await browser.version()}`);
const cases = [['데이터 0.1초', 'delay=100'], ['데이터 0.8초', 'delay=800'], ['데이터 0.1초 + 그림 준비 1초', 'delay=100&prepare=1000']];
// 조건 세 개를 동시에 돌리고, 한 조건 안에서는 한 장씩 차례로 찍는다.
const reports = await Promise.all(cases.map(async ([label, query]) => {
  const lines = [`\n[${label}] 10번씩`];
  for (const [name, wait] of Object.entries(waits).slice(0, 4)) {
    let blank = 0, ms = 0, png;
    for (let i = 0; i < 10; i++) {
      const from = performance.now();
      png = await capture(browser, wait, query);
      ms += performance.now() - from;
      if (!drawn(png)) blank++;
    }
    await writeFile(`out/${label}-${name}.png`.replaceAll(' ', '_'), png);
    lines.push(`  ${name}: 빈 그림 ${blank}번, 평균 ${Math.round(ms / 10)}ms`);
  }
  return lines.join('\n');
}));
console.log(reports.join('\n'));

console.log(`\n[데이터 서버가 500으로 답할 때] 제한 시간 ${TIMEOUT / 1000}초`);
for (const name of ['화면이 보낸 완료 신호', '완료 또는 실패 신호']) {
  const from = performance.now();
  const result = await capture(browser, waits[name], 'delay=100&status=500').then(() => '그림이 나옴', (e) => e.message.split('\n')[0]);
  console.log(`  ${name}: ${Math.round(performance.now() - from)}ms 뒤 "${result}"`);
}

console.log('\n[갱신 주기가 3초인 화면]');
for (const [name, query] of [['첫 그리기도 주기를 기다림', 'delay=100&poll=3000'], ['첫 그리기는 바로', 'delay=100']]) {
  const from = performance.now();
  await capture(browser, waits['완료 또는 실패 신호'], query);
  console.log(`  ${name}: ${Math.round(performance.now() - from)}ms`);
}

console.log('\n[브라우저 띄우기] 완료 신호로 10장씩');
let from = performance.now();
for (let i = 0; i < 10; i++) {
  const fresh = await puppeteer.launch();
  try { await capture(fresh, waits['완료 또는 실패 신호'], 'delay=100'); } finally { await fresh.close(); }
}
console.log(`  매번 새로 띄움: 한 장에 ${Math.round((performance.now() - from) / 10)}ms`);
from = performance.now();
for (let i = 0; i < 10; i++) await capture(browser, waits['완료 또는 실패 신호'], 'delay=100');
console.log(`  하나를 계속 씀: 한 장에 ${Math.round((performance.now() - from) / 10)}ms`);

await browser.close();
server.close();
