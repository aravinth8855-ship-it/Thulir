import React, { useState, useEffect } from "react";
import { api, resolveLocalUrl, Logo, Field, submit, Auth } from "./core";
import { t, title } from "./language";
import {
  ArrowRight, ArrowUpRight,
  MapPin,
  LocateFixed,
  Store,
  CheckCircle,
  Package,
  ShoppingBag,
  Mail,
  Share2,
  Link,
  Landmark,
} from "lucide-react";
import { motion } from "motion/react";
const sellerUrl = resolveLocalUrl(import.meta.env.VITE_SELLER_URL, "http://localhost:3002");
const points = {
  Salem: [11.66, 78.15],
  Chennai: [13.08, 80.27],
  Bengaluru: [12.97, 77.59],
  Coimbatore: [11, 76.96],
  Madurai: [9.93, 78.12],
  Tiruppur: [11.11, 77.34],
  Trichy: [10.79, 78.7],
  Erode: [11.34, 77.72],
  Mumbai: [19.07, 72.87],
  Kanchipuram: [12.83, 79.7],
  Kochi: [9.93, 76.27],
};
export function Cities({ app, cities, shop }) {
  const [q, set] = useState(""),
    [note, show] = useState("");
  const choose = (city) => shop({ city });
  function locate() {
    const fail = () =>
      show(t("Choose your city below."));
    if (!navigator.geolocation) return fail();
    show(t("Looking for nearby stores…"));
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        const dist = (x) =>
          Math.hypot(points[x][0] - c.latitude, points[x][1] - c.longitude);
        const city = cities
          .filter((x) => points[x])
          .sort((a, b) => dist(a) - dist(b))[0];
        if (city && dist(city) < 1) set(city);
        else fail();
        show(
          city && dist(city) < 1
            ? t("Nearest city")
            : t("Choose a city"),
        );
      },
      fail,
      { timeout: 8000 },
    );
  }
  return (
    <>
      <input
        type="search"
        placeholder={t("Find a city")}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="between">
        <button onClick={locate}>
          <LocateFixed />
          {t("Use my location")}
        </button>
        <button onClick={() => choose("")}>{t("All cities")}</button>
      </div>
      {note && <p>{note}</p>}
      {!q && (
        <div className="popular">
          {["Chennai", "Salem", "Bengaluru", "Kochi"]
            .filter((c) => cities.includes(c))
            .map((c) => (
              <button key={c} onClick={() => choose(c)}>
                <Landmark />
                {t(c)}
              </button>
            ))}
        </div>
      )}
      <div className="citygrid">
        {cities
          .filter((c) =>
            (c + " " + t(c)).toLowerCase().includes(q.trim().toLowerCase()),
          )
          .map((c) => (
            <button key={c} onClick={() => choose(c)}>
              <MapPin />
              <span>
                {t(c)}
                <small>
                  {app.people.filter((p) => p.city === c).length}{" "}
                  {t("brands")} ·{" "}
                  {app.list.filter((p) => p.city === c).length}{" "}
                  {t("items")}
                </small>
              </span>
            </button>
          ))}
      </div>
    </>
  );
}
export function Directory({ app, cities, story, shop, rating, cat }) {
  const [q, set] = useState(""),
    [city, select] = useState(""),
    [category, filter] = useState("");
  const shops = app.people
    .map((p) => ({ ...p, items: app.list.filter((x) => x.seller === p.id) }))
    .filter(
      (p) =>
        (!city || city === p.city) &&
        (!category || p.items.some((x) => x.category === category)) &&
        [p.name, p.city, t(p.city), p.brand]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    );
  return (
    <section className="wrap">
      <h1>
        {story ? t("Meet the makers") : t("Brands")}
      </h1>
      <div className="filters">
        <input
          type="search"
          placeholder={t(
            "Search brands, founders or cities",
          )}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <select onChange={(e) => select(e.target.value)}>
          <option value="">{t("All cities")}</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {t(c)}
            </option>
          ))}
        </select>
        <select onChange={(e) => filter(e.target.value)}>
          <option value="">{t("All categories")}</option>
          {[...new Set(app.list.map((x) => x.category))].map((c) => (
            <option key={c} value={c}>
              {cat(c)}
            </option>
          ))}
        </select>
      </div>
      {!shops.length && <p>{t("No matches")}</p>}
      <div className={"directory " + (story ? "stories" : "")}>
        {shops.map((p) => (
          <article key={p.id}>
            {story && p.id >= 3 && p.id <= 5 ? (
              <img src={api + "/photos/face" + (p.id - 3) + ".webp"} />
            ) : (
              <div className="strip">
                {p.items.slice(-3).map((x) => (
                  <span key={x.id}>
                    <img
                      className={
                        /^\/photos\/\d+\.webp$/.test(x.image) ? "trim" : ""
                      }
                      src={api + x.image}
                      alt={title(x)}
                    />
                  </span>
                ))}
              </div>
            )}
            <div className="stack">
              <small>
                {t(p.city)} · {story ? p.brand : p.name}
              </small>
              <h3>{story ? p.name : p.brand}</h3>
              {story ? (
                <details open={p.id === 3}>
                  <summary>{t("Read story")}</summary>
                  <p>{t(p.story, p.storyTa)}</p>
                </details>
              ) : (
                <p>
                  {p.items.length} {t("products")} {rating(p.items)}
                </p>
              )}
              {p.items.length > 0 && (
                <button
                  className="outline"
                  onClick={() => shop({ brand: p.brand })}
                >
                  {t("View store")} <ArrowRight />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
export { SellerOnboarding as Sell } from "./SellerOnboarding";
export function Info({ app }) {
  const pages = {FAQs:"Open My orders to manage orders and eligible returns. Save products using the heart icon.","Seller guide":"THULIR is a marketplace platform for selling your products, not a delivery or courier service. Sellers are responsible for packing, shipping and delivering every order, arranging their own courier partner, and keeping customers updated. Verify your contact, review the Seller Policy, choose a subscription plan and complete payment before listing products for approval. Images up to 5 MB are accepted."};
  return app.modal === "Contact us" ? (
    <form
      onSubmit={submit(async (v) => {
        if (
          await app.act("contact", v, t("Message received"))
        )
          app.open(null);
      })}
    >
      <Field label="Email" type="email" name="email" />
      <Field label={t("Message")} area name="body" maxLength={1200} />
      <button className="primary">{t("Send")}</button>
    </form>
  ) : (
    <p>{pages[app.modal]}</p>
  );
}
export function PolicyPage({code,go}) {const [data,setData]=useState(null),[error,setError]=useState("");useEffect(()=>{let active=true;fetch(api+"/policies",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}).then(r=>{if(!r.ok)throw Error("Unable to load policies");return r.json()}).then(d=>{if(active)setData(d.policies)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);const p=data?.find(p=>p.code===code);return <section className="wrap policy-page"><div className="breadcrumbs"><button onClick={()=>go("Home")}>{t("Home")}</button> {t("/ Policies")}</div><nav>{data?.map(x=><button key={x.code} onClick={()=>go("Policy",{code:x.code})}>{t(x.title)}</button>)}</nav>{error?<p>{error}</p>:!data?<p>{t("Loading policies…")}</p>:p?<article><h1>{t(p.title)}</h1><small>{t("Version")}{p.version}</small><div className="policy-content">{p.body.split(/\n\s*\n/).map((part,i)=><section key={i}><p>{t(part)}</p></section>)}</div></article>:<p>{t("Choose a policy.")}</p>}</section>}
export function Footer({ app, go, shop, protect, newsletter=false }) {
  const [guestSubscribed,setGuestSubscribed]=useState(()=>localStorage.getItem("thulir-newsletter") === "yes"),[thanks,setThanks]=useState(false),[busy,setBusy]=useState(false);
  useEffect(()=>{setThanks(false)},[location.hash]);
  const [mobileFooter,setMobileFooter]=useState(()=>matchMedia("(max-width:700px)").matches);
  useEffect(()=>{const mq=matchMedia("(max-width:700px)");const update=()=>setMobileFooter(mq.matches);mq.addEventListener("change",update);return()=>mq.removeEventListener("change",update)},[]);
  const subscribed=app.user?app.newsletterSubscribed:guestSubscribed;
  const policies={"Privacy policy":"privacy",Terms:"terms",Returns:"returns",Shipping:"shipping","Seller policy":"seller","Subscription policy":"subscription"};
  const groups = [
    [t("Shop"), "New arrivals", "All categories", "Brands", "Sale"],
    [
      t("Customer care"),
      "Contact us",
      "Track orders",
      "Returns",
      "Shipping",
      "FAQs",
    ],
    [
      t("Community"),
      "Stories",
      "Cities",
      "Sell with us",
      "Seller guide",
    ],
  ];
  const link = (k) =>
    policies[k]?go("Policy",{code:policies[k]}):k==="All categories"?go("Categories"):["Stories", "Brands", "Sell with us"].includes(k)
      ? go(k)
      : ["New arrivals", "Sale"].includes(k)
        ? shop({ section: k })
        : k === "Track orders"
          ? protect(() => go("My orders"))
          : app.open(k);
  async function share() {
    try {
      if (navigator.share)
        return await navigator.share({ title: "Thulir", url: location.href });
      await navigator.clipboard.writeText(location.href);
      app.notify(t("Link copied"));
    } catch (e) {
      if (e.name !== "AbortError") app.notify(location.href);
    }
  }
  return (
    <footer className="thulir-footer">
      {newsletter&&<div className="footer-intro"><div><span className="eyebrow">{t("THE THULIR EDIT")}</span><h2>{t("A little inspiration in your inbox")}</h2><p>{t("Discover new collections and thoughtful finds.")}</p></div>{subscribed?<div className="newsletter-thanks"><CheckCircle/><div><b>{t(thanks?"Thank you for subscribing!":"Already subscribed. Thank you!")}</b>{thanks&&<p>{t("New arrivals and special offers will arrive in your inbox.")}</p>}{!app.user&&<button onClick={()=>{localStorage.removeItem("thulir-newsletter");setGuestSubscribed(false)}}>{t("Use a different email")}</button>}</div></div>:<form onSubmit={submit(async v=>{if(busy)return;setBusy(true);try{const result=await app.act("subscribe",v);if(result){localStorage.setItem("thulir-newsletter","yes");setGuestSubscribed(true);setThanks(!!result.firstSubscription)}}finally{setBusy(false)}})}><label>{t("Email address")}<input type="email" name="email" placeholder="you@example.com" defaultValue={app.user?.email||""} readOnly={!!app.user} required/></label><label className="terms-check"><input type="checkbox" name="consent" required/> {t("I agree to receive product and offer emails.")}</label><button className="primary" disabled={busy}>{t("Subscribe")} <ArrowRight/></button></form>}</div>}
      <div className="foot">
        <div className="stack">
          <Logo />
          <p>
            {t(
              "Everyday finds from makers across India.",
            )}
          </p>
          <div className="flex">
            <button onClick={share}>
              <Share2 />
              {t("Share")}
            </button>
            <a
              aria-label="WhatsApp"
              href={"https://wa.me/?text=" + encodeURIComponent(location.href)}
            >
              {t("WhatsApp")} <ArrowUpRight aria-hidden="true"/></a>
          </div>
        </div>
        {groups.map(([h, ...items]) => (
          <details key={h+"-"+mobileFooter} open={!mobileFooter}>
            <summary>{h}</summary>
            {items.map((k) => (
              <button key={k} onClick={() => link(k)}>
                {t(k)}
              </button>
            ))}
            {items.includes("Seller guide") && (
              <a href={sellerUrl}>
                {t("Seller login")} <ArrowUpRight aria-hidden="true"/>
              </a>
            )}
          </details>
        ))}
      </div>
      <div className="between legal">
        <span>© {new Date().getFullYear()} Thulir</span>
        <div className="flex">
          {["Privacy policy", "Terms", "Seller policy", "Subscription policy"].map((k) => (
            <button key={k} onClick={() => link(k)}>
              {t(k)}
            </button>
          ))}
        </div>
        <span>{t("Developed by MPeoples")}</span>
      </div>
    </footer>
  );
}
