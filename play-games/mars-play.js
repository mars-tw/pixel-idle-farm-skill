/* Loaded only by the packaged Android app. All writes go through
   the game's own import path, never through a generic storage dump. */
(() => {
  'use strict';
  const game = document.currentScript.dataset.game;
  const plugin = window.Capacitor?.Plugins?.MarsPlay;
  if (!plugin || window.marsPlay) return;
  const family = false;
  const ageGate = true;
  const keys = {[game]: 'pixel_idle_farm_save_v1'};
  function scoreOf(value) {
    const n = value.stats?.fulfilledOrders;
    return Number.isSafeInteger(n) && n >= 0 && n <= 2147483647 ? n : 0;
  }
  const message = () => {
    const lang = (document.documentElement.lang || navigator.language).toLowerCase();
    const i = lang.startsWith('zh') ? (/hans|cn/.test(lang) ? 1 : 0) : lang.startsWith('ja') ? 3 : lang.startsWith('ko') ? 4 : 2;
    alert(['目前無法同步。請先回到主畫面，再從設定重試。','目前无法同步。请先回到主界面，再从设置重试。',
      'Sync unavailable. Return to the game menu and retry from Settings.',
      '同期できません。ゲームのメニューに戻り、設定から再試行してください。',
      '동기화할 수 없습니다. 게임 메뉴로 돌아가 설정에서 다시 시도해 주세요.'][i]);
  };
  const encode = data => JSON.stringify({game, format:1, data});
  function decode(raw) {
    if (typeof raw !== 'string' || raw.length > 2000000) throw Error('size');
    const result = JSON.parse(raw,(key,v) => {
      if (['__proto__','constructor','prototype'].includes(key)) throw Error('key');
      return v;
    });
    if (result.game !== game || result.format !== 1 || !result.data ||
        typeof result.data !== 'object' || Array.isArray(result.data)) throw Error('format');
    return result.data;
  }
  let pending = null, subscribed = false;
  function restore(event) {
    if (!pending || pending.request !== event.request) return;
    const {adapter} = pending;
    pending = null;
    try {
      const incoming = decode(event.save);
      if (!adapter.ready()) throw Error('busy');
      const previous = adapter.take();
      if (previous) localStorage.setItem('mars.pgs.backup.' + game, encode(previous));
      if (!adapter.restore(incoming)) throw Error('restore');
      location.reload();
    } catch { message(); }
  }
  async function menu(adapter) {
    try {
      if (!adapter?.ready()) throw Error('busy');
      if (!subscribed) {
        await plugin.addListener('restore',restore);
        subscribed = true;
      }
      if (!adapter.ready()) throw Error('closed');
      const value = adapter.take();
      const request = crypto.randomUUID();
      pending = {request, adapter};
      const empty = !value || (family && !Object.keys(value.sections).length);
      await plugin.menu({request,save:empty ? '' : encode(value),score:scoreOf(value || {}),grownup:family});
    } catch { pending = null; message(); }
  }
  window.marsPlay = Object.freeze({menu});
  document.addEventListener('click',event => {
    if (event.target.closest?.('[data-mars-play]')) {
      event.stopPropagation();
      void menu(window.marsGame);
    }
  },true);
  // The farm host handles a neutral age screen on explicit menu entry.
  if (ageGate) return;
  let last = -1, busy = false;
  async function report() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const score = scoreOf(JSON.parse(localStorage.getItem(keys[game]) || '{}'));
      if (score !== last) {
        await plugin.report({score});
        last = score;
      }
    } catch { /* Offline and protected saves stay playable. */ }
    finally { busy = false; }
  }
  function retry() { last = -1; void report(); }
  window.addEventListener('online',retry);
  document.addEventListener('visibilitychange',retry);
  window.addEventListener('load',retry);
  setInterval(report,30000);
})();
