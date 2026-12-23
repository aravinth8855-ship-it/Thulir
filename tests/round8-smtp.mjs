// SMTP integration using a loopback-only fake mail server. No external emails.
import assert from "node:assert/strict";
import {createServer} from "node:net";
import {spawn} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
const temp=await mkdtemp(join(tmpdir(),"thulir-smtp-"));
const messages=[];let rejectMail=false;
const fake=createServer(socket=>{
 let buffer="",dataMode=false,content=[];
 socket.setEncoding("utf8");socket.write("220 localhost test SMTP\r\n");
 socket.on("data",chunk=>{buffer+=chunk;let pos;
 while((pos=buffer.indexOf("\r\n"))>=0){
   const line=buffer.slice(0,pos);buffer=buffer.slice(pos+2);
   if(dataMode){if(line==="."){messages.push(content.join("\n"));content=[];dataMode=false;socket.write("250 Message received\r\n")}else content.push(line);continue}
   const cmd=line.toUpperCase();
   if(cmd.startsWith("EHLO")||cmd.startsWith("HELO"))socket.write("250-localhost\r\n250 AUTH PLAIN\r\n");
   else if(cmd.startsWith("AUTH PLAIN"))socket.write("235 Authentication accepted\r\n");
   else if(cmd.startsWith("MAIL FROM")||cmd.startsWith("RSET"))socket.write("250 OK\r\n");
   else if(cmd.startsWith("RCPT TO"))socket.write(rejectMail?"550 Mailbox unavailable\r\n":"250 OK\r\n");
   else if(cmd==="DATA"){dataMode=true;socket.write("354 End with dot\r\n")}
   else if(cmd==="QUIT"){socket.end("221 Bye\r\n")}
   else socket.write("250 OK\r\n");
 }
 });
 socket.on("error",()=>{});
});
await new Promise(r=>fake.listen(0,"127.0.0.1",r));
const port=41749,base="http://127.0.0.1:"+port;
const env={...process.env,DB_DRIVER:"sqlite",SEED_DEMO:"false",DEMO_PAYMENT:"true",OTP_LOG_DEMO:"true",NODE_ENV:"test",HOST:"127.0.0.1",PORT:String(port),SMTP_HOST:"127.0.0.1",SMTP_PORT:String(fake.address().port),SMTP_SECURE:"false",SMTP_USER:"test@example.test",SMTP_PASSWORD:"smtp-test-only",SMTP_FROM:"test@example.test",MAIL_RELAY_URL:"",MAIL_RELAY_TOKEN:"",SMS_RELAY_URL:"",SMS_RELAY_TOKEN:""};
const proc=spawn(process.execPath,[fileURLToPath(new URL("../backend/server.js",import.meta.url))],{cwd:temp,env,stdio:["ignore","pipe","pipe"]});let log="";proc.stdout.on("data",s=>log+=s);proc.stderr.on("data",s=>log+=s);
async function request(action,body={},expected=200){const r=await fetch(base+"/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,expected,JSON.stringify(d));return d}
try{
 let ready=false;
 for(let i=0;i<100;i++){try{if((await fetch(base+"/health")).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert(ready,log);
 const flags=await request("data");assert.equal(flags.otpDelivery.email,"provider");assert.equal(flags.emailEnabled,true);
 const v={email:"seller-smtp@example.test",phone:"9876543212",name:"SMTP seller",kind:"seller",brand:"Test brand",city:"Salem",category:"Bangles",locality:"Test locality",pin:"636001",story:"Test story",password:"TestPass!123",confirmPassword:"TestPass!123",terms:"on",channel:"email"};
 const payload={email:v.email,channel:"email",purpose:"register",kind:"seller"};
 rejectMail=true;await request("otp",payload,503);rejectMail=false;
 await request("otp",payload);assert.equal(messages.length,1);assert.match(messages[0],/To: seller-smtp@example.test/);
 const code=messages[0].match(/code is (\d{6})/)[1];assert(code);await request("register",{...v,otp:code==="100001"?"100002":"100001"},400);
 const registered=await request("register",{...v,otp:code});assert(registered.onboardingToken);assert(registered.pending);
 assert(!log.includes("LOCAL TEST OTP"));
 console.log("PASS: SMTP takes precedence over explicit demo flag, failed delivery reported, actual SMTP message delivered to local mock, verified seller registration proceeds to plan stage.");
}finally{proc.kill();await new Promise(r=>proc.once("exit",r));await new Promise(r=>fake.close(r));await rm(temp,{recursive:true,force:true});}
