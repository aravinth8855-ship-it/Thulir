// Real HTTP/API integration test against a locally launched, isolated demo database.
// Requires an admin token and a fixture Premium product (never run against production).
import assert from "node:assert/strict";
import sharp from "../backend/node_modules/sharp/lib/index.js";
const base=process.env.TEST_API||"http://127.0.0.1:4000";
const request=async(action,body={},token)=>{const response=await fetch(base+"/"+action,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});return {status:response.status,body:await response.json()}};
const login=await request("login",{email:process.env.TEST_ADMIN,password:process.env.TEST_PASSWORD,kind:"admin"});assert.equal(login.status,200,JSON.stringify(login.body));const token=login.body.token;assert(token);
const get=async()=>(await request("data",{},token)).body;
const save=async(body,expected=200)=>{const r=await request("storefront-placement",body,token);assert.equal(r.status,expected,JSON.stringify(r.body));return r.body};
const data=await get(), before=data.storefront;const premium=data.list.find(p=>p.premiumSeller&&p.stock&&p.status==="Live"),nonpremium=data.list.find(p=>!p.premiumSeller&&p.stock&&p.status==="Live");assert(premium&&nonpremium);
const photo="data:image/png;base64,"+(await sharp({create:{width:120,height:80,channels:3,background:"#ca9daf"}}).png().toBuffer()).toString("base64");
const saved=await save({scope:"campaign",slot:0,productId:0,slide:{...before.slides[0],title:"Round 6 test campaign"},settings:{source:"manual",photo}});
assert.equal(saved.storefront.slides[0].title,"Round 6 test campaign");assert.deepEqual(saved.storefront.slides.slice(1),before.slides.slice(1));assert(saved.storefront.heroSettings[0].image.startsWith("/photos/"));
const invalid=await save({scope:"campaign",slot:4,productId:0,settings:{photo:"data:image/png;base64,YmFk"}},400);assert.match(invalid.error,/Offer banner B \/ Desktop image/);
const unavailable=await save({scope:"campaign",slot:3,productId:999999,settings:{source:"manual"}},400);assert.match(unavailable.error,/Offer banner A/);
const next=await save({scope:"campaign",slot:1,productId:0,slide:{...before.slides[1],title:"Independent Hero 2"},settings:{source:"manual"}});
assert.equal(next.storefront.heroSettings[0].image,saved.storefront.heroSettings[0].image);assert.equal(next.storefront.slides[0].title,"Round 6 test campaign");
await save({scope:"premium-picks",ids:[nonpremium.id],autoFill:false},400);
const picks=await save({scope:"premium-picks",ids:[premium.id],autoFill:true});assert.deepEqual(picks.storefront.bestSellerPicks,[premium.id]);
const cat=data.categoryRecords.find(c=>Number(c.active)), cat2=data.categoryRecords.find(c=>c.id!==cat.id&&Number(c.active));
const cats=await save({scope:"homepage-categories",tiles:[{categoryId:cat2.id,label:"Curated category",ta:"தேர்வு",photo,enabled:true},{categoryId:cat.id,enabled:false}]});
assert.equal(cats.storefront.homepageCategories[0].categoryId,cat2.id);assert.equal(cats.storefront.homepageCategories[1].enabled,false);
assert(cats.storefront.homepageCategories[0].image.startsWith("/photos/"));
await save({scope:"homepage-categories",tiles:[{categoryId:cat.id},{categoryId:cat.id}]},400);
const delivery=await save({scope:"delivery",pins:"636001",minDays:3,maxDays:7});assert.deepEqual(delivery.storefront.bestSellerPicks,[premium.id]);assert.deepEqual(delivery.storefront.homepageCategories,cats.storefront.homepageCategories);
const guest=await request("data");assert.equal(guest.body.storefront.pins,undefined);assert.deepEqual(guest.body.storefront.bestSellerPicks,[premium.id]);assert([401,403].includes((await request("storefront-placement",{scope:"delivery",pins:"",minDays:1,maxDays:2})).status));
console.log("PASS: independent campaigns, bad-image and unavailable-product errors, authorized writes, Premium eligibility, category image/labels/order/visibility and independent delivery");
