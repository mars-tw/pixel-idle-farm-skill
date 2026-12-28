/* Presentation only. Item prices, order validation and receipts live in petals91.js. */
(function(root){
  'use strict';
  if(!root.document)return;
  const shop=root.FarmPetals91;
  const coin='<i class="petal-coin" aria-hidden="true"></i>';
  function panel(view,ui){
    const {button,icon,dirty,busy}=ui;
    const s=view.s, r=s.r90Rewards, account=shop.inspect(r);
    if(!account)return '<p>這次沒能讀取花瓣幣，請先保留存檔。</p>';
    const category=view.category||'looks',garden=category==='garden';
    const balance=account.balance;
    const stamp='<span class="petal-amount">'+coin+'<b data-petal-balance>'+balance+'</b> 枚</span>';
    const name='<span class="petal-brand">花瓣幣</span>';
    const atCapacity=!shop.hasSpace(s,account);
    const left=ui.petalLeft??0;
    const available=view.available&&!atCapacity&&!busy&&!dirty&&left>0;
    const note=!left?'今天已沒有可用次數。台灣時間午夜後可以再看廣告。':atCapacity?'目前沒有可再購入的商品。':view.probing?'正在確認廣告是否可用…':
      root.navigator.onLine===false?'目前離線，已有的花瓣幣照常使用。':
      !view.available?'目前沒有可看的廣告，仍可預覽和使用餘額。':'';
    const wallet='<div class="petal-wallet"><div>'+name+stamp+'</div>'+
      button('earn','賺花瓣幣 · 剩 '+left+' 次','earn',!available)+'</div>';
    if(view.offer==='earn'){
      return '<section class="petal-check"><div class="petal-receipt">'+coin+
        '<h3>看完 1 支廣告，獲得 '+shop.AD+' 枚花瓣幣</h3></div>'+
        '<p>目前有 '+balance+' 枚，領取後共 '+(balance+shop.AD)+' 枚。每天最多 2 次，今天還能領 '+left+' 次。每次只播放一支，不會自動購買商品。</p>'+
        (note?'<p>'+note+'</p>':'')+
        '<div class="rw90-actions">'+button('cancel','先不看','light')+
        button('watch:petal:wallet','看廣告領 '+shop.AD+' 枚','go',!available)+'</div></section>';
    }
    if(view.offer){
      const p=shop.item(view.offer.sku);
      const q=shop.quote(s,p.id,account);
      const label=p.repeat?p.units+' '+p.unit:'永久擁有';
      const extra=p.repeat?'購買後共擁有 '+q.quantity+' '+p.unit+'，可逐件擺放和收回。':'永久外觀只需兌換一次，可隨時換搭。';
      return '<section class="petal-check"><div class="petal-receipt">'+icon(p.id)+
        '<div><small>確認兌換</small><h3>'+p.name+' · '+label+'</h3><p>'+p.detail+'</p></div></div>'+
        '<div class="petal-bill"><span>目前 '+balance+' 枚</span><span>扣除 '+p.price+' 枚</span>'+
        (q.ok?'<b>剩下 '+q.after+' 枚</b>':'')+'</div>'+
        '<p>'+(q.ok?extra:'商品狀態已變更，請返回外觀館重新確認。')+'</p>'+
        '<div class="rw90-actions">'+button('cancel','再想想','light')+
        button('confirm:'+p.id,'確認花 '+p.price+' 枚','go',!q.ok||busy||dirty)+'</div></section>';
    }
    function card(p){
      const n=account.owned[p.id]||0;
      const count=p.repeat?(root.FarmDecor90?.placedCount?.(s,p.id)||0):0;
      const q=shop.quote(s,p.id,account);
      const canBuy=p.repeat||!n;
      const buyLabel=q.reason==='full'?'庫存已滿':q.reason==='funds'?'還差 '+q.short+' 枚':
        p.repeat?(n?'再買 1 組':'買 1 組'):'兌換';
      const preview=['hat','outfit'].includes(p.id)?'試穿':'預覽';
      const got=n>0&&!p.repeat;
      const price=got?'<span class="petal-owned">已擁有</span>':
        '<span class="petal-price">'+coin+p.price+' 枚'+(p.repeat?'／'+p.units+' '+p.unit:'')+'</span>';
      const on=root.FarmDecor90?.equipped?.(p.id);
      const useLabel=p.repeat?(n>count?'擺放':'調整位置'):p.id==='daisy'?(on?'調整位置':'布置'):on?'換下':'使用';
      return '<article class="petal-product" data-sku="'+p.id+'"><div class="petal-line">'+icon(p.id)+
        '<div><small>'+p.tier+'</small><h3>'+p.name+'</h3>'+price+'</div></div>'+
        (p.repeat?'<div class="petal-stock"><span>已擺 '+count+' '+p.unit+'</span><span>庫存 '+Math.max(0,n-count)+' '+p.unit+'</span></div>':
         '<p class="petal-detail">'+p.detail+'</p>')+
        '<div class="petal-buttons">'+button('preview:'+p.id,preview,'light',busy)+
        (n?button('use:'+p.id,useLabel,'go',busy):'')+
        (canBuy?button('buy:'+p.id,buyLabel,n?'again':'go',busy||dirty||!q.ok):'')+'</div></article>';
    }
    const migration=account.unseen?'<div class="petal-letter"><div><h3>舊進度換成 '+account.legacy+' 枚花瓣幣</h3><p>'+
      Object.entries(account.converted).map(([id,n])=>shop.item(id).name+' '+n+' 支').join('、')+
      '。已取得的外觀保留在收藏。</p></div>'+button('ack','知道了','light',busy)+'</div>':'';
    const categories='<div class="petal-tabs" role="group" aria-label="外觀商品分類">'+
      [['looks','永久外觀'],['garden','庭院布置']].map(([id,label])=>
        '<button type="button" data-rw90="category:'+id+'" aria-pressed="'+(id===category)+'"'+(busy?' disabled':'')+'>'+label+'</button>').join('')+'</div>';
    const pending=Object.values(r.events).some(e=>e?.kind==='petal'&&e.result==='pending');
    const action=dirty?'<div class="petal-letter" role="alert">尚未存好，請保留畫面。'+button('save','重試儲存','light',busy)+'</div>':
      pending&&!busy?'<small class="petal-note">有一筆獎勵仍在確認。請先保留進度，不必重看該支廣告。</small>':
      note?'<small class="petal-note">'+note+'</small>':'';
    return '<div class="petal-catalog"><section class="petal-tools">'+wallet+categories+action+migration+
      '<small class="petal-tip">'+(garden?'同款可添購，收回後可再擺放。':'永久款只需買一次，可以先預覽。')+'</small></section>'+
      '<div class="petal-items">'+shop.catalog.filter(p=>p.repeat===garden).map(card).join('')+'</div></div>';
  }
  root.FarmPetalUI91={panel};
})(typeof window==='object'?window:globalThis);
