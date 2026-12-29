/* Sunrise on the river. UI coordination only; game actions own the inventory. */
(function (host) {
  'use strict';
  const doc=host.document;
  if (!doc) return;
  const el=id=>doc.getElementById(id);
  const f=()=>host.__farm;
  const kitchen=()=>host.FieldKitchen;
  const overlay=()=>doc.querySelector('dialog[open],#farmRewards90[open]');
  const labels={visit:'和葛瑞一起種麥',send:'交給班伯 2 份小麥',cook:'用 2 份小麥烤餅',serve:'麥餅好了，趁熱分享'};
  const art=(name)=>'assets/generated/'+name+(host.FARM_VERSION_QUERY||'');
  let waiting=false;
  // A receipt is visible only for the just-completed handoff, never on reload.
  const delivered = new WeakSet();
  function button(text,cls,cb){
    const b=doc.createElement('button');
    b.type='button'; b.className=cls; b.textContent=text; b.onclick=cb; return b;
  }
  // 確認動作只由明確按下主按鈕觸發。返回、取消、離開都保留現況。
  function askPlayer(message, action) {
    if (el('farmAsk')) return Promise.resolve(false);
    return new Promise(resolve => {
      const box = doc.createElement('dialog');
      box.id = 'farmAsk';
      box.setAttribute('aria-labelledby','askText');
      const copy = doc.createElement('p');
      copy.id = 'askText';
      copy.textContent = message;
      const cancel = button('先不要','r90-soft',()=>box.close('cancel'));
      cancel.autofocus = true;
      box.append(copy,cancel,button(action,'r90-solid',()=>box.close('accept')));
      box.onclose = () => { box.remove(); resolve(box.returnValue === 'accept'); };
      doc.body.append(box);
      box.showModal();
    });
  }
  const canEdit = e => e.target.closest?.('input,textarea,[contenteditable="true"]');
  for (const event of ['contextmenu','dragstart','selectstart','gesturestart']) {
    doc.addEventListener(event, e => {
      if (event === 'gesturestart' || !canEdit(e)) e.preventDefault();
    }, {capture:true, passive:false});
  }
  doc.addEventListener('touchmove', e => {
    if (e.touches.length > 1) e.preventDefault();
  }, {passive:false});
  function recovery(){
    el('startupLoading')?.remove();
    doc.body.classList.remove('r68-loading');
    const alert=doc.createElement('dialog');
    alert.id='r90Recovery';
    /* 三種情形：剛匯入的打不開、開場中途當掉、進度讀不出來。每一種都要有路可以回去玩。 */
    const imported=!!host.importPending?.(),crashed=host.saveProblem?.()==='crashed';
    const [title,text,back,ask]=imported?['匯入的農場打不開','你原本的農場還在這台裝置裡，按一下就能回去接著玩。','回到原本的農場','要回到匯入前的農場嗎？剛匯入的那一份會另外留著。']
      :[crashed?'農場這次沒打開':'先保留你的農場',crashed?'進度還留著，沒有被改掉。先重新打開看看，還是不行就還原上一次的備份。':'這次沒能讀取進度，沒有寫入新檔。請先確認裝置還有空間，或更新遊戲後重試。','還原上一次的備份','保留目前的原檔，改用上次可讀取的備份？'];
    alert.innerHTML='<h1>'+title+'</h1><p>'+text+'</p><p role="status"></p>';
    const restore=button(back,imported?'r90-solid':'r90-soft',async()=>{
      if (!await askPlayer(ask,back)) return;
      if(host.recoverLocal90())location.reload();
      else alert.querySelector('[role=status]').textContent='找不到能使用的備份。請保留這個 App 與原始資料。';
    }),reload=button('重新讀取',imported?'r90-soft':'r90-solid',()=>location.reload());
    alert.append(...(imported?[restore,reload]:[reload,restore]),button('複製原始存檔','r90-soft',async()=>{
      try {
        const raw=localStorage.getItem(host.GAME.saveKey);
        if(!raw)throw Error();
        const status=alert.querySelector('[role=status]');
        try {
          await host.navigator.clipboard.writeText(raw);
          status.textContent='原始存檔已複製，請貼到自己的備忘錄裡。';
        } catch {
          const copy=alert.querySelector('textarea') || doc.createElement('textarea');
          copy.readOnly=true; copy.value=raw;
          copy.setAttribute('aria-label','原始存檔');
          alert.append(copy); copy.focus(); copy.select();
          status.textContent='請按住下方的文字，複製原始存檔。';
        }
      }catch{alert.querySelector('[role=status]').textContent='目前無法讀取儲存空間。'}
    }));
    doc.body.append(alert);alert.addEventListener('cancel',ev=>ev.preventDefault());alert.showModal();
  }
  function riverLabel(s){
    if (s.adventure.claimed.c2_fishing_dock) return '繼續主線';
    return s.adventure.projects?.fishing_dock?.restored ? '找班伯回報' : '和班伯修釣台';
  }
  function river(s) {
    if (!s || s!==f()?.state()) return;
    if (!s.adventure.claimed.c2_fishing_dock && !s.adventure.projects?.fishing_dock?.restored) {
      host.FarmWorld.visitSite('fishing_dock');
    } else host.FarmWorld.resumeRiver();
  }
  function task(s){
    if (!s?.flags?.r90Breakfast || !s.adventure?.claimed || s.adventure.claimed.c1_first_meal) return null;
    const x=kitchen().status(s,Date.now());
    const p=x.plots, n=p.filter(t=>t.action==='harvest').length, missing=Math.max(0,x.target-x.wheat);
    let label=labels[x.stage];
    if (!label) {
      if(!p.length) label='先空出一畦田';
      else if(n)label='收成小麥';
      else if(p.some(t=>t.action==='water'))label='替小麥澆水';
      else if(p.some(t=>t.action==='plant'))label='種下小麥';
      else label='等麥穗變金黃';
    }
    const detail=x.stage==='grow' ? (missing?'還差 '+missing+' 份小麥':'等田裡的小麥成熟') :
        x.stage==='visit'?'第一餐':x.stage==='serve'?'端上桌':x.wheat+' 份小麥';
    return {label,detail,caption:label+' · '+detail};
  }
  function startMeal(s) {
    delivered.delete(s);
    s.flags.r90Breakfast=true;
    doc.querySelector('.side-pane.sel .world-close')?.click();
    host.FarmWorld.renderObjective(s);
    f().safeSaveNow();
    kitchen().open();
  }
  function go(s){
    if (!task(s))return false;
    startMeal(s);return true;
  }
  function objective(s,box){
    if (delivered.has(s) && s.heirloom?.delivered && !s.flags.r90Breakfast) {
      if (box.dataset.r90Task === 'basket-delivered') return true;
      box.dataset.r90Task='basket-delivered';
      box.dataset.quest='first_sun_basket_delivered';
      box.dataset.targetId='';
      box.classList.add('r90-quest');
      const note=doc.createElement('div');
      const title=doc.createElement('strong'); title.textContent='陽光餐籃 3/3';
      const detail=doc.createElement('small'); detail.textContent='葛瑞收到餐籃了';
      note.append(title,detail);
      const next=button('繼續主線','r90-solid',()=>{
        delivered.delete(s);
        host.FarmWorld.renderObjective(s);
      });
      box.replaceChildren(note,next);
      box.hidden=false;
      return true;
    }
    delivered.delete(s);
    const current=task(s);
    const journalTarget=doc.querySelector('.r90-journal [data-resume-meal]');
    if(journalTarget) {
      journalTarget.hidden=!!s.adventure?.claimed?.c1_first_meal;
      const line=current?.caption||'回田邊做早餐';
      if (journalTarget.textContent!==line) journalTarget.textContent=line;
    }
    if (!current) {
      if(box?.dataset?.r90Task) {delete box.dataset.r90Task;box.classList.remove('r90-quest');box.replaceChildren();}
      return false;
    }
    if(box.dataset.r90Task===current.caption && box.querySelector('[data-r90-next]'))return true;
    box.dataset.r90Task=current.caption;
    box.dataset.quest='r90_breakfast';
    box.dataset.targetId='';
    box.classList.add('r90-quest');
    const text=doc.createElement('div');
    const title=doc.createElement('strong');title.textContent=current.label;
    const detail=doc.createElement('small');detail.textContent=current.detail;
    text.append(title,detail);
    const next=button('去小灶','r90-solid',()=>startMeal(s));
    next.dataset.r90Next='';next.setAttribute('aria-label','去小灶，'+current.label);
    const free=button('先逛逛','r90-soft',()=>{
      s.flags.r90Breakfast=false;
      host.FarmWorld.renderObjective(s);f().safeSaveNow();
    });
    box.replaceChildren(text,next,free);box.hidden=false;
    return true;
  }
  function journal(s,block){
    const nav=doc.createElement('div');nav.className='r90-journal';
    const pending=host.FarmRewards90?.hasVisit(s);
    if(!s.adventure.claimed.c1_first_meal) {
      const back=button(task(s)?.caption||'回田邊做早餐','r90-solid',()=>startMeal(s));
      back.dataset.resumeMeal='';nav.append(back);
    }
    if(pending)nav.append(button('晨光鎮回訪','r90-soft',()=>host.FarmRewards90.openVisit()));
    if(nav.childElementCount)block.append(nav);
  }
  // 共用的農場選單。
  function installTools(){
    const shell=el('farmMenu');if (!shell||el('r90Paths'))return;
    const grid=doc.createElement('div');grid.id='r90Paths';
    const choices=[
      ['weather','四季曆','r89/sprout-32.png',()=>host.FarmYear.open()],
      ['animals','陪動物','r85/bow-32.png',()=>host.FarmVisits.open('animals')],
      ['river','河邊釣魚','r89/creel-2.png',()=>host.FarmSkillsU3.openFishing(f().state())],
      ['cook','灶邊料理','r89/basket-32.png',()=>host.FarmSkillsU3.openKitchen()],
      ['sunpath','陽光餐籃','r85/sun-32.png',()=>{
        const s=f().state();
        host.FarmHeirloom.start(s);
        s.flags.r90Breakfast=false;
        f().safeSaveNow();
        f().refresh();
        f().toast('在陽光下收小麥，留兩份給葛瑞。','sprout');
      }],
      ['collection','外觀館','r89/hat-32.png',()=>host.FarmRewards90.openShop()],
      ['collection-book','收藏','r89/miri-0.png',()=>host.FarmRewards90.openCollection()],
      ['decor','布置','r88/flowers-64.png',()=>host.FarmDecor90.open()],
      ['bonus','農務獎勵','r89/wheat-32.png',()=>host.FarmRewards90.open()],
      ['backup','農場備份','r89/note-32.png',()=>{
        if(host.FARM_CLOUD90_ENDPOINT && host.FarmCloud90)return host.FarmCloud90.open();
        el('settingsBtn').click();
        const section=doc.querySelector('#settingsModal .settings-save');
        if(section){
          section.open=true;
          host.requestAnimationFrame(()=>section.scrollIntoView({block:'nearest'}));
        }
      }],
      ['meal','田邊小灶','r89/basket-32.png',()=>startMeal(f().state())],
      ['visit','晨光鎮回訪','r89/sprout-32.png',()=>host.FarmRewards90.openVisit()]
    ];
    for(const [id,label,src,click] of choices){
      const b=button(label,'r90-tool',()=>{ if (!overlay())click(); });
      b.dataset.r90=id;
      const icon=new Image();icon.alt='';icon.width=28;icon.height=28;icon.src=art(src);b.prepend(icon);grid.append(b);
    }
    shell.prepend(grid);
    const tabs=doc.createElement('div');
    tabs.id='lifeTabs';
    const groups={town:'生活',yard:'庭院',tools:'管理'};
    function select(group){
      shell.dataset.life=group;
      tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lifeTab===group)));
      for(const b of grid.querySelectorAll('[data-r90]')){
        const id=b.dataset.r90;
        const place=['collection','collection-book','decor'].includes(id)?'yard':['bonus','backup'].includes(id)?'tools':'town';
        b.hidden=place!==group || (id==='visit'&&!host.FarmRewards90?.hasVisit(f().state())) ||
          (id==='sunpath'&&!!f().state().heirloom?.delivered);
      }
      shell.scrollTop=0;
    }
    for(const [group,label] of Object.entries(groups)){
      const b=button(label,'r90-soft',()=>select(group));
      b.dataset.lifeTab=group;tabs.append(b);
    }
    const visit=button('今天誰來了？','r90-soft',()=>host.FarmVisits.open());
    visit.id='lifeVisit';
    shell.prepend(tabs,visit);
    doc.getElementById('mapFitToggle').addEventListener('click',()=>{shell.hidden=true;el('farmMore').setAttribute('aria-expanded','false')});
    const sync=()=>{
      const s=f().state();
      visit.textContent=host.FarmVisits?.hint(s)||'今天誰來了？';
      select('town');
      if(!shell.hidden)shell.scrollTop=0;
    };
    sync();
    new MutationObserver(sync).observe(shell,{attributes:true,attributeFilter:['hidden']});
    const logo=doc.querySelector('header .farm-logo');
    if(logo){
      logo.tabIndex=0;logo.setAttribute('role','button');logo.setAttribute('aria-label','農場選單、布置與外觀館');
      logo.onclick=()=>el('farmMore').click();
      logo.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();logo.click();}};
    }
  }
  function resumeFestival(){
    const s=f()?.state();
    if(!s?.flags?.r90FestivalPending || doc.hidden || overlay() || doc.querySelector('.modal.show'))return;
    const festival=s.adventure.r61.festival;
    if (!festival.endsAt){festival.startsAt=Date.now();festival.nextAt=0;}
    delete s.flags.r90FestivalPending;
    f().safeSaveNow();
  }
  // Android 返回鍵：先收最上面那一層視窗。沒有東西可收才傳回 false，讓系統把遊戲收到背景。
  function back(){
    if(el('farmAsk')?.open){ el('farmAsk').close('cancel');return true; }
    if(el('r90Recovery')?.open)return false;
    const seen=n=>!!n&&n.getClientRects().length>0&&host.getComputedStyle(n).visibility!=='hidden';
    const inner=el('paws-market-dialog')?.shadowRoot;
    const native=[...(inner?.querySelectorAll('dialog[open]')||[]),...doc.querySelectorAll('dialog[open]')];
    const top=native.find(d=>d.id==='sheet')||native.at(-1);
    if(top){
      const ask=new Event('cancel',{cancelable:true});
      if(top.dispatchEvent(ask)&&top.open)top.close();
      return true;
    }
    const closers='[data-r76b-close],.r72b-close,.r80a-facility-close,.world-modal-close,.world-close,.build-close,.settings-close,[aria-label^="關閉"],[aria-label^="離開"],[data-ui-dismiss]';
    const open='[role=dialog]:not(.modal),.modal.show,.side-panel.world-panel-open,#farmMenu:not([hidden]),#buildWheel:not([hidden])';
    const layers=[...doc.querySelectorAll(open)].filter(seen);
    const layer=layers.at(-1);
    if(!layer)return false;
    (layer.contains(doc.activeElement)?doc.activeElement:layer).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    if(!layer.isConnected||!layer.matches(open)||!seen(layer))return true;
    const close=[...layer.querySelectorAll(closers)].find(n=>seen(n)&&!n.disabled);
    close?.click();
    return !!close;
  }
  function init(s){
    const mark=()=>{
      const w=host.innerWidth,h=host.innerHeight;
      doc.documentElement.dataset.farmView=w>=720&&h>=600?'tablet':w>h?'landscape':'portrait';
    };
    mark();host.addEventListener('resize',mark);
    doc.addEventListener('visibilitychange',resumeFestival);
    host.addEventListener('farm-rewards90-dismiss',()=>{waiting=false;resumeFestival()});
    // 畫面畫出來才計時。只擋換頁後同位置落到另一顆按鈕的第二下。
    let lastTouch=null;
    doc.addEventListener('click',e=>{
      if(!e.isTrusted || !e.detail)return;
      const target=e.target.closest?.('button,summary,a,[role=button],[data-tile-id],.r90-touch');
      if(!target)return;
      const prev=lastTouch;
      const reel=target.closest('#farmSkill[data-phase="reel"]');
      const reeling=reel && reel===prev?.reel && ['fast','slow','give'].includes(target.dataset.skill)
        && target.dataset.skill===prev.node.dataset.skill;
      if(prev && !reeling && prev.node!==target && Math.hypot(e.clientX-prev.x,e.clientY-prev.y)<24 &&
          (!prev.painted || performance.now()-prev.painted<550)){
        e.stopImmediatePropagation();e.preventDefault();return;
      }
      const touch=lastTouch={node:target,reel,x:e.clientX,y:e.clientY,painted:0};
      requestAnimationFrame(()=>requestAnimationFrame(()=>{touch.painted=performance.now()}));
    },true);
    // A change of orientation cancels a press but never settles a new action.
    let pressed=null,rotated=false;
    doc.addEventListener('pointerdown',e=>{pressed=e.target.closest?.('button,[data-tile-id]');rotated=false},true);
    host.addEventListener('resize',()=>{if(pressed)rotated=true});
    doc.addEventListener('click',e=>{
      if(rotated&&e.detail>0){e.stopImmediatePropagation();e.preventDefault()}
      pressed=null;rotated=false;
    },true);
    doc.addEventListener('keydown',()=>{pressed=null;rotated=false},true);
    requestAnimationFrame(()=>{installTools();resumeFestival();});
    host.setInterval(()=>{if(f()?.state()?.flags?.r90FestivalPending)resumeFestival()},750);
  }
  host.Farm90={askPlayer,init,back,task,go,river,riverLabel,journal,objective,startMeal,recovery,
    basketDelivered:s=>delivered.add(s),
    busy:()=>!!overlay()||waiting,
    deferClaim:()=>{waiting=true;queueMicrotask(()=>{if(!overlay())waiting=false})}};
})(window);
