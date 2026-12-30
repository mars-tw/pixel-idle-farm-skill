import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { resolve, sep, extname } from 'node:path';
import { readFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const root = resolve('web');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.m4a':'audio/mp4'};
const app = createServer(async (req,res) => {
  try {
    const part = decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const path = resolve(root, part==='/' ? 'index.html' : '.' + part);
    if(!path.startsWith(root+sep))throw new Error('Invalid path');
    const data = await readFile(path);
    res.writeHead(200,{'content-type':mime[extname(path)]||'application/octet-stream'});
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + app.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
  args: ['--disable-gpu', '--disable-background-networking', '--mute-audio'],
});

async function openPage(language, width = 390, height = 844) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: true, isMobile: true, locale: language,
    serviceWorkers: 'block', reducedMotion: 'reduce'
  });
  await context.route('**/*', route => route.request().url().startsWith(origin + '/')
    ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => { console.error(error.message); process.exitCode = 1; });
  return page;
}

try {
  const page = await openPage('en');
  await page.goto(origin);
  await page.waitForFunction(() => window.__farm && window.FarmWorld && window.Atlas.isReady());
  const state = await page.evaluate(async () => {
    const s = window.__farm.state();
    const node = document.getElementById('worldLocation');
    if (!node || !window.PlayLocale || !s) throw new Error('Missing farm state');
    const tile = document.querySelector('#groundLayer .gtile').offsetWidth;
    const labels = [
      ['zh-Hant','花瓣幣','倉庫'],['en','Petal Coins','Storage'],['ja','花びらコイン','倉庫'],
      ['ko','꽃잎 코인','창고'],['zh-Hans','花瓣币','仓库']
    ];
    const lang = document.querySelector('[data-play-language] select');
    const delay = () => new Promise(resolve => setTimeout(resolve,60));
    const results=[];
    const coins=s.coins;
    const previous=window.FarmRewards90.balance(s);
    if (!window.FarmRewards90.openShop()) throw new Error('No wallet');
    for (const [locale, coin, storage] of labels) {
      lang.value=locale;
      lang.dispatchEvent(new Event('change'));
      await delay();
      const buy=document.querySelector('.petal-wallet .rw90-earn');
      const receipt=window.PlayLocale.translate('收到 3 枚花瓣幣，目前有 11 枚。');
      const capacity=document.querySelector('.res.storage').getAttribute('aria-label');
      if(!buy.textContent.includes(coin)||!receipt.includes(coin)||!capacity.includes(storage)||
        !receipt.includes('3')||!receipt.includes('11')||buy.scrollWidth>buy.clientWidth)
        throw new Error('Unexpected wallet labels for '+locale+': '+[buy.textContent,receipt,capacity]);
      if(locale!=='zh-Hant'){
        const first=node.firstChild;
        for(let n=0;n<3;n++){window.FarmWorld.paintWorld(s,tile,Date.now());await delay();}
        if(node.firstChild!==first) throw new Error('Place name flickered: '+locale);
      }
      results.push(locale);
    }
    document.getElementById('farmRewards90').close();
    await delay();
    if(s.coins!==coins||window.FarmRewards90.balance(s)!==previous) throw new Error('Wallet changed on close');
    s.level=9;
    s.flags.r90Breakfast=false;
    s.adventure.welcomeSeen=true;
    s.settings.offlineSummary=false;
    Object.assign(s.adventure.claimed,{c1_homecoming:true,c1_first_harvest:true,c1_first_meal:true});
    s.season={id:'冬',untilMs:Date.now()+240000};
    window.__farm.refresh();
    window.__farm.safeSaveNow();
    return results;
  });
  assert.equal(state.length,5);
  console.log('PASS: five languages, Petal Coins and storage, wallet unchanged, stable location nodes');
  await page.reload();
  await page.waitForFunction(() => window.__farm && window.Atlas.isReady() &&
    document.querySelector('[data-station="order_board"]') && document.documentElement.dataset.season==='冬');
  await page.evaluate(() => window.__farm.followPlayer());
  await page.waitForFunction(() => {
    const board = document.querySelector('[data-station="order_board"]');
    const quest = document.querySelector('#questDock');
    const a = board.getBoundingClientRect(), b = quest.getBoundingClientRect();
    return getComputedStyle(quest).visibility==='visible' && a.top>=b.bottom+4 &&
      board.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2));
  });
  const board = await page.locator('[data-station="order_board"]').first().boundingBox();
  await page.touchscreen.tap(board.x+board.width/2,board.y+board.height/2);
  await page.waitForFunction(() => window.__farm.playerTileId()==='t9_3' && document.querySelector('.side-pane.sel'));
  console.log('PASS: winter quest does not cover the sign; one tap opened the orders panel');
} finally {
  await browser.close();
  app.close();
}
