// Real HTTP auth integration with a local mock email/SMS relay; no real messages sent.
// Creates a fresh isolated SQLite demo database in a temporary directory.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";
import {randomBytes,scryptSync} from "node:crypto";
const temp=await mkdtemp(join(tmpdir(),"thulir-otp-"));
const messages=[];let failRelay=false;
const relay=createServer(async(req,res)=>{let content="";for await(const c of req)content+=c;
 if(req.headers.authorization!=="Bearer local-test-token"){res.writeHead(401).end();return}
 if(failRelay){res.writeHead(503).end();return}
 messages.push(JSON.parse(content));res.writeHead(200).end("ok");
});
await new Promise(resolve=>relay.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+relay.address().port,port=41739;
const env={...process.env,DB_DRIVER:"sqlite",SEED_DEMO:"false",DEMO_PAYMENT:"true",OTP_LOG_DEMO:"false",NODE_ENV:"test",HOST:"127.0.0.1",PORT:String(port),SMTP_HOST:"",SMTP_FROM:"",SMTP_USER:"",MAIL_RELAY_URL:url+"/email",MAIL_RELAY_TOKEN:"local-test-token",SMS_RELAY_URL:url+"/sms",SMS_RELAY_TOKEN:"local-test-token"};
const server=spawn(process.execPath,[fileURLToPath(new URL("../backend/server.js",import.meta.url))],{cwd:temp,env,stdio:["ignore","pipe","pipe"]});let log="";server.stdout.on("data",s=>log+=s);server.stderr.on("data",s=>log+=s);
const base="http://127.0.0.1:"+port;
async function request(action,body={},expected=200){const res=await fetch(base+"/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await res.json();assert.equal(res.status,expected,JSON.stringify(data));return data}
const code=()=>messages.at(-1).text.match(/\b\d{6}\b/)[0];
try{
 for(let i=0;i<100;i++){try{if((await fetch(base+"/health")).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 const flags=await request("data");assert.deepEqual(flags.otpDelivery,{email:"provider",sms:"provider"});
 const signup={name:"Round six buyer",email:"buyer-round6@example.test",phone:"9876543210",city:"Salem",password:"TestPass!123",confirmPassword:"TestPass!123",kind:"buyer",terms:"on",channel:"email"};
 failRelay=true;const failure=await request("otp",{email:signup.email,channel:"email",purpose:"register",kind:"buyer"},503);assert.match(failure.error,/delivery service unavailable/);failRelay=false;
 await request("otp",{email:signup.email,channel:"email",purpose:"register",kind:"buyer"});assert.equal(messages.length,1);assert.equal(messages[0].to,signup.email);const first=code();
 await request("otp",{email:signup.email,channel:"email",purpose:"register",kind:"buyer"});assert.equal(messages.length,1);
 await request("register",{...signup,otp:first==="000000"?"111111":"000000"},400);
 const registered=await request("register",{...signup,otp:first});assert(registered.token);
 await request("otp",{email:signup.email,channel:"email",purpose:"login",kind:"buyer"});assert((await request("otp-login",{email:signup.email,channel:"email",kind:"buyer",otp:code()})).token);
 await request("otp-login",{email:signup.email,channel:"email",kind:"buyer",otp:code()},400);
 await request("otp",{email:signup.email,channel:"email",purpose:"reset",kind:"buyer"});await request("reset-password",{email:signup.email,channel:"email",password:"NewPass!1234",otp:code()});
 assert((await request("login",{email:signup.email,password:"NewPass!1234",kind:"buyer"})).token);
 const sms={...signup,email:"buyer-sms-round6@example.test",phone:"9876543211",channel:"sms"};
 await request("otp",{phone:sms.phone,channel:"sms",purpose:"register",kind:"buyer"});assert.equal(messages.at(-1).to,"+91"+sms.phone);
 assert((await request("register",{...sms,otp:code()})).token);
 await request("otp",{phone:sms.phone,channel:"sms",purpose:"login",kind:"buyer"});assert((await request("otp-login",{phone:sms.phone,channel:"sms",kind:"buyer",otp:code()})).token);
 // Legacy accounts can have an account_contacts row with an unset verification
 // flag. Sign-in OTP itself is the ownership check and must still be delivered.
 const db=new DatabaseSync(join(temp,"thulir-demo.sqlite"));
 const addLegacy=(name,email,kind,phone)=>{
   const salt=randomBytes(16).toString("hex"),password=salt+":"+scryptSync("LegacyPass!123",salt,64).toString("hex");
   const result=db.prepare("INSERT INTO accounts(name,email,password,kind,brand,city,status,story,address) VALUES(?,?,?,?,?,?,?,?,?)").run(name,email,password,kind,kind==="seller"?name:"","Salem","Approved","Legacy test account","");
   db.prepare("INSERT INTO account_contacts(account,phone,emailVerified,phoneVerified) VALUES(?,?,0,0)").run(Number(result.lastInsertRowid),phone);
 };
 addLegacy("Legacy buyer","legacy-buyer@example.test","buyer","9876543213");
 addLegacy("Legacy seller","legacy-seller@example.test","seller","9876543214");
 db.close();
 await request("otp",{email:"legacy-buyer@example.test",channel:"email",purpose:"login",kind:"buyer"});
 assert.equal(messages.at(-1).to,"legacy-buyer@example.test");
 assert((await request("otp-login",{email:"legacy-buyer@example.test",channel:"email",kind:"buyer",otp:code()})).token);
 await request("otp",{email:"legacy-seller@example.test",channel:"email",purpose:"login",kind:"seller"});
 assert.equal(messages.at(-1).to,"legacy-seller@example.test");
 assert((await request("otp-login",{email:"legacy-seller@example.test",channel:"email",kind:"seller",otp:code()})).token);
 assert(!log.includes("LOCAL TEST OTP"));
 console.log("PASS: configured providers used even with demo payments; relay failure, resend cooldown, wrong OTP, registration, buyer/seller OTP login including legacy unverified contacts, single use, password reset, SMS signup and login.");
}finally{server.kill();await new Promise(resolve=>server.once("exit",resolve));await new Promise(resolve=>relay.close(resolve));await rm(temp,{recursive:true,force:true});}
