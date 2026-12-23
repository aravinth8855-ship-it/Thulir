// Round 11 isolated HTTP integration (does not touch MySQL or send real emails).
import {resolveHeroes} from "../user-website/src/heroSlots.mjs";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";
import {scryptSync,randomBytes} from "node:crypto";
const temp=await mkdtemp(join(tmpdir(),"thulir-round11-"));
const port=41751,base="http://127.0.0.1:"+port;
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
 db.close();
 const token=(await request("login",{email:"admin@example.test",password:pw,kind:"admin"})).token;
 const {storefront}=await request("data",{},token);
 const publish=(slot,productId,settings={},expected=200)=>request("storefront-placement",{
   scope:"campaign",slot,productId,slide:{...storefront.slides[slot],category:""},
   settings:{source:"manual",enabled:true,...settings}
 },token,expected);
 const live=async()=>{
   const {storefront,list}=await request("data");
   return resolveHeroes(storefront,list).slots.map(s=>s.product?.id);
 };
 await publish(0,first);
 await publish(1,second);
 await publish(2,noSale);
 assert.deepEqual(await live(),[first,second,noSale]);
 await publish(1,freshItem);
 assert.deepEqual(await live(),[first,freshItem,noSale]);
 await publish(0,out,{},400);
 await publish(2,blocked,{},400);
 assert.deepEqual(await live(),[first,freshItem,noSale]);
 await publish(0,first,{end:"2024-01-01T00:00:00.000Z"});
 assert.deepEqual(await live(),[freshItem,noSale]);
 await publish(0,first,{end:"",start:""});
 assert.deepEqual(await live(),[first,freshItem,noSale]);
 const {storefront:home,list}=await request("data");
 home.premiumProductIds=home.premiumProductIds.map(String);
 home.heroSettings[1].start=new Date(2000).toISOString();
 home.heroSettings[1].end=new Date(3000).toISOString();
 assert.equal(resolveHeroes(home,list,1000).next,2000);
 assert.equal(resolveHeroes(home,list,2000).slots.length,3);
 assert.equal(resolveHeroes(home,list,3000).slots.length,2);
 assert.equal(resolveHeroes(home,[],2000).slots[0].product,null);
 console.log("PASS Three independent hero publications, product replacement, rejected products, expiry, reactivation, scheduling and fallback.");
}finally{
 proc.kill();await new Promise(resolve=>proc.once("exit",resolve));await rm(temp,{recursive:true,force:true});
}
