/* 四季曆：作物、天氣和季節領獎沿用農場模擬器，預覽月份不會改變時鐘。 */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const G=node?require('./game.js'):root.Game;
  const C=node?require('./config.js'):root;
  const seasons=['春','夏','秋','冬'];
  const weatherJobs={
    clear:['採種日','班伯想把這批麥種留到明年。趁天氣好，先放在哪裡？','攤開來曬乾','趁濕裝進瓶子',0,'麥種乾了才好收，班伯留了一袋堆肥給你。','種子還有水氣，封起來會發黴。'],
    sunny:['菜苗怕熱','正午的日頭太烈，蘿拉的菜苗都垂下來了。','把苗挪到石板上','在上方搭遮蔭棚',1,'日頭偏西，菜苗全挺起來了。','石板曬得燙手，小苗可受不了。'],
    rain:['接雨水','葛瑞搬來兩個水桶。屋簷剛開始滴水，怎麼接才乾淨？','等第一陣雨沖掉灰塵','先把最初的水存起來',0,'雨聲敲著桶底，這些水夠澆整座花園了。','先看看水裡的落葉和灰塵。'],
    windy:['風裡選穀','圖圖想讓風幫忙挑出空殼。','把整筐麥穗蓋緊','站在上風處慢慢倒',1,'空殼順著風飛走，沉甸甸的麥粒落回筐裡。','蓋住了，風就吹不到穀子。'],
    fog:['霧裡找路','霧把田埂藏起來了。圖圖要去送早飯，怎麼走？','沿著熟悉的圍籬走','抄近路穿過水溝',0,'遠遠傳來班伯的招呼聲。餅還熱著呢。','霧裡看不清水溝有多深。'],
    snow:['替菜床蓋被','今晚還會下雪。蘿拉把一捆稻草擱在菜床旁。','把根挖出來透氣','在根旁鋪一層稻草',1,'稻草下的土還是鬆的，等融雪就能冒新芽。','裸露的根最怕凍。'],
    storm:['風雨前收攤','屋外雷聲愈來愈近，市集要先做哪件事？','進屋等雷雨過去','留在空地撐傘',0,'大家擠在灶邊，分完了最後一盤烤餅。','先到屋裡躲雨，等雷雨過去再出門。']
  };
  function snapshot(s,t){
    const season=G.currentSeason(s,t),weather=G.currentWeather(s,t), cycle=G.seasonCycleId(s,t);
    const job=weatherJobs[weather],stamp=season+':'+weather;
    return {season,weather,cycle,job,stamp,seen:!!s.seasonPostcards?.[stamp],event:G.seasonEventStatus(s,t)};
  }
  function choose(s,before,choice,t){
    const x=snapshot(s,t);
    if(x.stamp!==before.stamp||x.cycle!==before.cycle)return {message:'天氣或季節變了，看看現在能幫什麼忙。'};
    if(x.seen)return {message:'這張風景已經收進四季曆了。'};
    if(choice!==x.job[4])return {message:x.job[6]};
    if(!s.seasonPostcards || typeof s.seasonPostcards!=='object'||Array.isArray(s.seasonPostcards))s.seasonPostcards={};
    s.seasonPostcards[x.stamp]=true;
    G.grantMaterials(s,{compost:1});
    return {ok:true,message:x.job[5]+' 堆肥 +1'};
  }
  function photo(season){
    return '<i class="valley-print" role="img" aria-label="'+season+'日農舍" style="--view:'+([.45,33.5,66.5,99.55][seasons.indexOf(season)])+'%"></i>';
  }
  if(node){module.exports={snapshot,choose};return;}
  const names=id=>C.CROPS[id]?.name||'農產';
  const amounts=items=>Object.entries(items||{}).map(([id,n])=>names(id)+' '+n+' 份').join('、');
  function open(){
    const farm=root.__farm,s=farm.state();
    const box=root.FarmWorld.contentModal('四季曆','<section id="yearBook"></section>'),book=box.querySelector('#yearBook');
    let view=G.currentSeason(s,Date.now()),message='',confirm=false;
    function paint(){
      if(!book.isConnected||farm.state()!==s)return;
      const t=Date.now(),x=snapshot(s,t), live=x.season===view, w=C.WEATHER[x.weather];
      const ev=Object.values(C.SEASON_EVENTS).find(e=>e.season===view);
      const crops=Object.values(C.CROPS).filter(c=>c.season===view);
      const stat=x.event, ready=live&&stat.canClaim, price=amounts(stat.consumes);
      const weatherText='生長時間 '+Math.round(w.growthMul*100)+'% · 直售價 '+Math.round(w.sellMul*100)+'%';
      const left=Math.max(1,Math.ceil((s.season.untilMs-t)/60000));
      let guide=!live?'預覽中，到了'+view+'季就能參加。':!stat.unlocked?'升到 6 級開始換季，每季 20 分鐘。':
        stat.claimed?'這一季已經參加過了。':ready?(price?'使用普通品 '+price:'不消耗材料'):
        stat.missing.map(r=>r.id?'還差 '+names(r.id)+' '+(r.need-r.have)+' 份':r.anySeasonCrop?'要準備同一種秋季作物 3 份。':'還缺冬羽甘藍 1 份或馬鈴薯 2 份。').join('、');
      const collected=Object.keys(s.seasonPostcards||{}).filter(k=>/^[春夏秋冬]:/.test(k)).length;
      book.innerHTML=photo(view)+'<div class="year-buttons">'+seasons.map(k=>'<button data-season-page="'+k+'" aria-pressed="'+(view===k)+'">'+k+(k===x.season?'・現在':'季')+'</button>').join('')+'</div>'+
        (live?'<p><b>'+w.name+'</b>　'+weatherText+(stat.unlocked?'。約 '+left+' 分鐘後換季。':'。')+'</p>':'')+
        '<h3>'+ev.name+'</h3><p>'+ev.desc+'</p><p>'+guide+'</p>'+
        (ready?'<button class="year-go" data-event>'+ (confirm?'確定交出 '+price:ev.actionLabel)+'</button>':'')+
        '<p class="year-note" role="status"></p>'+
        (live?'<h3>'+x.job[0]+'　風景 '+collected+' / 28</h3>'+(x.seen?'<p>'+x.job[5]+'</p>':'<p>'+x.job[1]+' 選對得 1 份堆肥。</p><div class="year-buttons">'+[0,1].map(n=>'<button data-job="'+n+'">'+x.job[2+n]+'</button>').join('')+'</div>'):'')+
        '<h3>'+view+'季作物</h3><p>當季的生長時間縮短 15%。'+(live?'以下是依現在天氣估的乾田時間。':'')+'</p>'+
        crops.map(c=>'<div class="year-crop"><span>'+root.FarmIcon.html(c.icon)+' '+c.name+'</span><span>'+(!G.isCropUnlocked(s,c.id)?c.unlockLevel+' 級開放':!live?'每格 '+c.yield+' 份':Math.ceil(G.plotGrowMs(s,{cropId:c.id,plantedAt:t},t)/1000)+' 秒 · 每份 '+G.sellUnitValue(s,c.id,t)+' 金')+'</span></div>').join('');
      book.querySelector('.year-note').textContent=message;
      book.onclick=e=>{
        const b=e.target.closest('button');if(!b||!book.contains(b)||farm.state()!==s)return;
        const now=Date.now(),next=snapshot(s,now);
        message='';
        if(b.dataset.seasonPage){view=b.dataset.seasonPage;confirm=false;paint();return;}
        let result;
        if(b.hasAttribute('data-event')){
          if(next.cycle!==x.cycle||!next.event.canClaim||amounts(next.event.consumes)!==price){
            message='季節或庫存變了，請再確認一次。';confirm=false;paint();return;
          }
          if(price&&!confirm){confirm=true;paint();return;}
          result=G.claimSeasonEvent(s,ev.id,now);
        }else result=choose(s,x,Number(b.dataset.job),now);
        confirm=false;message=result.message||'請再看看需要的材料。';
        if(result.ok){farm.refresh();root.FarmAudio?.play('reward');if(!farm.safeSaveNow()?.ok)message+=' 暫時無法存檔，請先別關閉遊戲。';}
        paint();
      };
    }
    paint();
    const timer=setInterval(()=>{
      if(!book.isConnected||!box.classList.contains('show')||farm.state()!==s){clearInterval(timer);return;}
      const current=snapshot(s,Date.now()),key=current.cycle+current.weather+Math.floor(Date.now()/60000);
      if(book.dataset.tick && key!==book.dataset.tick){confirm=false;message='';paint();}
      book.dataset.tick=key;
    },1500);
  }
  root.FarmYear={open,photo};
})(typeof window==='undefined'?globalThis:window);
