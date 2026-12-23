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
import {enterAdminHome} from "../admin-panel/src/loginRoute.mjs";
for (const [role,action,reset] of [["admin","login",true],["admin","otp-login",true],["admin","refresh",false],["seller","login",false]]) {
  let hash="#page=Storefront";
  enterAdminHome(role,action,{replaceState(_,title,url){hash=url}});
  assert.equal(hash,reset?"#page=Overview":"#page=Storefront");
}
const ui=renderModule("user-website",'export {OrbitHero,TouchLens} from "./src/HomeMotion";');
const product={title:"Kemp Jhumkas",price:2890,originalPrice:3240,image:"/default.webp",promo:{mobileImage:"/phone.webp",image:"/wide.webp"}};
const slots=[{product,campaign:{}},{campaign:{title:"Accessories",image:"/bag.webp"}},{campaign:{title:"Silk",image:"/silk.webp"}}];
for(let count=1;count<=3;count++){
  const html=ui.render(ui.OrbitHero,{slots:slots.slice(0,count)});
  assert.match(html,/2,890/);
  assert.match(html,/11% off/);
  assert.match(html,/phone.webp/);
  assert.match(html,/wide.webp/);
  assert.equal(html.includes("Pause slideshow"),count>1);
  assert.equal((html.match(/aria-pressed=/g)||[]).length,count===1?0:count);
}
assert.match(ui.render(ui.OrbitHero,{slots:slots.slice(1)}),/Accessories/);
assert.match(ui.render(ui.TouchLens,{message:"தமிழ்"}),/தமிழ்/);
globalThis.matchMedia=()=>({matches:true});
assert.match(ui.render(ui.TouchLens,{message:"தமிழ்"}),/lens-static/);
assert.doesNotMatch(ui.render(ui.OrbitHero,{slots}),/Pause slideshow/);
console.log("PASS admin route helper, hero markup for 1–3 slots, campaign graphics, pricing, Tamil marquee and reduced motion.");
