import { adapt } from "./compat";
import { t, title } from "./language";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import { X, Eye, EyeOff } from "lucide-react";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-500.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "@fontsource/noto-sans-tamil/tamil-600.css";
import "@fontsource/noto-sans-tamil/tamil-700.css";
import "./base.css";
import "./rose-base.css";
// In development, follow the host used by the browser so a phone on the same
// Wi-Fi reaches the API on the development computer even when its LAN IP changes.
const configuredApi = import.meta.env.VITE_API || "http://127.0.0.1:4000";
const isLocalOrPrivateHost = (host) => {
  const value = String(host || "").toLowerCase();
  if (["localhost", "127.0.0.1", "::1"].includes(value) || value.endsWith(".localhost") || value.endsWith(".local")) return true;
  const parts = value.split(".").map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return parts[0] === 10 || parts[0] === 127 ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31);
};
export const resolveLocalUrl = (value, fallback) => {
  const raw = value || fallback;
  try {
    const url = new URL(raw, window.location.origin);
    if (import.meta.env.DEV && isLocalOrPrivateHost(url.hostname) && isLocalOrPrivateHost(window.location.hostname)) {
      url.hostname = window.location.hostname;
    }
    return url.href.replace(/\/$/, "");
  } catch { return String(raw).replace(/\/$/, ""); }
};
export const api = resolveLocalUrl(configuredApi, "http://127.0.0.1:4000");
export const money = (n) => "₹" + n.toLocaleString("en-IN");
export function Logo() {
  return (
    <button className="logo" onClick={() => location.assign(location.pathname)}>
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M24 39C11 38 5 29 5 17c9 0 15 4 19 12 4-8 10-12 19-12 0 12-6 21-19 22Z"/><path d="M24 39C15 31 14 18 24 6c10 12 9 25 0 33Z"/><path d="M24 39c-9 3-17 0-22-8 6-2 10-1 14 1m8 7c9 3 17 0 22-8-6-2-10-1-14 1"/>
      </svg>
      <span>thulir<span className="wordmark-dot">.</span></span>
    </button>
  );
}
export function Field({ label, area = false, ...props }) {
  const Input = area ? "textarea" : "input";
  return (
    <label>
      {t(label)}
      <Input required {...props} />
    </label>
  );
}
export function submit(fn) {
  return (e) => {
    e.preventDefault();
    fn(Object.fromEntries(new FormData(e.currentTarget)));
  };
}
export function Sheet({ title, close, children }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <div className="shade" onClick={close}>
      <motion.section
        role="dialog"
        aria-label={title}
        className="drawer"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="between">
          <h2>{title}</h2>
          <button aria-label={t("Close")} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.section>
    </div>
  );
}
export function VerificationScreen({channel,contact,busy,onVerify,onResend,onBack,cooldown}){
 const [digits,setDigits]=useState(Array(6).fill(""));const refs=React.useRef([]);
 return <form className="auth-form verification-screen" onSubmit={submit(()=>onVerify(digits.join("")))}><span className="otp-emblem">✓</span><h3>{t("Verify your account")}</h3><p>{t("Enter the 6-digit verification code sent to")}</p><b className="otp-target">{contact}</b><div className="otp-digits" onPaste={e=>{const v=e.clipboardData.getData("text").replace(/\D/g,"").slice(0,6);if(v){e.preventDefault();setDigits(Array.from({length:6},(_,i)=>v[i]||""));refs.current[Math.min(v.length,5)]?.focus()}}}>{digits.map((d,i)=><input key={i} ref={el=>{refs.current[i]=el}} aria-label={"OTP digit "+(i+1)} inputMode="numeric" autoComplete={i===0?"one-time-code":"off"} maxLength={i===0?6:1} value={d} onChange={e=>{const full=e.target.value.replace(/\D/g,"");if(i===0&&full.length===6){setDigits(full.split(""));refs.current[5]?.focus();return}const v=full.slice(-1);setDigits(old=>old.map((x,j)=>j===i?v:x));if(v&&i<5)refs.current[i+1]?.focus()}} onKeyDown={e=>{if(e.key==="Backspace"&&!d&&i>0)refs.current[i-1]?.focus()}}/>)}</div><button className="primary" disabled={busy||digits.some(d=>!d)}>{t("Verify & Continue")}</button><small>{t("Code expires in 5 minutes.")}</small><button type="button" disabled={busy||cooldown>0} onClick={onResend}>{cooldown?`Resend in ${cooldown}s`:t("Resend OTP")}</button><button type="button" onClick={onBack}>{t("Back / change verification details")}</button></form>
}
export function Auth({app,join=false}){
 const [mode,setMode]=useState(join?"signup":"login"),[channel,setChannel]=useState(app.emailEnabled||!app.smsEnabled?"email":"sms"),[cooldown,setCooldown]=useState(0),[busy,setBusy]=useState(false),[draft,setDraft]=useState(null),[show,setShow]=useState(false);
 const {role,act}=app,kind=join||role==="seller"?"seller":role,seller=kind==="seller",signup=mode==="signup",reset=mode==="reset",otpLogin=mode==="otp-login",verification=mode!=="login";
 useEffect(()=>{if(cooldown<=0)return;const id=setTimeout(()=>setCooldown(n=>n-1),1000);return()=>clearTimeout(id)},[cooldown]);
 const purpose=reset?"reset":otpLogin?"login":"register";
 async function sendCode(v){if(busy)return;setBusy(true);try{if(await act("otp",{email:v.email,phone:v.phone,channel,purpose,kind},app.otpDelivery?.[channel]==="console"?"Development console mode: check the backend terminal for the OTP.":"If eligible, verification code sent.")){setDraft(v);setCooldown(60);window.scrollTo(0,0)}}finally{setBusy(false)}}
 async function finish(code){setBusy(true);try{const result=await act(reset?"reset-password":otpLogin?"otp-login":"register",{...draft,kind,channel,otp:code});if(!result)return;if(reset){setDraft(null);setMode("login");app.notify("Password updated. Sign in again.")}else if(result.pending||result.applicationStatus){setDraft(null);setMode("login");app.notify(result.applicationStatus||"Application received. Continue through Join us.")}}finally{setBusy(false)}}
 if(draft)return <VerificationScreen channel={channel} contact={channel==="sms"?draft.phone:draft.email} busy={busy} cooldown={cooldown} onVerify={finish} onResend={()=>sendCode(draft)} onBack={()=>setDraft(null)}/>;
 return <form className="auth-form" onSubmit={submit(async v=>{if(busy)return;if(signup&&v.password!==v.confirmPassword)return app.notify("Passwords do not match");if(verification)return sendCode(v);setBusy(true);try{const r=await act("login",{...v,kind});if(r?.applicationStatus)app.notify(r.applicationStatus)}finally{setBusy(false)}})}><span className="eyebrow">THULIR</span><h3>{t(reset?"Reset password":otpLogin?"Sign in with OTP":signup?seller?"Open your store":"Create your account":kind==="admin"?"Administrator sign in":seller?"Seller sign in":"Welcome back")}</h3><p>{t(verification?"Enter your details to continue securely.":"Sign in securely to your THULIR account.")}</p>
 {signup&&<><Field label="Full name" name="name"/><Field label="City" name="city"/>{seller&&<><Field label="Brand" name="brand"/><Field label="Your story" area name="story"/><Field label="Category" name="category"/><Field label="Area / locality" name="locality"/></>}</>}
 {(!verification||signup||channel==="email")&&<Field label="Email address" name="email" type="email" autoComplete="email"/>}{(signup||verification&&channel==="sms")&&<Field label="Mobile number (+91)" name="phone" type="tel" pattern="[6-9][0-9]{9}" maxLength={10}/>}
 {!otpLogin&&<><div className="password-field"><Field label={reset?"New password":"Password"} name="password" type={show?"text":"password"} minLength={8} autoComplete={verification?"new-password":"current-password"}/><button type="button" className="password-visibility" aria-label={t(show?"Hide password":"Show password")} onClick={()=>setShow(v=>!v)}>{show?<EyeOff/>:<Eye/>}</button></div>{signup&&<Field label="Confirm password" name="confirmPassword" type={show?"text":"password"} minLength={8}/>}</>}
 {verification&&<label>{t("Verification method")}<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="email">Email OTP {app.otpDelivery?.email==="console"?"(development console)":app.emailEnabled?"":"(unavailable)"}</option>{app.smsEnabled&&<option value="sms">SMS OTP {app.otpDelivery?.sms==="console"?"(development console)":""}</option>}</select></label>}
 {verification&&!(channel==="email"?app.emailEnabled:app.smsEnabled)&&<p role="status">{t("Verification service is currently unavailable. Contact THULIR support.")}</p>}
 {signup&&<label className="terms-check"><input name="terms" type="checkbox" required/> {t("I accept the terms and conditions.")}</label>}
 <button className="primary" disabled={busy||(verification&&!(channel==="email"?app.emailEnabled:app.smsEnabled))}>{t(busy?"Please wait…":verification?"Continue to verification":"Sign in")}</button>{kind!=="admin"&&<>{mode==="login"?<><button type="button" onClick={()=>setMode("reset")}>{t("Forgot password?")}</button><button type="button" onClick={()=>setMode("otp-login")}>{t("Sign in with OTP")}</button>{!seller&&<button type="button" onClick={()=>setMode("signup")}>{t("New to THULIR? Create an account")}</button>}</>:<button type="button" onClick={()=>{setMode("login");setDraft(null)}}>{t("Back to sign in")}</button>}</>}</form>
}
export function PasswordForm({app,first=false}){return <form className="password-form" onSubmit={submit(async fields=>{if(fields.password!==fields.confirmPassword)return app.notify("Passwords do not match");await app.act("change-password",fields,"Password updated")})}><h3>{first?"Secure your administrator account":"Change password"}</h3>{first&&<p>{t("Set a new password before accessing the dashboard.")}</p>}<Field label="Current password" name="currentPassword" type="password" autoComplete="current-password"/><Field label="New password" name="password" type="password" minLength={app.role==="admin"?14:8} autoComplete="new-password"/><Field label="Confirm new password" name="confirmPassword" type="password" minLength={app.role==="admin"?14:8}/><button className="primary">{t("Update password")}</button></form>}
export function Profile({ app }) {
  const { user } = app;
  return (
    <form onSubmit={submit((v) => app.act("profile", v, "Changes saved"))}>
      <small>{user.email}</small>{user.phone&&<small>{user.phone} {user.phoneVerified?"· Verified mobile":"· Mobile not verified"}</small>}
      <Field name="name" label="Name" defaultValue={user.name} />
      <Field name="city" label="City" defaultValue={user.city} />
      {user.kind === "seller" ? (
        <Field
          area
          name="story"
          label="Brand story"
          defaultValue={user.story}
        />
      ) : (
        <Field
          area
          name="address"
          required={false}
          label="Address"
          defaultValue={user.address}
        />
      )}
      <button className="primary">{t("Save profile")}</button>
      <button type="button" onClick={app.logout}>
        {t("Sign out")}
      </button>
    </form>
  );
}
function OrderReview({app,order,mine}) {
  const [busy,setBusy]=useState(false), [hover,setHover]=useState(0);
  const [stars,setStars]=useState(mine?.stars||0);
  const [saved,setSaved]=useState(false);
  const levels=["Choose a rating","Poor","Fair","Good","Very good","Excellent"];
  useEffect(()=>setStars(mine?.stars||0),[mine?.stars]);
  async function save(event){
    event.preventDefault();
    if(busy||!stars)return;
    const form=event.currentTarget, panel=form.closest("details");
    const body=form.elements.body.value.trim();
    if(!body)return app.notify(t("Write a review"));
    setBusy(true);
    const result=await app.act("review",{id:order.product,stars,body},t("Review saved"));
    setBusy(false);
    if(result){
      setSaved(true);
      panel.open=false;
    }
  }
  return <details className="order-review" onToggle={e=>{if(e.currentTarget.open)setSaved(false)}}>
    <summary>{t(mine?"Edit review":"Write a review")} {saved&&<small role="status">✓ {t("Review saved")}</small>}</summary>
    <form key={JSON.stringify(mine)} onSubmit={save}>
      <div className="review-item">
        <img alt="" src={api+(order.currentImage||order.image)} onError={e=>{e.currentTarget.hidden=true}}/>
        <div><b>{title(order)}</b><small>{order.brand}</small></div>
      </div>
      <fieldset disabled={busy}>
        <legend>{t("Rating")}</legend>
        <div className="star-choices" onMouseLeave={()=>setHover(0)}>
          {[1,2,3,4,5].map(n=><label key={n} onMouseEnter={()=>setHover(n)} className={n<=(hover||stars)?"gold":""}>
            <input type="radio" name="stars" required value={n} checked={stars===n} aria-label={n+" / 5 · "+t(levels[n])} onChange={()=>{setStars(n);setHover(0)}}/>
            <span aria-hidden="true">★</span>
          </label>)}
        </div>
        <small aria-live="polite">{t(levels[hover||stars])}</small>
      </fieldset>
      <label>{t("Your review")}<textarea name="body" rows={4} required maxLength={500} disabled={busy} defaultValue={mine?.body||""} placeholder={t("What did you like or dislike?")}/></label>
      <button className="primary" disabled={busy}>{busy?"…":t(mine?"Save changes":"Submit review")}</button>
    </form>
  </details>
}

export function Orders({ app, items }) {
  const { role, act } = app;
  const [filter,setFilter]=useState("All"),[searchOrders,setSearchOrders]=useState("");
  const filtered=items.filter(o=>(filter==="All"||filter==="Processing"&&["Placed","Packed","Shipped"].includes(o.status)||o.status===filter)&&`${o.id} ${o.title} ${o.brand}`.toLowerCase().includes(searchOrders.toLowerCase()));
  const actions = {
    Placed: ["Packed", "Cancelled"],
    Packed: ["Shipped", "Cancelled"],
    Shipped: ["Delivered"],
    Delivered: ["Return requested"],
    "Return requested": ["Returned", "Return declined"],
  };
  return (
    <div>
      <input className="order-search" aria-label="Search orders" placeholder="Search by order ID or product" value={searchOrders} onChange={e=>setSearchOrders(e.target.value)}/><div className="order-filter">{["All","Processing","Delivered","Cancelled"].map(x=><button className={filter===x?"primary":"outline"} key={x} onClick={()=>setFilter(x)}>{t(x)}</button>)}</div>
      {!filtered.length && <p>{t("No orders here yet.")}</p>}
      {filtered.map((o) => (
        <article className="order-card" key={o.id}><div className="between"><b>{t("Order #TH")}{o.id}</b><small>{o.created.slice(0,10)}</small></div><div className="line">
          <img src={api + o.image} />
          <div className="grow">
            <small>
              #{o.id} · {o.brand} · {o.created.slice(0, 10)}
            </small>
            <b>
              {title({
                ...o,
                
              })}{" "}
              × {o.qty}
            </b>

          </div>
          <b>{money(o.qty * o.price - (o.discount || 0))}</b>
          <span className="badge">{t(o.status)}</span></div>{["Placed","Packed","Shipped","Delivered"].includes(o.status)&&<div className="order-progress">{["Placed","Packed","Shipped","Delivered"].map((stage,i)=><span key={stage} className={i<=["Placed","Packed","Shipped","Delivered"].indexOf(o.status)?"done":""}><i aria-hidden="true"/>{t(stage)}</span>)}</div>}<div className="order-actions"><button className="outline" onClick={()=>{location.hash=new URLSearchParams({page:"Product",product:o.product}).toString()}}>View product / buy again</button><details><summary>{t("Order details")}</summary><p>{t("Delivery:")}{o.address}</p>{o.size&&<p>{t("Size:")} {o.size}</p>}<p>{t("Quantity:")}{o.qty} {t("· Discount:")}{money(o.discount||0)}</p></details>
          {(actions[o.status] || [])
            .filter((s) =>
              role === "buyer"
                ? (s === "Cancelled" && o.status === "Placed") ||
                  s === "Return requested"
                : role === "seller"
                  ? !s.startsWith("Return")
                  : s !== "Return requested",
            )
            .map((s) => (
              <button
                className="outline"
                key={s}
                onClick={() => {if(confirm("Confirm "+s.toLowerCase()+"?"))act("order", { id: o.id, status: s }, "Order updated")}}
              >
                {t(
                  {
                    Cancelled: "Cancel",
                    Packed: "Pack",
                    Shipped: "Ship",
                    Delivered: "Mark delivered",
                    "Return requested": "Request return",
                    Returned: "Accept return",
                    "Return declined": "Decline return",
                  }[s],
                )}
              </button>
            ))}
          {role === "buyer" && o.status === "Delivered" && (
            <OrderReview app={app} order={o} mine={app.reviews.find(r=>r.own&&r.product===o.product)}/>
          )}
        </div></article>
      ))}
    </div>
  );
}
function Root({ role, View }) {
  const [data, set] = useState(null),
    [modal, open] = useState(null),
    [toast, notify] = useState(""),[loadError,setLoadError]=useState("");
  const loadGeneration=React.useRef(0);
  const key = "thulir-" + role;
  function logout() {
    localStorage.removeItem(key);
    location.reload();
  }
  async function send(action, body = {}) {
    const token = localStorage.getItem(key);
    const res = await fetch(api + "/" + action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    if (res.status === 401 && token && action!=="login") {logout();throw Error("Session expired");}
    const json = await res.json().catch(()=>({error:"Unexpected server response"}));
    if (action === "data" && json.user && json.user.kind !== role) { logout(); throw Error("Account type mismatch"); }
    if (!res.ok) throw Error(json.error||"Request failed");
    return json;
  }
  async function load() {
    const generation=++loadGeneration.current;
    try {
      const result=adapt(await send("data"));if(generation===loadGeneration.current){set(result);setLoadError("");}
    } catch (e) {
      if(generation===loadGeneration.current)setLoadError(t("Unable to connect to THULIR. Check the backend and try again."));
    }
  }
  async function act(action, body, msg) {
    try {
      const result = await send(action, body);
      if (result.token) {
        localStorage.setItem(key, result.token);
        open(null);
      }
      await load();
      if (msg) notify(msg);
      return result;
    } catch (e) {
      notify(e.message);
      return null;
    }
  }
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 45000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 3800);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const app = { ...data, role, act, send, modal, open, notify, logout, load };
  return (
    <MotionConfig reducedMotion="user">
      {!data ? (
        <div className="loading">
          <Logo />
          {loadError?<><p role="alert">{loadError}</p><small>{api}</small><button className="primary" onClick={load}>Retry connection</button></>:<><div className="startup-skeleton skel" aria-hidden="true"/><span>Opening Thulir…</span></>}
        </div>
      ) : role !== "buyer" && !data.user ? (
        <div className="login">
          <section>
            <Logo />
            <Auth app={app} />
          </section>
        </div>
      ) : (
        <View app={app} />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </MotionConfig>
  );
}
export const start = (role, View) =>
  createRoot(document.getElementById("root")).render(
    <Root role={role} View={View} />,
  );
