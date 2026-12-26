function progress() {
  const raw = localStorage.getItem('pixel_idle_farm_save_v1') ||
              localStorage.getItem('pixel_idle_farm_save_v1_backup_r31');
  if (!raw) return;
  const save = JSON.parse(raw);
  if (!save.version || typeof save.coins !== 'number' || !save.storage) throw Error();
  delete save.r90Rewards;
  delete save.adsRewarded;
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}
const carry = document.querySelector('#carry');
const code = carry.querySelector('textarea');
const steps = carry.querySelector('#steps');
const copy = carry.querySelector('button');
try {
  const value = progress();
  if (value) {
    carry.hidden = false;
    code.value = value;
    copy.onclick = async () => {
      const status = carry.querySelector('[role=status]');
      try {
        await navigator.clipboard.writeText(value);
        status.textContent = '已複製，請另外存好。';
      } catch {
        code.focus();
        code.select();
        status.textContent = '請長按選取的文字，選「複製」。';
      }
    };
  }
} catch {
  carry.hidden = false;
  code.hidden = copy.hidden = true;
  carry.querySelector('label').hidden = true;
  steps.textContent = '讀不到進度。請用原本玩遊戲的裝置與瀏覽器開啟，允許網站儲存資料，先別清除存檔。';
}
if ('serviceWorker' in navigator) {
  const scope = new URL('./', location.href).href;
  navigator.serviceWorker.getRegistration(scope).then(reg => {
    if (reg?.scope === scope) return reg.update();
  }).catch(() => {});
}