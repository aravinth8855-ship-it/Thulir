// Round 8 isolated HTTP integration (does not touch MySQL or send real emails).
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";
import {scryptSync,randomBytes} from "node:crypto";
const temp=await mkdtemp(join(tmpdir(),"thulir-round8-"));
const port=41748,base="http://127.0.0.1:"+port;
const env={...process.env,DB_DRIVER:"sqlite",SEED_DEMO:"false",DEMO_PAYMENT:"true",OTP_LOG_DEMO:"false",NODE_ENV:"test",HOST:"127.0.0.1",PORT:String(port),SMTP_HOST:"",SMTP_USER:"",SMTP_PASSWORD:"",SMTP_FROM:"",MAIL_RELAY_URL:"",MAIL_RELAY_TOKEN:"",SMS_RELAY_URL:"",SMS_RELAY_TOKEN:""};
const proc=spawn(process.execPath,[fileURLToPath(new URL("../backend/server.js",import.meta.url))],{cwd:temp,env,stdio:["ignore","pipe","pipe"]});let log="";proc.stdout.on("data",s=>log+=s);proc.stderr.on("data",s=>log+=s);
async function request(action,body={},token,expect=200){
 const r=await fetch(base+"/"+action,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
 const data=await r.json();assert.equal(r.status,expect,action+" "+JSON.stringify(data));return data;
}
try{
 let ready=false;
 for(let i=0;i<100;i++){try{if((await fetch(base+"/health")).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert(ready,log);
 const flags=await request("data");assert.equal(flags.emailEnabled,false);assert.equal(flags.otpDelivery.email,"unconfigured");
 await request("otp",{email:"new@example.test",channel:"email",purpose:"register",kind:"buyer"},null,503);
 assert(!log.includes("LOCAL TEST OTP"));
 const db=new DatabaseSync(join(temp,"thulir-demo.sqlite"));
 const pw="Round8-TestPass!",salt=randomBytes(16).toString("hex"),hash=salt+":"+scryptSync(pw,salt,64).toString("hex");
 const account=db.prepare("INSERT INTO accounts(name,email,password,kind,brand,city,status,story,address) VALUES(?,?,?,?,?,?,?,?,?)");
 const acc=(name,kind,status="Approved")=>Number(account.run(name,name+"@example.test",hash,kind,name,"Salem",status,"Test","").lastInsertRowid);
 const admin=acc("admin","admin"),buyer=acc("buyer","buyer"),seller=acc("seller","seller"),other=acc("other","seller"),inactive=acc("inactive","seller","Pending");
 const ins=db.prepare("INSERT INTO products(seller,title,category,price,originalPrice,stock,image,description,status) VALUES(?,?,?,?,?,?,?,?,?)");
 const prod=(owner,title,stock=5)=>Number(ins.run(owner,title,"Bangles",499,800,stock,"/photos/0.webp","Test","Live").lastInsertRowid);
 const first=prod(seller,"Bangle"),second=prod(other,"Other item"),out=prod(seller,"Sold out",0),blocked=prod(inactive,"Pending seller"),noSale=prod(seller,"No sales");
 const fresh=acc("fresh","seller"),freshItem=prod(fresh,"Brand new");
 const purchase=db.prepare("INSERT INTO purchases(buyer,seller,product,title,image,price,qty,address,status,created) VALUES(?,?,?,?,?,?,?,?,?,?)");
 const purchaseId=Number(purchase.run(buyer,seller,first,"Bangle","/photos/old.webp",499,20,"Test address","Delivered",new Date().toISOString()).lastInsertRowid);
 purchase.run(buyer,other,second,"Other item","/photos/1.webp",600,2,"Test address","Delivered",new Date().toISOString());
 purchase.run(buyer,seller,out,"Sold out","/photos/0.webp",499,1,"Test address","Delivered",new Date().toISOString());
 db.prepare("INSERT INTO order_finance(purchase,discount,commission,coupon) VALUES(?,?,?,?)").run(purchaseId,998,0,"TEST");
 db.prepare("UPDATE products SET price=? WHERE id=?").run(799,first);
 db.close();
 const token=(await request("login",{email:"admin@example.test",password:pw,kind:"admin"})).token;
 const sellerToken=(await request("login",{email:"seller@example.test",password:pw,kind:"seller"})).token;
 const get=()=>request("data",{},token);
 const data=await get();assert.equal(data.list.find(p=>p.id===first).deliveredUnits,20);assert.equal(data.list.find(p=>p.id===first).activeSeller,true);assert.equal(data.list.find(p=>p.id===blocked).activeSeller,false);
 const save=(body,expected=200)=>request("storefront-placement",{scope:"best",enabled:true,...body},token,expected);
 const initial=structuredClone(data.storefront.slides);
 assert.deepEqual((await save({auto:true,ids:[],sellerIds:[seller]})).storefront.bestSellerIds,[seller]);
 assert.deepEqual((await save({auto:true,ids:[]})).storefront.bestSellerIds,[seller]); // legacy clients retain selection
 const manual=await save({auto:false,ids:[first],sellerIds:[seller]});
 assert.deepEqual(manual.storefront.bestIds,[first]);assert.deepEqual(manual.storefront.slides,initial);
 await save({auto:false,ids:[second],sellerIds:[seller]},400);
 await save({auto:false,ids:[out],sellerIds:[seller]},400);
 // Round 9: manual picks are independent of delivered-unit ranking.
 assert.equal(data.people.find(a=>a.id===fresh).activeSeller,true);
 assert.equal(data.people.find(a=>a.id===inactive).activeSeller,false);
 const picks=await save({auto:false,ids:[freshItem,noSale],sellerIds:[seller,fresh]});
 assert.deepEqual(picks.storefront.bestIds,[freshItem,noSale]);
 const publicData=await request("data");
 assert.deepEqual(publicData.storefront.bestIds,[freshItem,noSale]);
 assert(publicData.list.some(p=>p.id===freshItem&&p.deliveredUnits===0));
 assert(publicData.people.every(a=>!a.email&&!a.phone));
 await save({auto:false,ids:[blocked],sellerIds:[]},400);
 await save({auto:false,ids:[first],sellerIds:[seller]});
 const buyerToken=(await request("login",{email:"buyer@example.test",password:pw,kind:"buyer"})).token;
 await request("review",{id:freshItem,stars:5,body:"Not bought"},buyerToken,400);
 await request("review",{id:first,stars:4,body:"Good"},buyerToken);
 await request("review",{id:first,stars:5,body:"Updated"},buyerToken);
 const mine=(await request("data",{},buyerToken)).reviews.filter(r=>r.own&&r.product===first);
 assert.equal(mine.length,1);assert.equal(mine[0].stars,5);assert.equal(mine[0].body,"Updated");
 console.log("PASS: zero-sale seller and products, seller privacy, delivered-only reviews and editing.");
 await save({auto:true,ids:[],sellerIds:[inactive]},400);
 const home=(await request("data")).storefront;assert.deepEqual(home.bestSellerIds,[seller]);assert.deepEqual(home.bestIds,[first]);
 await request("storefront-placement",{scope:"best",auto:true,ids:[],sellerIds:[other]},sellerToken,403);
 const orderData=await request("data",{},sellerToken);
 assert(orderData.orders.every(o=>o.seller===seller));const o=orderData.orders.find(o=>o.id===purchaseId);
 assert.equal(o.price,499);assert.equal(o.qty,20);assert.equal(o.discount,998);assert.equal(o.qty*o.price-o.discount,8982);assert.equal(o.currentImage,"/photos/0.webp");
 const sections={scope:"sections",sections:home.sections,festivalTitle:home.festivalTitle,festivalCategory:"",marquee:home.marquee,bestEnabled:false,picksEnabled:true,layout:["Trending products","Best sellers","New arrivals"].map(key=>({key,title:key,enabled:key!=="New arrivals",mode:"auto",count:6,ids:[]}))};
 const updated=(await request("storefront-placement",sections,token)).storefront;
 assert.equal(updated.bestEnabled,false);assert.equal(updated.picksEnabled,true);assert.equal(updated.layout[2].enabled,false);assert.deepEqual(updated.bestIds,[first]);
 assert.deepEqual(updated.layout.map(x=>x.key),sections.layout.map(x=>x.key));
 console.log("PASS: section order, visibility, preserving manual selection.");
 await save({auto:true,ids:[],sellerIds:[]});assert.deepEqual((await request("data")).storefront.bestSellerIds,[]);
 console.log("PASS: OTP fails closed without a provider even with demo payment; eligible seller selection persists, legacy scope preserved, manual selection validated, unrelated hero config intact, seller order access and historical price/discount verified.");
}finally{
 proc.kill();await new Promise(resolve=>proc.once("exit",resolve));await rm(temp,{recursive:true,force:true});
}
