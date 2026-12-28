(function(){
  'use strict';
  const kitchen = window.FieldKitchen;
  const api = () => window.__farm;
  const image = (n, alt = '') => '<img alt="'+alt+'" src="assets/generated/'+n+(window.FARM_VERSION_QUERY||'')+'">';
  const link = (op,text,i='',icon='') => '<button type="button" data-stove="'+op+'" data-idx="'+i+'">'+(icon?image(icon):'')+'<span>'+text+'</span></button>';
  let timer=0;
  function open() {
    const farm = api();
    const s=farm.state();
    window.AdventureAPI.ensure(s,Date.now());
    if (!s.adventure.claimed.c1_first_meal && !s.heirloom?.started) s.flags.r90Breakfast=true;
    const box=window.FarmWorld.contentModal('田邊小灶','<div id="stoveScene"></div>');
    const area=box.querySelector('#stoveScene');
    const close=box.querySelector('.world-modal-close');
    window.FarmAudio?.play('pot_lid');
    let last='',busy=false,served='',message='',dirty=false,page='stove',pressed=null;
    let swipe=null,skipClick=false,receipt=null,sunTip=null;
    const harvestTarget='.r90-touch[data-ripe],[data-stove="harvest"]';
    const plotIndex=node=>Number(node.dataset.plot??node.dataset.idx);
    const names={wheat:'小麥',carrot:'胡蘿蔔',tomato:'番茄',stone:'石材',wood:'木料',compost:'堆肥'};
    const exitPage=()=>{if(page==='basket'){page='stove';last='';message='';draw();return true;}return false};
    area.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      skipClick=false;
      pressed=e.target.closest('button,.r90-touch');
      if(!pressed?.matches(harvestTarget))return;
      swipe={pointer:e.pointerId,first:plotIndex(pressed)};
      trace(e);
    });
    // 光束跟著手指。放手前只有預覽，取消手勢不動庫存。
    function trace(e){
      if(!swipe || e.pointerId!==swipe.pointer)return;
      const field=area.querySelector('.stove-plots');
      if(!field)return;
      const rect=field.getBoundingClientRect();
      const x=Math.max(0,Math.min(rect.width,e.clientX-rect.left));
      field.style.setProperty('--sweep-x',x+'px');
      field.classList.add('pushing');
      for(const tile of field.querySelectorAll('[data-ripe]')){
        const r=tile.getBoundingClientRect(), mid=r.left+r.width/2;
        tile.classList.toggle('sun-passed',plotIndex(tile)===swipe.first||Math.abs(mid-e.clientX)<r.width*.46);
      }
    }
    area.addEventListener('pointermove',trace);
    const clearLight=()=>area.querySelectorAll('.pushing,.sun-passed').forEach(n=>n.classList.remove('pushing','sun-passed'));
    const unlock=e=>{
      if(swipe && e.pointerId!=null && e.pointerId!==swipe.pointer)return;
      const start=swipe;
      if(start)clearLight();
      pressed=swipe=null;
      if(!start||e.type!=='pointerup')return;
      const end=document.elementFromPoint(e.clientX,e.clientY)?.closest(harvestTarget);
      if(end && area.contains(end) && plotIndex(end)===start.first)return;
      // 手指移出田地就取消。忽略觸控裝置在放開後補送回起點的 click。
      skipClick=true;
      if(end && area.contains(end))perform('sweep',start.first,plotIndex(end));
    };
    const orient=()=>{clearLight();pressed=swipe=null;};
    window.addEventListener("resize",orient);
    for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,unlock,true);
    const stop=()=>{window.removeEventListener('resize',orient);clearInterval(timer);observer.disconnect();for(const type of ['pointerup','pointercancel','blur'])window.removeEventListener(type,unlock,true)};
    const observer=new MutationObserver(()=>{if(!box.classList.contains('show') || !area.isConnected)stop()});
    observer.observe(box,{attributes:true,attributeFilter:['class'],childList:true});
    const plotLabel=p=>'第 '+(p.i+1)+' 畦'+(p.sunMs?' · '+p.sec+' 秒':'')+'<br>'+(p.sunMs?(p.sunMs<3000&&p.ratio>.43?'曬了就熟':'早 '+Math.ceil(p.sunMs/1000)+' 秒收'):
      ({plant:'種小麥',water:'澆水',harvest:'收成',wait:p.sec+' 秒'})[p.action]);
    function draw(){
      if(!box.classList.contains('show') || !area.isConnected || s!==farm.state()){stop();return}
      const x=kitchen.status(s,Date.now());
      if(pressed)return;
      if(sunTip!==null && !x.plots.some(p=>p.i===sunTip && p.action==='wait')){
        message='';sunTip=null;
      }
      const y=kitchen.picnic(s);
      const key=[page,y.turn,y.index,y.open,...y.needs.map(n=>n.stock),x.stage,x.wheat,s.coins,x.seeds,x.turn,served,message,dirty,...x.plots.map(p=>[p.i,p.action,p.sec,p.ratio>.43,!!p.sunMs])].join('/');
      if(key===last)return;
      const dock=area.querySelector('.stove-controls');
      // Countdown updates do not detach a pressed or keyboard-focused control.
      const stable=[page,y.turn,y.index,y.open,...y.needs.map(n=>n.stock),x.stage,x.wheat,s.coins,x.seeds,x.turn,served,message,dirty,...x.plots.map(p=>[p.i,p.action,p.ratio>.43,!!p.sunMs])].join('/');
      if(dock && !served && page==='stove' && x.stage==='grow' && stable===area.dataset.frame){
        last=key;
        x.plots.forEach((p,j)=>{
          const span=dock.querySelector(':is([data-stove="wait"],[data-stove="catch"])[data-idx="'+p.i+'"] span');
          if(span)span.innerHTML=plotLabel(p);
          const fill=area.querySelectorAll('.farm-meters i')[j];
          if(fill)fill.style.width=Math.round((p.ratio||0)*100)+'%';
        });
        return;
      }
      area.dataset.frame=stable;
      last=key;
      const active=area.contains(document.activeElement)?document.activeElement.dataset.idx:null;
      const steps=x.stage==='visit'?0:x.stage==='grow'?1:x.stage==='send'?2:x.stage==='cook'?3:4;
      const visitor=kitchen.guests[x.turn%3];
      const deliveredMark='<img src="assets/generated/r93/icons/check.png" alt="已送達" width="14" height="14" style="vertical-align:-2px;image-rendering:pixelated">';
      const album=kitchen.guests.map((g,i)=>'<span class="'+(x.album&(1<<i)?'delivered':'')+'">'+(x.album&(1<<i)?deliveredMark:'')+g.name+'</span>').join('');
      let title='',hint='',buttons='',picture='r49/welcome-px-512.png';
      if(page==='basket'){
        area.dataset.expectedTrip=String(y.index);
        title=y.turn>=3?'下一籃送給誰？':y.trip.name+'　'+(y.index+1)+' / 3';
        picture=y.trip.art;
        const gift=Object.entries(y.trip.reward).map(([id,n])=>names[id]+' ×'+n).join('、');
        hint=y.trip.caption;
        if (y.turn>=3) {
          hint='<div class="r90-guest">'+kitchen.trips.map((q,i)=>{
            const [id,n]=Object.entries(q.reward)[0];
            return '<button type="button" data-stove="choose" data-idx="'+i+'" aria-pressed="'+(i===y.index)+'">'+kitchen.guests[i].name+'<br>'+names[id]+' ×'+n+'</button>';
          }).join('')+'</div>'+hint;
        }
        const supplies=y.needs.map(r=>'<span class="'+(r.stock>=r.count?'ready':'')+'">'+names[r.id]+' '+r.stock+' / '+r.count+'</span>').join('');
        buttons=link('toStove','回小灶')+(y.canPack?link('pack','送餐換'+gift,y.turn,'r89/basket-32.png'):link('back','回田裡'));
        hint+='<div class="basket-list">'+supplies+'</div>';
        if(!y.canPack){
          const missing=y.needs.filter(r=>r.count>r.stock);
          hint+='還差 '+missing.map(r=>names[r.id]+' ×'+(r.count-r.stock)).join('、')+'。';
          if(s.level<y.trip.unlock)hint+='到 '+y.trip.unlock+' 級可種。';
          if(missing.some(r=>r.id==='carrot')&&!s.upgrades.plotCount)hint+='先從「升級」開墾農地，才能種胡蘿蔔。';
        }
      }else if(served){
        title=served;hint=x.album===7?'三位鄰居都來吃過了。帶著魚竿去河邊走走吧。':'下一位是'+visitor.name+'。想繼續烤餅，或帶著魚竿去河邊？';
        picture='r89/table-result-512.webp';
        const label=window.Farm90?.riverLabel(s)||'去河邊';
        if(!s.adventure.claimed.c2_fishing_dock){
          const dock=window.AdventureAPI.projects(s).find(p=>p.id==='fishing_dock');
          const lack=dock.requirements.filter(r=>!r.complete).map(r=>(r.required-r.current)+' 份'+names[r.id]);
          hint=dock.restored?'釣台修好了，去找班伯聊聊吧。':dock.canRestore?'木料和石材都齊了，去河邊幫班伯修釣台吧！':
            '修釣台還差 '+lack.join('、')+'。回農場清樹樁、敲石頭就有了。';
        }
        buttons=link('river',label)+link('again','再做一份')+link('back','回農場');
      }else if(x.stage==='visit'){
        title='葛瑞帶你去田裡'; hint='「我們種兩畦吧。兩份小麥給班伯開市，另外兩份留著烤餅。」';
        picture='r90/homecoming.png';
        buttons=link('visit','好，一起種麥','','r89/sprout-32.png');
      }else if(x.stage==='grow'){
        title='小麥 '+x.wheat+' / '+x.target+' 份';
        const ripe=x.plots.filter(p=>p.action==='harvest').length;
        const sunny=x.plots.some(p=>p.sunMs);
        hint=ripe===2?'兩畦都熟了！橫滑兩畦或下方的收成鈕，一次收好。也能分開點。':
          ripe?'點金黃的麥穗就能收。':x.plots.some(p=>p.action==='water')?'點水壺澆水，麥子會長得更快。':
          sunny?'每畦能曬一次。等太陽出現在麥苗旁再點，最多早 3 秒收成。':
          x.plots.every(p=>p.action==='wait')?'麥穗變金黃就能收了。先回農場逛逛也行。':
          '點空地種小麥。';
        if(x.plots.some(p=>p.action==='plant'))hint+=' 麥種剩 '+x.seeds+' 包，用完每畦 1 金。';
        buttons=x.plots.map(p=>{
          const icon=p.sunMs?'r85/sun-32.png':'r89/'+({plant:'sprout-32',water:'water-32',harvest:'wheat-ripe-48',wait:'wheat-grow-48'})[p.action]+'.png';
          return link(p.sunMs?'catch':p.action,plotLabel(p),p.i,icon);
        }).join('');
        if(x.plots.filter(p=>p.action==='water').length===2)buttons+=link('tend','一起澆水');
        if(!buttons){buttons=link('back','回田裡收成');hint='田裡都種了別的作物，先收一畦再來。'}
      }else if(x.stage==='send'){
        title='班伯的開市小麥'; hint='送出 2 份後，還有 '+(x.wheat-2)+' 份能烤餅。';
        buttons=link('send','交給班伯 · 2 份','','r89/wheat-32.png');
      }else if(x.stage==='cook'){
        title='麥子磨好了';hint='用 2 份小麥烤一張餅。'+visitor.name+'在等你。';
        buttons=link('cook','烤一份麥餅','','r89/basket-32.png');
        const ripe=x.plots.find(p=>p.action==='harvest');
        if(ripe)buttons+=link('harvest','收第 '+(ripe.i+1)+' 畦',ripe.i,'r89/wheat-ripe-48.png');
      }else{
        picture='r89/table-result-512.webp';title=visitor.name+'來吃早飯';hint=visitor.line;
        buttons=link('share','分給'+visitor.name+'<br>換'+visitor.gift,x.turn)+link('eat','自己吃<br>3 分鐘內<br>生長時間少 25%');
      }
      if(!served && page==='stove' && x.stage==='grow'){
        picture='r88/garden-384.webp';
      }
      const label=page==='basket'?'已送 '+y.turn+' 籃':served?'開飯了':steps?'第 '+steps+' / 4 步':'兩畦田，一張餅';
      const ribbons=page==='basket'?kitchen.trips.map((trip,i)=>'<span class="'+(i<=y.index?'delivered':'')+'">'+(i<y.index?deliveredMark:'')+trip.name+'</span>').join(''):album;
      const nav=y.open&&page==='stove'?'<div class="basket-open">'+link('basket','野餐籃 · '+y.trip.name+(y.canPack?'　可送出':'　›'),'','r89/basket-32.png')+'</div>':'';
      const fieldArt=!served&&page==='stove'&&x.stage==='grow'?'<div class="stove-plots" aria-hidden="true">'+x.plots.map(p=>{
        const soil='r88/soil-'+(p.action==='wait'?'wet':p.action==='harvest'?'moist':'dry')+'-64.png';
        const crop=p.action==='plant'?'':p.action==='harvest'?'ripe':p.action==='wait'&&p.ratio>.43?'grow':'sprout';
        const sun=p.sunMs && p.ratio>.43?image('r85/sun-32.png'):'';
        return '<div class="r90-touch" data-plot="'+p.i+'"'+(p.action==='harvest'?' data-ripe':'')+'>'+image(soil)+(crop?image('r89/wheat-'+crop+'-48.png'):'')+sun+'</div>';
      }).join('')+'</div>':'';
      const meters=!served && page==='stove' && x.stage==='grow'?'<div class="farm-meters">'+x.plots.map(p=>'<span><i style="width:'+Math.min(100,Math.max(0,Math.round((p.ratio||0)*100)))+'%"></i></span>').join('')+'</div>':'';
      const gain=receipt&&Date.now()<receipt.until?'<strong class="stove-haul" aria-hidden="true">'+image('r89/wheat-32.png')+receipt.text+'</strong>':'';
      area.innerHTML='<div class="stove-art">'+image(picture)+fieldArt+'<span>'+label+'</span>'+gain+'</div>'+
        '<div class="stove-right"><div class="stove-book">'+ribbons+'</div><h3>'+title+'</h3><div class="stove-hint">'+hint+'</div>'+meters+'<div class="stove-controls">'+buttons+'</div>'+nav+
        '<div class="stove-info" role="status">'+(dirty?'暫時無法存檔，請先別關掉遊戲。':message||(page==='basket'?'送出會使用上面列出的食材。':'從「生活」點「田邊小灶」，隨時都能回來。'))+'</div></div>';
      area.querySelectorAll('[data-stove=wait]').forEach(b=>{b.disabled=true;});
      if(active!==null)area.querySelector('[data-idx="'+active+'"]:not(:disabled)')?.focus({preventScroll:true});
    }
    area.addEventListener('click',e=>{
      if(skipClick&&e.detail){skipClick=false;return;}
      const plot=e.target.closest('[data-plot].r90-touch');
      const target=plot ? area.querySelector('.stove-controls [data-idx="'+plot.dataset.plot+'"]') : e.target.closest('button[data-stove]');
      if(!target||!area.contains(target)||target.disabled||busy||farm.state()!==s)return;
      const op=target.dataset.stove;
      if(op==='back'){close.click();return}
      if(op==='choose'){
        if(kitchen.choose(s,kitchen.picnic(s).turn,Number(target.dataset.idx))) {
          dirty=!farm.safeSaveNow()?.ok;message='';draw();
        }
        return;
      }
      if(op==='river'){close.click();window.Farm90.river(s);return}
      if(op==='basket'){page='basket';message='';draw();return}
      if(op==='toStove'){exitPage();return}
      if(op==='again'){served='';message='';draw();return}
      perform(op,Number(target.dataset.idx));
    });
    function perform(op,index,end){
      if(busy||farm.state()!==s||!area.isConnected||!box.classList.contains('show'))return;
      busy=true;
      try{
        const now=Date.now();
        const result=op==='pack'?kitchen.pack(s,index,Number(area.dataset.expectedTrip)):
          op==='sweep'?kitchen.sweep(s,now,index,end):
          op==='tend'?kitchen.tend(s,now):kitchen.action(s,op,now,index);
        if(result.ok){
          if((op==='harvest'||op==='sweep')&&result.added){
            const prior=receipt && now<receipt.until ? receipt : null;
            const count=(prior?.count||0)+(result.count||1),added=(prior?.added||0)+result.added;
            receipt={until:now+1200,count,added,text:(count>1?'連收 '+count+' 畦 · ':'')+'小麥 +'+added};
            window.FarmAudio?.play('harvest',{count:result.count||1});
          }else{
            receipt=null;
            const sound={plant:'plant',water:'water',tend:'water',catch:'sun_catch',send:'order',cook:'sizzle',share:'dish',eat:'dish',pack:'order'}[op];
            if(sound)window.FarmAudio?.play(sound);
            if(op==='cook')window.FarmAudio?.play('meal_done',{delay:.6});
          }
          if(op==='visit') s.flags.r90Breakfast=true;
          if(op==='share'||op==='eat'){delete s.flags.r90Breakfast;s.flags.r90River=true;}
          if(op==='share'||op==='eat')served=op==='share'?'多擺了一張椅子':'麥餅還熱著';
          if(op==='pack')served='';
          dirty=!farm.safeSaveNow()?.ok;
          farm.refresh();
          window.FarmWorld.renderObjective(s);
        }
        sunTip=op==='catch'&&result.ok?index:null;
        message=op==='visit'&&result.ok?'兩畦各種一次，就夠開市和烤餅了。':op==='cook'&&result.ok?'麥餅烤好了，這份要給誰？':result.message||'這次沒有變動。';
        draw();
      }finally{busy=false}
    }
    clearInterval(timer);draw();timer=setInterval(draw,450);
  }
  window.FieldKitchen.open=open;
  document.addEventListener('DOMContentLoaded',()=>{
    const title=document.querySelector('.wrap > header .title');
    if(!title)return;
    const launch=document.createElement('button');launch.id='stoveLaunch';launch.type='button';launch.title='田邊小灶';
    launch.innerHTML='田邊小灶　›';
    title.querySelector('small')?.replaceWith(launch);
    function hint(){
      const farm=api(),s=farm?.state();
      if(!s?.adventure?.r58?.r59 || document.hidden)return;
      const x=kitchen.status(s,Date.now()), basket=kitchen.picnic(s);
      const n=x.plots.filter(p=>p.action==='harvest').length;
      const water=x.plots.filter(p=>p.action==='water').length;
      const task=basket.canPack?'送野餐籃':x.stage==='grow'?(n?'收成 '+n+' 畦':water?'澆水 '+water+' 畦':'田邊小灶'):
        ({visit:'田邊小灶',send:'交小麥',cook:'烤麥餅',serve:'送早餐'})[x.stage];
      const title=task+'　›';
      if(launch.textContent!==title){launch.textContent=title;launch.setAttribute('aria-label','田邊小灶，'+task);}

      launch.classList.toggle('ready',task!=='田邊小灶');
    }
    let ticker;
    function resume(){clearInterval(ticker);hint();ticker=setInterval(hint,1800)}
    addEventListener('pagehide',()=>clearInterval(ticker));
    addEventListener('pageshow',resume);
    resume();
    launch.onclick=()=>{if(!document.querySelector('.modal.show,dialog[open]') && api()){ window.Farm90.startMeal(api().state()); }};
  });
})();
