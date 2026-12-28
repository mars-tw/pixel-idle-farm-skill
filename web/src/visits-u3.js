/* 陽光農場　門口有人來
 * 共用手札好感，選擇後再存。保留走到一半的情節、上回結局和收集的回憶。
 */
(function (host) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const config = node ? require('./config.js') : host;
  const game = node ? require('./game.js') : host.Game;
  const ids = ['merchant', 'child', 'mayor', 'elder'];
  const seasons = ['春', '夏', '秋', '冬'];
  const duration = config.SEASON_DURATION_MS;
  const slot = duration / ids.length;
  const scenes = {
    meadow: 'r88/garden-384.webp', river: 'content-r7/quiet-water.webp', table: 'r88/welcome-512.webp'
  };
  // 結尾依序是選項、紀念、當下回答、下次來訪時的回應。
  const visits = {
    merchant: {
      name: '蘿拉', title: '提早收攤的下午', place: 'table',
      birthday: '你還記得喔？我本來想裝忙。好啦，今天的「休息中」你來掛。',
      opening: '我把最後兩顆草莓藏在秤底下了。走啊，陪我蹺班一下。',
      paths: [
        ['到河邊野餐', 'river', '我帶了兩個杯子，忘了帶茶。只有一顆草莓浮在水裡，好像很貴。', [
          ['替它取個菜名', '一杯春天', '「一杯春天」？好，先說好，這杯只招待你。', '今天也要一杯春天嗎？我有記得帶茶喔。'],
          ['交換杯子', '兩個杯子', '欸，你杯裡那顆比較大。你是不是故意的？', '這回我來倒，兩顆大的都留給你。']
        ]],
        ['在門廊看雲', 'meadow', '那朵雲好像我的秤盤。你看，旁邊還掛著一小塊。', [
          ['像一顆草莓', '草莓雲', '哪有那麼大顆的草莓啦。真有的話，我們一人一半。', '我最近收攤都會抬頭看一下，怕漏掉那顆大草莓。'],
          ['像一彎月亮', '白天的月亮', '原來白天也看得到月亮。店裡那塊棚子，明天拆一半。', '招牌挪開了。現在站在攤子裡也看得見月亮。']
        ]]
      ]
    },
    child: {
      name: '圖圖', title: '探險隊缺一個人', place: 'meadow',
      birthday: '今年我許的願是長高兩格。你幫我在門邊畫一條，明年來比！',
      opening: '隊長是我，副隊長也是我。還缺一個很會找東西的人，你來！',
      paths: [
        ['找水裡的星星', 'river', '小水窪裡有一顆亮亮的。我一伸手，它就躲起來耶。', [
          ['一起蹲下等', '水窪星星', '出來了！噓，牠在睡午覺。走路小聲一點。', '那顆星星昨天搬家了，搬到水桶裡。'],
          ['拿葉子遮光', '葉子望遠鏡', '原來是小石頭。上面有一條白線，像流星！', '葉子望遠鏡借班伯了，他拿去看螞蟻。']
        ]],
        ['找誰偷吃麥子', 'meadow', '地上好多小腳印。你猜誰走過去的？', [
          ['跟著雞腳印', '三根趾頭', '咦？母雞在孵我的彈珠。我用兩顆石頭跟牠換。', '母雞今天又去找彈珠了。牠以為那是蛋嗎？'],
          ['跟著鞋印', '麥餅碎屑', '啊，那是我的鞋。我邊走邊吃餅，剛剛繞了一圈。', '今天我先吃完才出門，這次一定抓得到！']
        ]]
      ]
    },
    mayor: {
      name: '葛瑞', title: '沒有地址的信', place: 'table',
      birthday: '咳，公文寫的是農場訪查。蛋糕我切好了，你先挑一塊。',
      opening: '這封信只寫「請送到風最涼的地方」。我這個老郵差也沒轍。陪我找找？',
      paths: [
        ['去樹下坐坐', 'meadow', '椅子底下還有個牛皮紙袋，裡面兩張空白明信片。你想寫給誰？', [
          ['寫給以前的你', '郵差的假單', '「今天准假半天。」這字好看。咳，我是說這內容好看。', '你那張假單我一直帶著。今天再放半天吧。'],
          ['寫給下一位路人', '樹下的邀請', '那我補上「喝完茶再走」。椅子得再多搬一張。', '樹下多了兩張椅子，看來有人收到那張明信片了。']
        ]],
        ['沿著河岸走', 'river', '我認得信封上那行字。是我剛當郵差時寫的，還有個錯字。', [
          ['讓它留著吧', '沒改的錯字', '好，就讓年輕的我得意一下。至少地址沒寫錯。', '我去看過了，以前送出去的信，大家都還留著。'],
          ['請他當場念信', '河風裡的信', '「工作再忙，也要記得找個人一起吹風。」嗯，今天做到了。', '信裡交代的事，一起去吹風，今天還算數吧？']
        ]]
      ]
    },
    elder: {
      name: '班伯', title: '灶邊留了一個位子', place: 'table',
      birthday: '唉唷，誰跟你講我生日？麵多煮一碗啦，坐下來陪我吃。',
      opening: '拎一張椅子來。地瓜放進灶裡了，坐著等它熟。火我顧，你呢？',
      paths: [
        ['跟你學挑地瓜', 'table', '這兩條，一條細的、一條圓的，你先挑。', [
          ['細的先吃', '焦香的邊', '有眼光。邊仔烤得焦焦的，這口最香。', '特地留一條細的，焦的那一頭還是歸你。'],
          ['圓的慢慢烤', '對半的地瓜', '這條要多等一下。你要是沒事，就坐久一點啊。', '地瓜我挑最大的。今天又可以多坐一下了。']
        ]],
        ['去院子曬種子', 'meadow', '那把豆子是你阿嬤換給我的。紅的先曬，白的咧？', [
          ['留一包過冬', '白豆紙包', '乾了再收喔。你摺紙袋的樣子，跟你阿嬤一模一樣。', '上回那包豆子發芽了，有一株長得比我還高。'],
          ['混著排朵花', '紅白豆花', '哈！曬個豆子也能排朵花。等一下，我去拿相機。', '照片洗好了。你排那朵花，圖圖一直問能不能吃。']
        ]]
      ]
    }
  };
  const whole = (value, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(value) && value >= 0 ? Math.min(value, max) : 0;
  const either = value => value === 0 || value === 1;
  function calendar(state, now) {
    const season = game.currentSeason(state, now);
    const index = Math.max(0, seasons.indexOf(season));
    const end = whole(state.season?.untilMs);
    // 開放四季前只過春天，從建立農場起輪流來訪。換季後跟著農場時鐘。
    const live = state.level >= config.SEASON_UNLOCK_LEVEL && end > 0;
    const start = live ? end + Math.floor((now - end) / duration) * duration : whole(state.createdAt);
    const phase = Math.floor(Math.max(0, now - start) / slot);
    const guest = ids[(phase + index) % ids.length];
    return { guest, season, birthday: ids[index], start, live, next: start + (phase + 1) * slot };
  }
  function visitState(state, id, now) {
    const saved = state.visitsU3?.[id];
    const day = calendar(state, now);
    const ending = saved?.ending;
    const memory = Number.isInteger(ending) && ending >= 0 && ending < 4 ?
      visits[id].paths[ending >> 1][3][ending % 2] : null;
    const route = either(saved?.route) ? saved.route : null;
    const collected = whole(saved?.collected, 15);
    // 剛升到可以換季的等級仍算同一個春季生日。
    const celebrated = whole(saved?.celebrated);
    const birthday = day.birthday === id && (!celebrated ||
      (day.live && celebrated < day.start && now - celebrated >= duration * 3));
    const favor = whole(state.adventure?.r58?.favor?.[id], 999);
    const rest = memory ? Math.max(0, whole(saved?.last) + slot - now) : 0;
    return {day, memory, route, collected, birthday, celebrated, favor, rest};
  }
  function hint(state, now = Date.now()) {
    if (!state) return '看看今天誰來了';
    const id = calendar(state, now).guest;
    const v = visitState(state, id, now);
    const name = visits[id].name;
    if (v.birthday) return name + '來了，今天過生日';
    if (v.route !== null) return name + '還在等你回話';
    if (v.rest > 0) return '和' + name + '的回憶・' + v.memory[1];
    return name + '來了・' + visits[id].title;
  }
  function choose(state, id, action, expectedRoute, now = Date.now()) {
    if (!ids.includes(id)) return {ok: false};
    const v = visitState(state, id, now);
    const guest = visits[id];
    const entry = { ...state.visitsU3?.[id] };
    if (expectedRoute !== v.route) return {ok: false};
    let gained = 0, reply = '';
    if (action === 'birthday' && v.birthday) {
      entry.celebrated = now;
      reply = guest.birthday;
      gained = 1;
    } else if (either(action) && !v.rest) {
      if (v.route === null) {
        entry.route = action;
      } else {
        const ending = v.route * 2 + action;
        gained = v.collected & (1 << ending) ? 0 : 1;
        entry.ending = ending;
        entry.collected = v.collected | (1 << ending);
        entry.last = now;
        entry.route = null;
        reply = guest.paths[v.route][3][action][2];
      }
    } else return {ok: false};
    state.visitsU3 = { ...state.visitsU3, [id]: entry };
    gained = Math.min(gained, 999 - v.favor);
    if (gained) {
      const a = state.adventure || (state.adventure = {});
      const group = a.r58 || (a.r58 = {});
      group.favor = { ...group.favor, [id]: v.favor + gained };
    }
    return {ok: true, reply, gained};
  }

  const temperaments = ['愛撒嬌', '好奇心旺', '慢熟'];
  // 三種玩法依物種而異。保留舊檔已經照顧到的成長階段，不因離線降回去。
  const animals = {
    chicken: {
      names: ['栗子', '小米', '花生', '杏仁', '芋圓'], call: 'hen',
      stages: ['小小雞', '換羽期', '大母雞'],
      plays: [
        ['輕摸下巴', '把下巴靠在你手上。', '咕咕兩聲，眼睛瞇起來了。'],
        ['翻開落葉', '歪著頭盯著落葉底下。', '啄出一顆小石頭，鄭重放到你腳邊。'],
        ['蹲在旁邊', '躲在柵欄後，偷偷看你。', '一小步、一小步，最後踩上你的鞋尖。']
      ],
      pair: '咕咕叫了兩聲', welcome: '跟著拍子叫了一聲，等你再拍一次。'
    },
    duck: {
      names: ['湯圓', '蛋黃', '布丁', '粿粿', '年糕'], call: 'duck',
      stages: ['小鴨', '學游水', '領頭鴨'],
      plays: [
        ['搔搔脖子', '伸長脖子，往你袖口鑽。', '把頭靠過來，嘴巴還在碎碎念。'],
        ['放葉子船', '追著水邊的葉子跑。', '用嘴把小船推回岸上，等你再放一次。'],
        ['陪牠看水', '站在岸邊，還沒踩進水裡。', '一隻腳踩進水裡，另一隻跟上，游了一大圈。']
      ],
      pair: '啪嗒啪嗒踩出一串腳印', welcome: '拍了兩下翅膀，水珠全灑在你身上。'
    },
    cow: {
      names: ['拿鐵', '鮮奶', '紅豆', '芝麻', '牛軋糖', '可可'], call: 'cow',
      stages: ['小牛', '抽高期', '大乳牛'],
      plays: [
        ['摸摸額頭', '頭低低的，角尖朝外。', '用額頭蹭你，差點把草帽頂掉。'],
        ['搖響牛鈴', '耳朵轉了半圈，盯著銅鈴。', '你搖一下，牠就點一下頭。'],
        ['陪牠嚼草', '挑了離牛群最遠的草堆。', '喀啦喀啦，嚼了半天，分你一根草。']
      ],
      pair: '晃了晃脖子上的鈴鐺', welcome: '用低低的哞聲跟上，尾巴也在打拍子。'
    },
    sheep: {
      names: ['棉花', '雲朵', '鬆餅', '豆花', '白糖', '麻糬'], call: 'sheep',
      stages: ['小羊', '長毛期', '捲毛羊'],
      plays: [
        ['揉揉耳後', '耳朵正好靠在你手邊。', '舒服到打了個呵欠，露出兩排小牙齒。'],
        ['捏個毛球', '鼻子湊過來聞毛線籃。', '把球往前頂，還跑去另一頭接。'],
        ['坐著等牠', '往後退了半步，尾巴卻搖個不停。', '窩在你旁邊。這下你也有羊毛墊了。']
      ],
      pair: '踏了兩下草地', welcome: '踩著節拍，繞到你身後又探出頭。'
    },
    bee: {
      names: ['橘蜜', '小葵', '桂花', '金桔'], call: 'bee',
      stages: ['小蜂群', '築巢期', '大蜂群'],
      plays: [
        ['擺一束花', '繞著你手裡的花打轉。', '一頭鑽進花心，出來時背上全是花粉。'],
        ['帶去找花', '朝花圃那頭繞了兩圈。', '找到一排小白花，飛回去帶同伴來採蜜。'],
        ['退到樹下', '在蜂箱前繞，遲遲不落下。', '慢慢停在花上，四周只剩細細的嗡嗡聲。']
      ],
      pair: '沿著花圃飛了一圈', welcome: '跟著你的拍子，繞著花枝畫了個八字。'
    }
  };
  function pets(state) {
    return (state.animals || []).filter(a => a && Object.prototype.hasOwnProperty.call(animals, a.type));
  }
  function petInfo(state, pet, now = Date.now()) {
    const spec = animals[pet.type];
    let seed = 0;
    for (const ch of pet.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const progress = pet.companionU3;
    const best = Math.max(whole(Math.floor(pet.bestAffinity)), whole(Math.floor(pet.affinity)));
    const growth = Math.max(whole(progress?.growth, 6),
      best >= config.AFFINITY_HAPPY_THRESHOLD ? 6 : best >= config.AFFINITY_GOOD_THRESHOLD ? 2 : 0);
    const stage = growth >= 6 ? 2 : growth >= 2 ? 1 : 0;
    const favorite = seed % 3;
    const kin = pets(state).filter(p => p.type === pet.type);
    const position = Math.max(0, kin.findIndex(p => p.id === pet.id));
    const last = whole(progress?.last);
    return {
      name: spec.names[position % spec.names.length], temperament: temperaments[favorite], favorite,
      species: config.ANIMALS[pet.type].name, stage, age: spec.stages[stage], growth, spec,
      rest: last ? Math.max(0, last + config.CARE_COOLDOWN_MS - now) : 0,
      play: whole(progress?.play, 3), affinity: Math.round(game.animalAffinity(state, pet, now))
    };
  }
  function play(state, id, action, now = Date.now()) {
    const pet = pets(state).find(p => p.id === id);
    if (!pet || !Number.isInteger(action) || action < 0 || action > 3) return {ok: false};
    const info = petInfo(state, pet, now);
    const familiar = action === 3 && info.stage === 2;
    if (info.rest || (action === 3 && !familiar)) return {ok: false};
    const liked = info.favorite === action || familiar;
    // 陪玩可加親密度，不蓋掉既有的餵食、產出及梳理冷卻。
    const base = game.animalAffinity(state, pet, now);
    pet.affinity = Math.min(config.AFFINITY_MAX, base + (liked ? 5 : 2));
    pet.bestAffinity = Math.max(pet.bestAffinity || 0, pet.affinity);
    pet.lastCaredAt = now;
    pet.companionU3 = {last: now, growth: Math.min(6, info.growth + (liked ? 2 : 1)), play: action};
    const after = petInfo(state, pet, now);
    let reply = info.name + (familiar ? info.spec.welcome : info.spec.plays[action][2]);
    const buddy = familiar && pets(state).find(other => other.id !== pet.id);
    if (buddy) {
      reply += '聽見動靜，' + petInfo(state, buddy, now).name + animals[buddy.type].pair + '。';
    }
    return {ok: true, reply, liked, gained: Math.round(pet.affinity) - Math.round(base),
      grew: after.stage > info.stage, buddy, call: info.spec.call};
  }

  const api = { open, hint, petInfo };
  if (node) {
    module.exports = { ...api, calendar, visitState, choose, play };
    return;
  }
  host.FarmVisits = api;

  const image = path => 'assets/generated/' + path + (host.FARM_VERSION_QUERY || '');
  const button = (key, label, extra = '') =>
    `<button type="button" data-u3-${key} ${extra}>${label}</button>`;
  function guestMarkup(state, id, v, result) {
    const person = visits[id];
    const path = v.route === null ? null : person.paths[v.route];
    const backdrop = v.rest ? person.paths.find(row => row[3].includes(v.memory)) : path;
    const birthday = seasons[ids.indexOf(id)] + '季生日';
    const members = ids.map(other => {
      const here = other === v.day.guest;
      const label = v.day.birthday === other ? '壽星' : here ? '來訪' : '邀約';
      return button(`guest="${other}"`, `${visits[other].name}<small>${label}</small>`,
        `aria-pressed="${id === other}"`);
    }).join('');
    const art = host.NeighborsR61.PORTRAITS[id] + (host.FARM_VERSION_QUERY || '');
    const memory = v.memory;
    const line = v.rest ? memory[2] : path ? path[2] : person.opening;
    const previous = !v.rest && !path && memory ? `<p class="vu-memory">${memory[3]}</p>` : '';
    const response = result?.reply && result.reply !== line ? `<p class="vu-reply">${result.reply}</p>` : '';
    const choices = v.rest ? '' : (path ? path[3] : person.paths).map((row, i) =>
      button(`choice="${i}"`, row[0])).join('');
    const celebrate = v.birthday ? button('birthday',
      `<img src="${image('content-r85/dish-strawberry_market_tart.png')}" width="32" height="32" alt="">祝${person.name}生日快樂`) : '';
    const notes = person.paths.flatMap(p => p[3]).filter((_, i) => v.collected & (1 << i));
    const album = notes.length ? `<details class="vu-album"><summary>一起留下的回憶　${notes.length}／4</summary>
      ${notes.map(note => `<p><b>${note[1]}</b>　${note[2]}</p>`).join('')}</details>` : '';
    return `<div class="vu-tabs" aria-label="選一位鄰居">${members}</div>
      <section class="vu-scene" style="background-image:url('${image(scenes[backdrop?.[1] || person.place])}')">
        <img src="${art}" class="vu-portrait" alt="${person.name}">
        <div class="vu-caption"><strong>${person.title}</strong>
          <span>${person.name}・${birthday}</span>
          <span>好感 ${v.favor}${result?.gained ? '（＋' + result.gained + '）' : ''}</span>
        </div>
      </section>
      <section class="vu-text" aria-live="polite" aria-atomic="true">
        ${previous}${response}<p>${line}</p>
        ${v.rest ? `<p class="vu-note">留下「${memory[1]}」。<span data-vu-countdown aria-live="off"></span>後再約。</p>` : ''}
        ${result?.failed ? '<p class="vu-reply">這次的進度沒存下來，請稍後再試。</p>' : ''}
      </section>
      <div class="vu-actions">${choices}${celebrate}</div>
      <div class="vu-footer">${button('animals', '陪動物')}${button('journal', '送禮和故事')}</div>${album}`;
  }
  function petMarkup(state, pet, info, result) {
    if (!pet) return `<p>農場裡還沒有動物。先到雞舍接一位夥伴吧。</p>${button('home', '找鄰居')}`;
    const all = pets(state), number = all.indexOf(pet) + 1;
    const {name, age, spec, favorite, stage, temperament, growth, affinity, rest} = info;
    const stateText = rest ? result?.reply || name + (info.play === 3 ? spec.welcome : spec.plays[info.play][2])
      : name + spec.plays[favorite][1];
    const gained = rest && result?.gained ? '（＋' + result.gained + '）' : '';
    const grew = rest && result?.grew ? `${name}長大了！` : '';
    const bonus = rest && result?.liked ? '牠很喜歡！' : '';
    const progress = stage === 2 ? '拍兩下手，牠就會跟著打拍子。' :
      `再長 ${(stage ? 6 : 2) - growth} 點就到${spec.stages[stage + 1]}，選牠喜歡的玩法長 2 點。`;
    const actions = spec.plays.map((row, i) => button(`play="${i}"`, row[0], rest ? 'disabled' : '')).join('');
    const trick = stage === 2 ? button('play="3"', '拍拍手，叫牠來', rest ? 'disabled' : '') : '';
    const buddy = rest && result?.buddy;
    const pair = buddy ? '<span data-vu-pose="buddy" aria-hidden="true"></span>' : '';
    return `<div class="vu-pets">
      ${all.length > 1 ? button('prev', '上一隻') : ''}
      <b>農場夥伴　${number}／${all.length}</b>
      ${all.length > 1 ? button('next', '下一隻') : ''}
      </div>
      <section class="vu-scene" style="background-image:url('${image(scenes.meadow)}')">
        <div class="vu-flock" role="img" aria-label="${name}和農場夥伴">
          <span data-vu-pose="pet"></span>${pair}
        </div>
        <div class="vu-caption"><strong>${name}・${age}</strong>
          <span>${temperament}</span><span>親密度 ${affinity}${gained}</span>
        </div>
      </section>
      <section class="vu-text" aria-live="polite" aria-atomic="true">
        <p>${stateText}</p>
        <p class="vu-note">${bonus}${grew}${progress}</p>
        ${rest ? '<p>休息一下，<span data-vu-countdown aria-live="off"></span>後再玩。</p>' : ''}
        ${result?.failed ? '<p class="vu-reply">這次的進度沒存下來，請稍後再試。</p>' : ''}
      </section>
      <div class="vu-actions vu-plays">${actions}${trick}</div>
      <div class="vu-footer">${button('home', '找鄰居')}${button('care', '去添水')}</div>`;
  }

  // 每隻動物沿用田裡的兩張逐格姿勢。沒有圖集時用原有圖示靜置。
  function showPose(element, pet, pose, size) {
    const type = pet.type, def = config.ANIMALS[type];
    const sheet = pose === 'happy' ? (def.careSheet || 'animals_care') : (def.sheet || 'animals');
    const frames = ['a', 'b'].map(frame => host.Atlas?.frameStyleFor(sheet, `${type}_${pose}_${frame}`, size, size));
    if (!frames[0] || !frames[1]) {
      element.innerHTML = `<img alt="" width="${size}" src="${image('r93/build-icons/animal_' + type + '.png')}">`;
      return;
    }
    Object.assign(element.style, {width: size + 'px', height: size + 'px'}, frames[0]);
    element.style.setProperty('--next-pose', frames[1].backgroundPosition);
  }

  function remember(target, keys) {
    const saved = keys.map(key => [key, target[key]]);
    return () => saved.forEach(([key, value]) => {
      if (value === undefined) delete target[key];
      else target[key] = value;
    });
  }
  function open(who, animalId) {
    const farm = host.__farm, world = host.FarmWorld;
    const state = farm?.state();
    if (!state || !world?.contentModal) return false;
    let guest = ids.includes(who) ? who : calendar(state, Date.now()).guest;
    let animalsOpen = who === 'animals';
    const box = world.contentModal(animalsOpen ? '陪動物玩' : '鄰居來作客', '<div id="visitU3"></div>');
    const area = box.querySelector('#visitU3');
    const live = () => area.isConnected && box.classList.contains('show') && farm.state() === state;
    let timer;
    function draw(result) {
      clearTimeout(timer);
      if (!live()) return;
      const now = Date.now();
      const list = pets(state);
      const pet = list.find(p => p.id === animalId) || list[0];
      const info = animalsOpen && pet ? petInfo(state, pet, now) : null;
      const v = visitState(state, guest, now);
      const title = box.querySelector('#worldModalTitle');
      title.textContent = animalsOpen ? '陪動物玩' : '鄰居來作客';
      area.innerHTML = animalsOpen ? petMarkup(state, pet, info, result) : guestMarkup(state, guest, v, result);
      area.parentElement.scrollTop = 0;
      if (info) {
        const pair = area.querySelector('[data-vu-pose="buddy"]');
        const pose = info.rest || info.stage === 2 ? 'happy' : info.stage === 1 ? 'walk' : 'idle';
        showPose(area.querySelector('[data-vu-pose="pet"]'), pet, pose, pair ? 54 : 88);
        if (pair) showPose(pair, result.buddy, 'happy', 48);
      }
      const rest = animalsOpen ? info?.rest : v.rest;
      const countdown = area.querySelector('[data-vu-countdown]');
      const water = area.querySelector('[data-u3-care]');
      function tick() {
        if (!live()) return;
        const t = Date.now();
        if ((!animalsOpen && t >= v.day.next) || (rest && t >= now + rest)) {
          draw();
          return;
        }
        if (countdown) {
          const seconds = Math.ceil((now + rest - t) / 1000);
          countdown.textContent = (seconds >= 60 ? Math.floor(seconds / 60) + ' 分 ' : '') + seconds % 60 + ' 秒';
        }
        if (water) {
          const wait = Math.ceil(((pet.lastWateredAt || 0) + config.CARE_COOLDOWN_MS - t) / 1000);
          water.disabled = wait > 0;
          water.textContent = wait > 0 ? `添水等 ${wait} 秒` : '去添水';
        }
        if (countdown || water?.disabled || !animalsOpen) {
          timer = setTimeout(tick, countdown || water?.disabled ? 1000 : Math.min(30000, v.day.next - t));
        }
      }
      area.onclick = event => {
        const b = event.target.closest('button');
        if (!b || b.disabled || !area.contains(b) || !live()) return;
        const data = b.dataset;
        if (data.u3Guest || 'u3Home' in data || 'u3Animals' in data) {
          if (ids.includes(data.u3Guest)) guest = data.u3Guest;
          animalsOpen = 'u3Animals' in data;
          draw();
        } else if ('u3Prev' in data || 'u3Next' in data) {
          const delta = 'u3Prev' in data ? -1 : 1;
          animalId = list[(list.indexOf(pet) + delta + list.length) % list.length].id;
          draw();
        } else if ('u3Journal' in data) {
          farm.closeModal('worldModal');
          world.openPanel('journal');
          host.NeighborsR61.injectJournal(state);
          host.document.querySelector('[data-r61b-neighbors]')?.scrollIntoView({block: 'start'});
        } else if ('u3Care' in data) {
          farm.closeModal('worldModal');
          farm.careAnimal(pet.id, 'water');
        } else {
          const isPlay = 'u3Play' in data;
          if (isPlay !== animalsOpen || (isPlay && !state.animals.includes(pet))) return;
          const undo = [];
          if (isPlay) undo.push(remember(pet, ['affinity', 'bestAffinity', 'lastCaredAt', 'companionU3']));
          else {
            undo.push(remember(state, ['visitsU3', 'adventure']));
            if (state.adventure) undo.push(remember(state.adventure, ['r58']));
            if (state.adventure?.r58) undo.push(remember(state.adventure.r58, ['favor']));
          }
          const action = 'u3Birthday' in data ? 'birthday' : Number(data.u3Choice);
          const reply = isPlay ? play(state, pet.id, Number(data.u3Play)) : choose(state, guest, action, v.route);
          if (!reply.ok) return draw();
          if (!farm.safeSaveNow()?.ok) {
            undo.forEach(restore => restore());
            return draw({failed: true});
          }
          host.FarmAudio?.play(reply.call || (reply.gained ? 'reward' : 'mail'), {db: -4});
          if (reply.buddy) host.FarmAudio?.play(animals[reply.buddy.type].call, {db: -5, delay: .65});
          world.refresh(state);
          draw(reply);
        }
        if (live() && event.detail === 0) {
          const focus = area.querySelector('button[aria-pressed=true], [data-u3-play]:not(:disabled), [data-u3-home]');
          focus?.focus({preventScroll: true});
        }
      };
      tick();
    }
    draw();
    return true;
  }
})(typeof window !== 'undefined' ? window : globalThis);
