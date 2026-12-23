// Render actual components in memory, with isolated fixture data only.
import {buildSync} from "../admin-panel/node_modules/esbuild/lib/main.js";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
globalThis.document={documentElement:{}};
globalThis.localStorage={getItem(){},setItem(){}};
function renderModule(dir,entry){
 const root=resolve(dir);
 const code=buildSync({stdin:{contents:'import React from "react";import {renderToStaticMarkup} from "react-dom/server";export const render=(c,p)=>renderToStaticMarkup(React.createElement(c,p));'+entry,resolveDir:root},write:false,bundle:true,platform:"node",format:"cjs",loader:{".css":"empty"},define:{"import.meta.env":"{}","process.env.NODE_ENV":'"production"'}}).outputFiles[0].text;
 const mod={exports:{}};
 new Function("module","exports","require",code)(mod,mod.exports,createRequire(resolve(root,"package.json")));
 return mod.exports;
}
const admin=renderModule("admin-panel",'export {default as Editor} from "./src/StorefrontEditor";');
const ui=renderModule("user-website",'export {OrbitHero} from "./src/HomeMotion";');
const list=[1,2,3].map(id=>({id,seller:id,brand:"Seller "+id,title:"Item "+id,stock:3,price:500,status:"Live",sellerStatus:"Approved",activeSeller:true,image:"/photos/"+id+".webp"}));
const slides=list.map(p=>({...p,description:"Test collection",category:""}));
const storefront={slides,sections:[],premiumProductIds:[1,2,3],heroSettings:[{source:"manual",end:"2020-01-01T00:00:00Z"},{source:"manual"},{source:"manual"}]};
for(const tab of [0,1,2]){
 const html=admin.render(admin.Editor,{app:{storefront,list,categories:[]},draftRef:{current:{tab}}});
 assert.match(html,/All eligible sellers/);
 assert.match(html,new RegExp("Publish Hero "+(tab+1)));
 assert.equal(html.includes("Start now on publish"),tab===0);
 assert.match(html,/Seller 3 · Item 3/);
}
const hero=ui.render(ui.OrbitHero,{slots:list.map((product,i)=>({product,campaign:slides[i]}))});
assert.doesNotMatch(hero,/o-meter|o-track|Previous slide|Next slide/);
assert.equal((hero.match(/aria-pressed=/g)||[]).length,3);
assert.match(hero,/Pause slideshow/);
console.log("PASS Admin slots, seller filters, schedule warnings and compact controls.");
