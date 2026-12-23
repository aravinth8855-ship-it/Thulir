import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { randomUUID, randomInt, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { one, sql, transaction, hash, verifyPassword, getCategories } from "./database.js";
import { saveImage, optimizeImage, savePromotionImage } from "./services/media.js";
import bcrypt from "bcryptjs";
import { defaults, storefrontInput, delivery, metadataInput } from "./services/storefront.js";
import nodemailer from "nodemailer";
import { publicEmailImage } from "./services/email-assets.js";
const app = express();
const origins = process.env.CLIENT_ORIGINS?.split(",").map((value) =>
  value.trim(),
);
const port = Number(process.env.PORT || 4000);
const production = process.env.NODE_ENV === "production";
const demoPayment = !production && process.env.DEMO_PAYMENT === "true";
if (production && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || !origins?.length)) throw Error("Production requires JWT_SECRET (32+ characters) and CLIENT_ORIGINS");
app.disable("x-powered-by");
if(production&&process.env.DB_DRIVER==="sqlite")throw Error("Production requires MySQL");
if(process.env.TRUST_PROXY_HOPS){const hops=Number(process.env.TRUST_PROXY_HOPS);if(!Number.isInteger(hops)||hops<1||hops>3)throw Error("Invalid TRUST_PROXY_HOPS");app.set("trust proxy",hops);}
const secretFile=demoPayment?".secret.demo":".secret";
if (!production && !existsSync(secretFile))
  writeFileSync(secretFile, randomUUID()+randomUUID(), { mode: 0o600 });
const key = (demoPayment?null:process.env.JWT_SECRET) || readFileSync(secretFile, "utf8");
const requireOtp=true;
// Keep payment testing independent of OTP transport. Explicit console mode is
// development-only, independent of demo payments, and never overrides a configured provider.
const demoOtp=!production && process.env.OTP_LOG_DEMO==="true";
const smtpUser=(process.env.SMTP_USER||"").trim(),smtpPassword=String(process.env.SMTP_PASSWORD||""),smtpHost=(process.env.SMTP_HOST||(!process.env.MAIL_RELAY_URL&&smtpUser&&smtpPassword?"smtp.gmail.com":"")).trim();
// Gmail SMTP should send from the authenticated mailbox; an unrelated SMTP_FROM may be an unverified alias and can be rejected or rewritten.
const smtpFrom=(smtpHost.toLowerCase()==="smtp.gmail.com"&&smtpUser?smtpUser:(process.env.SMTP_FROM||smtpUser)).trim(),smtpPort=Number(process.env.SMTP_PORT||587);
const smtp=smtpHost&&smtpFrom&&(smtpHost.toLowerCase()==="smtp.gmail.com"?smtpUser&&smtpPassword.trim():!smtpUser||smtpPassword.trim())&&Number.isInteger(smtpPort)&&smtpPort>0&&smtpPort<=65535 ? nodemailer.createTransport({connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000,host:smtpHost,port:smtpPort,secure:process.env.SMTP_SECURE===undefined?smtpPort===465:process.env.SMTP_SECURE==="true",...(smtpUser?{auth:{user:smtpUser,pass:smtpHost.toLowerCase()==="smtp.gmail.com"?String(process.env.SMTP_PASSWORD||"").replace(/\s/g,""):process.env.SMTP_PASSWORD}}:{})}) : null;
const emailRelay=!!(process.env.MAIL_RELAY_URL&&process.env.MAIL_RELAY_TOKEN);
const smsEnabled=!!(process.env.SMS_RELAY_URL&&process.env.SMS_RELAY_TOKEN);
const emailConsole=demoOtp&&!smtp&&!emailRelay,smsConsole=demoOtp&&!smsEnabled;
const emailEnabled=!!(smtp||emailRelay||emailConsole);
if(emailConsole)console.log("[THULIR OTP] Email: local console mode (no email is sent).");
else if(!emailEnabled)console.warn("[THULIR OTP] Email provider not configured. Configure SMTP or the mail relay in backend/.env.");
else console.log("[THULIR OTP] Email: "+(smtp?"SMTP":"relay"));
if(smtp&&!emailConsole) smtp.verify().then(()=>console.log("[THULIR SMTP] Connection verified"),err=>console.error("[THULIR SMTP] Startup check failed",{code:err.code,responseCode:err.responseCode,command:err.command}));
if(production&&(!emailEnabled||demoOtp))throw Error("Production requires SMTP or email relay configuration");
if(production&&emailRelay&&!process.env.MAIL_RELAY_URL.startsWith("https://"))throw Error("Production email relay requires HTTPS");
if(production&&smsEnabled&&!process.env.SMS_RELAY_URL.startsWith("https://"))throw Error("Production SMS relay requires HTTPS");
const phoneNumber=v=>{const phone=String(v||"").replace(/[\s-]/g,"").replace(/^\+91/,"");check(/^[6-9][0-9]{9}$/.test(phone),"Enter a valid 10-digit Indian mobile number");return "+91"+phone;};
const isDemo=a=>a?.email?.endsWith("@thulir.test");
const rotateCredential=async id=>{await sql("DELETE FROM credential_versions WHERE account=?",[id]);const version=randomUUID();await sql("INSERT INTO credential_versions(account,version) VALUES(?,?)",[id,version]);return version;};
const versionFor=async(id)=>(await one("SELECT version FROM credential_versions WHERE account=?",[id]))?.version || "";
function codeDigest(email,purpose,code){return createHmac("sha256",key).update(email+"|"+purpose+"|"+code).digest("hex");}
async function deliverCode(target,code,purpose,channel){
 const message=`Your THULIR ${purpose} code is ${code}. It expires in 5 minutes. Do not share it.`;
 const purposeLabel=String(purpose||"verification").replace(/[-_]/g," ").replace(/\b\w/g,c=>c.toUpperCase());
 const html=`<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f7f1eb;font-family:Arial,Helvetica,sans-serif;color:#351d27"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#fffdfa;border:1px solid #eadde0;border-radius:18px;overflow:hidden"><tr><td style="padding:26px 30px;background:#68152f;color:#fff"><div style="font-size:27px;font-weight:700;letter-spacing:-1px">THULIR<span style="color:#d3b17a">.</span></div><div style="margin-top:7px;font-size:11px;letter-spacing:2px;color:#f4dfe5">SECURE ACCOUNT ACCESS</div></td></tr><tr><td style="padding:32px 30px 28px"><p style="margin:0 0 8px;color:#8a3150;font-size:12px;font-weight:700;letter-spacing:1.4px">${esc(purposeLabel.toUpperCase())}</p><h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;color:#421126">Your verification code</h1><p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#6e5c62">Use the secure code below to continue to your THULIR account.</p><div style="padding:18px 12px;text-align:center;background:#f8edf0;border:1px solid #eedde2;border-radius:12px"><div style="font-size:32px;line-height:1.2;font-weight:700;letter-spacing:9px;color:#701831">${esc(code)}</div></div><p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#75666a">This code expires in <strong>5 minutes</strong>. For your security, never share this code with anyone.</p><p style="margin:24px 0 0;padding-top:18px;border-top:1px solid #eee4e5;font-size:12px;line-height:1.6;color:#96878b">If you did not request this code, you can safely ignore this email.</p></td></tr><tr><td style="padding:16px 30px;background:#fbf5f1;color:#927f84;font-size:11px">© THULIR · Thoughtful finds, trusted shopping.</td></tr></table></body></html>`;
 if(channel==="email"?emailConsole:smsConsole){console.log("LOCAL TEST OTP",target,purpose,code);return;}
 if(channel==="email"&&smtp){try{const result=await smtp.sendMail({from:smtpFrom,to:target,subject:"THULIR verification code",text:message,html});if(!result.accepted?.length)throw Object.assign(Error("Recipient not accepted"),{code:"EENVELOPE"});return;}catch(err){const code=String(err.code||"UNKNOWN");console.error("[THULIR SMTP]",{code,responseCode:err.responseCode,command:err.command});const message=code==="EAUTH"||err.responseCode===535?"Email authentication failed. Check Gmail address and App Password in backend/.env.":["ETIMEDOUT","ECONNECTION","ESOCKET","EDNS"].includes(code)?"Cannot connect to email server. Check internet, SMTP host/port and firewall.":"Email delivery failed. Check backend SMTP diagnostic.";throw Object.assign(Error(message),{status:503});}}
 const url=channel==="sms"?process.env.SMS_RELAY_URL:process.env.MAIL_RELAY_URL, token=channel==="sms"?process.env.SMS_RELAY_TOKEN:process.env.MAIL_RELAY_TOKEN;
 check(url&&token,channel==="sms"?"SMS service is not configured":"Email service is not configured",503);
 try{
   const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({to:target,subject:"THULIR verification code",text:message,...(channel==="email"?{html}:{})}),signal:AbortSignal.timeout(8000)});
   if(!res.ok)throw Error("Relay returned "+res.status);
 }catch(err){console.error("[THULIR OTP] Relay delivery failed",{channel,error:err.name});throw Object.assign(Error("Verification delivery service unavailable. Check the configured "+channel+" relay and try again."),{status:503});}
}
async function verifyCode(email,purpose,code){
  const row=await one("SELECT * FROM email_codes WHERE email=? AND purpose=?",[email,purpose]);
  if(!row||row.attempts<=0||Date.parse(row.expires)<Date.now())return false;
  const digest=codeDigest(email,purpose,String(code||""));
  if(!timingSafeEqual(Buffer.from(digest),Buffer.from(row.digest))){await sql("UPDATE email_codes SET attempts=attempts-1 WHERE id=?",[row.id]);return false;}
  await sql("DELETE FROM email_codes WHERE id=?",[row.id]);return true;
}
// Razorpay webhooks: raw body is required for signature verification, so this route is registered before express.json.
app.post("/webhooks/razorpay", express.raw({ type: "*/*", limit: "1mb" }), (req, res) => handleRazorpayWebhook(req, res));
app.use(
  cors({ origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (origins?.includes(origin)) return callback(null, true);
    if (!production) {
      try {
        const url = new URL(origin);
        const host = url.hostname.toLowerCase();
        const parts = host.split(".").map(Number);
        const privateIPv4 = parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255) &&
          (parts[0] === 10 || parts[0] === 127 || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31));
        const localHost = ["localhost", "127.0.0.1", "::1"].includes(host) || host.endsWith(".localhost") || host.endsWith(".local");
        if (url.protocol === "http:" && (privateIPv4 || localHost) && ["3000", "3001", "3002"].includes(url.port)) return callback(null, true);
      } catch {}
    }
    return callback(new Error("Origin is not allowed by THULIR CORS policy"));
  } }),
  express.json({ limit: "30mb" }),
);
app.use((_req,res,next)=>{ res.set("X-Content-Type-Options","nosniff"); res.set("Referrer-Policy","strict-origin-when-cross-origin");res.set("X-Frame-Options","DENY");if(production)res.set("Strict-Transport-Security","max-age=31536000"); next(); });
app.use(["/data","/login","/register","/otp","/otp-login","/reset-password","/api/auth/otp/email","/api/auth/otp/sms","/api/auth/otp/resend","/api/auth/otp/verify","/quote","/checkout","/image-preview"],(_req,res,next)=>{res.set("Cache-Control","no-store");next();});
app.use("/photos", express.static("photos", {dotfiles:"deny", maxAge:"1d"}));
// Some legacy uploads retained only their catalogue thumbnail.
app.use("/photos",express.static("photos/thumbs",{dotfiles:"deny",maxAge:"5m"}));
app.use(rateLimit({windowMs:60000,limit:240}));
app.use(["/subscribe","/contact"],rateLimit({windowMs:60000,limit:12}));
// Public seller-onboarding policy acceptance is registered before dynamic
// action routes. A newly verified seller uses this short-lived token; a normal
// seller login token is intentionally not required.
const acceptSellerPolicyRoute = (req, res) => {
  serialDb(() => acceptSellerOnboardingPolicies(req.body || {}))
    .then(data => res.json(data))
    .catch(err => {
      if (!err.status) console.error("Seller policy acceptance failed:", err);
      res.status(err.status || 500).json({ error: err.status ? err.message : "Request failed" });
    });
};
app.post("/seller-policy-accept", acceptSellerPolicyRoute);
app.post("/api/seller-policy-accept", acceptSellerPolicyRoute);
app.use(["/login", "/register", "/reset-password", "/otp", "/otp-login", "/seller-subscription-session", "/subscription-order", "/subscription-verify", "/subscription-reconcile", "/subscription-demo"], rateLimit({ windowMs: 60000, limit: 15 }));
function check(condition, message = "Access denied", status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function str(v, n = 100) {
  check(
    typeof v === "string" && v.trim().length && v.length <= n,
    "Check all required fields and lengths",
  );
  return v.trim();
}
function number(v, min = 1, max = 10000000) {
  check(
    Number.isInteger(+v) && +v >= min && +v <= max,
    "Invalid quantity or amount",
  );
  return +v;
}
function clean(u) {
  if (!u) return null;
  const { password, ...data } = u;
  return data;
}
const UNPAID_HOLD_MINUTES = 30;
const paidOrderResponse = (row) => ({ ok: true, repeated: row.status === "Paid", status: row.status });
async function releaseStock(lines) {
  for (const line of lines) {
    const legacy = await one("SELECT sizeLabel,variantGroup FROM product_metadata WHERE product=?", [line.product]);
    let size = String(line.size || "").trim();
    if (!size && legacy?.sizeLabel) {
      // Older purchases did not store size. New inventory rows are preferred;
      // legacy variant-group SKUs restore their own product stock only.
      if (await one("SELECT id FROM product_sizes WHERE product=? AND size=?", [line.product, legacy.sizeLabel]) || legacy.variantGroup) size = legacy.sizeLabel;
    }
    if (size) {
      const existing = await one("SELECT id FROM product_sizes WHERE product=? AND size=?", [line.product, size]);
      if (existing) {
        await sql("UPDATE product_sizes SET quantity=quantity+? WHERE product=? AND size=?", [line.qty, line.product, size]);
      } else if (!(legacy?.variantGroup && legacy?.sizeLabel === size)) {
        // A seller may have removed a size while a payment was pending. Keep
        // the reservation reversible rather than silently losing the stock.
        await sql("INSERT INTO product_sizes(product,size,quantity) VALUES(?,?,?)", [line.product, size, line.qty]);
      }
    }
    await sql("UPDATE products SET stock=stock+? WHERE id=?", [line.qty, line.product]);
  }
}
// Closes an unpaid product order once. Stock is released only by the caller that wins the transition.
async function closeUnpaidOrder(row, status, reason = "") {
  const result = await sql("UPDATE product_payments SET status=?,failureReason=? WHERE id=? AND status='Created'", [status, String(reason).slice(0, 150), row.id]);
  if (result.affectedRows !== 1) return false;
  await releaseStock(JSON.parse(row.snapshot).lines);
  return true;
}
async function sweepUnpaidOrders() {
  const cutoff = new Date(Date.now() - UNPAID_HOLD_MINUTES * 60000).toISOString();
  for (const row of await sql("SELECT * FROM product_payments WHERE status='Created' AND created<?", [cutoff]))
    await closeUnpaidOrder(row, "Expired", "Payment not completed in time");
}
async function createProductOrder(u, b) {
  check(!demoPayment, "Demo payments are not available for product orders", 403);
  check(!b.paymentMethod || b.paymentMethod === "online", "Online payment is required");
  await sweepUnpaidOrders();
  const requestKey = str(b.requestKey, 80) || randomUUID();
  const existing = await one("SELECT * FROM product_payments WHERE buyer=? AND requestKey=?", [u.id, requestKey]);
  if (existing) {
    if (existing.status === "Created") return { orderId: existing.providerOrder, amount: existing.amount, keyId: process.env.RAZORPAY_KEY_ID, name: u.name, email: u.email, requestKey };
    return paidOrderResponse(existing);
  }
  const address = b.recipient ? [str(b.recipient,100),phoneNumber(b.phone),str(b.street,140),String(b.area||"").slice(0,80),str(b.city,80),str(b.state,80),str(b.addressType,20)].join(", ") : str(b.address,500);
  check(address, "Add a delivery address");
  if (b.recipient) {
    check(b.terms === "on", "Accept checkout terms");
    for (const p of await sql("SELECT code,version FROM policies WHERE code IN ('terms','privacy','returns','shipping')"))
      await sql("INSERT INTO policy_acceptances(account,code,version,context,created) VALUES(?,?,?,?,?)", [u.id, p.code, p.version, "checkout", new Date().toISOString()]);
  }
  // Prices and discounts are always recalculated on the server; the client total is only compared.
  const quote = await cartQuote(u, b.code, b.buyProduct, b.buyQty, b.buySize);
  check(b.total === quote.total, "Price changed. Refresh before ordering.");
  const rate = (await one("SELECT commissionRate FROM platform_config LIMIT 1")).commissionRate;
  const lines = [];
  let allocated = 0;
  for (const [i, item] of quote.items.entries()) {
    const p = item.p, gross = p.price * item.qty;
    const discount = i === quote.items.length - 1 ? quote.discount - allocated : Math.floor(quote.discount * gross / quote.subtotal);
    allocated += discount;
    const commission = Math.floor((gross - discount) * rate / 100);
    // The final stock reservation is committed together with the pending
    // payment row below. cartQuote is advisory; these conditional updates are
    // the authoritative anti-oversell check under concurrent checkouts.
    const variant = [item.size || p.sizeLabel, p.colourLabel].filter(Boolean).join(" / ");
    const suffix = variant ? " · " + variant : "";
    lines.push({ product: p.id, seller: p.seller, qty: item.qty, size: item.size || "", price: p.price, title: p.title.slice(0, 160 - suffix.length) + suffix, image: p.image, discount, commission });
  }
  // Razorpay amounts are in paise; product prices are whole rupees.
  const amount = quote.total * 100;
  check(amount > 0, "Invalid order total");
  const order = await razor("orders", { amount, currency: "INR", receipt: requestKey.slice(0, 40) });
  check(order.id && order.amount === amount && order.currency === "INR", "Invalid payment order", 502);
  const snapshot = JSON.stringify({ lines, address, saveAddress: !b.recipient || !!b.saveAddress, buyProduct: !!b.buyProduct });
  // This endpoint already runs inside the request's DB transaction. Reserve
  // only after the provider accepts the payment order: an exception from the
  // provider occurs before any stock changes, and a later DB error rolls back
  // both size and aggregate stock updates together with the pending payment.
  for (const item of quote.items) {
    if (item.sizeInventory) {
      const sizeReserved = await sql("UPDATE product_sizes SET quantity=quantity-? WHERE product=? AND size=? AND quantity>=?", [item.qty, item.p.id, item.size, item.qty]);
      check(sizeReserved.affectedRows === 1, "That size is no longer available. Refresh your bag.");
    }
    const totalReserved = await sql("UPDATE products SET stock=stock-? WHERE id=? AND stock>=?", [item.qty, item.p.id, item.qty]);
    check(totalReserved.affectedRows === 1, "Stock changed. Refresh your bag.");
  }
  await sql("INSERT INTO product_payments(buyer,requestKey,providerOrder,paymentMode,paymentMethod,amount,subtotal,discount,coupon,snapshot,status,created,paidAt,failureReason) VALUES(?,?,?,?,?,?,?,?,?,?,'Created',?,'','')", [u.id, requestKey, order.id, paymentMode, "online", amount, quote.subtotal, quote.discount, quote.code, snapshot, new Date().toISOString()]);
  return { orderId: order.id, amount, keyId: process.env.RAZORPAY_KEY_ID, name: u.name, email: u.email, requestKey };
}
// Creates paid purchases only after a verified capture. Returns false if already finalised.
async function finalizeProductPayment(row, payment) {
  check(payment && payment.status === "captured" && payment.order_id === row.providerOrder && Number(payment.amount) === row.amount && payment.currency === "INR", "Payment not captured yet. Check again shortly.");
  const now = new Date().toISOString();
  const marked = await sql("UPDATE product_payments SET status='Paid',providerPayment=?,paidAt=? WHERE id=? AND status='Created'", [payment.id, now, row.id]);
  if (marked.affectedRows !== 1) {
    // Money was captured after the order was closed. Keep the record and flag it for admin refund review.
    await sql("UPDATE product_payments SET providerPayment=?,failureReason=? WHERE id=? AND status IN ('Cancelled','Expired','Failed') AND providerPayment IS NULL", [payment.id, "Captured after checkout closed. Review refund.", row.id]);
    const current = await one("SELECT status FROM product_payments WHERE id=?", [row.id]);
    return current.status === "Paid" ? false : "late";
  }
  const snapshot = JSON.parse(row.snapshot);
  for (const line of snapshot.lines) {
    const inserted = await sql("INSERT INTO purchases(buyer,seller,product,title,image,price,qty,size,address,status,created,paymentId) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", [row.buyer, line.seller, line.product, line.title, line.image, line.price, line.qty, line.size || "", snapshot.address, "Placed", now, row.id]);
    await sql("INSERT INTO order_finance(purchase,discount,commission,coupon) VALUES(?,?,?,?)", [inserted.insertId, line.discount, line.commission, row.coupon]);
    const gross = line.price * line.qty;
    const payable = gross - line.discount - line.commission;
    await sql("INSERT INTO seller_payouts(purchase,seller,gross,commission,payable,status,created,updated) VALUES(?,?,?,?,?,?,?,?)", [inserted.insertId, line.seller, gross, line.commission, payable, "Pending", now, now]);
    await notifySeller(line.seller, "New order", "Order #" + inserted.insertId + ": " + line.title + " x " + line.qty + " has been paid.");
  }
  if (row.coupon) await sql("INSERT INTO coupon_redemptions(code,buyer,created) VALUES(?,?,?)", [row.coupon, row.buyer, now]);
  if (snapshot.saveAddress) await sql("UPDATE accounts SET address=? WHERE id=?", [snapshot.address, row.buyer]);
  if (!snapshot.buyProduct) {
    await sql("DELETE FROM cart WHERE buyer=?", [row.buyer]);
    await sql("DELETE FROM cart_sizes WHERE buyer=?", [row.buyer]);
  }
  return true;
}
async function verifyProductOrder(u, b) {
  const row = await one("SELECT * FROM product_payments WHERE buyer=? AND providerOrder=?", [u.id, str(b.razorpay_order_id, 80)]);
  check(row, "Order not found");
  if (row.status === "Paid") return { ok: true, repeated: true, status: "Paid" };
  check(row.status === "Created", "This checkout is closed. Refresh your bag and try again.");
  const paymentId = str(b.razorpay_payment_id, 80);
  check(/^pay_[A-Za-z0-9]+$/.test(paymentId), "Invalid payment reference");
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "").update(row.providerOrder + "|" + paymentId).digest("hex");
  const signature = String(b.razorpay_signature || "");
  check(/^[a-f0-9]{64}$/.test(signature) && timingSafeEqual(Buffer.from(expected), Buffer.from(signature)), "Invalid payment signature");
  const payment = await razor("payments/" + paymentId);
  await finalizeProductPayment(row, payment);
  return { ok: true, status: "Paid" };
}
async function cancelProductOrder(u, b) {
  const row = await one("SELECT * FROM product_payments WHERE buyer=? AND providerOrder=?", [u.id, str(b.razorpay_order_id, 80)]);
  check(row, "Order not found");
  await closeUnpaidOrder(row, "Cancelled", "Checkout closed before payment");
  const current = await one("SELECT status FROM product_payments WHERE id=?", [row.id]);
  return { ok: true, status: current.status };
}
// Webhook processing. Each event is recorded once; retries are ignored.
async function processWebhookEvent(eventId, event) {
  if (await one("SELECT id FROM payment_webhook_events WHERE eventId=?", [eventId])) return "duplicate";
  const entity = event.payload?.payment?.entity;
  const orderId = String(entity?.order_id || "");
  await sql("INSERT INTO payment_webhook_events(eventId,eventType,providerOrder,received,outcome) VALUES(?,?,?,?,?)", [eventId, String(event.event || "").slice(0, 60), orderId.slice(0, 80), new Date().toISOString(), "received"]);
  if (!entity || !orderId) return "ignored";
  const productRow = await one("SELECT * FROM product_payments WHERE providerOrder=?", [orderId]);
  if (productRow) {
    if (event.event === "payment.captured") {
      // Re-fetch from Razorpay rather than trusting the event body alone.
      return String(await finalizeProductPayment(productRow, await razor("payments/" + entity.id)));
    }
    // A failed attempt does not close the order: Razorpay allows a retry on the same order.
    if (event.event === "payment.failed") await sql("UPDATE product_payments SET failureReason=? WHERE id=? AND status='Created'", [String(entity.error_description || "Payment failed").slice(0, 150), productRow.id]);
    return "product";
  }
  const sub = await one("SELECT * FROM subscription_orders WHERE providerOrder=?", [orderId]);
  if (!sub) return "unmatched";
  if (event.event === "payment.captured") {
    const payment = await razor("payments/" + entity.id);
    check(payment.status === "captured" && payment.order_id === sub.providerOrder && payment.amount === sub.amount && payment.currency === "INR", "Payment not captured yet");
    const now = new Date().toISOString(), expires = new Date(Date.now() + sub.days * 86400000).toISOString();
    await sql("UPDATE subscription_orders SET status='Paid',providerPayment=?,paidAt=?,expires=? WHERE id=? AND status='Created'", [payment.id, now, expires, sub.id]);
    return "subscription";
  }
  return "ignored";
}
async function handleRazorpayWebhook(req, res) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    check(secret, "Webhook not configured", 503);
    check(Buffer.isBuffer(req.body), "Invalid body");
    const signature = String(req.get("x-razorpay-signature") || "");
    const expected = createHmac("sha256", secret).update(req.body).digest("hex");
    check(/^[a-f0-9]{64}$/.test(signature) && timingSafeEqual(Buffer.from(expected), Buffer.from(signature)), "Invalid webhook signature", 400);
    const eventId = String(req.get("x-razorpay-event-id") || "").slice(0, 80);
    check(eventId, "Missing event id", 400);
    const event = JSON.parse(req.body.toString("utf8"));
    const job = queue.then(() => transaction(() => processWebhookEvent(eventId, event)));
    queue = job.catch(() => {});
    res.json({ ok: true, outcome: await job });
  } catch (err) {
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({ error: err.status ? err.message : "Request failed" });
  }
}
async function paymentsReport() {
  const lines = await sql("SELECT pu.id AS orderId,pu.title AS product,pu.price,pu.qty,pp.providerOrder,pp.providerPayment,pp.paymentMode,pp.paymentMethod,pp.paidAt AS date,pp.status AS paymentStatus,a.name AS customer,a.email AS customerEmail,COALESCE(s.brand,ds.brand) AS seller,pu.seller AS sellerId,f.discount,f.commission,sp.status AS payoutStatus,sp.payable,sp.id AS payoutId,sp.paidAt AS clearedAt,sp.reference AS reference,sp.method AS settlementMethod,ba.holder AS holder,ba.bankName AS bankName,ba.accountNumber AS accountNumber,ba.ifsc AS ifsc,COALESCE(s.email,ds.email) AS sellerEmail,COALESCE(c.phone,ds.phone) AS sellerPhone FROM purchases pu JOIN product_payments pp ON pp.id=pu.paymentId JOIN accounts a ON a.id=pp.buyer LEFT JOIN accounts s ON s.id=pu.seller LEFT JOIN deleted_sellers ds ON ds.account=pu.seller LEFT JOIN seller_bank_accounts ba ON ba.account=pu.seller LEFT JOIN account_contacts c ON c.account=pu.seller LEFT JOIN order_finance f ON f.purchase=pu.id LEFT JOIN seller_payouts sp ON sp.purchase=pu.id ORDER BY pu.id DESC LIMIT 1000");
  const attempts = await sql("SELECT pp.id,pp.providerOrder,pp.status,pp.amount,pp.created AS date,pp.failureReason,a.name AS customer,a.email AS customerEmail FROM product_payments pp JOIN accounts a ON a.id=pp.buyer WHERE pp.status<>'Paid' ORDER BY pp.id DESC LIMIT 500");
  const subs = await sql("SELECT so.id,so.providerOrder,so.providerPayment,so.planName,so.amount,so.status,so.created,so.paidAt,so.expires,so.paymentMode,COALESCE(a.name,ds.name) AS customer,COALESCE(a.email,ds.email) AS customerEmail FROM subscription_orders so LEFT JOIN accounts a ON a.id=so.account LEFT JOIN deleted_sellers ds ON ds.account=so.account ORDER BY so.id DESC LIMIT 1000");
  const counts = Object.fromEntries((await sql("SELECT status,COUNT(*) AS n FROM product_payments GROUP BY status")).map((r) => [r.status, Number(r.n)]));
  const now = Date.now();
  const productLines = lines.map((r) => {
    const gross = Number(r.price) * Number(r.qty);
    return { ...r, gross, discount: Number(r.discount || 0), commission: Number(r.commission || 0), payable: Number(r.payable || 0), payoutStatus: r.payoutStatus || "Pending" };
  });
  const subscriptions = subs.map((r) => ({
    id: r.id, providerOrder: r.providerOrder, providerPayment: r.providerPayment, customer: r.customer, customerEmail: r.customerEmail,
    plan: r.planName, amount: Math.round(r.amount / 100), paymentStatus: r.status, paidAt: r.paidAt, date: r.paidAt || r.created, start: r.paidAt, expires: r.expires, paymentMode: r.paymentMode,
    subscriptionStatus: r.status === "Paid" ? (Date.parse(r.expires) > now ? "Active" : "Expired") : r.status === "Created" ? "Pending" : r.status,
  }));
  const productAttempts = attempts.map((r) => ({ ...r, amount: Math.round(r.amount / 100) }));
  const sellerMap = new Map();
  for (const l of productLines) {
    const s = sellerMap.get(l.sellerId) || { seller: l.seller, sellerId: l.sellerId, holder:l.holder, bankName:l.bankName, accountNumber:l.accountNumber, ifsc:l.ifsc, sellerEmail:l.sellerEmail, sellerPhone:l.sellerPhone, processing:0, gross: 0, commission: 0, payable: 0, pending: 0, completed: 0, failed: 0, onHold: 0 };
    s.gross += l.gross; s.commission += l.commission; if (l.payoutStatus !== "Completed") s.payable += l.payable;
    if (l.payoutStatus === "Pending") s.pending += l.payable;
    if (l.payoutStatus === "Processing") s.processing += l.payable;
    if (l.payoutStatus === "Completed") s.completed += l.payable;
    if (l.payoutStatus === "Failed") s.failed += l.payable;
    if (l.payoutStatus === "On Hold") s.onHold += l.payable;
    sellerMap.set(l.sellerId, s);
  }
  const sum = (arr, f) => arr.reduce((n, x) => n + f(x), 0);
  const stats = {
    productSales: sum(productLines, (l) => l.gross),
    productPaymentsSuccessful: counts.Paid || 0,
    productPaymentsFailed: counts.Failed || 0,
    productPaymentsPending: counts.Created || 0,
    sellerPayable: sum(productLines.filter((l) => l.payoutStatus !== "Completed"), (l) => l.payable),
    platformCommission: sum(productLines, (l) => l.commission),
    completedPayouts: sum(productLines.filter((l) => l.payoutStatus === "Completed"), (l) => l.payable),
    pendingPayouts: sum(productLines.filter((l) => l.payoutStatus === "Pending"), (l) => l.payable),
    subscriptionRevenue: sum(subscriptions.filter((s) => s.paymentStatus === "Paid"), (s) => s.amount),
    activeSubscriptions: subscriptions.filter((s) => s.subscriptionStatus === "Active").length,
    expiredSubscriptions: subscriptions.filter((s) => s.subscriptionStatus === "Expired").length,
    failedSubscriptions: subscriptions.filter((s) => s.subscriptionStatus === "Failed").length,
    pendingSubscriptions: subscriptions.filter((s) => s.subscriptionStatus === "Pending").length,
  };
  return { productLines, productAttempts, subscriptions, sellers: [...sellerMap.values()], stats };
}
async function cartQuote(user,code,buyProduct,buyQty=1,buySize=""){
  const rows=buyProduct
    ? [{product:number(buyProduct),qty:number(buyQty,1,99),size:String(buySize||"").trim()}]
    : [
        ...(await sql("SELECT product,qty,'' AS size FROM cart WHERE buyer=?",[user.id])),
        ...(await sql("SELECT product,qty,size FROM cart_sizes WHERE buyer=?",[user.id])),
      ];
  check(rows.length,"Empty bag");
  const items=[];let subtotal=0;
  for(const item of rows){
    const p=await one(products+" WHERE p.id=? AND p.status='Live' AND a.status='Approved'"+activeSellerSQL(),[item.product]);
    check(p,"Product unavailable. Refresh your bag.");
    const sizeRows=await sql("SELECT size,quantity FROM product_sizes WHERE product=?",[p.id]);
    if(sizeRows.length){
      check(typeof item.size==="string"&&item.size.length,"Choose a size before checkout.");
      const selected=sizeRows.find(x=>x.size===item.size);
      check(selected&&Number(selected.quantity)>=item.qty,"That size is out of stock or has insufficient quantity.");
    }else if(p.variantGroup&&p.sizeLabel){
      check(item.size===p.sizeLabel,"Choose a size before checkout.");
      check(p.stock>=item.qty,"That size is out of stock or has insufficient quantity.");
    }else{
      check(!item.size,"This product does not use size variants.");
      check(p.stock>=item.qty,"Stock changed. Refresh your bag.");
    }
    subtotal+=p.price*item.qty;items.push({...item,p,sizeInventory:sizeRows.length>0});
  }
  const normalized=String(code||"").trim().toUpperCase();let coupon=null;
  if(normalized){coupon=await one("SELECT c.*,COALESCE(r.fixed,0) AS fixed,r.expires,COALESCE(r.usageLimit,0) AS usageLimit FROM coupons c LEFT JOIN coupon_rules r ON r.code=c.code WHERE c.code=? AND c.active=1",[normalized]);check(coupon&&subtotal>=coupon.minimum&&(!coupon.expires||Date.parse(coupon.expires)>Date.now()),"Invalid or expired coupon, or minimum order not reached");if(coupon.usageLimit){const used=await one("SELECT COUNT(*) AS n FROM coupon_redemptions WHERE code=?",[normalized]);check(Number(used.n)<coupon.usageLimit,"Coupon usage limit reached");}}
  const discount=coupon?Math.min(subtotal,coupon.fixed||Math.floor(subtotal*coupon.percent/100)):0;
  return {items,subtotal,discount,total:subtotal-discount,code:coupon?.code||""};
}
const paymentKeys=/^rzp_(test|live)_[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_ID||"")&&!!process.env.RAZORPAY_KEY_SECRET&&!/your_|placeholder/i.test(process.env.RAZORPAY_KEY_SECRET);
const testPayments=String(process.env.RAZORPAY_KEY_ID||"").startsWith("rzp_test_");
if(production&&testPayments)throw Error("Production must not use Razorpay test keys");
async function razor(path,body){
 check(paymentKeys,"Payment service is not configured",503);
 const res=await fetch("https://api.razorpay.com/v1/"+path,{method:body?"POST":"GET",headers:{Authorization:"Basic "+Buffer.from(process.env.RAZORPAY_KEY_ID+":"+process.env.RAZORPAY_KEY_SECRET).toString("base64"),"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)}).catch(()=>{throw Object.assign(Error("Cannot reach Razorpay. Check network and provider settings."),{status:503})});
 check(res.status!==401,"Razorpay credentials rejected. Configure matching key ID and secret in backend/.env and restart.",503);check(res.ok,"Payment provider unavailable. Try again or contact support.",502);return res.json();
}
const paymentMode=demoPayment?"demo":testPayments?"test":"live";
const latestPaid=async id=>one("SELECT * FROM subscription_orders WHERE account=? AND status='Paid' AND paymentMode=? ORDER BY id DESC LIMIT 1",[id,paymentMode]);
const application=async id=>one("SELECT * FROM seller_applications WHERE account=?",[id]);
const currentSubscription=async id=>{const row=await latestPaid(id);return row&&Date.parse(row.expires)>Date.now()?row:null;};
const safeSub=s=>s?{id:s.id,plan:s.planName,amount:s.amount,expires:s.expires,paidAt:s.paidAt,productLimit:s.productLimit,status:s.status,paymentMode:s.paymentMode}:null;
async function notifySeller(account, title, body){
  await sql("INSERT INTO seller_notifications(account,title,body,created) VALUES(?,?,?,?)", [account, str(title, 160), str(body, 500), new Date().toISOString()]);
}
async function sellerNotices(account){
  return sql("SELECT id,title,body,created,readAt FROM seller_notifications WHERE account=? ORDER BY id DESC LIMIT 50", [account]);
}
async function notices(adminId){
 const sellers=await sql("SELECT id,brand FROM accounts WHERE kind='seller' AND status='Pending' ORDER BY id DESC");
 const products=await sql("SELECT id,title FROM products WHERE status='Pending' ORDER BY id DESC");
 const orders=await sql("SELECT id,title,status FROM purchases WHERE status IN ('Placed','Return requested') ORDER BY id DESC");
 const enquiries=await sql("SELECT id,email FROM enquiries WHERE status='Open' ORDER BY id DESC");
 const rows=[...sellers.map(x=>({key:"seller:"+x.id,page:"Sellers",status:"Pending",target:x.id,title:"Seller application: "+x.brand})),...products.map(x=>({key:"product:"+x.id,page:"Products",status:"Pending",target:x.id,title:"Product approval: "+x.title})),...orders.map(x=>({key:"order:"+x.id+":"+x.status,page:"Orders",status:x.status,target:x.id,title:x.status+": "+x.title})),...enquiries.map(x=>({key:"enquiry:"+x.id,page:"Support",status:"Open",target:x.id,title:"Support: "+x.email}))];
 const seen=new Set((await sql("SELECT notice FROM admin_notice_reads WHERE account=?",[adminId])).map(x=>x.notice));return rows.map(x=>({...x,read:seen.has(x.key)}));
}
const products = "SELECT p.*,a.brand,a.city,a.name,a.story,a.status AS sellerStatus,m.variantGroup,m.sizeLabel,m.colourLabel,m.sizeGuide,m.specifications FROM products p JOIN accounts a ON p.seller=a.id LEFT JOIN product_metadata m ON m.product=p.id ";
async function storefront(){const row=await one("SELECT payload FROM storefront_config WHERE code=?",["home"]);const cfg=row?{...defaults,...JSON.parse(row.payload)}:defaults;return {...cfg,sections:cfg.sections.map(x=>x==="Local kitchens"?"Sweets, snacks & bakery":x)};}
const activeSellerSQL=()=>` ${production?" AND a.email NOT LIKE '%@thulir.test' ":""} AND (NOT EXISTS (SELECT 1 FROM seller_applications sa WHERE sa.account=a.id) OR EXISTS (SELECT 1 FROM subscription_orders so WHERE so.account=a.id AND so.status='Paid' AND so.paymentMode='${paymentMode}' AND so.expires>'${new Date().toISOString()}')) `;
const sizeOrder = (a,b) => {
  const an = Number(a.size), bn = Number(b.size);
  if (Number.isFinite(an) && Number.isFinite(bn)) return an-bn;
  const order = ["XXS","XS","S","M","L","XL","XXL","XXXL","FREE SIZE","ONE SIZE"];
  const ai=order.indexOf(String(a.size).toUpperCase()), bi=order.indexOf(String(b.size).toUpperCase());
  return (ai<0?100:ai)-(bi<0?100:bi) || String(a.size).localeCompare(String(b.size));
};
async function includeProductSizes(product) {
  if (!product) return product;
  const sizes = await sql("SELECT size,quantity FROM product_sizes WHERE product=?", [product.id]);
  product.sizes = sizes.sort(sizeOrder).map(x => ({size:x.size,quantity:Number(x.quantity)}));
  if (product.sizes.length) product.stock = product.sizes.reduce((sum,x)=>sum+x.quantity,0);
  return product;
}
async function includeSizesInList(rows) {
  for (const product of rows) await includeProductSizes(product);
  return rows;
}
async function enqueueMail(eventKey,subject,payload,recipients){
 if(await one("SELECT id FROM newsletter_jobs WHERE eventKey=?",[eventKey]))return;
 const job=await sql("INSERT INTO newsletter_jobs(eventKey,subject,payload,created) VALUES(?,?,?,?)",[eventKey,subject,JSON.stringify(payload),new Date().toISOString()]);
 for(const email of recipients|| (await sql("SELECT email FROM subscribers")).map(x=>x.email))await sql("INSERT INTO newsletter_deliveries(job,email,status,attempts,updated) VALUES(?,?,?,0,?)",[job.insertId,email,"Queued",new Date().toISOString()]);
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rupees=v=>"₹"+Number(v).toLocaleString("en-IN");
async function deliverNewsletter(){
 if(!smtp||!process.env.PUBLIC_STORE_URL||!process.env.PUBLIC_API_URL)return;
 const row=await serialDb(async()=>{const row=await one("SELECT d.*,j.subject,j.payload FROM newsletter_deliveries d JOIN newsletter_jobs j ON j.id=d.job WHERE d.status='Queued' AND d.attempts<3 ORDER BY d.id LIMIT 1");if(!row)return null;if(!await one("SELECT id FROM subscribers WHERE email=?",[row.email])){await sql("UPDATE newsletter_deliveries SET status='Skipped' WHERE id=?",[row.id]);return null;}await sql("UPDATE newsletter_deliveries SET status='Sending',updated=? WHERE id=?",[new Date().toISOString(),row.id]);return row;});if(!row)return;
 const p=JSON.parse(row.payload),store=process.env.PUBLIC_STORE_URL.replace(/\/$/,""),base=process.env.PUBLIC_API_URL.replace(/\/$/,""),token=jwt.sign({unsubscribe:row.email},key,{algorithm:"HS256"}),unsub=base+"/newsletter-unsubscribe?token="+encodeURIComponent(token);
 const productImage=publicEmailImage(p.image,base),offerImage=publicEmailImage("/photos/hero.webp",base);
 const href=store+((["product","product-offer"].includes(p.kind)||p.kind==="campaign"&&p.id)?"/#page=Product&product="+p.id:"/#page=Shop");
 const content=["product","product-offer"].includes(p.kind)?`${productImage?`<div style="margin:0 0 22px;text-align:center;background:#fff;border:1px solid #eee3e4;border-radius:14px;padding:12px"><img src="${esc(productImage)}" alt="${esc(p.title)}" width="480" style="display:block;width:100%;max-width:480px;height:auto;max-height:420px;object-fit:contain;margin:0 auto;border:0;outline:none;text-decoration:none"></div>`:""}<h2 style="margin:0 0 10px;font-size:23px;color:#501326">${esc(p.title)}</h2><p style="margin:0 0 10px;color:#77666b">${esc(p.brand)} · ${esc(p.category)}</p><p style="line-height:1.6;color:#59484e">${esc(p.description)}</p><h3 style="color:#501326">${esc(rupees(p.price))} ${p.originalPrice>p.price?`<del>${esc(rupees(p.originalPrice))}</del> · ${Math.round(100*(1-p.price/p.originalPrice))}% off`:""}</h3>`:p.kind==="offer"?`${offerImage?`<img src="${esc(offerImage)}" alt="THULIR offers" width="400" style="display:block;width:100%;max-width:400px;height:auto;border:0">`:""}<h2>${p.percent}% off</h2><p>Use code <b>${esc(p.code)}</b></p><p>Minimum order ${esc(rupees(p.minimum))}. Valid while this coupon is active.</p>`:p.kind==="campaign"?`${productImage?`<img src="${esc(productImage)}" alt="${esc(p.title)}" width="480" style="display:block;width:100%;max-width:480px;height:auto;border:0">`:""}<h2>${esc(p.title)}</h2><p style="white-space:pre-line">${esc(p.body)}</p>${p.code?`<p>Coupon: <b>${esc(p.code)}</b> · ${p.fixed?esc(rupees(p.fixed)):esc(p.percent)+"%"} off · Minimum ${esc(rupees(p.minimum))}${p.expires?" · Valid until "+esc(p.expires):""}</p>`:""}`:"<h2>Thank you for subscribing!</h2><p>Discover new products and offers from THULIR.</p>";
 try{await smtp.sendMail({from:smtpFrom,to:row.email,subject:row.subject,text:`${row.subject}\n${p.title||p.code||"Welcome"}\n${p.body||""}\n${p.code?"Coupon: "+p.code:""}\n${href}\nUnsubscribe: ${unsub}`,html:`<!doctype html><html><body style="margin:0;padding:22px 10px;background:#f7f1eb;font-family:Arial,Helvetica,sans-serif;color:#501326"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#fffdfa;border:1px solid #eadde0;border-radius:16px;overflow:hidden"><tr><td style="padding:24px 28px;background:#68152f;color:#fff"><div style="font-size:28px;font-weight:700;letter-spacing:-1px">THULIR<span style="color:#d3b17a">.</span></div><p style="margin:6px 0 0;color:#f3dfe4;font-size:12px;letter-spacing:1px">NEW FINDS, JUST FOR YOU</p></td></tr><tr><td style="padding:26px 28px">${content}<p style="margin:24px 0 10px"><a style="display:inline-block;background:#701831;color:#fff;padding:13px 24px;border-radius:7px;text-decoration:none;font-weight:700" href="${esc(href)}">Shop now</a></p></td></tr><tr><td style="padding:17px 28px;background:#fbf5f1;color:#927f84;font-size:12px"><a style="color:#701831" href="${esc(unsub)}">Unsubscribe</a><span style="padding-left:8px">· THULIR</span></td></tr></table></body></html>`});await serialDb(()=>sql("UPDATE newsletter_deliveries SET status='Sent',updated=? WHERE id=?",[new Date().toISOString(),row.id]));}catch{await serialDb(()=>sql("UPDATE newsletter_deliveries SET attempts=attempts+1,status=?,updated=? WHERE id=?",[row.attempts>=2?"Failed":"Queued",new Date().toISOString(),row.id]));}
}

async function acceptSellerOnboardingPolicies(body) {
  // A newly registered seller is not signed in yet. The short-lived onboarding
  // token issued after email OTP verification is the authorization for this step.
  let claims;
  try {
    claims = jwt.verify(String(body.onboardingToken || ""), key, { algorithms: ["HS256"] });
  } catch {}
  check(claims?.onboarding, "Your seller registration session expired. Please verify your email again.", 401);
  const account = await one("SELECT * FROM accounts WHERE id=? AND kind='seller'", [claims.onboarding]);
  check(account && await application(account.id), "Seller application not found", 404);
  check(!["Rejected", "Suspended"].includes(account.status), "Contact support about your application", 403);
  check(body.sellerPolicy === true && body.subscriptionPolicy === true, "Accept both seller policies to continue");
  const current = await sql("SELECT code,version FROM policies WHERE code IN ('seller','subscription','terms')");
  for (const code of ["seller", "subscription", "terms"]) {
    const policy = current.find(item => item.code === code);
    check(policy, "Required policy is unavailable", 503);
    const accepted = await one("SELECT id FROM policy_acceptances WHERE account=? AND code=? AND version=? AND context='seller-subscription' LIMIT 1", [account.id, code, policy.version]);
    if (!accepted) await sql("INSERT INTO policy_acceptances(account,code,version,context,created) VALUES(?,?,?,?,?)", [account.id, code, policy.version, "seller-subscription", new Date().toISOString()]);
  }
  return { ok: true, accepted: true };
}

async function handle(req,overridePath) {
  const b = req.body || {},
    path = overridePath||req.path;
  // This is deliberately handled before ordinary account authentication.
  // At this stage a verified new seller has an onboarding token, not a login token.
  if (path === "/seller-policy-accept") return acceptSellerOnboardingPolicies(b);
  let u;
  if (req.headers.authorization) {
    try {
      const { id,ver } = jwt.verify(req.headers.authorization.slice(7), key,{algorithms:["HS256"]});
      if((ver||"")===(await versionFor(id)))u = await one("SELECT * FROM accounts WHERE id=?", [id]);
    } catch {}
    check(u?.status === "Approved" && !isDemo(u), "Please sign in again", 401);
  }
  if(u?.kind==="seller" && await application(u.id))check(await currentSubscription(u.id),"Subscription expired. Renew through Join us",401);
  const admin = u?.kind === "admin",
    seller = u?.kind === "seller",
    buyer = u?.kind === "buyer";
  if(["/otp","/reset-password","/otp-login"].includes(path)){
    const channel=b.channel==="sms"?"sms":"email";
    const target=channel==="sms"?phoneNumber(b.phone):str(b.email,180).toLowerCase();
    if(channel==="email")check(/^\S+@\S+\.\S+$/.test(target),"Invalid email");
    check(channel==="sms"?(smsEnabled||smsConsole):emailEnabled,"Verification service is not configured",503);
    const purpose=path==="/reset-password"?"reset":path==="/otp-login"?"login":b.purpose;check(["register","reset","login"].includes(purpose),"Invalid code purpose");
    // An OTP proves current control of the registered address/number. Do not
    // silently suppress sign-in OTPs for legacy accounts whose contact flags
    // predate the verification workflow; keep stricter checks for password reset.
    const account=channel==="sms"
      ? await one("SELECT a.* FROM accounts a JOIN account_contacts c ON c.account=a.id WHERE c.phone=?"+(purpose==="login"?"":" AND c.phoneVerified=1"),[target])
      : await one("SELECT a.* FROM accounts a LEFT JOIN account_contacts c ON c.account=a.id WHERE a.email=?"+(purpose==="login"?"":" AND (c.emailVerified=1 OR c.account IS NULL)"),[target]);
    if(path==="/reset-password"){
      const password=str(b.password,128);check(password.length>=8,"Use at least 8 password characters");
      if(!account||isDemo(account)||!(await verifyCode(target,"reset",b.otp)))return {otpError:"Invalid or expired verification code"};
      check(account.kind!=="admin","Administrator password reset requires a secure recovery process",403);
      await sql("UPDATE accounts SET password=? WHERE id=?",[hash(password),account.id]);await rotateCredential(account.id);return {ok:true};
    }
    if(path==="/otp-login"){
      if(!account||isDemo(account)||account.kind!==b.kind||account.kind==="admin"||!(await verifyCode(target,"login",b.otp)))return {otpError:"Invalid or expired verification code"};
      if(account.kind==="seller"&&await application(account.id)&&!await currentSubscription(account.id))return {applicationStatus:"Subscription payment required or expired. Open Join us to continue."};
      if(account.status!=="Approved")return {applicationStatus:account.status};
      return {token:jwt.sign({id:account.id,ver:await versionFor(account.id)},key,{expiresIn:"24h",algorithm:"HS256"})};
    }
    if(purpose==="login"&&(!account||account.kind!==b.kind||account.kind==="admin"||isDemo(account)))return {ok:true};
    if((purpose==="reset"&&(!account||isDemo(account)||account.kind==="admin"))||(purpose==="register"&&account))return {ok:true};
    const prior=await one("SELECT * FROM email_codes WHERE email=? AND purpose=?",[target,purpose]);
    if(prior&&Date.now()-Date.parse(prior.sent)<60000)return {ok:true};
    const code=String(randomInt(100000,1000000));await deliverCode(target,code,purpose,channel);
    await sql("DELETE FROM email_codes WHERE email=? AND purpose=?",[target,purpose]);
    await sql("INSERT INTO email_codes(email,purpose,digest,expires,sent,attempts) VALUES(?,?,?,?,?,?)",[target,purpose,codeDigest(target,purpose,code),new Date(Date.now()+300000).toISOString(),new Date().toISOString(),5]);return {ok:true};
  }
  const mustChange=admin && !!(await one("SELECT mustChange FROM admin_security WHERE account=?",[u.id]))?.mustChange;
  if(mustChange && !["/data","/change-password"].includes(path))check(false,"Change your temporary administrator password first",403);
  if(path==="/data"&&mustChange)return {user:clean(u),mustChange:true,list:[],people:[],orders:[],categories:[],categoryRecords:[],reviews:[],cart:[],saved:[]};
  if (path === "/subscribe" || path === "/contact") {
    const email = str(b.email,180).toLowerCase();
    check(/^\S+@\S+\.\S+$/.test(email),"Invalid email");
    if (path === "/subscribe") {
      check(b.consent==="on","Consent is required for newsletter emails");check(!buyer||email===u.email.toLowerCase(),"Use your registered email");
      const existing=await one("SELECT id FROM subscribers WHERE email=?",[email]);if(!existing){await sql("INSERT INTO subscribers(email,created) VALUES(?,?)",[email,new Date().toISOString()]);await enqueueMail("welcome:"+randomUUID(),"Welcome to THULIR",{kind:"welcome"},[email]);}return {ok:true,subscribed:true,firstSubscription:!existing};
    } else {
      await sql("INSERT INTO enquiries(account,email,body,status,created) VALUES(?,?,?,?,?)",[u?.id || null,u?.email || email,str(b.body,1200),"Open",new Date().toISOString()]);
    }
    return {ok:true};
  }
 if(path==="/policies")return {policies:await sql("SELECT * FROM policies ORDER BY id")};
 if(path==="/subscription-plans")return {plans:await sql("SELECT * FROM subscription_plans WHERE active=1 ORDER BY amount"),paymentEnabled:!demoPayment&&paymentKeys,testPayments:!demoPayment&&testPayments,demoPayment};
  if(["/seller-subscription-session","/subscription-order","/subscription-verify","/subscription-reconcile","/subscription-demo"].includes(path)){
    let account;
    if(path==="/seller-subscription-session"){
      account=await one("SELECT * FROM accounts WHERE email=? AND kind='seller'",[str(b.email,180).toLowerCase()]);check(account&&!isDemo(account)&&verifyPassword(str(b.password,128),account.password),"Check your seller email and password");
      check(await application(account.id),"Existing seller: use the seller panel");
      return {onboardingToken:jwt.sign({onboarding:account.id},key,{expiresIn:"30m",algorithm:"HS256"}),subscription:safeSub(await currentSubscription(account.id)),status:account.status};
    }
    let claims;try{claims=jwt.verify(String(b.onboardingToken||""),key,{algorithms:["HS256"]})}catch{};
    check(claims?.onboarding,"Seller onboarding session expired. Sign in again.");account=await one("SELECT * FROM accounts WHERE id=? AND kind='seller'",[claims.onboarding]);check(account&&await application(account.id),"Seller application not found");check(!["Rejected","Suspended"].includes(account.status),"Contact support about your application");
    for(const code of ["seller","subscription","terms"]){const policy=await one("SELECT version FROM policies WHERE code=?",[code]);check(policy,"Required policy is unavailable",503);const accepted=await one("SELECT code FROM policy_acceptances WHERE account=? AND code=? AND version=? AND context='seller-subscription' ORDER BY id DESC LIMIT 1",[account.id,code,policy.version]);check(accepted,"Review and accept the current Seller Policy, Subscription Policy and Terms & Conditions before payment",403);}
    if(path==="/subscription-demo")check(demoPayment,"Demo payments are disabled",403);
    const existing=await currentSubscription(account.id);
    if(existing)return {subscription:safeSub(existing),status:account.status};
    if(path==="/subscription-demo"){
      check(demoPayment,"Demo payments are disabled",403);
      const plan=await one("SELECT * FROM subscription_plans WHERE code=? AND active=1",[str(b.plan,30)]);check(plan,"Choose an available plan");
      check(["success","failed","cancelled"].includes(b.outcome),"Invalid demo outcome");
      const now=new Date().toISOString(), success=b.outcome==="success", status=success?"Paid":b.outcome==="failed"?"Failed":"Cancelled";
      const expires=success?new Date(Date.now()+plan.days*86400000).toISOString():"";
      const id=randomUUID().replaceAll("-","");
      await sql("INSERT INTO subscription_orders(account,plan,planName,amount,days,productLimit,providerOrder,providerPayment,paymentMode,status,created,paidAt,expires) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",[account.id,plan.code,plan.name,plan.amount,plan.days,plan.productLimit,"demo_order_"+id,success?"demo_payment_"+id:null,"demo",status,now,success?now:"",expires]);
      return {demoPayment:true,outcome:b.outcome,subscription:success?safeSub(await latestPaid(account.id)):null,status:account.status};
    }
    check(!demoPayment,"Use the local demo payment option in this environment",403);
    if(path==="/subscription-order"){
      const plan=await one("SELECT * FROM subscription_plans WHERE code=? AND active=1",[str(b.plan,30)]);check(plan,"Choose an available plan");
      let row=await one("SELECT * FROM subscription_orders WHERE account=? AND status='Created' AND paymentMode=? ORDER BY id DESC LIMIT 1",[account.id,paymentMode]);
      if(row){check(row.plan===plan.code,"An unpaid checkout already exists for another plan. Resume that checkout or contact support.");}
      else {const order=await razor("orders",{amount:plan.amount,currency:"INR",receipt:randomUUID().replaceAll("-","")});check(order.id&&order.amount===plan.amount&&order.currency==="INR","Invalid payment order",502);const inserted=await sql("INSERT INTO subscription_orders(account,plan,planName,amount,days,productLimit,providerOrder,providerPayment,paymentMode,status,created,paidAt,expires) VALUES(?,?,?,?,?,?,?,NULL,?,'Created',?,'','')",[account.id,plan.code,plan.name,plan.amount,plan.days,plan.productLimit,order.id,paymentMode,new Date().toISOString()]);row=await one("SELECT * FROM subscription_orders WHERE id=?",[inserted.insertId]);}
      return {orderId:row.providerOrder,amount:row.amount,keyId:process.env.RAZORPAY_KEY_ID,name:account.name,email:account.email};
    }
    const row=await one("SELECT * FROM subscription_orders WHERE account=? AND status='Created' AND paymentMode=? ORDER BY id DESC LIMIT 1",[account.id,paymentMode]);check(row,"No pending payment");let payment;
    if(path==="/subscription-verify"){
      const paymentId=str(b.razorpay_payment_id,80);check(/^pay_[A-Za-z0-9]+$/.test(paymentId)&&b.razorpay_order_id===row.providerOrder,"Invalid payment reference");
      const expected=createHmac("sha256",process.env.RAZORPAY_KEY_SECRET||"").update(row.providerOrder+"|"+paymentId).digest("hex"),signature=String(b.razorpay_signature||"");check(/^[a-f0-9]{64}$/.test(signature)&&timingSafeEqual(Buffer.from(expected),Buffer.from(signature)),"Invalid payment signature");payment=await razor("payments/"+paymentId);
    }else{const result=await razor("orders/"+row.providerOrder+"/payments");payment=result.items?.find(x=>x.status==="captured");}
    check(payment&&payment.status==="captured"&&payment.order_id===row.providerOrder&&payment.amount===row.amount&&payment.currency==="INR","Payment not captured yet. Check again shortly.");
    const now=new Date().toISOString(),expires=new Date(Date.now()+row.days*86400000).toISOString();await sql("UPDATE subscription_orders SET status='Paid',providerPayment=?,paidAt=?,expires=? WHERE id=? AND status='Created'",[payment.id,now,expires,row.id]);return {subscription:safeSub(await latestPaid(account.id)),status:account.status};
  }
  if(path==="/delivery-check")return {status:"unconfigured"};
  if(path==="/categories")return {categories:(await getCategories()).filter(x=>Number(x.active))};
  if(path==="/product-details"){
    const id=number(b.id),p=await one(products+" WHERE p.id=? AND p.status='Live' AND a.status='Approved'"+activeSellerSQL(),[id]);check(p,"Product unavailable",404);await includeProductSizes(p);
    p.gallery=(await sql("SELECT image FROM product_images WHERE product=? ORDER BY id",[id])).map(x=>x.image);
    const related=await includeSizesInList(await sql(products+" WHERE p.id<>? AND p.status='Live' AND a.status='Approved' AND (p.category=? OR p.seller=?)"+activeSellerSQL()+" ORDER BY p.id DESC LIMIT 12",[id,p.category,p.seller]));
    const reviews=await sql("SELECT r.stars,r.body,a.name FROM reviews r JOIN accounts a ON a.id=r.buyer WHERE r.product=? AND a.email NOT LIKE '%@thulir.test'",[id]);return {product:p,related,reviews};
  }
  if (path === "/data") {
    const list = await sql(
      products +
        (admin
          ? "WHERE p.status<>'Deleted'"
          : seller
            ? "WHERE p.seller=? AND p.status<>'Deleted'"
            : "WHERE p.status='Live' AND a.status='Approved'"+activeSellerSQL()) +
        " ORDER BY p.id",
      seller ? [u.id] : [],
    );
    await includeSizesInList(list);
    const activeAccounts=new Set();
    if(admin){
      const eligible=await sql("SELECT DISTINCT a.id FROM accounts a WHERE a.kind='seller' AND a.status='Approved'"+activeSellerSQL());
      for(const x of eligible)activeAccounts.add(Number(x.id));
      for(const p of list)p.activeSeller=activeAccounts.has(Number(p.seller));
    }
    const activeSellerPlans=await sql("SELECT so.account,so.plan FROM subscription_orders so WHERE so.status='Paid' AND so.paymentMode=? AND so.expires>? AND so.id=(SELECT MAX(s.id) FROM subscription_orders s WHERE s.account=so.account AND s.status='Paid' AND s.paymentMode=so.paymentMode)",[paymentMode,new Date().toISOString()]);
    const planBySeller=new Map(activeSellerPlans.map(x=>[Number(x.account),x.plan]));
    for(const p of list){const plan=planBySeller.get(Number(p.seller))||"";p.subscriptionPlan=plan;p.offerSeller=["growth","premium"].includes(plan);p.premiumSeller=plan==="premium";}
    const images = await sql("SELECT product,image FROM product_images ORDER BY id");
    const galleries=new Map();for(const x of images){if(!galleries.has(x.product))galleries.set(x.product,[]);galleries.get(x.product).push(x.image);}for(const p of list)p.gallery=galleries.get(p.id)||[];
    const sales=seller?[]:await sql("SELECT product,SUM(qty) AS units FROM purchases WHERE status='Delivered' AND buyer IN (SELECT id FROM accounts WHERE email NOT LIKE '%@thulir.test') GROUP BY product");
    const sold=new Map(sales.map(x=>[x.product,Number(x.units)]));for(const p of list)p.deliveredUnits=sold.get(p.id)||0;
    const home=await storefront();
    const people = await sql(
      admin
        ? "SELECT a.id,a.name,a.brand,a.city,a.email,a.kind,a.status,a.story,a.isTest,c.phone,c.emailVerified,c.phoneVerified,s.created,s.category,s.locality,s.pin FROM accounts a LEFT JOIN account_contacts c ON c.account=a.id LEFT JOIN seller_applications s ON s.account=a.id ORDER BY CASE WHEN a.status='Pending' THEN 0 ELSE 1 END,a.id DESC"
        : "SELECT id,name,brand,city,story FROM accounts WHERE kind='seller' AND status='Approved'"+(production?" AND email NOT LIKE '%@thulir.test'":""),
    );
    if(admin)for(const person of people){if(person.kind==="seller"){person.activeSeller=activeAccounts.has(Number(person.id));person.subscription=safeSub(await latestPaid(person.id));person.subscriptionRequired=!!person.created;const pending=await one("SELECT planName,amount,providerOrder,status,created,paymentMode FROM subscription_orders WHERE account=? AND paymentMode=? ORDER BY id DESC LIMIT 1",[person.id,paymentMode]);person.pendingPayment=pending||null;}}
    const orders = u
      ? await sql(
          "SELECT o.*,COALESCE(a.brand,ds.brand) AS brand,COALESCE(a.name,ds.name) AS sellerName,p.image AS currentImage,COALESCE(f.discount,0) AS discount,COALESCE(f.commission,0) AS commission FROM purchases o LEFT JOIN accounts a ON a.id=o.seller LEFT JOIN deleted_sellers ds ON ds.account=o.seller LEFT JOIN products p ON p.id=o.product AND p.seller=o.seller LEFT JOIN order_finance f ON f.purchase=o.id " +
            (admin ? "" : seller ? "WHERE o.seller=? " : "WHERE o.buyer=? ") +
            "ORDER BY o.id DESC",
          admin ? [] : [u.id],
        )
      : [];
    return {
      user: u ? {...clean(u),...(await one("SELECT phone,emailVerified,phoneVerified FROM account_contacts WHERE account=?",[u.id]))} : null,
      list,
      storefront: admin?home:{...home,pins:undefined},
      brandProfiles:await sql("SELECT brand,logo,featured FROM brand_profiles"),
      people,
      orders,
      categories: (await getCategories()).filter(x=>admin||Number(x.active)).map(x=>x.name),
      categoryRecords: (await getCategories()).filter(x=>admin||Number(x.active)),
      coupons: admin ? await sql("SELECT c.*,COALESCE(r.fixed,0) AS fixed,r.expires,COALESCE(r.usageLimit,0) AS usageLimit FROM coupons c LEFT JOIN coupon_rules r ON r.code=c.code ORDER BY c.id DESC") : [],
      commissionRate: admin ? (await one("SELECT commissionRate FROM platform_config LIMIT 1")).commissionRate : null,
      payments: admin ? await paymentsReport() : null,
      newsletterSubscribed: buyer ? !!await one("SELECT id FROM subscribers WHERE email=?",[u.email]) : false,
      policies: admin ? await sql("SELECT * FROM policies ORDER BY id") : [],
      newsletterHistory: admin ? await sql("SELECT j.id AS job,j.subject,d.status,COUNT(*) AS count FROM newsletter_deliveries d JOIN newsletter_jobs j ON j.id=d.job GROUP BY j.id,j.subject,d.status") : [],
      subscribers: admin ? await sql("SELECT * FROM subscribers ORDER BY id DESC") : [],
      enquiries: admin ? await sql("SELECT * FROM enquiries ORDER BY id DESC") : seller ? await sql("SELECT * FROM enquiries WHERE account=? ORDER BY id DESC",[u.id]) : [],
      subscriptionPlans: admin ? await sql("SELECT * FROM subscription_plans ORDER BY amount") : [],
      subscriptions: admin ? await sql("SELECT s.*,COALESCE(a.brand,ds.brand) AS brand,COALESCE(a.email,ds.email) AS email FROM subscription_orders s LEFT JOIN accounts a ON a.id=s.account LEFT JOIN deleted_sellers ds ON ds.account=s.account ORDER BY s.id DESC") : [],
      notifications: admin ? await notices(u.id) : [],
      sellerNotifications: seller ? await sellerNotices(u.id) : [],
      sellerPayouts: seller ? await sql("SELECT sp.id,sp.paidAt,sp.payable,sp.reference,sp.method,pu.title AS product,pu.qty FROM seller_payouts sp JOIN purchases pu ON pu.id=sp.purchase WHERE sp.seller=? AND sp.status='Completed' ORDER BY sp.paidAt DESC LIMIT 500",[u.id]) : [],
      bankDetails: seller ? await one("SELECT holder,bankName,accountNumber,ifsc FROM seller_bank_accounts WHERE account=?",[u.id]) : null,
      subscription: seller ? safeSub(await latestPaid(u.id)) : null,
      demo: false, demoPayment,
      requireOtp,
      emailEnabled, smsEnabled:smsEnabled||smsConsole, otpDelivery:{email:emailConsole?"console":emailEnabled?"provider":"unconfigured",sms:smsConsole?"console":smsEnabled?"provider":"unconfigured"},
      message: (await one("SELECT message FROM settings")).message,
      cart: buyer ? [
        ...(await sql("SELECT product,qty,'' AS size FROM cart WHERE buyer=?", [u.id])),
        ...(await sql("SELECT product,qty,size FROM cart_sizes WHERE buyer=?", [u.id])),
      ] : [],
      saved: buyer
        ? (await sql("SELECT product FROM saved WHERE buyer=?", [u.id])).map(
            (x) => x.product,
          )
        : [],
      reviews: await sql(
        "SELECT r.id,r.product,r.stars,r.body,a.name,m.image,CASE WHEN r.buyer="+Number(u?.id||0)+" THEN 1 ELSE 0 END AS own FROM reviews r LEFT JOIN review_media m ON m.reviewId=r.id JOIN accounts a ON r.buyer=a.id JOIN products p ON p.id=r.product JOIN accounts s ON s.id=p.seller" + (admin ? "" : seller ? " WHERE p.seller=?" : " WHERE p.status='Live' AND s.status='Approved' AND a.email NOT LIKE '%@thulir.test'"), seller ? [u.id] : [],
      ),
    };
  }
  if (path === "/login" || path === "/register") {
    const email = str(b.email, 180).toLowerCase(),
      pw = str(b.password, 128);
    check(
      /^\S+@\S+\.\S+$/.test(email) && pw.length >= 8,
      "Use a valid email and at least 8 password characters",
    );
    check(!email.endsWith("@thulir.test"),"Demo accounts are disabled",403);
    let a = await one("SELECT * FROM accounts WHERE email=?", [email]);
    if (path === "/register") {
      check(["buyer","seller"].includes(b.kind),"Invalid account type");
      check(!a, "Email already in use");
      const phone=phoneNumber(b.phone),channel=b.channel==="sms"?"sms":"email";
      check(!(await one("SELECT account FROM account_contacts WHERE phone=?",[phone])),"Mobile number already registered");
      check(pw===b.confirmPassword,"Passwords do not match");check(b.terms==="on","Accept terms and conditions");
      if(!(await verifyCode(channel==="sms"?phone:email,"register",b.otp)))return {otpError:"Invalid or expired verification code"};
      const maker = b.kind === "seller";
      const created=await sql(
        "INSERT INTO accounts(name,email,password,kind,brand,city,status,story,address) VALUES(?,?,?,?,?,?,?,?,?)",
        [
          str(b.name),
          email,
          hash(pw),
          maker ? "seller" : "buyer",
          maker ? str(b.brand) : "",
          str(b.city, 80),
          maker ? "Pending" : "Approved",
          maker ? str(b.story, 1200) : "",
          "",
        ],
      );
      await sql("INSERT INTO account_contacts(account,phone,emailVerified,phoneVerified) VALUES(?,?,?,?)",[created.insertId,phone,channel==="email"?1:0,channel==="sms"?1:0]);
      for(const p of await sql("SELECT code,version FROM policies WHERE code IN ('terms','privacy')")){await sql("INSERT INTO policy_acceptances(account,code,version,context,created) VALUES(?,?,?,?,?)",[created.insertId,p.code,p.version,maker?"seller-registration":"registration",new Date().toISOString()]);}
      if (maker) {
        const category=str(b.category,80),locality=str(b.locality,120),pin="";check((await getCategories()).some(c=>c.name===category),"Choose a valid category");
        await sql("INSERT INTO seller_applications(account,created,category,locality,pin,referral) VALUES(?,?,?,?,?,?)",[created.insertId,new Date().toISOString(),category,locality,pin,String(b.referral||"").slice(0,80)]);
        return {pending:true,onboardingToken:jwt.sign({onboarding:created.insertId},key,{expiresIn:"30m",algorithm:"HS256"})};
      }
      a = await one("SELECT * FROM accounts WHERE email=?", [email]);
    }
    check(
      a &&
        (a.kind === b.kind || (b.kind === "buyer" && a.kind === "seller")) &&
        verifyPassword(pw, a.password),
      "Check email, password and account type",
    );
    if (a.kind==="admin" && !a.password.startsWith("$2")) {check(Buffer.byteLength(pw)<=72,"Contact administrator to migrate this password");await sql("UPDATE accounts SET password=? WHERE id=?",[bcrypt.hashSync(pw,12),a.id]);}
    if(a.kind==="seller" && await application(a.id) && !await currentSubscription(a.id))return {applicationStatus:"Subscription payment required or expired. Open Join us to continue."};
    if (a.kind==="seller" && a.status!=="Approved") return {applicationStatus:a.status};
    check(a.status === "Approved", "Account status: " + a.status);
    return { token: jwt.sign({ id: a.id,ver:await versionFor(a.id) }, key, { expiresIn: "24h",algorithm:"HS256" }) };
  }
  if(path==="/seller-handoff-redeem") {
    const ticket=String(b.ticket||""); const entry=sellerTickets.get(ticket); sellerTickets.delete(ticket);
    check(entry && entry.expires>Date.now(),"Sign in again through Join us",401);
    const a=await one("SELECT * FROM accounts WHERE id=? AND kind='seller' AND status='Approved'",[entry.id]);
    check(a && (!await application(a.id)||await currentSubscription(a.id)),"Seller access unavailable",403);
    return {token:jwt.sign({id:a.id,ver:await versionFor(a.id)},key,{expiresIn:"24h",algorithm:"HS256"})};
  }
  check(u, "Sign in first", 401);
  if(path==="/seller-handoff" && seller){
    const now=Date.now(); for(const [k,v] of sellerTickets)if(v.expires<=now)sellerTickets.delete(k);
    const ticket=randomUUID()+randomUUID();sellerTickets.set(ticket,{id:u.id,expires:now+60000});return {ticket};
  }
  const id = +b.id || 0;
  if(path==="/change-password"){
    check(verifyPassword(String(b.currentPassword||""),u.password),"Current password is incorrect");
    const password=str(b.password,128);check(password.length>=(admin?14:8)&&password===b.confirmPassword&&password!==b.currentPassword,"Choose a different password and confirm it (admin: 14+ characters)");
    check(!admin||Buffer.byteLength(password)<=72,"Admin password must be at most 72 UTF-8 bytes");
    await sql("UPDATE accounts SET password=? WHERE id=?",[admin?bcrypt.hashSync(password,12):hash(password),u.id]);
    if(admin)await sql("UPDATE admin_security SET mustChange=0 WHERE account=?",[u.id]);
    const ver=await rotateCredential(u.id);return {token:jwt.sign({id:u.id,ver},key,{expiresIn:"24h",algorithm:"HS256"})};
  }
  if(path==="/image-preview"&&(admin||seller)){
    const buffer=await optimizeImage(b.photo,b.fit);
    return {image:"data:image/webp;base64,"+buffer.toString("base64"),width:1200,height:1200,bytes:buffer.length};
  }
  if(path==="/seller-brand-logo"&&seller){const brand=u.brand;check(brand,"Seller brand not found");const old=await one("SELECT * FROM brand_profiles WHERE brand=?",[brand]);const logo=b.clearPhoto?"":b.photo?await saveImage(b.photo,"contain"):old?.logo||"";if(old)await sql("UPDATE brand_profiles SET logo=? WHERE brand=?",[logo,brand]);else await sql("INSERT INTO brand_profiles(brand,logo,featured) VALUES(?,?,0)",[brand,logo]);return {ok:true};}
  if(path==="/brand-profile"&&admin){const brand=str(b.brand,160);check(await one("SELECT id FROM accounts WHERE kind='seller' AND brand=?",[brand]),"Brand not found");const old=await one("SELECT * FROM brand_profiles WHERE brand=?",[brand]);const logo=b.photo?await saveImage(b.photo,"contain"):old?.logo||"";const featured=b.featured===true||b.featured==="on"?1:0;if(old)await sql("UPDATE brand_profiles SET logo=?,featured=? WHERE brand=?",[logo,featured,brand]);else await sql("INSERT INTO brand_profiles(brand,logo,featured) VALUES(?,?,?)",[brand,logo,featured]);return {ok:true};}
  if(path==="/newsletter-campaign"&&admin){const subject=str(b.subject,150),body=str(b.body,3000);const productId=Number(b.product)||0;if(productId)check(await one(products+" WHERE p.id=? AND p.status='Live' AND a.status='Approved'"+activeSellerSQL(),[productId]),"Product is not available");let coupon=null;if(b.coupon){coupon=await one("SELECT c.*,COALESCE(r.fixed,0) AS fixed,r.expires FROM coupons c LEFT JOIN coupon_rules r ON r.code=c.code WHERE c.code=? AND c.active=1",[String(b.coupon)]);check(coupon&&(!coupon.expires||Date.parse(coupon.expires)>Date.now()),"Choose an active coupon");}const digest=createHash("sha256").update(JSON.stringify([subject,body,b.photo||"",productId,b.coupon||""])).digest("hex");if(await one("SELECT id FROM newsletter_jobs WHERE eventKey=?",["campaign:"+digest]))return {ok:true};const image=b.photo?await savePromotionImage(b.photo):"";await enqueueMail("campaign:"+digest,subject,{kind:"campaign",title:subject,body,image,id:productId,...(coupon?{code:coupon.code,percent:coupon.percent,fixed:coupon.fixed,minimum:coupon.minimum,expires:coupon.expires}:{})});return {ok:true};}
  if(path==="/newsletter-retry"&&admin){await sql("UPDATE newsletter_deliveries SET status='Queued',attempts=0,updated=? WHERE job=? AND status='Failed'",[new Date().toISOString(),number(b.id)]);return {ok:true};}
  // Each placement/settings group is persisted independently. The serialized DB
  // transaction reads the latest config before merging; other drafts cannot overwrite it.
  if(path==="/storefront-placement"&&admin){
    const prior=await storefront(), cats=await getCategories(), scope=b.scope;
    const base={...defaults,slides:defaults.slides.map(x=>({...x,category:""})),festivalCategory:""};
    const next=structuredClone(prior);
    const saveMedia=async(input,old,upload,clear,label,mobile=false)=>{
      if(input[upload]){try{return await savePromotionImage(input[upload],mobile)}catch(err){if(err.status)throw Object.assign(Error(label+": "+err.message),{status:err.status});throw err}}
      return input[clear]?"":old||"";
    };
    if(scope==="campaign"){
      const n=number(b.slot,0,4),hero=n<3,i=hero?n:n-3,kind=hero?"heroSettings":"offerSettings",ids=hero?"premiumProductIds":"offerProductIds",size=hero?3:2;
      const label=hero?"Hero "+(i+1):"Offer banner "+(i===0?"A":"B");
      check(b.settings&&typeof b.settings==="object",label+": missing settings");
      const input=b.settings, id=number(b.productId??0,0,Number.MAX_SAFE_INTEGER);
      const candidate={...base,[kind]:Array.from({length:size},(_,j)=>j===i?input:{}),[ids]:Array.from({length:size},(_,j)=>j===i?id:0)};
      if(hero){check(b.slide&&typeof b.slide==="object",label+": missing collection");candidate.slides=base.slides.map((x,j)=>j===i?b.slide:x);}
      let clean;try{clean=storefrontInput(candidate,cats)}catch(err){if(err.status)throw Object.assign(Error(label+": "+err.message),{status:err.status});throw err}
      if(id&&clean[kind][i].enabled){const product=await one(products+" WHERE p.id=? AND p.status='Live' AND a.status='Approved' AND p.stock>0"+activeSellerSQL(),[id]);const paidPlan=product?await currentSubscription(product.seller):null;const planEligible=hero?paidPlan?.plan==="premium":["growth","premium"].includes(paidPlan?.plan);check(product&&(clean[kind][i].source==="manual"||planEligible),label+": choose an approved, in-stock product from a subscription plan eligible for this placement, or use an Admin-curated catalog product.");}
      const setting=clean[kind][i],old=prior[kind]?.[i]||{};
      setting.image=await saveMedia(input,old.image,"photo","clearPhoto",label+" / Desktop image");
      setting.mobileImage=await saveMedia(input,old.mobileImage,"mobilePhoto","clearMobilePhoto",label+" / Mobile image",true);
      next[kind]=Array.from({length:size},(_,j)=>j===i?setting:prior[kind]?.[j]||{});
      next[ids]=Array.from({length:size},(_,j)=>j===i?id:prior[ids]?.[j]||0);
      if(hero)next.slides=prior.slides.map((x,j)=>j===i?clean.slides[i]:x);
    }else if(scope==="sections"){
      const clean=storefrontInput({...base,sections:b.sections,marquee:b.marquee,festivalTitle:b.festivalTitle,festivalCategory:b.festivalCategory},cats);
      for(const k of ["sections","marquee","festivalTitle","festivalCategory"])next[k]=clean[k];
      for(const key of ["bestEnabled","picksEnabled"]){
        if(b[key]!==undefined){
          check(typeof b[key]==="boolean","Invalid section visibility");
          next[key]=b[key];
        }
      }
      if(b.layout!==undefined){
        check(Array.isArray(b.layout)&&b.layout.length<=40,"Use up to 40 sections");
        const seen=new Set();
        next.layout=b.layout.map(x=>{
          check(x&&typeof x.key==="string"&&(defaults.sections.includes(x.key)||x.key==="Premium picks"||/^custom-[a-z0-9-]{1,60}$/.test(x.key))&&!seen.has(x.key),"Invalid or duplicate section");
          seen.add(x.key);
          const locked=["Best sellers","Premium picks"].includes(x.key);
          check(["auto","category","manual"].includes(x.mode)&&(!locked||x.mode==="auto"),"Invalid collection type");
          if(x.mode==="category")check(cats.some(c=>c.name===x.category&&Number(c.active)),"Choose an active category");
          check(Array.isArray(x.ids)&&x.ids.length<=24,"Select up to 24 products");
          return {key:x.key,title:str(x.title,90),ta:str(x.ta,120),mode:x.mode,category:x.mode==="category"?x.category:"",enabled:locked||x.enabled!==false,count:locked?6:number(x.count,1,24),ids:[...new Set(x.ids.map(v=>number(v,1,Number.MAX_SAFE_INTEGER)))]};
        });
      }
    }else if(scope==="best"){
      check(Array.isArray(b.ids)&&b.ids.length<=6,"Choose up to six best sellers");
      const ids=[...new Set(b.ids.map(v=>number(v,1,Number.MAX_SAFE_INTEGER)))];
      // Only automatic ranking depends on sales history.
      for(const pid of ids)check(await one(products+" WHERE p.id=? AND p.status='Live' AND p.stock>0 AND a.status='Approved'"+activeSellerSQL(),[pid]),"Choose a live, in-stock product from an active approved seller");
      const sellerIds=b.sellerIds===undefined?(prior.bestSellerIds||[]):b.sellerIds;
      check(Array.isArray(sellerIds)&&sellerIds.length<=100,"Choose up to 100 seller accounts");
      const selected=[...new Set(sellerIds.map(v=>number(v,1,Number.MAX_SAFE_INTEGER)))];
      for(const id of selected)check(await one("SELECT a.id FROM accounts a WHERE a.kind='seller' AND a.status='Approved' AND a.id=?"+activeSellerSQL(),[id]),"Choose an active approved seller");
      if(selected.length&&!b.auto)for(const pid of ids)check(await one("SELECT id FROM products WHERE id=? AND seller IN ("+selected.map(()=>"?").join(",")+")",[pid,...selected]),"Choose products from the selected sellers");
      next.bestSellerIds=selected;next.bestIds=ids;next.bestAuto=b.auto===true;next.bestEnabled=b.enabled!==false;
    }else if(scope==="budget"){
      check(Array.isArray(b.budgets)&&b.budgets.length>=1&&b.budgets.length<=8,"Add between 1 and 8 budget cards");
      const prevBudgets=prior.budgets||[];
      const seen=new Set(),budgets=[];
      for(const x of b.budgets){
        const max=number(x.max,1,1000000);
        check(!seen.has(max),"Each budget price limit must be different");seen.add(max);
        const old=prevBudgets.find(o=>Number(o.max)===max);
        const image=await saveMedia(x,old?.image,"photo","clearPhoto","Budget under "+max+" / Image",true);
        budgets.push({max,image});
      }
      next.budgets=budgets.sort((p,q)=>p.max-q.max);
    }else if(scope==="delivery"){
      const clean=storefrontInput({...base,pins:b.pins,minDays:b.minDays,maxDays:b.maxDays},cats);
      for(const k of ["pins","minDays","maxDays"])next[k]=clean[k];
    }else if(scope==="premium-picks"){
      check(Array.isArray(b.ids)&&b.ids.length<=6,"Select up to six premium products");
      const ids=b.ids.map(x=>number(x,1,Number.MAX_SAFE_INTEGER));
      check(new Set(ids).size===ids.length,"Duplicate premium products");
      for(const id of ids){const p=await one(products+" WHERE p.id=? AND p.status='Live' AND p.stock>0 AND a.status='Approved'"+activeSellerSQL(),[id]);check(p&&(await currentSubscription(p.seller))?.plan==="premium","A selected product is no longer eligible for Premium picks. Remove it and try again.");}
      next.picksEnabled=b.enabled!==false;next.bestSellerPicks=ids;next.bestSellerAutoFill=b.autoFill===true;
    }else if(scope==="homepage-categories"){
      check(Array.isArray(b.tiles)&&b.tiles.length<=40,"Choose up to 40 homepage categories");
      const unique=new Set(), tiles=[];
      for(const tile of b.tiles){
        const id=number(tile.categoryId,1,Number.MAX_SAFE_INTEGER), category=cats.find(x=>Number(x.id)===id);
        check(category&&!unique.has(id),"Choose a valid, unique catalogue category");unique.add(id);
        const label=String(tile.label||"").trim(),ta=String(tile.ta||"").trim();
        check(label.length<=80&&ta.length<=160,"Category "+category.name+": label is too long");
        const old=prior.homepageCategories?.find(c=>Number(c.categoryId)===id);
        const image=await saveMedia(tile,old?.image,"photo","clearPhoto","Category "+category.name+" / Image",true);
        tiles.push({categoryId:id,label,ta,image,enabled:tile.enabled!==false});
      }
      next.homepageCategories=tiles;
    }else check(false,"Unknown storefront placement");
    const payload=JSON.stringify(next);
    if(await one("SELECT id FROM storefront_config WHERE code=?",["home"]))await sql("UPDATE storefront_config SET payload=? WHERE code=?",[payload,"home"]);else await sql("INSERT INTO storefront_config(code,payload) VALUES(?,?)",["home",payload]);
    return {ok:true,storefront:next};
  }
  if(path==="/storefront-config"&&admin){const config=storefrontInput(b,await getCategories());for(const [groupIndex,[ids,settings]] of [[0,[config.offerProductIds,config.offerSettings]],[1,[config.premiumProductIds,config.heroSettings]]].entries())for(const [i,id] of ids.entries()){if(!id)continue;const hero=groupIndex===1,product=await one(products+" WHERE p.id=? AND p.status='Live' AND a.status='Approved' AND p.stock>0"+activeSellerSQL(),[id]);const paidPlan=product?await currentSubscription(product.seller):null;const planEligible=hero?paidPlan?.plan==="premium":["growth","premium"].includes(paidPlan?.plan);check(product&&(settings[i]?.source==="manual"||planEligible),"Choose an available product with a subscription eligible for this promotion, or use an Admin-curated catalog product");}const prior=await storefront();for(const [kind,count] of [["heroSettings",3],["offerSettings",2]])for(let i=0;i<count;i++){const next=config[kind][i],old=prior[kind]?.[i]||{},input=b[kind]?.[i]||{};for(const [field,upload,clear] of [["image","photo","clearPhoto"],["mobileImage","mobilePhoto","clearMobilePhoto"]]){next[field]=input[upload]?await savePromotionImage(input[upload],field==="mobileImage"):input[clear]?"":old[field]||"";}}const payload=JSON.stringify({...prior,...config});if(await one("SELECT id FROM storefront_config WHERE code=?",["home"]))await sql("UPDATE storefront_config SET payload=? WHERE code=?",[payload,"home"]);else await sql("INSERT INTO storefront_config(code,payload) VALUES(?,?)",["home",payload]);return {ok:true};}
  if(path==="/notice-read"&&admin){const key=str(b.key,100);check((await notices(u.id)).some(x=>x.key===key),"Notification not found");if(!await one("SELECT id FROM admin_notice_reads WHERE account=? AND notice=?",[u.id,key]))await sql("INSERT INTO admin_notice_reads(account,notice) VALUES(?,?)",[u.id,key]);return {ok:true};}
  if(path==="/subscription-plan"&&admin){const code=str(b.code,30).toLowerCase();check(/^[a-z0-9-]+$/.test(code),"Invalid plan code");const args=[str(b.name,80),number(b.amount,100,100000000),number(b.days,1,3650),number(b.productLimit,0,100000),number(b.active,0,1)];if(await one("SELECT id FROM subscription_plans WHERE code=?",[code]))await sql("UPDATE subscription_plans SET name=?,amount=?,days=?,productLimit=?,active=? WHERE code=?",[...args,code]);else await sql("INSERT INTO subscription_plans(name,amount,days,productLimit,active,code) VALUES(?,?,?,?,?,?)",[...args,code]);return {ok:true};}
  if(path==="/policy"&&admin){const code=str(b.code,80);check(await one("SELECT id FROM policies WHERE code=?",[code]),"Policy not found");await sql("UPDATE policies SET title=?,body=?,version=version+1 WHERE code=?",[str(b.title,120),str(b.body,16000),code]);return {ok:true};}
  if(path==="/quote" && buyer){const {items,...quote}=await cartQuote(u,b.code,b.buyProduct,b.buyQty,b.buySize);return quote;}
  if(path==="/coupon" && admin){
    const code=str(b.code,32).toUpperCase();check(/^[A-Z0-9_-]{3,32}$/.test(code),"Use 3–32 letters, numbers, underscores or hyphens");
    const fixed=number(b.fixed||0,0,10000000),expires=b.expires?String(b.expires):"",usageLimit=number(b.usageLimit||0,0,10000000);check(!expires||Number.isFinite(Date.parse(expires)),"Invalid coupon expiry");const params=[fixed?0:number(b.percent,1,90),number(b.minimum,0),number(b.active,0,1)];
    if(await one("SELECT id FROM coupons WHERE code=?",[code]))await sql("UPDATE coupons SET percent=?,minimum=?,active=? WHERE code=?",[...params,code]);
    else await sql("INSERT INTO coupons(percent,minimum,active,code) VALUES(?,?,?,?)",[...params,code]);
    if(await one("SELECT id FROM coupon_rules WHERE code=?",[code]))await sql("UPDATE coupon_rules SET fixed=?,expires=?,usageLimit=? WHERE code=?",[fixed,expires?new Date(expires).toISOString():"",usageLimit,code]);else await sql("INSERT INTO coupon_rules(fixed,expires,usageLimit,code) VALUES(?,?,?,?)",[fixed,expires?new Date(expires).toISOString():"",usageLimit,code]);
  } else if(path==="/commission" && admin){const rate=number(b.rate,0,100);const old=await one("SELECT commissionRate FROM platform_config");await sql("UPDATE platform_config SET commissionRate=?",[rate]);if(Number(old?.commissionRate)!==rate){for(const s of await sql("SELECT id FROM accounts WHERE kind='seller' AND status='Approved'"))await notifySeller(s.id,"Commission updated","Platform commission is now "+rate+"%.");}}
  else if(path==="/payout-processing" && admin){const row=await one("SELECT * FROM seller_payouts WHERE id=?",[number(b.id,1,1000000000)]);check(row,"Payout not found");check(row.status==="Pending","Only pending payouts can be moved to processing");await sql("UPDATE seller_payouts SET status='Processing',updated=? WHERE id=? AND status='Pending'",[new Date().toISOString(),row.id]);}
  else if(path==="/payout-complete" && admin){const row=await one("SELECT * FROM seller_payouts WHERE id=?",[number(b.id,1,1000000000)]);check(row,"Payout not found");check(row.status!=="Completed","Payout already completed");check(Number(row.payable)>0,"Nothing payable on this order");const ref=str(b.reference,80).trim();check(ref,"Enter the transfer reference");const method=["Bank transfer","UPI","Cheque","Cash","Other"].includes(b.method)?b.method:"Bank transfer";const at=new Date().toISOString();await sql("UPDATE seller_payouts SET status='Completed',paidAt=?,reference=?,method=?,updated=? WHERE id=? AND status<>'Completed'",[at,ref,method,at,row.id]);await notifySeller(row.seller,"Payment cleared","Payment of "+rupees(row.payable)+" cleared on "+at.slice(0,16).replace("T"," ")+" UTC via "+method+". Reference: "+ref+".");}
  else if(path==="/seller-notice-read" && seller){await sql("UPDATE seller_notifications SET readAt=? WHERE account=? AND (?=0 OR id=?)",[new Date().toISOString(),u.id,number(b.id,0,1000000000),number(b.id,0,1000000000)]);}
  else if(path==="/bank-details" && seller){const holder=str(b.holder,100).trim(),bankName=str(b.bankName,100).trim(),accountNumber=String(b.accountNumber||"").replace(/\s/g,""),ifsc=String(b.ifsc||"").trim().toUpperCase();check(holder.length>1,"Enter the account holder name");check(bankName.length>1,"Enter the bank name");check(/^\d{6,18}$/.test(accountNumber),"Enter a valid bank account number");check(/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc),"Enter a valid IFSC code");await sql("INSERT INTO seller_bank_accounts(account,holder,bankName,accountNumber,ifsc,updated) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE holder=VALUES(holder),bankName=VALUES(bankName),accountNumber=VALUES(accountNumber),ifsc=VALUES(ifsc),updated=VALUES(updated)",[u.id,holder,bankName,accountNumber,ifsc,new Date().toISOString()]);}
  else if(path==="/category-delete"&&admin){const old=await one("SELECT * FROM marketplace_categories WHERE id=?",[id]);check(old,"Category not found");check(!await one("SELECT id FROM products WHERE category=?",[old.name]),"Move products to another category before deleting");check(!await one("SELECT id FROM marketplace_categories WHERE parent=?",[old.name]),"Move subcategories before deleting");check(!await one("SELECT account FROM seller_applications WHERE category=?",[old.name]),"Category is used by seller applications");const cfg=await storefront();check(!cfg.slides.some(x=>x.category===old.name)&&cfg.festivalCategory!==old.name,"Category is used by storefront campaigns");await sql("DELETE FROM category_presentation WHERE category=?",[id]);await sql("DELETE FROM marketplace_categories WHERE id=?",[id]);return {ok:true};}
  else if (path === "/category" && admin) {
    const name=str(b.name,80), parent=String(b.parent || "").trim();const old=id?await one("SELECT * FROM marketplace_categories WHERE id=?",[id]):null;check(!id||old,"Category not found");
    check(!/^(food|homemade foods|breakfast|lunch|dinner|cooked meals|hair care|kitchen products|handbags)$/i.test(name),"Use the existing approved category");
    check(parent.length<=80 && parent!==name,"Invalid parent category");
    check(!(await one("SELECT id FROM marketplace_categories WHERE name=? AND id<>?",[name,id])),"Category already exists");
    if(parent) check((await getCategories()).some(x=>x.name===parent),"Parent category not found");
    const all=await getCategories();let ancestor=parent;const seen=new Set([name,old?.name]);while(ancestor){check(!seen.has(ancestor),"Invalid category hierarchy");seen.add(ancestor);ancestor=all.find(c=>c.name===ancestor)?.parent||"";}let category=id;if(old){await sql("UPDATE marketplace_categories SET name=?,parent=? WHERE id=?",[name,parent,id]);if(old.name!==name){await sql("UPDATE products SET category=? WHERE category=?",[name,old.name]);await sql("UPDATE marketplace_categories SET parent=? WHERE parent=?",[name,old.name]);await sql("UPDATE seller_applications SET category=? WHERE category=?",[name,old.name]);const cfg=await storefront();cfg.slides=cfg.slides.map(x=>x.category===old.name?{...x,category:name}:x);if(cfg.festivalCategory===old.name)cfg.festivalCategory=name;if(await one("SELECT id FROM storefront_config WHERE code=?",["home"]))await sql("UPDATE storefront_config SET payload=? WHERE code=?",[JSON.stringify(cfg),"home"]);}}else category=(await sql("INSERT INTO marketplace_categories(name,parent) VALUES(?,?)",[name,parent])).insertId;const meta=await one("SELECT * FROM category_presentation WHERE category=?",[category]);const args=[b.photo?await saveImage(b.photo,"cover"):b.clearPhoto?"":meta?.image||"",String(b.ta||"").slice(0,160),number(b.position??1000,0,99999),b.active===false?0:1,b.homepage===false?0:1];if(meta)await sql("UPDATE category_presentation SET image=?,ta=?,position=?,active=?,homepage=? WHERE category=?",[...args,category]);else await sql("INSERT INTO category_presentation(image,ta,position,active,homepage,category) VALUES(?,?,?,?,?,?)",[...args,category]);await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)",[u.id,"category",String(category),new Date().toISOString()]);
  } else if (path === "/enquiry" && admin) {
    check(["Open","Resolved"].includes(b.status),"Invalid status");
    await sql("UPDATE enquiries SET status=? WHERE id=?",[b.status,id]);
  } else if (path === "/profile") {
    await sql(
      "UPDATE accounts SET name=?,city=?,address=?,story=? WHERE id=?",
      [
        str(b.name),
        str(b.city, 80),
        String(b.address || "").slice(0, 500),
        seller ? str(b.story, 1200) : "",
        u.id,
      ],
    );
  } else if (path === "/banner" && admin)
    await sql("UPDATE settings SET message=?", [str(b.message, 90)]);
  else if(path==="/admin-account-edit"&&admin){const account=await one("SELECT id,kind,brand FROM accounts WHERE id=? AND kind!='admin'",[id]);check(account,"Account not found");if(account.kind==="seller"&&account.brand&&(b.photo||b.clearPhoto)){const old=await one("SELECT * FROM brand_profiles WHERE brand=?",[account.brand]);const logo=b.clearPhoto?"":await saveImage(b.photo,"contain");if(old)await sql("UPDATE brand_profiles SET logo=? WHERE brand=?",[logo,account.brand]);else await sql("INSERT INTO brand_profiles(brand,logo,featured) VALUES(?,?,0)",[account.brand,logo]);}await sql("UPDATE accounts SET name=?,city=?,story=? WHERE id=?",[str(b.name,100),str(b.city,80),String(b.story||"").slice(0,1200),id]);await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)",[u.id,"account-edit",String(id),new Date().toISOString()]);return {ok:true};}
  else if (path === "/seller-test-flag" && admin) {
    const account = await one("SELECT id,kind,isTest FROM accounts WHERE id=? AND kind='seller'", [id]);
    check(account, "Seller not found");
    const isTest = b.isTest ? 1 : 0;
    await sql("UPDATE accounts SET isTest=? WHERE id=? AND kind='seller'", [isTest, id]);
    await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)", [u.id, isTest ? "seller-marked-test" : "seller-test-flag-removed", String(id), new Date().toISOString()]);
    return {ok:true,isTest:!!isTest};
  } else if ((path === "/account-delete" || path === "/account-delete-test") && admin) {
    const account = await one("SELECT id,name,email,brand,city FROM accounts WHERE id=? AND kind='seller'", [id]);
    check(account, "Seller not found");

    // Delete seller access and catalogue for every status. Keep purchase,
    // payout and subscription rows intact, and retain a compact identity
    // snapshot so Admin reports remain readable after the account is removed.
    const contact = await one("SELECT phone FROM account_contacts WHERE account=?", [id]);
    const payoutCount = await one("SELECT COUNT(*) AS n FROM seller_payouts WHERE seller=?", [id]);
    const productIds = "SELECT id FROM products WHERE seller=?";
    await transaction(async () => {
      await sql("INSERT INTO deleted_sellers(account,name,email,brand,city,phone,deletedAt) VALUES(?,?,?,?,?,?,?)", [id,account.name,account.email,account.brand,account.city,contact?.phone||"",new Date().toISOString()]);
      await sql(`DELETE FROM cart WHERE product IN (${productIds})`, [id]);
      await sql(`DELETE FROM cart_sizes WHERE product IN (${productIds})`, [id]);
      await sql(`DELETE FROM product_sizes WHERE product IN (${productIds})`, [id]);
      await sql(`DELETE FROM saved WHERE product IN (${productIds})`, [id]);
      await sql(`DELETE FROM reviews WHERE product IN (${productIds})`, [id]);
      await sql(`DELETE FROM product_images WHERE product IN (${productIds})`, [id]);
      await sql(`DELETE FROM product_metadata WHERE product IN (${productIds})`, [id]);
      await sql("DELETE FROM products WHERE seller=?", [id]);
      for (const table of ["seller_applications", "credential_versions", "account_contacts", "admin_security", "policy_acceptances", "admin_notice_reads", "seller_notifications"])
        await sql(`DELETE FROM ${table} WHERE account=?`, [id]);
      // Keep bank details only where payout history needs them for Admin settlement/audit.
      if (Number(payoutCount.n) === 0) await sql("DELETE FROM seller_bank_accounts WHERE account=?", [id]);
      await sql("DELETE FROM email_codes WHERE email=?", [account.email]);
      if (contact?.phone) await sql("DELETE FROM email_codes WHERE email=?", [contact.phone]);
      if (account.brand) await sql("DELETE FROM brand_profiles WHERE brand=? AND NOT EXISTS (SELECT 1 FROM accounts WHERE kind='seller' AND brand=? AND id<>?)", [account.brand, account.brand, id]);
      await sql("DELETE FROM accounts WHERE id=? AND kind='seller'", [id]);
      await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)", [u.id, "seller-deleted", String(id), new Date().toISOString()]);
    });
    return {ok:true,emailReleased:true,historyPreserved:true};
  } else if (path === "/account" && admin) {
    check(["Approved", "Rejected", "Suspended", "Pending"].includes(b.status));
    if (b.status === "Pending") check(await one("SELECT id FROM accounts WHERE id=? AND kind='seller' AND status='Rejected'", [id]), "Only rejected sellers can be reopened");
    if(b.status==="Approved"&&await application(id))check(await currentSubscription(id),"Seller payment must be verified before approval");
    await sql("UPDATE accounts SET status=? WHERE id=? AND kind!='admin'", [
      b.status,
      id,
    ]);
    await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)",[u.id,"account-status:"+b.status,String(id),new Date().toISOString()]);
  } else if (path === "/product" && (seller||admin)) {
    const old = await one("SELECT * FROM products WHERE id=?"+(admin?"":" AND seller=?"), admin?[id]:[id,u.id]);
    const sellerId=admin?(old?.seller||number(b.seller)):u.id;
    check(!admin||old||await one("SELECT id FROM accounts WHERE id=? AND kind='seller' AND status='Approved'",[sellerId]),"Select an approved seller");
    check(!id || (old&&old.status!=="Deleted"));
    if(!admin&&await application(sellerId)){const sub=await currentSubscription(sellerId);check(sub,"Seller subscription is inactive");if(!old&&sub.productLimit){const n=await one("SELECT COUNT(*) AS n FROM products WHERE seller=? AND status NOT IN ('Archived','Deleted')",[sellerId]);check(n.n<sub.productLimit,"Subscription product limit reached");}}
    check((await getCategories()).some(c=>c.name===b.category&&(admin||Number(c.active))),"Invalid category");
    check(!/^(food|homemade foods|breakfast|lunch|dinner|cooked meals)$/i.test(b.category),"Only approved sweets, snacks and bakery products are allowed");
    let image = old?.image;
    if (b.photo) {
      image = await saveImage(b.photo,b.fit);
    }
    check(image, "Photo required");
    const params = [
      str(b.title, 160),
      number(b.price),
      b.originalPrice ? number(b.originalPrice, +b.price + 1) : 0,
      number(b.stock, 0),
      b.category,
      image,
      str(b.description, 1200),
      admin?(old?.status==="Live"?"Live":"Pending"):"Pending",
      sellerId,
    ];
    let productId=id;
    if (old)
      await sql(
        "UPDATE products SET title=?,price=?,originalPrice=?,stock=?,category=?,image=?,description=?,status=?,seller=? WHERE id=?",
        [...params, id],
      );
    else productId=(await sql("INSERT INTO products(title,price,originalPrice,stock,category,image,description,status,seller) VALUES(?,?,?,?,?,?,?,?,?)",params)).insertId;
    if (b.sizes !== undefined) {
      check(Array.isArray(b.sizes) && b.sizes.length <= 40, "Add up to 40 product sizes");
      const cleanedSizes = b.sizes.map(row => {
        check(row && typeof row === "object", "Invalid size inventory row");
        const size = String(row.size ?? "").trim();
        check(size.length > 0 && size.length <= 30 && /^[A-Za-z0-9 ._-]+$/.test(size), "Enter a valid size label");
        const quantity = number(row.quantity, 0, 1000000);
        return {size, quantity};
      });
      check(new Set(cleanedSizes.map(x=>x.size.toLowerCase())).size === cleanedSizes.length, "Each size can be added only once");
      await sql("DELETE FROM product_sizes WHERE product=?", [productId]);
      for (const row of cleanedSizes) await sql("INSERT INTO product_sizes(product,size,quantity) VALUES(?,?,?)", [productId,row.size,row.quantity]);
      const totalStock = cleanedSizes.length ? cleanedSizes.reduce((sum,row)=>sum+row.quantity,0) : number(b.stock,0);
      await sql("UPDATE products SET stock=? WHERE id=?", [totalStock,productId]);
      if (cleanedSizes.length) await sql("DELETE FROM cart WHERE product=?", [productId]);
      // Remove stale size-specific cart entries. Checkout validates availability
      // again on the server, so quantity changes cannot be used to oversell.
      if (cleanedSizes.length) {
        const placeholders = cleanedSizes.map(()=>"?").join(",");
        await sql(`DELETE FROM cart_sizes WHERE product=? AND size NOT IN (${placeholders})`, [productId,...cleanedSizes.map(x=>x.size)]);
      } else {
        await sql("DELETE FROM cart_sizes WHERE product=?", [productId]);
      }
    }
    if(b.variantGroup!==undefined){
      const metadata=metadataInput(b);
      if(await one("SELECT id FROM product_metadata WHERE product=?",[productId])) await sql("UPDATE product_metadata SET variantGroup=?,sizeLabel=?,colourLabel=?,sizeGuide=?,specifications=? WHERE product=?",[...metadata,productId]);
      else await sql("INSERT INTO product_metadata(variantGroup,sizeLabel,colourLabel,sizeGuide,specifications,product) VALUES(?,?,?,?,?,?)",[...metadata,productId]);
      // Keep only the one matching legacy SKU size in its basket. If the
      // listing is no longer a legacy size SKU, remove obsolete sized lines;
      // true size inventory rows are managed independently above.
      if(!(await one("SELECT id FROM product_sizes WHERE product=?",[productId]))) {
        if(metadata[0]&&metadata[1]) await sql("DELETE FROM cart_sizes WHERE product=? AND size<>?",[productId,metadata[1]]);
        else await sql("DELETE FROM cart_sizes WHERE product=?",[productId]);
      }
    }
    if(admin)await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)",[u.id,"product-edit",String(productId),new Date().toISOString()]);
    if (b.gallery!==undefined) {
      check(Array.isArray(b.gallery)&&b.gallery.length<=3,"Up to 3 additional images");
      if(b.gallery.length || b.clearGallery){const processed=[];for(const photo of b.gallery)processed.push(await saveImage(photo,b.fit));await sql("DELETE FROM product_images WHERE product=?",[productId]);for(const image of processed)await sql("INSERT INTO product_images(product,image) VALUES(?,?)",[productId,image]);}else if(b.existingGallery!==undefined){const prior=(await sql("SELECT image FROM product_images WHERE product=? ORDER BY id",[productId])).map(x=>x.image);check(Array.isArray(b.existingGallery)&&b.existingGallery.length<=3&&new Set(b.existingGallery).size===b.existingGallery.length&&b.existingGallery.every(x=>prior.includes(x)),"Invalid gallery selection");if(JSON.stringify(prior)!==JSON.stringify(b.existingGallery)){await sql("DELETE FROM product_images WHERE product=?",[productId]);for(const image of b.existingGallery)await sql("INSERT INTO product_images(product,image) VALUES(?,?)",[productId,image]);}}
    }
  } else if (seller && path==="/delete-product"){
    check(await one("SELECT id FROM products WHERE id=? AND seller=? AND status<>'Deleted'",[id,u.id]),"Product unavailable");
    await sql("UPDATE products SET status='Deleted' WHERE id=? AND seller=?",[id,u.id]);
    for(const table of ["saved","cart","cart_sizes","product_sizes"])await sql("DELETE FROM "+table+" WHERE product=?",[id]);
  } else if (path === "/publish" && (admin || seller)) {
    check(
      (admin && ["Live", "Rejected"].includes(b.status)) ||
        b.status === "Archived",
    );
    const before=await one("SELECT * FROM products WHERE id=?",[id]);
    check(before&&before.status!=="Deleted","Product unavailable");if(b.status==="Live")check(before&&(await getCategories()).some(c=>c.name===before.category&&Number(c.active))&&! /^(Food|Homemade foods|Breakfast|Lunch|Dinner|Cooked meals)$/i.test(before.category),"Choose an approved product category before publishing");
    await sql(
      "UPDATE products SET status=? WHERE id=?" +
        (admin ? "" : " AND seller=?"),
      admin ? [b.status, id] : [b.status, id, u.id],
    );
    if(admin)await sql("INSERT INTO admin_audit(account,action,target,created) VALUES(?,?,?,?)",[u.id,"product-status:"+b.status,String(id),new Date().toISOString()]);
    if(admin&&b.status==="Live"&&before?.status!=="Live"){const p=await one(products+" WHERE p.id=?",[id]);if(p&&p.sellerStatus==="Approved"){const payload={kind:"product",id:p.id,title:p.title,description:p.description,price:p.price,originalPrice:p.originalPrice,image:p.image,brand:p.brand,category:p.category};const old=await one("SELECT payload FROM newsletter_jobs WHERE eventKey=?",["product:"+id]);if(!old)await enqueueMail("product:"+id,"New arrival: "+p.title.slice(0,150),payload);else if(p.originalPrice>p.price||JSON.parse(old.payload).price>p.price)await enqueueMail(`price:${id}:${p.price}:${p.originalPrice}`,"Special offer: "+p.title.slice(0,150),{...payload,kind:"product-offer",originalPrice:p.originalPrice});}}
  } else if (path === "/order" && (admin || seller || buyer)) {
    const o = await one("SELECT * FROM purchases WHERE id=?" + (process.env.DB_DRIVER === "sqlite" ? "" : " FOR UPDATE"), [id]);
    check(
      o &&
        (admin || (seller && o.seller === u.id) || (buyer && o.buyer === u.id)),
    );
    const allowed = {
      Placed: ["Packed", "Cancelled"],
      Packed: ["Shipped", "Cancelled"],
      Shipped: ["Delivered"],
      Delivered: ["Return requested"],
      "Return requested": ["Returned", "Return declined"],
    };
    check(
      allowed[o.status]?.includes(b.status) &&
        (!buyer || ["Cancelled", "Return requested"].includes(b.status)) &&
        (!buyer || b.status !== "Cancelled" || o.status === "Placed") &&
        (!seller ||
          !["Returned", "Return declined", "Return requested"].includes(
            b.status,
          )),
      "Invalid status change",
    );
    if (["Cancelled", "Returned"].includes(b.status))
      await releaseStock([{product:o.product,qty:o.qty,size:o.size||""}]);
    await sql("UPDATE purchases SET status=? WHERE id=?", [b.status, id]);
  } else if (buyer && path === "/review") {
    check(
      await one(
        "SELECT id FROM purchases WHERE buyer=? AND product=? AND status='Delivered'",
        [u.id, id],
      ),
      "Only delivered products can be reviewed",
    );
    const stars=number(b.stars,1,5),body=str(b.body,500);
    const old=await one("SELECT id FROM reviews WHERE buyer=? AND product=?",[u.id,id]);
    if(old)await sql("UPDATE reviews SET stars=?,body=? WHERE id=?",[stars,body,old.id]);
    else await sql("INSERT INTO reviews(buyer,product,stars,body) VALUES(?,?,?,?)",[u.id,id,stars,body]);
    if(b.photo||b.removePhoto){
      const row=old||await one("SELECT id FROM reviews WHERE buyer=? AND product=?",[u.id,id]);
      await sql("DELETE FROM review_media WHERE reviewId=?",[row.id]);
      if(b.photo)await sql("INSERT INTO review_media(reviewId,image) VALUES(?,?)",[row.id,await saveImage(b.photo,"contain")]);
    }
  } else if((buyer||admin)&&path==="/delete-review"){
    const row=await one("SELECT buyer FROM reviews WHERE id=?",[id]);
    check(row&&(admin||row.buyer===u.id),"Review unavailable");
    await sql("DELETE FROM review_media WHERE reviewId=?",[id]);
    await sql("DELETE FROM reviews WHERE id=?",[id]);
  } else if(buyer && path==="/move-to-cart"){
    const p=await one(products+" WHERE p.id=? AND p.status='Live' AND a.status='Approved'"+activeSellerSQL(),[id]);check(p,"Product unavailable");check(await one("SELECT id FROM saved WHERE buyer=? AND product=?",[u.id,id]),"Product is not in your wishlist");const sizes=await sql("SELECT size,quantity FROM product_sizes WHERE product=? AND quantity>0 ORDER BY size",[id]);check(!sizes.length&&!p.variantGroup,"Choose a size on the product page before moving this item to your bag.");const row=await one("SELECT * FROM cart WHERE buyer=? AND product=?",[u.id,id]);const n=(row?.qty||0)+1;check(n<=Math.min(99,p.stock),"Stock limit reached");if(row)await sql("UPDATE cart SET qty=? WHERE id=?",[n,row.id]);else await sql("INSERT INTO cart(buyer,product,qty) VALUES(?,?,?)",[u.id,id,n]);await sql("DELETE FROM saved WHERE buyer=? AND product=?",[u.id,id]);
  } else if (buyer && ["/saved", "/cart"].includes(path)) {
    const table = path.slice(1);
    if (table === "saved") {
      await sql("DELETE FROM saved WHERE buyer=? AND product=?", [u.id,id]);
      if (b.qty) await sql("INSERT INTO saved(buyer,product) VALUES(?,?)", [u.id,id]);
    } else {
      const p = await one(products + " WHERE p.id=? AND p.status='Live' AND a.status='Approved'"+activeSellerSQL(), [id]);
      check(p, "Product unavailable");
      const sizes = await sql("SELECT size,quantity FROM product_sizes WHERE product=?", [id]);
      const qty = b.qty ? number(b.qty,1,99) : 0;
      if (sizes.length) {
        const size = str(b.size,30);
        const available = sizes.find(x=>x.size===size);
        if (qty) check(available && Number(available.quantity)>=qty, "This size is unavailable or has insufficient stock.");
        await sql("DELETE FROM cart_sizes WHERE buyer=? AND product=? AND size=?", [u.id,id,size]);
        if (qty) await sql("INSERT INTO cart_sizes(buyer,product,size,qty) VALUES(?,?,?,?)", [u.id,id,size,qty]);
      } else if (p.variantGroup && p.sizeLabel) {
        const size = str(b.size,30);
        if (qty) check(size===p.sizeLabel && p.stock>=qty, "This size is unavailable or has insufficient stock.");
        await sql("DELETE FROM cart WHERE buyer=? AND product=?", [u.id,id]);
        await sql("DELETE FROM cart_sizes WHERE buyer=? AND product=? AND size=?", [u.id,id,size]);
        if (qty) await sql("INSERT INTO cart_sizes(buyer,product,size,qty) VALUES(?,?,?,?)", [u.id,id,size,qty]);
      } else {
        check(!b.size, "This product does not use size variants.");
        await sql("DELETE FROM cart WHERE buyer=? AND product=?", [u.id,id]);
        if (qty) await sql("INSERT INTO cart(buyer,product,qty) VALUES(?,?,?)", [u.id,id,number(qty,1,Math.min(99,p.stock))]);
      }
    }
  } else if (buyer && path === "/checkout-order") {
    return createProductOrder(u, b);
  } else if (buyer && path === "/checkout-verify") {
    return verifyProductOrder(u, b);
  } else if (buyer && path === "/checkout-cancel") {
    return cancelProductOrder(u, b);
  } else if (buyer && path === "/checkout") {
    check(false, "Online payment is required. Use Pay now.");
    if(b.requestKey){const requestKey=str(b.requestKey,80);if(await one("SELECT id FROM checkout_requests WHERE buyer=? AND requestKey=?",[u.id,requestKey]))return {ok:true,repeated:true};await sql("INSERT INTO checkout_requests(buyer,requestKey,created) VALUES(?,?,?)",[u.id,requestKey,new Date().toISOString()]);}
    if(b.recipient){check(b.terms==="on","Accept checkout terms");for(const p of await sql("SELECT code,version FROM policies WHERE code IN ('terms','privacy','returns','shipping')"))await sql("INSERT INTO policy_acceptances(account,code,version,context,created) VALUES(?,?,?,?,?)",[u.id,p.code,p.version,"checkout",new Date().toISOString()]);}
    const address = b.recipient ? [str(b.recipient,100),phoneNumber(b.phone),str(b.street,140),String(b.area||"").slice(0,80),str(b.city,80),str(b.state,80),str(b.addressType,20)].join(", ") : str(b.address,500);
    
    const quote=await cartQuote(u,b.code,b.buyProduct,b.buyQty,b.buySize);
    check(b.total===quote.total,"Price changed. Refresh before ordering.");if(quote.code)await sql("INSERT INTO coupon_redemptions(code,buyer,created) VALUES(?,?,?)",[quote.code,u.id,new Date().toISOString()]);
    const rate=(await one("SELECT commissionRate FROM platform_config LIMIT 1")).commissionRate;
    let allocated=0;
    for(const [i,item] of quote.items.entries()){
      const p=item.p;
      const gross=p.price*item.qty;
      const discount=i===quote.items.length-1?quote.discount-allocated:Math.floor(quote.discount*gross/quote.subtotal);
      allocated+=discount;
      const commission=Math.floor((gross-discount)*rate/100);
      const updated=await sql("UPDATE products SET stock=stock-? WHERE id=? AND stock>=?",[item.qty,p.id,item.qty]);
      check(updated.affectedRows===1,"Stock changed. Refresh your bag.");
      const variant=[p.sizeLabel,p.colourLabel].filter(Boolean).join(" / ");const suffix=variant?" · "+variant:"";const purchaseTitle=p.title.slice(0,160-suffix.length)+suffix;
      const inserted=await sql("INSERT INTO purchases(buyer,seller,product,title,image,price,qty,address,status,created) VALUES(?,?,?,?,?,?,?,?,?,?)",[u.id,p.seller,p.id,purchaseTitle,p.image,p.price,item.qty,address,"Placed",new Date().toISOString()]);
      await sql("INSERT INTO order_finance(purchase,discount,commission,coupon) VALUES(?,?,?,?)",[inserted.insertId,discount,commission,quote.code]);
    }
    if(b.saveAddress||!b.recipient)await sql("UPDATE accounts SET address=? WHERE id=?",[address,u.id]);
    if(!b.buyProduct)await sql("DELETE FROM cart WHERE buyer=?",[u.id]);
  } else check(false, "Not available for this account", 403);
  return { ok: true };
}
// Serialize transactions on this demo's single connection.
const sellerTickets=new Map();
let queue = Promise.resolve();
function serialDb(fn){const job=queue.then(()=>transaction(fn));queue=job.catch(()=>{});return job;}
app.post("/newsletter-unsubscribe",express.urlencoded({extended:false,limit:"10kb"}),(req,res)=>{serialDb(async()=>{const claims=jwt.verify(String(req.body.token||""),key,{algorithms:["HS256"]});check(typeof claims.unsubscribe==="string");await sql("DELETE FROM subscribers WHERE email=?",[claims.unsubscribe]);}).then(()=>res.send("You have unsubscribed from THULIR."),()=>res.status(400).send("Invalid unsubscribe link."));});
const authAliases={"/api/auth/otp/email":"/otp","/api/auth/otp/sms":"/otp","/api/auth/otp/resend":"/otp","/api/auth/otp/verify":"/otp-login","/api/auth/login":"/login","/api/auth/register":"/register","/api/auth/seller/register":"/register","/api/auth/reset-password":"/reset-password"};
app.post(Object.keys(authAliases),rateLimit({windowMs:60000,limit:15}),(req,res)=>{const path=req.path;req.body=req.body||{};if(path.endsWith("/email"))req.body.channel="email";if(path.endsWith("/sms"))req.body.channel="sms";if(path.includes("/seller/register"))req.body.kind="seller";const target=path==="/api/auth/otp/verify"?(req.body.purpose==="register"?"/register":req.body.purpose==="reset"?"/reset-password":"/otp-login"):authAliases[path];serialDb(()=>handle(req,target)).then(data=>data.otpError?res.status(400).json({error:data.otpError}):res.json(data)).catch(err=>res.status(err.status||500).json({error:err.status?err.message:"Request failed"}));});
app.post("/:action", (req, res) => {
  const job = queue.then(() => transaction(() => handle(req)));
  queue = job.catch(() => {});
  job
    .then((data) => data.otpError ? res.status(400).json({error:data.otpError}) : res.json(data))
    .catch((err) => {
      if (!err.status) console.error(err);
      res
        .status(err.status || 500)
        .json({ error: err.status ? err.message : "Request failed" });
    });
});
app.get("/newsletter-unsubscribe",(req,res)=>{const token=String(req.query.token||"");try{const claims=jwt.verify(token,key,{algorithms:["HS256"]});check(typeof claims.unsubscribe==="string");res.type("html").send(`<h1>THULIR newsletter</h1><p>Confirm unsubscribe from future offers and product emails.</p><form method="post" action="/newsletter-unsubscribe"><input type="hidden" name="token" value="${esc(token)}"><button>Unsubscribe</button></form>`);}catch{res.status(400).send("Invalid unsubscribe link.");}});

await sql("UPDATE newsletter_deliveries SET status='Queued' WHERE status='Sending'");
let mailBusy=false;setInterval(()=>{if(mailBusy||!smtp||demoPayment)return;mailBusy=true;deliverNewsletter().catch(console.error).finally(()=>{mailBusy=false});},5000).unref();
app.get("/health", (_req, res) => {serialDb(()=>one("SELECT 1 AS ready")).then(()=>res.json({ok:true,database:process.env.DB_DRIVER||"mysql",sellerPolicyAcceptance:"onboarding-token-v1",sellerDeletion:"archive-v1",otpLogin:"legacy-contact-v1"}),()=>res.status(503).json({ok:false}));});
app.use((err,_req,res,_next)=>res.status(err.status || 500).json({error:err.status === 413 ? "Request too large" : "Invalid request"}));
app.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("API listening on " + (process.env.HOST || "0.0.0.0") + ":" + port),
);
