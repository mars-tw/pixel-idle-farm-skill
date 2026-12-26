/* 農場小圖。畫面上每一個圖示都從這裡拿：只記「哪個名字用哪張圖」，不畫圖、不放表情符號。
   新增圖示時把 PNG 放進 assets/generated/r93/icons/，名字就是檔名。 */
(function (root) {
  "use strict";
  const BASE = "assets/generated/", R66 = BASE + "r66/native/";
  const SHARED = {
    coin: R66 + "system_coin-32.png", xp: R66 + "system_xp-32.png", storage: R66 + "system_storage-32.png",
    settings: R66 + "system_settings-32.png", water: R66 + "tool_water-32.png", harvest: R66 + "tool_harvest-32.png",
    clear: R66 + "tool_clear-32.png", build: R66 + "tool_build-32.png", inspect: R66 + "tool_inspect-32.png",
    plant: R66 + "tool_plant-32.png", upgrade: R66 + "tab_upgrades-32.png", orders: R66 + "tab_orders-32.png",
    journal: R66 + "tab_journal-32.png", story: R66 + "tab_story-32.png", ground: R66 + "tab_tile-32.png",
    sun: BASE + "r85/sun-32.png", sprout: BASE + "r89/sprout-32.png", hat: BASE + "r89/hat-32.png", note: BASE + "r89/note-32.png",
    pouch: BASE + "content-r81/story-pouch.png", nametag: BASE + "content-r82/old-seed-tag.png", scroll: BASE + "content-r82/ledger-page.png",
    bunting: BASE + "content-r70/bunting.png", banquet: BASE + "content-r70/judge-table.png", lantern_post: BASE + "content-r70/lantern-post.png",
  };
  /* 開頭相同的一整批：作物、東林採集與動物產物、料理。 */
  const FAMILY = [["crop_", (id) => R66 + id + "-32.png"], ["item_", (id) => BASE + "content-r73/item-" + id.slice(5) + ".png"], ["dish_", (id) => BASE + "content-r85/dish-" + id.slice(5) + ".png"], ["build_", (id) => BASE + "r93/build-icons/" + id.slice(6) + ".png"], ["animal_", (id) => BASE + "r93/build-icons/" + id + ".png"], ["face_", (id) => BASE + "r93/build-icons/" + id + ".png"]];
  function path(id) {
    if (!id) return "";
    const key = String(id); if (/[^a-z0-9_-]/i.test(key)) return "";
    if (Object.prototype.hasOwnProperty.call(SHARED, key)) return SHARED[key];
    const family = FAMILY.find((row) => key.startsWith(row[0]));
    return family ? family[1](key) : BASE + "r93/icons/" + key + ".png";
  }
  const src = (id) => { const p = path(id); return p ? p + (root.FARM_VERSION_QUERY || "") : ""; };
  function html(id, cls) {
    const url = src(id);
    return url ? '<img class="px-icon' + (cls ? " " + cls : "") + '" src="' + url + '" alt="" aria-hidden="true" draggable="false">' : "";
  }
  function node(id, cls) {
    const url = src(id); if (!url) return null;
    const img = root.document.createElement("img");
    img.className = "px-icon" + (cls ? " " + cls : ""); img.src = url; img.alt = ""; img.draggable = false; img.setAttribute("aria-hidden", "true");
    return img;
  }
  const api = { path, src, html, node };
  root.FarmIcon = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window === "undefined" ? globalThis : window);
