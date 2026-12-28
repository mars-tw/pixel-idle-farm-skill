/* The six free collections are scenery, never inventory or paid entitlements.
   Coordinates use source pixels. Some legacy atlases have two props in a
   single cell (e.g. the apple tree and windmill), so isolate each silhouette. */
(function (root) {
  "use strict";
  const nature = (x,y,w,h) => ["v4/structures-nature",1024,784,x,y,w,h];
  const props = (x,y,w,h) => ["v3/props-stations",512,512,x,y,w,h];
  const care = (x,y,w,h) => ["v4/animal-care-props-64",256,256,x,y,w,h];
  const groups = [
    {
      id:"flowers", name:"花園", title:"花蔭小徑", visitor:"merchant", note:"花都開了。明天我帶茶來，坐這兒喝。",
      main:[
        ["oak","老橡樹",nature(4,4,200,197)],
        ["apple","蘋果樹",nature(334,4,77,92)],
        ["pine","青松",nature(208,4,117,200)],
        ["glass","玻璃花房","r93/build-icons/greenhouse"]
      ],
      side:[
        ["box","彩花木箱",nature(372,208,172,87)],
        ["herbs","香草畦","content-r70/herb-garden"],
        ["azalea","花叢",nature(418,4,200,163)]
      ],
      small:[
        ["daisies","野菊","r88/flowers-64"],
        ["sunflower","向日葵",["v4/crops4-48",240,96,151,51,34,40]],
        ["berries","紅莓叢","r93/icons/bush"]
      ]
    },
    {
      id:"water", name:"水岸", title:"月光池畔", visitor:"child", note:"我蹲在這裡看了好久，還以為水裡也有個月亮！",
      main:[
        ["lotus","睡蓮池",props(149,299,102,77)],
        ["well","石井",props(392,6,112,114)],
        ["lamp","老街燈",nature(548,208,55,200)]
      ],
      side:[
        ["bridge","小拱橋","r93/icons/bridge"],
        ["stones","疊石",props(296,436,78,68)],
        ["stump","樹樁凳",props(284,318,73,58)],
        ["barrel","雨水桶","content-r85b/rain-barrel-full"]
      ],
      small:[
        ["creel","竹魚簍","r89/creel-0"],
        ["pail","小鐵桶","r88/bucket-64"],
        ["leaf","荷葉傘","r93/icons/shade"]
      ]
    },
    {
      id:"pasture", name:"牧場", title:"麥田午睡", visitor:"elder", note:"聞著乾草香打個盹，醒來連腰都不痠了。",
      main:[
        ["mill","小風車",nature(329,100,85,104)],
        ["silo","紅頂穀倉","r93/build-icons/silo"],
        ["hive","木造蜂屋","content-r70/beehive"],
        ["straw","稻草人",nature(417,303,111,105)]
      ],
      side:[
        ["rail","原木矮籬","r88/fence-64"],
        ["hay","乾草捆",nature(208,208,160,133)],
        ["feed","穀物槽","content-r70/feed-trough"]
      ],
      small:[
        ["nest","軟草窩",care(132,205,57,47)],
        ["brushes","梳洗籃",care(197,131,54,57)],
        ["water","木水盆",care(195,85,58,39)]
      ]
    },
    {
      id:"picnic", name:"野餐", title:"樹下有約", visitor:"mayor", note:"我留了旁邊的位子，等你收工一起吃。",
      main:[
        ["table","野餐桌",["r76/world-projects-96",192,192,102,132,84,54]],
        ["pot","柴火灶","content-r75/cooking_pot"],
        ["hamper","格紋餐籃","r89/basket-32"]
      ],
      side:[
        ["tart","草莓塔","content-r85/dish-strawberry_market_tart"],
        ["platter","烤魚拼盤","content-r85/dish-riverside_harvest_platter"],
        ["stew","番茄鍋","content-r85/dish-tomato_harvest_stew"],
        ["cake","蜂蜜鬆餅","content-r85/dish-wheat_carrot_pancake"]
      ],
      small:[
        ["tea","薄荷茶","content-r85/dish-mint_tea"],
        ["loaf","小麵包","content-r85/dish-rustic_bread"],
        ["toast","胡蘿蔔糕","content-r85/dish-baked_carrot"]
      ]
    },
    {
      id:"market", name:"市集", title:"趕集的日子", visitor:"merchant", note:"隔著田就看見這攤了。下回也幫我留個位子！",
      main:[
        ["stall","紅棚果攤","content-r70/festival-stall"],
        ["judges","評審桌","content-r70/judge-table"],
        ["lights","雙燈籠柱","content-r70/lantern-post"]
      ],
      side:[
        ["bunting","彩旗串","content-r70/bunting"],
        ["board","麥穗招牌","content-r75/farm_sign"],
        ["post","木路標","r93/icons/signpost"],
        ["crate","木箱",props(177,32,78,88)]
      ],
      small:[
        ["basket","蔬果籃","r93/icons/basket"],
        ["cap","小草帽","r88/hat-32"],
        ["banner","紅布旗","r93/icons/flag"]
      ]
    },
    {
      id:"porch", name:"門廊", title:"等你回家", visitor:"elder", note:"走到門口就捨不得走了。今晚再聊一會兒吧。",
      main:[
        ["radio","收音機","r93/icons/radio"],
        ["case","老皮箱","r93/icons/suitcase"],
        ["mail","綠信箱","r93/icons/mailbox"]
      ],
      side:[
        ["tools","工具箱","r93/icons/toolbox"],
        ["chest","藏寶箱","r93/treasure-96"],
        ["logs","木柴堆",props(159,434,91,70)],
        ["gift","緞帶禮盒","r93/icons/gift"]
      ],
      small:[
        ["sand","小沙漏","r93/icons/hourglass"],
        ["knot","藍繩結","r93/icons/charm"],
        ["gloves","皮手套","r93/icons/glove"]
      ]
    }
  ];
  const roles = {main:"主景",side:"配景",small:"小物"};
  const catalog = Object.create(null);
  for (const group of groups) {
    group.ids = [];
    for (const role of Object.keys(roles)) {
      for (const [slug,name,source] of group[role]) {
        const id = "garden-" + slug;
        const [file,...frame] = Array.isArray(source) ? source : [source];
        catalog[id] = {id, name, role, group:group.id, image:"assets/generated/"+file+".png", frame};
        group.ids.push(id);
      }
      delete group[role];
    }
    // The first three buttons on a phone already form a complete scene.
    const byRole=Object.keys(roles).map(role=>group.ids.filter(k=>catalog[k].role===role));
    group.ids=Array.from({length:Math.max(...byRole.map(ids=>ids.length))},
      (_,i)=>byRole.map(ids=>ids[i]).filter(Boolean)).flat();
  }
  const ids = Object.keys(catalog);
  // Crop only at display time: all assets are already included in the mobile app.
  function icon(id) {
    const item=catalog[id];
    if (!item) return "";
    const src=item.image+(root.FARM_VERSION_QUERY || "");
    const attr='alt="" draggable="false" src="'+src+'"';
    if (!item.frame.length) return '<img class="r90d-icon" '+attr+'>';
    const [width,height,x,y,w,h]=item.frame;
    const unit=100/Math.max(w,h);
    const img='width:'+width*100/w+'%;height:'+height*100/h+'%;left:'+(-100*x/w)+'%;top:'+(-100*y/h)+'%';
    return '<span class="r90d-icon garden-frame"><span style="width:'+unit*w+'%;height:'+unit*h+'%">'+
      '<img '+attr+' style="'+img+'"></span></span>';
  }

  function arrangement(group, placed, tiles) {
    // A vignette fits in a three-by-three patch and uses three sizes. No
    // rating based on money, duplicate pieces or arbitrary total quantity.
    const entries=[];
    for (const id of group.ids) {
      const t=tiles.get(placed[id]?.tileId);
      if (t) entries.push({id,role:catalog[id].role,x:t.x,y:t.y});
    }
    let best=[];
    for (const anchor of entries) {
      for (let dx=0;dx<=2;dx++) for (let dy=0;dy<=2;dy++) {
        const left=anchor.x-dx, top=anchor.y-dy, sample=[];
        for (const entry of entries) {
          if (entry.x<left || entry.y<top || entry.x>left+2 || entry.y>top+2 ||
              sample.some(p=>p.role===entry.role || (p.x===entry.x && p.y===entry.y))) continue;
          sample.push(entry);
        }
        if (sample.length>best.length) best=sample;
        if (best.length===3) break;
      }
      if (best.length===3) break;
    }
    return {
      group, done:best.length===3, members:best.map(p=>p.id), main:best.find(p=>p.role==="main")?.id,
      needed:Object.keys(roles).filter(role=>!best.some(p=>p.role===role))
    };
  }
  function review(s) {
    const tiles=new Map(s.map.tiles.map(t=>[t.id,t]));
    const scenes=groups.map(g=>arrangement(g,s.r90Decor?.placed||{},tiles));
    return {scenes,count:scenes.filter(scene=>scene.done).length};
  }
  // Prefer the same visible patch and nearby partners over the farmhouse.
  // This is a suggestion only; a pointer or keyboard move always wins.
  function suggest(s,id,choices,center) {
    const piece=catalog[id], group=groups.find(g=>g.id===piece?.group);
    if (!group) return;
    const tiles=new Map(s.map.tiles.map(t=>[t.id,t]));
    const partners=group.ids.filter(k=>catalog[k].role!==piece.role)
      .map(k=>({role:catalog[k].role,t:tiles.get(s.r90Decor.placed[k]?.tileId)})).filter(x=>x.t);
    const available=new Set(choices.list.map(p=>p.tileId));
    let best, high=-Infinity;
    for (const point of choices.list) {
      const near=new Set();
      for (const {role,t} of partners) {
        if (Math.abs(t.x+.5-point.x)<=1 && Math.abs(t.y+.5-point.y)<=1) near.add(role);
      }
      let neighbors=0;
      const cell=tiles.get(point.tileId);
      for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
        if ((dx || dy) && available.has("t"+(cell.x+dx)+"_"+(cell.y+dy))) neighbors++;
      }
      // A lone empty tile at the door leaves no room for the next two pieces.
      const score=near.size*30+Math.min(2,neighbors)*2-Math.hypot(point.x-center.x,point.y-center.y);
      if (score>high) {high=score;best=point;}
    }
    return best;
  }
  const api={groups,roles,ids,catalog,icon,review,suggest};
  if (typeof module==="object" && module.exports) module.exports=api;
  else root.FarmGardenU3=api;
})(typeof window==="undefined" ? globalThis : window);
