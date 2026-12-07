export const ITEMS={
  pistol:{name:'Pistol',icon:'🔫',cat:'weapon',dmg:40,range:120,rate:.4,use:'gun',stack:1},
  knife:{name:'Knife',icon:'🔪',cat:'weapon',dmg:16,range:2.4,rate:.45,use:'melee',stack:1},
  sword:{name:'Damaged Sword',icon:'🗡️',cat:'weapon',dmg:30,range:2.9,rate:.65,use:'melee',stack:1},
  axe:{name:'Axe',icon:'🪓',cat:'tool',dmg:24,range:2.7,rate:.7,use:'melee',pow:3,stack:1},
  pickaxe:{name:'Pickaxe',icon:'⛏️',cat:'tool',dmg:14,range:2.7,rate:.7,use:'melee',pow:4,stack:1},
  shovel:{name:'Shovel',icon:'🥄',cat:'tool',dmg:12,range:2.7,rate:.7,use:'melee',pow:2,stack:1},
  flashlight:{name:'Flashlight',icon:'🔦',cat:'tool',dmg:4,range:2,rate:.8,use:'melee',stack:1},
  scrap:{name:'Scrap Metal',icon:'⚙️',cat:'mat',stack:99},
  cloth:{name:'Scrap Cloth',icon:'🧵',cat:'mat',stack:99},
  wood:{name:'Wood',icon:'🪵',cat:'mat',stack:99},
  metal:{name:'Metal Parts',icon:'🔩',cat:'mat',stack:99},
  brick:{name:'Concrete Block',icon:'🧱',cat:'mat',stack:99,place:true},
  ammo:{name:'Ammo',icon:'•',cat:'mat',stack:99},
  canned:{name:'Canned Food',icon:'🥫',cat:'food',hunger:30,stack:99},
  water:{name:'Water Bottle',icon:'🧴',cat:'food',hunger:15,stack:99},
  bandage:{name:'Bandage',icon:'🩹',cat:'food',heal:25,stack:99}
};
export const SB_ITEMS=['pistol','knife','sword','axe','pickaxe','shovel','flashlight','scrap','cloth','wood','metal','brick','ammo','canned','water','bandage'];
export const RECIPES=[
  {out:'bandage',n:1,req:{cloth:2}},
  {out:'ammo',n:6,req:{scrap:3,metal:1}},
  {out:'metal',n:1,req:{scrap:4}},
  {out:'brick',n:2,req:{scrap:3}},
  {out:'knife',n:1,req:{metal:2,wood:1}},
  {out:'axe',n:1,req:{metal:3,wood:2}},
  {out:'pickaxe',n:1,req:{metal:3,wood:2}},
  {out:'shovel',n:1,req:{metal:2,wood:2}},
  {out:'sword',n:1,req:{metal:4,wood:1}},
  {out:'flashlight',n:1,req:{metal:2,scrap:3}},
  {out:'pistol',n:1,req:{metal:8,scrap:6,wood:1}}
];
