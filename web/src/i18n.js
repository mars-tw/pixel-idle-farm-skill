// The game keeps original IDs, save fields, event keys and numeric rules. Only surface strings change.
(function (host) {
  'use strict';
  const {messages,hans,profile}=host.PlayWords;
  const locales=['zh-Hant','en','ja','ko','zh-Hans'];
  const names=['繁體中文','English','日本語','한국어','简体中文'];
  const savedKey=profile+'.displayLanguage.v1';
  const columns={en:1,ja:2,ko:3,'zh-Hans':4};
  function deviceLocale(language){
  const tag=String(language||'').replace(/_/g,'-').toLowerCase()
  if(/^zh(?:-|$)/.test(tag)){
    if(/-hant(?:-|$)/.test(tag))return 'zh-Hant'
    return /-(hans|cn|sg|my)(?:-|$)/.test(tag)?'zh-Hans':'zh-Hant'
  }
  if(/^ja(?:-|$)/.test(tag))return 'ja'
  if(/^ko(?:-|$)/.test(tag))return 'ko'
  return 'en'
}
  function preferred(){
    try{const saved=localStorage.getItem(savedKey);if(locales.includes(saved))return saved}catch{}
    return 'auto';
  }
  let choice=preferred();
  let language=choice==='auto'?deviceLocale(navigator.language):choice;
  const roots=new Set(), originals=new WeakMap(), cache=new Map(), exact=new Map(), patterns=[];
  const ch=/[\u3400-\u9fff]/;
  const normalize=s=>s.trim().replace(/\s+/g,' ');
  const quote=s=>s.replace(/[.*+?^$#()[\]{}|\\]/g,'\\$&').replace(/\s+/g,'\\s*');
  for(const row of messages){
    const id=normalize(row[0]);
    if(!/\{[0-9abc]\}/.test(id)){exact.set(id,row);continue}
    const parts=id.split(/(\{[0-9abc]\})/),keys=[];
    const source=parts.map((s,i)=>{
      if(i%2===0)return quote(s);
      const key=s[1];keys.push(key);
      return /\d/.test(key)?'([+\\-−]?[0-9][0-9,.]*)':'(.{1,80}?)';
    }).join('');
    patterns.push({re:new RegExp('^'+source+'$','u'),row,keys});
  }
  // Prefer "need N, return to field" over the generic "need N ITEM".
  const specificity=({row,keys})=>row[0].replace(/\{[0-9abc]\}|\s/g,'').length-keys.filter(k=>/[abc]/.test(k)).length;
  patterns.sort((a,b)=>specificity(b)-specificity(a));
  const words=new Map();
  for(const [k,row] of exact){
    if(k.length<2)continue;
    const bucket=words.get(k[0])||[];
    bucket.push([k,row]);words.set(k[0],bucket);
  }
  for(const list of words.values())list.sort((a,b)=>b[0].length-a[0].length);
  function translated(row){return row[columns[language]]}
  function core(text,depth=0){
    if(!text||!ch.test(text)||language==='zh-Hant')return text;
    if(cache.has(text))return cache.get(text);
    const key=normalize(text),direct=exact.get(key);
    if(direct)return translated(direct);
    if(language==='zh-Hans')return text.replace(/[\u3400-\u9fff]/g,c=>hans[c]||c);
    if(depth<5){
      const pieces=key.match(/[^。！？]+[。！？]?/gu);
      // Keep full dynamic messages (costs, odds and mission conditions) together.
      // Split concatenated notifications only after checking the most specific templates.
      for(const {re,row,keys} of patterns){
        // A short item slot must not absorb a following status or delivery clause.
        if(row[0].endsWith('{a}')&&key.includes('，')&&!row[0].includes('，'))continue;
        if(pieces&&pieces.length>1&&keys.some(k=>/[abc]/.test(k))&&!/[。！？].+/.test(row[0]))continue;
        const result=key.match(re);
        if(!result)continue;
        const args={};
        keys.forEach((k,i)=>{args[k]=core(result[i+1],depth+1)});
        return translated(row).replace(/\{([0-9abc])\}/g,(all,k)=>args[k]??all);
      }
      if(pieces&&pieces.length>1&&pieces.join('').replace(/\s/g,'')===key.replace(/\s/g,'')){
        const parts=pieces.map(s=>core(s.trim(),depth+1));
        if(parts.some((s,i)=>s!==pieces[i].trim()))return parts.join(language==='ja'?'':' ');
      }
    }
    // Native UI joins known names, numeric fragments and labels at runtime.
    let out='',i=0;
    while(i<key.length){
      const match=words.get(key[i])?.find(([name])=>key.startsWith(name,i));
      if(!match){out+=key[i++];continue}
      const rendered=translated(match[1]);
      if(language==='en'&&/[a-z0-9]$/i.test(out)&&/^[a-z0-9]/i.test(rendered))out+=' ';
      out+=rendered;i+=match[0].length;
      if(language==='en'&&/[a-z]$/i.test(rendered)&&/\d/.test(key[i]||''))out+=' ';
    }
    if(out!==key&&language==='en')out=out.replace(/，/g,', ').replace(/。/g,'. ').replace(/！/g,'! ').replace(/？/g,'? ').replace(/：/g,': ').replace(/、/g,', ').trim();
    return out;
  }
  function translate(raw){
    if(typeof raw!=='string'||!raw||language==='zh-Hant'||!ch.test(raw))return raw;
    if(cache.has(raw))return cache.get(raw);
    const value=raw.replace(/^\s*([\s\S]*?)\s*$/, (whole,m)=>whole.replace(m,()=>core(m)));
    if(cache.size>3200)cache.clear();
    cache.set(raw,value);
    return value;
  }
  const attrs=['title','aria-label','placeholder','alt','aria-description'];
  const skip='textarea,script,style,pre,code,[contenteditable=true],[translate=no],[data-preserve-text],[data-play-language]';
  function apply(el,name){
    const current=name==='text'?el.nodeValue:el.getAttribute(name);
    if(!current)return;
    let book=originals.get(el);
    const prev=book?.[name];
    const source=prev&&current===prev.value?prev.source:current;
    if(!ch.test(source))return;
    if(name==='aria-label')el.toggleAttribute('data-ui-dismiss',/^(關閉|離開)/.test(source));
    const value=translate(source);
    if(value===current)return;
    if(!book){book={};originals.set(el,book)}
    book[name]={source,value};
    if(name==='text')el.nodeValue=value;else el.setAttribute(name,value);
  }
  function visit(node){
    if(node.nodeType===3){
      if(node.parentElement&&!node.parentElement.closest(skip))apply(node,'text');
      return;
    }
    if(node.nodeType!==1&&node.nodeType!==9&&node.nodeType!==11)return;
    if(node.nodeType===1){
      if(node.matches(skip))return;
      for(const name of attrs)if(node.hasAttribute(name))apply(node,name);
    }
    const tree=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode(item){
      if(item.nodeType===1&&item.matches(skip))return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }});
    let item;
    while((item=tree.nextNode())){
      if(item.nodeType===3)apply(item,'text');
      else for(const name of attrs)if(item.hasAttribute(name))apply(item,name);
    }
  }
  function watch(root){
    if(roots.has(root))return;
    roots.add(root);
    const observer=new MutationObserver(records=>{
      if(language==='zh-Hant')return;
      const fresh=new Set();
      for(const change of records){
        if(change.type==='childList'){for(const n of change.addedNodes)if(n.isConnected)fresh.add(n)}
        else if(change.target.isConnected&&change.type==='characterData')fresh.add(change.target);
        else if(change.type==='attributes'&&change.target.isConnected&&!change.target.closest(skip))apply(change.target,change.attributeName);
      }
      for(const node of fresh)if(!fresh.has(node.parentNode))visit(node);
    });
    observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
    if(language!=='zh-Hant')visit(root);
    return ()=>{observer.disconnect();roots.delete(root)};
  }
  function update(){
    language=choice==='auto'?deviceLocale(navigator.language):choice;
    cache.clear();
    document.documentElement.lang=language;
    const brand=document.querySelector('.title .farm-logo')?.parentElement;
    if(brand)brand.setAttribute('data-short-brand',translate('陽光農場'));
    for(const root of roots)visit(root);
    const control=document.querySelector('[data-play-language]');
    if(control){
      const menu=control.querySelector('select');
      const index=locales.indexOf(language);
      const title=['語言','Language','言語','언어','语言'][index];
      control.querySelector('span').textContent=title;
      menu.setAttribute('aria-label',title);
      menu.options[0].textContent=['跟著裝置','Device language','端末に合わせる','기기 설정','跟随设备'][index];
      menu.value=choice;
    }
    host.dispatchEvent(new CustomEvent('play-language',{detail:{language}}));
  }
  function mount(){
    const hostEl=document.querySelector('[data-play-language]');
    if(hostEl){
      const select=hostEl.querySelector('select');
      select.add(new Option('Auto','auto'));
      names.forEach((name,i)=>select.add(new Option(name,locales[i])));
      select.addEventListener('change',e=>{
        e.stopPropagation();choice=select.value;
        try{localStorage.setItem(savedKey,choice)}catch{}
        update();
      });
    }
    update();watch(document);
  }
  host.PlayLocale=Object.freeze({get lang(){return language},translate,watch,deviceLocale,
    sourceText:node=>originals.get(node.firstChild)?.text?.source||node.textContent,
    original:(node,name)=>{
      const prev=originals.get(node)?.[name], now=node.getAttribute(name);
      return prev&&now===prev.value?prev.source:now;
    }
  });
  document.documentElement.lang=language;
  host.addEventListener('languagechange',()=>{if(choice==='auto')update()});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(window);
