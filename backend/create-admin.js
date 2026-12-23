import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { one, sql, transaction } from "./database.js";
const email=(process.argv[2]||process.env.ADMIN_EMAIL||"").trim().toLowerCase();
if(!/^\S+@\S+\.\S+$/.test(email)||email.endsWith("@thulir.test"))throw Error("Usage: npm run admin:create -- your-real-email@example.com");
const password=randomBytes(18).toString("base64url");
await transaction(async()=>{
 if(await one("SELECT id FROM accounts WHERE email=?",[email]))throw Error("Email already registered. Use a new administrator email.");
 const account=await sql("INSERT INTO accounts(name,email,password,kind,brand,city,status,story,address) VALUES(?,?,?,?,?,?,?,?,?)",["Administrator",email,bcrypt.hashSync(password,12),"admin","","","Approved","",""]);
 await sql("INSERT INTO admin_security(account,mustChange) VALUES(?,?)",[account.insertId,1]);
});
console.log("Admin email:",email);console.log("Temporary password (shown once):",password);console.log("Change password on first login.");process.exit(0);
