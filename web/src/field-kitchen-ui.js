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
    let last='',busy=false,served='',message='',dirty=false,page='stove',pressed=null;
    const names={wheat:'小麥',carrot:'胡蘿蔔',tomato:'番茄',stone:'石材',wood:'木料',compost:'堆肥'};
    const exitPage=()=>{if(page==='basket'){page='stove';last='';message='';draw();return true;}return false};
    area.addEventListener('pointerdown',e=>{pressed=e.target.closest('button');});
    const unlock=()=>{pressed=null};
    const orient=()=>{pressed=null;};
    window.addEventListener("resize",orient);
    for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,unlock,true);
    const stop=()=>{window.removeEventListener('resize',orient);clearInterval(timer);observer.disconnect();for(const type of ['pointerup','pointercancel','blur'])window.removeEventListener(type,unlock,true)};
    const observer=new MutationObserver(()=>{if(!box.classList.contains('show') || !area.isConnected)stop()});
    observer.observe(box,{attributes:true,attributeFilter:['class'],childList:true});
    function draw(){
      if(!box.classList.contains('show') || !area.isConnected || s!==farm.state()){stop();return}
      const x=kitchen.status(s,Date.now());
      if(pressed)return;
      const y=kitchen.picnic(s);
      const key=[page,y.turn,y.index,y.open,...y.needs.map(n=>n.stock),x.stage,x.wheat,s.coins,x.seeds,x.turn,served,message,dirty,...x.plots.map(p=>[p.i,p.action,p.sec])].join('/');
      if(key===last)return;
      const dock=area.querySelector('.stove-controls');
      // Countdown updates do not detach a pressed or keyboard-focused control.
      const stable=[page,y.turn,y.index,y.open,...y.needs.map(n=>n.stock),x.stage,x.wheat,s.coins,x.seeds,x.turn,served,message,dirty,...x.plots.map(p=>[p.i,p.action,p.ratio>.43])].join('/');
      if(dock && !served && page==='stove' && x.stage==='grow' && stable===area.dataset.frame){
        last=key;
        x.plots.forEach((p,j)=>{
          const span=dock.querySelector('[data-stove="wait"][data-idx="'+p.i+'"] span');
          if(span)span.innerHTML='第 '+(p.i+1)+' 畦<br>'+p.sec+' 秒';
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
      const album=kitchen.guests.map((g,i)=>'<span class="'+(x.album&(1<<i)?'delivered':'')+'">'+(x.album&(1<<i)?'✓ ':'')+g.name+'</span>').join('');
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
        if(!y.canPack)hint+='還差 '+y.needs.filter(r=>r.count>r.stock).map(r=>names[r.id]+' ×'+(r.count-r.stock)).join('、')+'。'+(y.trip.unlock>1?'到 '+y.trip.unlock+' 級可種。':'');
      }else if(served){
        title=served;hint=x.album===7?'三位鄰居都來吃過了。帶著魚竿去河邊走走吧。':'下一位是'+visitor.name+'。想繼續烤餅，或帶著魚竿去河邊？';
        picture='r89/table-result-512.webp';
        const label=window.Farm90?.riverLabel(s)||'去河邊';
        if(!s.adventure.claimed.c2_fishing_dock)hint=s.adventure.projects?.fishing_dock?.restored?'釣台修好了，去找班伯聊聊吧。':'班伯把工具搬到河邊了。帶 4 份木料、2 份石材，就能一起把釣台修好。';
        buttons=link('river',label)+link('again','再做一份')+link('back','回農場');
      }else if(x.stage==='visit'){
        title='葛瑞帶你去田裡'; hint='「我們種兩畦吧。兩份小麥給班伯開市，另外兩份留著烤餅。」';
        picture='r90/homecoming.png';
        buttons=link('visit','好，一起種麥','','r89/sprout-32.png');
      }else if(x.stage==='grow'){
        title='小麥 '+x.wheat+' / '+x.target+' 份';
        hint=(x.seeds?'麥種還有 '+x.seeds+' 包，用完後每畦 1 金。':'每畦 1 金。')+' 手上 '+s.coins+' 金。';
        buttons=x.plots.map(p=>{
          const icon={plant:'sprout-32',water:'water-32',harvest:'wheat-ripe-48',wait:'wheat-grow-48'}[p.action];
          const action={plant:'種小麥',water:'澆水',harvest:'收成',wait:p.sec+' 秒'}[p.action];
          return link(p.action,'第 '+(p.i+1)+' 畦<br>'+action,p.i,'r89/'+icon+'.png');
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
        buttons=link('share','分給'+visitor.name+'<br>換'+visitor.gift,x.turn)+link('eat','自己吃<br>3 分鐘快長 25%');
      }
      if(!served && page==='stove' && x.stage==='grow'){
        picture='r88/garden-384.webp';
      }
      const label=page==='basket'?'已送 '+y.turn+' 籃':served?'開飯了':steps?'第 '+steps+' / 4 步':'兩畦田，一張餅';
      const ribbons=page==='basket'?kitchen.trips.map((trip,i)=>'<span class="'+(i<=y.index?'delivered':'')+'">'+(i<y.index?'✓ ':'')+trip.name+'</span>').join(''):album;
      const nav=y.open&&page==='stove'?'<div class="basket-open">'+link('basket','野餐籃 · '+y.trip.name+(y.canPack?'　可送出':'　›'),'','r89/basket-32.png')+'</div>':'';
      const fieldArt=!served&&page==='stove'&&x.stage==='grow'?'<div class="stove-plots" aria-hidden="true">'+x.plots.map(p=>{
        const soil='r88/soil-'+(p.action==='wait'?'wet':p.action==='harvest'?'moist':'dry')+'-64.png';
        const crop=p.action==='plant'?'':p.action==='harvest'?'ripe':p.action==='wait'&&p.ratio>.43?'grow':'sprout';
        return '<div class="r90-touch" data-plot="'+p.i+'">'+image(soil)+(crop?image('r89/wheat-'+crop+'-48.png'):'')+'</div>';
      }).join('')+'</div>':'';
      const meters=!served && page==='stove' && x.stage==='grow'?'<div class="farm-meters">'+x.plots.map(p=>'<span><i style="width:'+Math.min(100,Math.max(0,Math.round((p.ratio||0)*100)))+'%"></i></span>').join('')+'</div>':'';
      area.innerHTML='<div class="stove-art">'+image(picture)+fieldArt+'<span>'+label+'</span></div>'+
        '<div class="stove-right"><div class="stove-book">'+ribbons+'</div><h3>'+title+'</h3><div class="stove-hint">'+hint+'</div>'+meters+'<div class="stove-controls">'+buttons+'</div>'+nav+
        '<div class="stove-info" role="status">'+(dirty?'暫時無法存檔，請先別關掉遊戲。':message||(page==='basket'?'送出會使用上面列出的食材。':'點左上角的田邊小灶，隨時能回來。'))+'</div></div>';
      area.querySelectorAll('[data-stove=wait]').forEach(b=>{b.disabled=true;});
      if(active!==null)area.querySelector('[data-idx="'+active+'"]:not(:disabled)')?.focus({preventScroll:true});
    }
    area.addEventListener('click',e=>{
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
      busy=true;
      try{
        const result=op==='pack'?kitchen.pack(s,Number(target.dataset.idx),Number(area.dataset.expectedTrip)):
          op==='tend'?kitchen.tend(s,Date.now()):kitchen.action(s,op,Date.now(),Number(target.dataset.idx));
        if(result.ok){
          if(op==='visit') s.flags.r90Breakfast=true;
          if(op==='share'||op==='eat'){delete s.flags.r90Breakfast;s.flags.r90River=true;}
          if(op==='share'||op==='eat')served=op==='share'?'多擺了一張椅子':'麥餅還熱著';
          if(op==='pack')served='';
          dirty=!farm.safeSaveNow()?.ok;
          farm.refresh();
          window.FarmWorld.renderObjective(s);
        }
        message=op==='visit'&&result.ok?'先選兩塊田，澆過水就能提早收成。':op==='cook'&&result.ok?'麥餅烤好了，這份要給誰？':result.message||'這次沒有變動。';
        draw();
      }finally{busy=false}
    });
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
