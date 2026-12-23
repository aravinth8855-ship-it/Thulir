import "./mobile-product-fix.css";
import {resolveHeroes} from "./heroSlots.mjs";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Heart,
  Search,
  Globe,
  MapPin,
  ShoppingBag,
  UserRound,
  Plus,
  Minus,
  Menu, X, Shirt, Gem, Sparkles, HeartPulse, House, Gift, Utensils, Baby, Scissors, Package, Droplets, Flower2, Truck, ShieldCheck, PackageCheck,
} from "lucide-react";
import {
  api,
  money,
  start,
  Logo,
  Auth,
  Profile,
  Orders,
  Sheet,
  Field,
  submit,
} from "./core";
import {
  t,
  heading as translatedHeading,
  title as name,
  description,
  language,
  tamilLabel,
  tamil,
} from "./language";
import { Directory, Cities, Footer, Info, Sell, PolicyPage } from "./Pages";
import "./shop.css";
import "./theme.css";
import "./rose.css";
import "./tokens.css";
import "./onboarding-mobile-layout.css";
import "./seller-policy-subscription.css";
import "./premium.css";
import "./market.css";
import { Announce, ThemeToggle } from "./Brand";
import "./animations.css";
import "./homepage-motion-layout.css";
import "./homepage-offer-rail.css";
import "./homepage-catalogue-layout.css";
import "./finish.css";
import "./product-grid-layout.css";
import "./campaign-banner-layout.css";
import {OrbitHero, TouchLens} from "./HomeMotion";
import "./home-motion.css";
import "./seller-welcome.css";
import "./product-card-refinements.css";
import {Reviews,confirmOrder} from "./Feedback"
import "./product-page-responsive.css";
import "./seller-registration-refinement.css";
const photoUrl=x=>!x?"/missing.svg":/^(https?:|data:)/.test(x)?x:api+"/"+x.replace(/^\/+/,"")
function missing(e){const img=e.currentTarget;if(!img.src.endsWith("/missing.svg"))img.src="/missing.svg"}
import { SectionHeading, ProductSkeleton, initMotionEnhancements } from "./animations";
initMotionEnhancements();
const read = () =>
  Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
const unique = (arr) => [...new Set(arr)].sort();
const rounds = [
  "Sarees",
  "Kurtas",
  "Dresses",
  "Jewellery",
  "Bags",
  "Skincare",
  "Footwear",
  "Home",
];
const off = (p) => p.originalPrice > p.price;
const bySection = {
  "Special offers": off,
  Sale: off,
  "Under ₹1,500": (p) => p.price <= 1500,
  "Daily essentials": (p) =>
    [
      "Sanitary napkins",
      "Menstrual cups",
      "Leggings",
      "Innerwear",
      "Wellness",
      "Hair clips",
      "Feeding",
      "Baby clothing",
      "Makeup",
    ].includes(p.category),
  "Sweets, snacks & bakery": (p) => ["Sweets", "Brownies", "Cakes", "Cookies", "Snacks", "Chocolates", "Pickles"].includes(p.category),
  "Premium seller offers": (p) => p.premiumSeller && off(p),
};
function price(p) {
  return (
    <div className="price">
      <strong>{money(p.price)}</strong>
      {off(p) && (
        <>
          <del>{money(p.originalPrice)}</del>
          <span>
            {Math.round((1 - p.price / p.originalPrice) * 100)}%{" "}
            {t("off")}
          </span>
        </>
      )}
    </div>
  );
}
// The offer rail uses native touch, trackpad, keyboard and scrollbar navigation.
function OfferRail({ children, count }) {
  return <div className="r3-offer-rail" data-count={count}>{children}</div>;
}

function Shop({ app }) {
  const {
    list,
    people,
    user,
    modal,
    open,
    act,
    cart,
    saved,
    reviews,
    taxonomy,
    notify,
  } = app;
  const [route, set] = useState(read),
    [query, search] = useState(route.q || ""),
    [pending, after] = useState(null),
    [ta, change] = useState(tamil),
    [limit, more] = useState(18),
    [menu, toggle] = useState("");
  const page = route.product ? "Product" : route.page || "Home";
  const categoryRail=useRef(null);
  const authReturn=useRef(null),authFields=useRef(null);
  const [amount,setAmount]=useState(1),[selectedSize,setSelectedSize]=useState(""),[pin,setPin]=useState(""),[deliveryResult,setDeliveryResult]=useState(null),[checking,setChecking]=useState(false);
  const home=app.storefront;
  const promoActive=v=>v?.enabled!==false&&(!v?.start||Date.parse(v.start)<=Date.now())&&(!v?.end||Date.parse(v.end)>Date.now());
  const promoProduct=(id,v,placement="offer")=>promoActive(v)?list.find(p=>p.id===id&&p.stock>0&&(v?.source==="manual"||(placement==="hero"?p.premiumSeller:p.offerSeller))):null;
  const {slots:heroSlots,next:heroBoundary}=resolveHeroes(home,list);
  const [scheduleTick,tickSchedule]=useState(0);
  useEffect(()=>{
    if(page!=="Home"||!Number.isFinite(heroBoundary))return;
    const delay=Math.min(2147483647,Math.max(0,heroBoundary-Date.now()));
    const timer=setTimeout(()=>tickSchedule(v=>v+1),delay);
    return ()=>clearTimeout(timer);
  },[page,heroBoundary,scheduleTick]);
  const buyQty=route.buy?Math.max(1,Math.min(99,Math.trunc(Number(route.qty)||1))):1;
  useEffect(()=>{setAmount(1);setSelectedSize("");setPin("");setDeliveryResult(null)},[route.product]);
  useEffect(()=>{if(!menu)return;const old=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=old}},[menu]);
  async function checkDelivery(){setChecking(true);setDeliveryResult(null);try{setDeliveryResult(await app.send("delivery-check",{pin}))}catch(e){setDeliveryResult({status:"error",message:e.message})}finally{setChecking(false)}}

  useEffect(()=>{if(modal==="Wishlist"||modal==="Shopping bag")go(modal)},[modal]);
  const [savedPick,setSavedPick]=useState(null),[savedKey,setSavedKey]=useState(0),[checkoutBusy,setCheckoutBusy]=useState(false),checkoutKey=useRef(Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("")),[buyProduct,setBuyProduct]=useState(null),[coupon,setCoupon]=useState(""),[quote,setQuote]=useState(null),[selectedPhoto,setSelectedPhoto]=useState(null);
  useEffect(()=>{setSelectedPhoto(null)},[route.product]);
  useEffect(()=>{if(page!=="Checkout"){setCoupon("");setQuote(null);checkoutKey.current=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("")}},[page]);
  const [recent,setRecent]=useState(()=>{try{return JSON.parse(localStorage.getItem("thulir-recent")||"[]")}catch{return []}});
  useEffect(()=>{if(route.product){const id=Number(route.product);setRecent(old=>{const next=[id,...old.filter(x=>x!==id)].slice(0,12);try{localStorage.setItem("thulir-recent",JSON.stringify(next))}catch{}return next})}},[route.product]);
  function sync() {
    const f = read();
    set(f);
    if(f.page!=="Sign in"&&!f.product){after(null);}
    search(f.q || "");
    more(18);
    toggle("");
    open(null);
    requestAnimationFrame(()=>window.scrollTo({top:0,behavior:"instant"}));
  }
  useEffect(() => {
    const hide = (e) => {
      if (e.type === "click" || e.key === "Escape") toggle("");
    };
    window.addEventListener("hashchange", sync);
    window.addEventListener("click", hide);
    window.addEventListener("keydown", hide);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("click", hide);
      window.removeEventListener("keydown", hide);
    };
  }, []);
  function go(page, fields = {}) {
    const hash = new URLSearchParams({ ...fields, page }).toString();
    if (location.hash.slice(1) === hash) sync();
    else location.hash = hash;
  }
  const shop = (f) => go("Shop", f);
  const cities = unique(people.map((p) => p.city));
  const brands = unique(people.map((p) => p.brand));
  const cat = (c) => ta&&taxonomy.find(x=>x.name===c)?.ta||t(c);
  const group = (c) => taxonomy.find((x) => x.name === c)?.parent;
  const match = (p, c) =>
    !c ||
    p.category === c ||
    group(p.category) === c ||
    (c === "Dresses" && p.title.includes("Dress")) ||
    (c === "Skincare" && /Cream|Skin|Moisture|Serum|Facial/.test(p.title));
  const newest = [...list].reverse();
  const bestSellerIds=home?.bestSellerIds||[];
  const best=[...list].filter(p=>(home?.bestAuto===false||p.deliveredUnits>0)&&p.stock>0&&(!bestSellerIds.length||bestSellerIds.some(id=>Number(id)===Number(p.seller)))).sort((a,b)=>b.deliveredUnits-a.deliveredUnits||b.id-a.id);
  const selectedPremium=(home?.bestSellerPicks||[]).map(id=>list.find(p=>Number(p.id)===Number(id)&&p.premiumSeller&&p.stock>0)).filter(Boolean);
  const bestShelf=(home?.bestAuto===false?(home.bestIds||[]).map(id=>best.find(p=>p.id===id)).filter(Boolean):best).slice(0,6)

  const layout=home?.layout??["New arrivals","Trending products","Best sellers","Premium picks","Daily essentials","Special offers","Sweets, snacks & bakery","Under ₹1,500","Recommended for you"].map(key=>({key,title:key,enabled:home?.sections?.includes(key)??true,mode:"auto",count:6}))
  const titleFor=k=>{const x=layout.find(x=>x.key===k),english=x?.title||k;return ta?(String(x?.ta||"").trim()||translatedHeading(english)):english}
  const homepageCategories=Array.isArray(home?.homepageCategories)?home.homepageCategories.filter(x=>x.enabled!==false).map(tile=>{const c=taxonomy.find(x=>Number(x.id)===Number(tile.categoryId));return c?{...c,homeLabel:tile.label,homeTa:tile.ta,image:tile.image||c.image}:null}).filter(Boolean):[...taxonomy].sort((a,b)=>(a.position??1000)-(b.position??1000)||(rounds.includes(a.name)?rounds.indexOf(a.name):99)-(rounds.includes(b.name)?rounds.indexOf(b.name):99)).filter(c=>c.homepage===undefined||Number(c.homepage)).slice(0,10);

  const trending=[...list].filter(p=>reviews.some(r=>r.product===p.id)).sort((a,b)=>reviews.filter(r=>r.product===b.id).length-reviews.filter(r=>r.product===a.id).length||b.id-a.id);
  const recommended=[...newest].filter(p=>recent.some(id=>list.some(x=>x.id===id&&x.category===p.category))&&!recent.includes(p.id));
  const shelfSources={"Premium picks":selectedPremium.map(p=>({...p,featuredPremium:true})),"Best sellers":bestShelf,"Trending products":trending,"Recommended for you":recommended};

  for(const x of layout){
    if(x.mode==="manual")shelfSources[x.key]=x.ids.map(id=>list.find(p=>p.id===id&&p.stock>0)).filter(Boolean)
    else if(x.mode==="category")shelfSources[x.key]=newest.filter(p=>p.stock>0&&match(p,x.category))
    else if(x.key.startsWith("custom-"))shelfSources[x.key]=newest.filter(p=>p.stock>0)
  }
  const visible = newest.filter(
    (p) =>
      match(p, route.category) &&
      (!route.city || p.city === route.city) &&
      (!route.maxPrice || p.price <= Number(route.maxPrice)) &&
      (!route.minRating || (()=>{const rr=reviews.filter(r=>r.product===p.id);return rr.length && rr.reduce((n,r)=>n+r.stars,0)/rr.length>=Number(route.minRating)})()) &&
      (!route.brand || p.brand === route.brand) &&
      (route.section!=="Best sellers"||(home?.bestAuto===false?bestShelf:best).some(x=>x.id===p.id)) &&
      (layout.some(x=>x.key===route.section&&x.mode!=="auto")||!Object.hasOwn(bySection, route.section) ||
        bySection[route.section](p)) &&
      [
        p.title,
        
        tamilLabel(p.title.split(" · Gift edition")[0]),
        tamilLabel(p.city),
        
        
        name(p),
        p.brand,
        p.city,
        t(p.city),
        p.category,
        cat(p.category),
        group(p.category),
        cat(group(p.category)),
        p.category === "Bags" ? "handbags" : "",
        p.category === "Sanitary napkins" ? "period pads napkins" : "",
        p.category === "Kurtas" ? "kurtis kurti" : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes((route.q || "").trim().toLowerCase()),
  );
  if(shelfSources[route.section]){const ids=(shelfSources[route.section]).map(p=>p.id);for(let i=visible.length-1;i>=0;i--)if(!ids.includes(visible[i].id))visible.splice(i,1);visible.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));}
  if (route.sort && route.sort !== "Newest")
    visible.sort(
      (a, b) => (a.price - b.price) * (route.sort === "Low to high" ? 1 : -1),
    );
  const rating = (items) => {
    const rows = reviews.filter((r) => items.some((p) => p.id === r.product));
    return rows.length ? (
      <span className="rating">
        ★ {(rows.reduce((n, r) => n + r.stars, 0) / rows.length).toFixed(1)} (
        {rows.length})
      </span>
    ) : null;
  };
  const protectedAction = (fn) => {
    if (user) fn();
    else {
      authReturn.current=page;authFields.current=route;after(() => fn);
      go("Sign in");
    }
  };
  useEffect(() => {
    if (user && pending) {
      after(null);
      if(page==="Sign in")go(authReturn.current||"Account",authFields.current||{});
      pending();
    }
  }, [user?.id]);
  useEffect(()=>{if(user&&page==="Sign in"&&!pending)go(authReturn.current||"Account",authFields.current||{})},[user?.id,page]);
  const close = () => {
    open(null);
    after(null);
  };
  const find = (id) => list.find((p) => p.id === id);
  const qty = (id, size = null) => cart.reduce((sum, item) => item.product === id && (size === null || (item.size || "") === size) ? sum + item.qty : sum, 0);
  const stockForLine = (p, size = "") => {
    if (!p) return 0;
    if (!size) return Number(p.stock || 0);
    const inventoryRow = p.sizes?.find((row) => row.size === size);
    if (inventoryRow) return Number(inventoryRow.quantity || 0);
    return p.variantGroup && p.sizeLabel === size ? Number(p.stock || 0) : 0;
  };
  const total = cart.reduce(
    (n, x) => n + (find(x.product)?.price || 0) * x.qty,
    0,
  );
  const count = cart.reduce((n, x) => n + x.qty, 0);
  const [addedId, setAddedId] = useState(null);
  function bag(id, n, next = "Shopping bag", size = "") {
    protectedAction(async () => {
      if (await act("cart", { id, qty: n, ...(size ? { size } : {}) })) {
        setAddedId(id);
        setTimeout(() => setAddedId((v) => (v === id ? null : v)), 1600);
        if(next && page!==next) go(next);
      }
    });
  }
  function heart(p) {
    const on = saved.includes(p.id);
    return (
      <motion.button
        whileTap={{ scale: 0.72 }}
        aria-label={
          (on
            ? t("Remove from wishlist")
            : t("Save to wishlist")) +
          " " +
          name(p)
        }
        aria-pressed={on}
        className="heart" type="button"
        onClick={() =>
          protectedAction(() =>
            act(
              "saved",
              { id: p.id, qty: on ? 0 : 1 },
              on
                ? t("Removed")
                : t("Saved to wishlist"),
            ),
          )
        }
      >
        <motion.span key={on ? "on" : "off"} initial={{ scale: 0.55 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 14 }}><Heart fill={on ? "currentColor" : "none"} /></motion.span>
      </motion.button>
    );
  }
  function grid(items, quickAdd=false, railLabel) {
    return (
      <div className="grid product-grid" tabIndex={railLabel?0:undefined} role={railLabel?"region":undefined} aria-label={railLabel}>
        {items.map((p,i) => (
          <motion.article key={p.id} initial={{opacity:0,y:22}} whileInView={{opacity:1,y:0}} viewport={{once:false,amount:0.15}} transition={{duration:.7,ease:[0.22,1,0.36,1],delay:(i%4)*.07}}>
            <button className="product" onClick={() => go("Product",{product:p.id})}>
              <div className="picture">
                <img
                  loading="lazy"
                  className="uniform-product-image"
                  src={photoUrl(/^\/photos\/(?:\d+|u\d+|[0-9a-f-]{36})\.webp$/i.test(p.image||"")?p.image.replace("/photos/","/photos/thumbs/"):p.image)}
                  onError={e=>{const full=photoUrl(p.image);if(e.currentTarget.src===new URL(full,window.location.href).href||e.currentTarget.src.endsWith("/missing.svg"))missing(e);else e.currentTarget.src=full;}}
                  alt={name(p)}
                />
                {(p.featuredPremium||(route.section==="Premium picks"&&selectedPremium.some(x=>x.id===p.id)))&&<span className="premium-pick-tag">{t("Premium pick")}</span>}
                {off(p)&&<span className="deal-tag">{Math.round(100*(1-p.price/p.originalPrice))}% {t("OFF")}</span>}
                {rating([p])}
                {!p.stock && (
                  <span className="badge">
                    {t("Sold out")}
                  </span>
                )}
              </div>
              <b title={name(p)}>{name(p)}</b>
              <span className="vendor">{p.brand}</span>
              {price(p)}
            </button>
            {heart(p)}
            {quickAdd&&<button className="primary r3-add" disabled={!p.stock||(!p.sizes?.length&&!p.variantGroup&&qty(p.id)>=p.stock)} onClick={()=>p.sizes?.length||(p.variantGroup&&p.sizeLabel)?go("Product",{product:p.id}):bag(p.id,qty(p.id)+1,null)}>{p.sizes?.length||(p.variantGroup&&p.sizeLabel)?t("Choose size"):addedId===p.id?<motion.span className="added-chip" initial={{opacity:0,y:6,scale:.9}} animate={{opacity:1,y:0,scale:1}} transition={{duration:.35,ease:[0.22,1,0.36,1]}}>✓ {t("Added to cart")}</motion.span>:t("Add to cart")}</button>}
          </motion.article>
        ))}
      </div>
    );
  }
  const [detailData,setDetailData]=useState(null);const [detailLoading,setDetailLoading]=useState(false);
  useEffect(()=>{setDetailData(null);if(!route.product){setDetailLoading(false);return;}setDetailLoading(true);const controller=new AbortController();fetch(api+"/product-details",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:Number(route.product)}),signal:controller.signal}).then(r=>r.ok?r.json():null).then(d=>{if(d&&!controller.signal.aborted)setDetailData(d)}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setDetailLoading(false)});return()=>controller.abort()},[route.product]);
  const product = route.product ? find(Number(route.product)) : null;
  const legacySize = product && !product.sizes?.length && product.variantGroup && product.sizeLabel ? String(product.sizeLabel) : "";
  const relatedProducts=detailData&&product&&detailData.product?.id===product.id?detailData.related:list.filter(p=>product&&p.id!==product.id&&(p.category===product.category||p.brand===product.brand||group(p.category)===product.category));
  const groups = taxonomy.filter((x) => !x.parent);
  function option(c) {
    return (
      <button key={c} onClick={() => shop({ category: c })}>
        {cat(c)}
      </button>
    );
  }
  const used = new Set();
  function shelf(x) {
    if(!x)return null
    const k=x.key,managed=k==="Best sellers"||k==="Premium picks"
    if(k==="Best sellers"?!(home?.bestEnabled??home?.sections?.includes(k)??true):k==="Premium picks"?home?.picksEnabled===false:!x.enabled)return null
    const isBest=managed,isBakery=k==="Sweets, snacks & bakery",isOffer=k==="Special offers";
    const items = (shelfSources[k]||newest)
      .filter(
        (p) =>
          (!used.has(p.image)||!!shelfSources[k]||isBakery||isOffer) &&
          (x.mode==="manual"||isBest||isBakery||!p.title.endsWith(" · Gift edition")) &&
          (x.mode!=="auto"||!bySection[k] || bySection[k](p)),
      )
      .slice(0, isBakery ? Infinity : x.count);
    const bakeryCategories=isBakery?[...new Set(items.map(p=>p.category))]:[];
    const bakeryDisplay=items.slice(0,x.count);
    // Preserve the established product rotation; do not mark the full bakery catalogue as used.
    (isBakery?bakeryCategories.map(c=>items.find(p=>p.category===c)):items).forEach(p=>used.add(p.image));
    return (
      items.length > 0 && (
        <motion.section
          key={k}
          className={"shelf "+({"Special offers":"r3-offers","Sweets, snacks & bakery":"r3-bakery","Under ₹1,500":"r3-budget","Recommended for you":"r3-recommended","Best sellers":"r3-best"}[k]||"")} style={isBest?{"--best-count":items.length}:undefined}
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, margin: "80px" }}
          transition={{ duration: 0.45 }}
        >
          <div className="between">
            <h2>{titleFor(k)}</h2>
            <button onClick={() => shop({ section: k })}>
              {t("View all")}
              <ChevronRight />
            </button>
          </div>
          {k==="Special offers"&&x.mode==="auto"?<div className="r3-offer-layout"><button className="r3-offer-intro" onClick={()=>shop({section:k})}><span>THULIR EDIT</span><h3>{t("Special offers")}</h3><strong>Up to {Math.max(...items.map(p=>Math.round(100*(1-p.price/p.originalPrice))))}% OFF</strong><span className="offer-promo-link">{t("Shop now")} <ArrowUpRight size={16}/></span></button><OfferRail count={items.length}>{grid(items,true,t("Special offers"))}</OfferRail></div>:k==="Sweets, snacks & bakery"&&x.mode==="auto"?<div className="r3-bakery-layout"><button className="r3-bakery-intro" onClick={()=>shop({section:k})}><h3>{titleFor(k)}</h3><p>Discover sweet treats & fresh bakes</p><b className="offer-promo-link">{t("Shop now")} <ArrowUpRight size={16}/></b></button><div className="r3-bakery-products">{grid(bakeryDisplay,true,t(k))}</div></div>:grid(items,["Under ₹1,500","Recommended for you"].includes(k))}
        </motion.section>
      )
    );
  }
  const nav = [
    "Ethnic Wear",
    "Western Wear",
    "Jewellery",
    "Beauty",
    "Personal care",
    "Accessories",
    "Home",
    "Gifts",
  ];
  const min = Math.min(
    ...list
      .filter((p) => p.category === "Kurtas" && p.stock)
      .map((p) => p.price),
  );
  const choose = (key, items, label) => (
    <select
      aria-label={t(label)}
      value={route[key] || ""}
      onChange={(e) => shop({ ...route, [key]: e.target.value })}
    >
      <option value="">{t(label)}</option>
      {items.map((v) => (
        <option key={v} value={v}>
          {key === "category" ? cat(v) : t(v)}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <header>
        {app.demoPayment&&<div className="local-demo-banner" role="status">LOCAL DEMO STORE · No real subscription payments</div>}

        <div className="top">
          <button
            className="mobile"
            aria-label={t("Open menu")}
            onClick={e=>{e.stopPropagation();toggle(menu==="Mobile"?"":"Mobile")}}
            aria-expanded={menu==="Mobile"}
          >
            <Menu />
          </button>
          <Logo />
          <form
            className="search"
            onSubmit={submit(() => shop({ q: query.trim() }))}
          >
            <button aria-label={t("Search")}>
              <Search />
            </button>
            <input
              list="product-suggestions"
              type="search"
              placeholder={t(
                "Search for products and brands",
              )}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <datalist id="product-suggestions">{query.trim().length>1&&list.filter(p=>name(p).toLowerCase().includes(query.toLowerCase())).slice(0,8).map(p=><option key={p.id} value={name(p)}/>)}</datalist>
          </form>
          <button
            className="city"
            aria-label={t("Cities")}
            onClick={() => open("Cities")}
          >
            <MapPin />
            <span>{t(route.city || "Cities")}</span>
            <ChevronDown />
          </button>
          <button
            className="language"
            aria-label={ta?"Switch to English":"Switch to Tamil"}
            onClick={() => {
              language(!ta);
              change(!ta);
            }}
          >
            <Globe />
            {ta ? "English" : "தமிழ்"}
          </button>
          <button
            className="account-icon" aria-label={t("Account")}
            onClick={() => go(user ? "Account" : "Sign in")}
          >
            <UserRound />
          </button>
          <button
            className="wishlist-icon" aria-label={t("Wishlist")}
            onClick={() => go("Wishlist")}
          >
            <Heart />
            {saved.length > 0 && <i>{saved.length}</i>}
          </button>
          <button
            className="bag-icon" aria-label={t("Shopping bag")}
            onClick={() => go("Shopping bag")}
          >
            <ShoppingBag />
            {count > 0 && <i>{count}</i>}
          </button>
          <ThemeToggle />
        </div>
        <nav className="primary-nav">
          <button onClick={()=>go("Home")} aria-current={page==="Home"?"page":undefined}>{t("Home")}</button>
          <button onClick={()=>shop({})}>{t("Shop")}</button>
          <button aria-expanded={menu==="Categories"} aria-controls={menu==="Categories"?"thulir-category-menu":undefined} onClick={e=>{e.stopPropagation();toggle(menu==="Categories"?"":"Categories")}}>{t("Categories")}<ChevronDown/></button>
          <button onClick={()=>go("Brands")}>{t("Brands")}</button>
          <button onClick={()=>go("Sell with us")}>{t("Join us")}</button>
          <button onClick={()=>protectedAction(()=>go("My orders"))}>{t("My orders")}</button>
        </nav>
        {menu==="Mobile"&&<><button className="mobile-menu-scrim" aria-label="Close menu" onClick={()=>toggle("")}/><div className="mobile-menu drop" role="dialog" aria-label="Navigation" onClick={e=>e.stopPropagation()}><div className="drawer-heading"><Logo/><button aria-label="Close menu" onClick={()=>toggle("")}><X/></button></div>{[["Home","Home"],["Shop","Shop"],["Categories","Categories"],["Brands","Brands"],["Join us","Sell with us"],["My orders","My orders"]].map(([label,p])=><button key={p} aria-current={page===p?"page":undefined} onClick={()=>go(p)}>{t(label)}<ChevronRight/></button>)}<button onClick={()=>{toggle("");open("Cities")}}>{t("Cities")}<MapPin/></button></div></>}
        {menu==="Categories"&&<div id="thulir-category-menu" className="drop category-menu" onClick={e=>e.stopPropagation()}>{groups.map(g=><div key={g.name}>{option(g.name)}{taxonomy.filter(x=>x.parent===g.name).map(x=>option(x.name))}</div>)}</div>}
      </header>
      <main key={page} className={page==="Home"?"thulir-home-route":"thulir-inner-route"}>
        {page === "Home" ? (
          <>
            {heroSlots.length>0 && <OrbitHero key={heroSlots.map(s=>s.index+":"+(s.product?.id||0)).join("-")} slots={heroSlots}
              onShop={({product,campaign})=>product?go("Product",{product:product.id}):shop(campaign.category?{category:campaign.category}:{})}/>}
            <TouchLens message={home?.marquee}/>
            {homepageCategories.length>0&&<><div className="section-label round3-section"><h2>{t("Shop by category")}</h2></div>
            <div data-reveal className="category-carousel round2-category"><div className="categories" ref={categoryRail}>
              {homepageCategories.map(c=>{const i=rounds.indexOf(c.name);const icons={"Ethnic Wear":Shirt,"Western Wear":Shirt,"Fashion":Shirt,"Salwar sets":Shirt,"Leggings":Shirt,"Innerwear":Shirt,"Jewellery":Gem,"Chains":Gem,"Earrings":Gem,"Bangles":Gem,"Beauty":Sparkles,"Makeup":Sparkles,"Hair care":Scissors,"Personal care":HeartPulse,"Sanitary napkins":HeartPulse,"Menstrual cups":Droplets,"Personal hygiene":Droplets,"Wellness":HeartPulse,"Accessories":ShoppingBag,"Hair clips":Scissors,"Kitchen":Utensils,"Decor":House,"Crafts":Flower2,"Mother & baby":Baby,"Baby clothing":Baby,"Feeding":Baby,"Food":Utensils,"Sweets":Utensils,"Pickles":Utensils,"Gifts":Gift,"Digital products":Package,"Services":Scissors,"Workshops":Package,"Salon":Scissors};const I=icons[c.name]||Package;const exact=list.find(p=>p.category===c.name)||list.find(p=>group(p.category)===c.name);const asset={"Ethnic Wear":"cat0","Jewellery":"cat1","Beauty":"cat2","Accessories":"cat3","Home":"cat4","Gifts":"cat5","Food":"cat6","Western Wear":"cat7"}[c.name];return <button key={c.name} onClick={()=>shop({category:c.name})}>{c.image?<img loading="lazy" src={api+c.image} alt=""/>:exact?<img loading="lazy" src={api+exact.image} alt=""/>:i>=0?<img loading="lazy" src={(["/sarees-category.webp","/kurtas-category.webp","/dresses-category.webp","/jewellery-category.webp","/bags-category.webp","/skincare-category.webp","/footwear-category.webp","/home-category.webp"][i]||"/missing.svg")} alt=""/>:asset?<img loading="lazy" src={api+"/photos/"+asset+".webp"} alt=""/>:<span className="category-symbol"><I strokeWidth={1.35}/></span>}<span>{ta?(c.homeTa||(c.homeLabel?t(c.homeLabel):cat(c.name))):c.homeLabel||c.name}</span></button>})}
            </div></div></>}
            <div className="wrap home">
              {shelf(layout[0])}
              <div className="offer-banner-row">{[{title:"Everyday Essentials",cats:["Beauty","Personal care"],fallback:"/beauty-edit.webp"},{title:home?.festivalTitle||"The Celebration Edit",cats:[home?.festivalCategory||"Ethnic Wear","Western Wear","Jewellery"],fallback:"/fashion-edit.webp"}].map((banner,i)=>{const settings=home?.offerSettings?.[i];if(!promoActive(settings))return null;const p=promoProduct(home?.offerProductIds?.[i],settings,"offer");if(home?.offerProductIds?.[i]&&!p)return null;return (
                <motion.section key={i} className={"market-offer campaign-tile offer-"+i}
                  {...(typeof IntersectionObserver==="function"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches?{
                    initial:{opacity:0,y:12},whileInView:{opacity:1,y:0},viewport:{once:false},
                    onViewportEnter:entry=>entry.target.setAttribute("data-revealed",""),
                    onViewportLeave:entry=>entry.target.removeAttribute("data-revealed")
                  }:{})}>
                  <div className="campaign-copy">
                    <span className="eyebrow">{p&&off(p)?t(settings?.badge||"SPECIAL OFFERS"):t("Explore the collection")}</span>
                    <h2>{t(settings?.title||banner.title)}</h2>
                    <p>{p?name(p):t(settings?.description||"Explore the collection")}</p>
                    {p&&<div className="offer-price">{price(p)}</div>}
                    <button className="primary" onClick={()=>p?go("Product",{product:p.id}):shop({category:banner.cats[0]})}>{t("Shop now")} <ArrowUpRight/></button>
                  </div>
                  <picture>
                    {settings?.mobileImage&&<source media="(max-width:650px)" srcSet={api+settings.mobileImage}/>}
                    <img data-parallax src={settings?.image?api+settings.image:p?api+p.image:banner.fallback} alt={p?name(p):""} loading="lazy"/>
                  </picture>
                </motion.section>
              )})}</div>
              {layout.slice(1,4).map(shelf)}
              <section data-reveal className="shelf budget-shelf"><div className="between"><SectionHeading text={t("Shop by budget")}/></div><div className="budget-grid">{(home?.budgets?.length?home.budgets:[{max:500},{max:1000},{max:1500},{max:3000}]).map((bud,i)=>{const n=Number(bud.max);const p=list.filter(p=>p.price<=n&&p.stock>0).sort((a,b)=>b.price-a.price)[0];const img=bud.image?api+bud.image:p?api+p.image:"";return <button key={n} className={"budget-"+i} onClick={()=>shop({maxPrice:n})}>{img&&<img src={img} alt="" loading="lazy"/>}<div><small>{t("Under")}</small><strong>{money(n)}</strong></div><ArrowUpRight/></button>})}</div></section>
              <div className="quick">
                {[
                  "All categories",
                  "Brands",
                  "Cities",
                  "Stories",
                  "Sell with us",
                ].map((k) => (
                  <button
                    key={k}
                    onClick={() =>
                      k==="All categories" ? go("Categories") : k==="Cities" ? open(k) : go(k)
                    }
                  >
                    {t(k)}
                    <ArrowUpRight />
                  </button>
                ))}
              </div>
              {layout.slice(4).map(shelf)}
              {!!brands.length&&<section data-reveal className="shelf"><div className="between"><SectionHeading text={t("Featured brands")}/><button onClick={()=>go("Brands")}>{t("View all")}<ChevronRight/></button></div><div className="brand-grid" style={{"--brand-count":Math.min(6,brands.length)}}>{[...brands].sort((a,b)=>Number(!!app.brandProfiles?.find(p=>p.brand===b&&p.featured))-Number(!!app.brandProfiles?.find(p=>p.brand===a&&p.featured))).slice(0,6).map(b=><button key={b} onClick={()=>shop({brand:b})}>{app.brandProfiles?.find(p=>p.brand===b)?.logo?<img src={api+app.brandProfiles.find(p=>p.brand===b).logo} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display="none";e.currentTarget.nextElementSibling.hidden=false}}/>:null}<span className="brand-fallback" hidden={!!app.brandProfiles?.find(p=>p.brand===b)?.logo} aria-hidden="true">{b.slice(0,1).toUpperCase()}</span><span>{b}</span><ArrowUpRight/></button>)}</div></section>}
              {recent.some(id=>find(id))&&<section data-reveal className="shelf"><h2>{t("Recently viewed")}</h2>{grid(recent.map(find).filter(Boolean).slice(0,6))}</section>}
              <section className="community-feature"><div><span className="eyebrow">{t("MEET THE MAKERS")}</span><h2>{t("Women behind the brands")}</h2><p>{t("Discover their stories and independent businesses.")}</p><button className="outline" onClick={()=>go("Stories")}>{t("Stories")}</button></div><div className="maker-list">{people.filter((p,i,all)=>p.brand&&all.findIndex(x=>x.brand===p.brand)===i).slice(0,3).map(p=>{const logo=app.brandProfiles?.find(x=>x.brand===p.brand)?.logo||list.find(x=>x.brand===p.brand)?.image;return <button key={p.id} onClick={()=>shop({brand:p.brand})}>{logo?<img src={api+logo} loading="lazy" alt=""/>:<span className="maker-initial" aria-hidden="true">{p.brand.slice(0,1)}</span>}<span className="maker-details"><b>{p.brand}</b><small>{p.city}</small></span><ArrowUpRight/></button>})}</div></section>
            </div>
          </>
        ) : page === "Product" ? (
          <section className="wrap product-page">
            <div className="breadcrumbs"><button onClick={()=>go("Home")}>{t("Home")}</button><ChevronRight/><button onClick={()=>shop(product?{category:product.category}:{})}>{product?cat(product.category):t("Shop")}</button>{product&&<><ChevronRight/><span>{name(product)}</span></>}</div>
            {!product?<p>{t("Product unavailable")}</p>:<>
              <div className="product-layout"><div className="product-gallery"><div className="product-main-image" onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty("--ox",((e.clientX-r.left)/r.width*100).toFixed(1)+"%");e.currentTarget.style.setProperty("--oy",((e.clientY-r.top)/r.height*100).toFixed(1)+"%")}}><motion.img key={selectedPhoto||product.image} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.45,ease:[0.22,1,0.36,1]}} className="detail" onClick={e=>e.currentTarget.classList.toggle("zoomed")} src={photoUrl(selectedPhoto||product.image)} onError={missing} alt={name(product)}/></div><div className="gallery-thumbs">{[product.image,...(product.gallery||[])].map(im=><button key={im} onClick={()=>setSelectedPhoto(im)} aria-label="Select product image" aria-pressed={(selectedPhoto||product.image)===im}><img src={photoUrl(im)} onError={missing} alt="Product view"/></button>)}</div></div>
              <motion.div className="product-info" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}><h1>{name(product)}</h1><button className="eyebrow" onClick={()=>shop({brand:product.brand})}>{product.brand} ↗</button>{rating([product])}{price(product)}<small>{product.city} · {product.stock} {t("in stock")}</small>
              {product.sizes?.length>0&&<div className="variant-picker size-selector"><b>{t(/shoe|footwear|sneaker|boot/i.test(product.category||"")?"Choose shoe size":/dress|clothing|apparel|kurta|saree|ethnic|western|fashion|tops?|shirts?/i.test(product.category||"")?"Choose clothing size":"Choose size")}</b><div className="size-selector-options">{product.sizes.map(row=><button key={row.size} type="button" className={selectedSize===row.size?"size-option selected":"size-option"} aria-pressed={selectedSize===row.size} disabled={Number(row.quantity)<=0} onClick={()=>{setSelectedSize(row.size);setAmount(1)}}>{row.size}{Number(row.quantity)<=0&&<small>{t("Sold out")}</small>}</button>)}</div>{selectedSize&&<small className="selected-size-stock">{Number(product.sizes.find(row=>row.size===selectedSize)?.quantity||0)} {t("available")}</small>}</div>}
              {!product.sizes?.length&&product.variantGroup&&<div className="variant-picker"><b>{t(/shoe|footwear/i.test(product.category||"")?"Choose shoe size":/dress|clothing|apparel|kurta|fashion/i.test(product.category||"")?"Choose clothing size":"Choose a variant")}</b><div>{list.filter(p=>p.seller===product.seller&&p.variantGroup===product.variantGroup).map(p=><motion.button key={p.id} className="outline" aria-pressed={p.id===product.id} disabled={!p.stock} whileTap={{scale:.94}} animate={{scale:p.id===product.id?1.03:1}} transition={{type:"spring",stiffness:420,damping:22}} onClick={()=>go("Product",{product:p.id})}>{[p.sizeLabel,p.colourLabel].filter(Boolean).join(" / ")||name(p)}{!p.stock?" · "+t("Sold out"):""}</motion.button>)}</div></div>}
              {product.sizeGuide&&<details><summary>{t("Size guide")}</summary><p className="preserve-lines">{t(product.sizeGuide)}</p></details>}
              {(()=>{const inventorySizes=product.sizes?.length>0,hasSizes=inventorySizes||!!legacySize,actionSize=inventorySizes?selectedSize:legacySize,stock=hasSizes?stockForLine(product,actionSize):Number(product.stock||0);return <><div className="quantity-row"><b>{t("Quantity")}</b><div className="bag-qty"><button aria-label="Decrease quantity" disabled={amount<=1} onClick={()=>setAmount(a=>Math.max(1,a-1))}><Minus/></button><span className="qty-val"><AnimatePresence mode="popLayout" initial={false}><motion.span key={amount} className="qty-num" initial={{y:-10,opacity:0}} animate={{y:0,opacity:1}} exit={{y:10,opacity:0}} transition={{duration:.22}}>{amount}</motion.span></AnimatePresence></span><button aria-label="Increase quantity" disabled={amount>=Math.min(99,stock)} onClick={()=>setAmount(a=>a+1)}><Plus/></button></div></div><div className="product-actions"><button className="primary" disabled={(inventorySizes&&!selectedSize)||!stock||qty(product.id,hasSizes?actionSize:"")+amount>Math.min(99,stock)} onClick={()=>bag(product.id,qty(product.id,hasSizes?actionSize:"")+amount,"Shopping bag",hasSizes?actionSize:"")}>{t("Add to bag")} <ShoppingBag/></button><button className="outline" disabled={(inventorySizes&&!selectedSize)||!stock||amount>Math.min(99,stock)} onClick={()=>protectedAction(()=>{setBuyProduct(product.id);go("Checkout",{buy:product.id,qty:amount,...(hasSizes?{size:actionSize}:{})})})}>{t("Buy now")}</button>{heart(product)}</div></>})()}
              <a className="share-product" target="_blank" rel="noopener noreferrer" href={"https://wa.me/?text="+encodeURIComponent(name(product)+" "+location.href)}>{t("Share via WhatsApp")}</a>
              </motion.div></div>
              <div className="product-benefits" aria-label={t("Shopping benefits")}>
                <div className="product-benefit"><Truck aria-hidden="true"/><span><b>{t("Fast Delivery")}</b><small>{t("Across India")}</small></span></div>
                <div className="product-benefit"><ShieldCheck aria-hidden="true"/><span><b>{t("Secure Payments")}</b><small>{t("100% Secure")}</small></span></div>
                <div className="product-benefit"><PackageCheck aria-hidden="true"/><span><b>{t("Easy Returns")}</b><small>{t("Within 7 Days")}</small></span></div>
              </div>
              <div className="product-extra">
                <section className="product-extra-info"><h2>{t("Product information")}</h2><p>{description(product)}</p><p>{cat(product.category)} · {product.brand}</p>{product.specifications&&<p className="preserve-lines">{t(product.specifications)}</p>}</section>
                <div className="product-extra-accordions"><details><summary>{t("Delivery & returns")}</summary><button onClick={()=>open("Shipping")}>{t("Shipping")}</button><button onClick={()=>open("Returns")}>{t("Returns")}</button></details></div>
              </div>
              <Reviews key={product.id} app={app} product={product}/>
              {(detailLoading||relatedProducts.length>0)&&<section data-reveal className="shelf"><h2>{t("Related products")}</h2>{detailLoading?<ProductSkeleton count={4}/>:grid(relatedProducts.slice(0,6))}</section>}
            </>}
          </section>
        ) : page === "Categories" ? (
          <section className="wrap category-page"><div className="breadcrumbs"><button onClick={()=>go("Home")}>{t("Home")}</button><ChevronRight/>{t("Categories")}</div><h1>{t("All categories")}</h1><div className="category-directory">{groups.map(g=><article key={g.name}><button className="category-feature" onClick={()=>shop({category:g.name})}>{(()=>{const p=list.find(p=>match(p,g.name));return p?<img src={api+p.image} alt="" loading="lazy"/>:<Package/>})()}<h2>{cat(g.name)}</h2><ArrowUpRight/></button><div>{taxonomy.filter(x=>x.parent===g.name).map(x=>option(x.name))}</div></article>)}</div></section>
        ) : page === "Policy" ? (
          <PolicyPage key={route.code} code={route.code} go={go}/>
        ) : page === "Checkout" ? (
          <section className="wrap checkout-page"><div className="breadcrumbs"><button onClick={()=>go("Shopping bag")}>{t("Shopping bag")}</button><ChevronRight/>{t("Checkout")}</div><h1>{t("Checkout")}</h1><div className="checkout-steps"><span>{t("1 · Bag")}</span><b>{t("2 · Address & payment")}</b><span>{t("3 · Confirmation")}</span></div>{!user?<div className="shop-empty"><button className="primary" onClick={()=>go("Sign in")}>{t("Sign in to continue")}</button></div>:<form key={savedKey} className="checkout-layout" onSubmit={submit(async fields=>{if(checkoutBusy)return;setCheckoutBusy(true);try{if(!await confirmOrder(money(quote?.total??(route.buy?(find(Number(route.buy))?.price||0)*buyQty:total)),ta))return;const placed=await act("checkout-order",{...fields,total:quote?.total??(route.buy?(find(Number(route.buy))?.price||0)*buyQty:total),code:quote?.code||"",buyProduct:route.buy?Number(route.buy):null,buyQty,buySize:route.size||"",paymentMethod:"online",requestKey:checkoutKey.current});if(placed){if(placed.orderId){if(await payOnline(placed,{act,notify,user}))go("Order confirmed")}else if(placed.status==="Paid")go("Order confirmed");else notify("This checkout is closed. Refresh your bag and try again.")}}finally{setCheckoutBusy(false)}})}><article className="checkout-address"><h2>{t("Delivery address")}</h2><div className="checkout-fields"><Field name="recipient" label="Full name" defaultValue={savedPick?.recipient ?? user.name}/><Field name="phone" label="Mobile number (+91)" type="tel" pattern="[6-9][0-9]{9}" defaultValue={savedPick?.phone ?? user.phone?.replace(/^\+91/,"")}/><Field name="street" label="House number & street" defaultValue={savedPick?.street}/><Field name="area" label="Area / landmark" required={false} defaultValue={savedPick?.area}/><Field name="city" label="City" defaultValue={savedPick?.city ?? user.city}/><Field name="state" label="State" defaultValue={savedPick?.state}/><label>{t("Address type")}<select name="addressType" defaultValue={savedPick?.addressType}><option>{t("Home")}</option><option>{t("Work")}</option></select></label></div><label className="terms-check"><input type="checkbox" name="saveAddress"/> {t("Save address to profile")}</label>{user.address&&<details><summary>{t("Previously saved address")}</summary><p>{user.address}</p><button type="button" className="outline" onClick={()=>{setSavedPick(parseSavedAddress(user.address));setSavedKey(k=>k+1)}}>{t("Use this address")}</button></details>}<h2>{t("Payment method")}</h2><label className="terms-check"><input type="radio" checked readOnly/> {t("Pay online with Razorpay (UPI, cards, netbanking)")}</label><label className="terms-check"><input type="checkbox" name="terms" required/> {t("I accept the checkout terms and policies.")}</label><a href="#page=Policy&code=terms" target="_blank" rel="noreferrer">{t("Read terms")}</a></article><aside className="bag-summary"><h2>{t("Order summary")}</h2>{(route.buy?[{product:Number(route.buy),qty:buyQty,size:route.size||""}]:cart).map(x=>{const p=find(x.product);return p&&<div className="checkout-item" key={x.product+":"+(x.size||"")}><img src={api+p.image} alt=""/><span>{name(p)}{x.size?" · "+x.size:""} × {x.qty}</span><b>{money(p.price*x.qty)}</b></div>})}<label>{t("Coupon code")}<input value={coupon} onChange={e=>{setCoupon(e.target.value);setQuote(null)}}/></label><button type="button" className="outline" onClick={async()=>{const q=await act("quote",{code:coupon,buyProduct:route.buy?Number(route.buy):null,buyQty,buySize:route.size||""});if(q)setQuote(q)}}>{t("Apply coupon")}</button><div className="bag-total"><span>{t("Subtotal")}</span><b>{money(quote?.subtotal??(route.buy?(find(Number(route.buy))?.price||0)*buyQty:total))}</b></div><div className="bag-total"><span>{t("Discount")}</span><b>−{money(quote?.discount||0)}</b></div><div className="bag-total"><span>{t("Delivery")}</span><b>{t("Free")}</b></div><div className="bag-total"><strong>{t("Total")}</strong><b>{money(quote?.total??(route.buy?(find(Number(route.buy))?.price||0)*buyQty:total))}</b></div><button className="primary" disabled={checkoutBusy||(route.buy?buyQty>stockForLine(find(Number(route.buy)),route.size||""):!cart.length||cart.some(x=>{const p=find(x.product);return !p||x.qty>stockForLine(p,x.size||"")}))}>{checkoutBusy?"Opening payment…":"Pay now"}</button></aside></form>}</section>
        ) : page === "Order confirmed" ? (
          <section className="wrap shop-empty"><motion.div initial={{scale:.85,opacity:0}} animate={{scale:1,opacity:1}}><Package size={56}/></motion.div><h1>{t("Thank you for shopping with THULIR")}</h1><p>{t("Check My Orders for your latest order and delivery status.")}</p><button className="primary" onClick={()=>go("My orders")}>{t("View my orders")}</button></section>
        ) : ["Sign in","Account","My orders"].includes(page) ? (
          <section className="wrap account-page"><div className="breadcrumbs"><button onClick={()=>go("Home")}>{t("Home")}</button><ChevronRight/>{t(page)}</div>{!user?<div className="auth-layout auth-centered"><div className="auth-card"><Auth app={app}/></div></div>:<div className="account-layout"><aside><h2>{user.name}</h2><small>{user.email}</small>{["Account","My orders","Wishlist"].map(k=><button key={k} onClick={()=>go(k)}>{t(k)} <ChevronRight/></button>)}<button onClick={app.logout}>{t("Sign out")}</button></aside><div className="auth-card"><h2>{t(page==="My orders"?"My orders":"Personal information")}</h2>{page==="My orders"?<Orders app={app} items={app.orders}/>:<Profile app={app}/>}</div></div>}</section>
        ) : ["Wishlist","Shopping bag"].includes(page) ? (
          <section className="wrap shopping-page"><div className="breadcrumbs"><button onClick={()=>go("Home")}>{t("Home")}</button><ChevronRight/>{t(page)}</div><div className="shopping-heading"><h1>{t(page)}</h1><button className="outline" onClick={()=>shop({})}>{t("Continue shopping")}</button></div>
          {!user?<div className="shop-empty"><UserRound/><h2>{t("Sign in to view your")}{page.toLowerCase()}</h2><button className="primary" onClick={()=>go("Sign in")}>{t("Sign in")}</button></div>:page==="Wishlist"?(saved.length?<><div className="wishlist-grid">{list.filter(p=>saved.includes(p.id)).map(p=><article key={p.id}>{grid([p])}<button className="primary" disabled={!p.stock||(!p.sizes?.length&&!p.variantGroup&&qty(p.id)>=p.stock)} onClick={()=>p.sizes?.length||(p.variantGroup&&p.sizeLabel)?go("Product",{product:p.id}):act("move-to-cart",{id:p.id},"Moved to shopping bag")}>{p.sizes?.length||(p.variantGroup&&p.sizeLabel)?t("Choose size"):t("Move to bag")}</button></article>)}</div></>:<div className="shop-empty"><Heart/><h2>{t("Your wishlist is empty")}</h2><p>{t("Save your favourite products to shop later.")}</p><button className="primary" onClick={()=>shop({})}>{t("Explore products")}</button></div>):cart.length?<div className="bag-layout"><div className="bag-items"><AnimatePresence initial={false}>{cart.map(x=>{const p=find(x.product);const sizeStock=stockForLine(p,x.size||"");return <motion.article key={x.product+":"+(x.size||"")} className="bag-item" layout exit={{opacity:0,y:8}} transition={{duration:.2}}>{p?<img src={photoUrl(p.image)} onError={missing} alt={name(p)}/>:<div className="bag-image-empty"><Package/></div>}<div className="bag-details"><button className="bag-title" onClick={()=>p&&go("Product",{product:p.id})}>{p?name(p):"Unavailable product"}</button>{p&&(x.size||p.sizeLabel||p.colourLabel)&&<small>{[x.size||p.sizeLabel,p.colourLabel].filter(Boolean).join(" / ")}</small>}<p>{p?.brand}</p><span className="unit-price">{p?money(p.price)+" / "+t("item"):"—"}</span><div className="bag-qty"><button aria-label="Decrease quantity" onClick={()=>bag(x.product,x.qty-1,null,x.size||"")}><Minus/></button><span className="qty-val"><AnimatePresence mode="popLayout" initial={false}><motion.span key={x.qty} className="qty-num" initial={{y:-8,opacity:0}} animate={{y:0,opacity:1}} exit={{y:8,opacity:0}} transition={{duration:.2}}>{x.qty}</motion.span></AnimatePresence></span><button aria-label="Increase quantity" disabled={!p||x.qty>=sizeStock} onClick={()=>bag(x.product,x.qty+1,null,x.size||"")}><Plus/></button><button onClick={()=>bag(x.product,0,null,x.size||"")}>{t("Remove")}</button></div></div><div className="bag-line-total"><small>{t("Total")}</small><b>{p?money(p.price*x.qty):"—"}</b></div></motion.article>})}</AnimatePresence></div><aside className="bag-summary"><h2>{t("Order summary")}</h2><p>{count} {t("items")}</p><div className="bag-total"><span>{t("Subtotal")}</span><b>{money(total)}</b></div><p>{t("Apply coupons and confirm delivery details at checkout.")}</p><button className="primary" disabled={cart.some(x=>{const p=find(x.product);return !p||x.qty>stockForLine(p,x.size||"")})} onClick={()=>{setBuyProduct(null);go("Checkout")}}>{t("Checkout")}</button></aside></div>:<div className="shop-empty"><ShoppingBag/><h2>{t("Your shopping bag is empty")}</h2><p>{t("Discover something beautiful for yourself.")}</p><button className="primary" onClick={()=>shop({})}>{t("Continue shopping")}</button></div>}
          <section data-reveal className="shelf"><h2>{t("Discover more")}</h2>{grid(newest.filter(p=>!saved.includes(p.id)&&!qty(p.id)).slice(0,6))}</section></section>
        ) : page === "Shop" ? (
          <section className="wrap shop-list-page">
            <button onClick={() => go("Home")}>{t("Home /")} {t("Shop")}</button>
            <h1>
              {route.q ||
                route.brand ||
                cat(route.category) ||
                t(route.city) ||
                titleFor(route.section) ||
                t("Shop")}{" "}
              <small>
                {visible.length} {t("products")}
              </small>
            </h1>
            <div className="filters">
              {choose("category", app.categories, "All categories")}
              {choose("brand", brands, "All brands")}
              {choose("city", cities, "All cities")}
              {choose("sort", ["Newest", "Low to high", "High to low"], "Sort")}
              {choose("maxPrice", ["500","1000","1500","3000","5000"], t("Max price (₹)"))}
              {choose("minRating", ["3","4","5"], t("Minimum rating"))}
              <button onClick={() => shop({})}>
                {t("Clear filters")}
              </button>
            </div>
            {visible.length ? (
              grid(visible.slice(0, limit))
            ) : (
              <p>
                {t(
                  "No matching products. Try clearing your filters.",
                )}
              </p>
            )}
            {visible.length > limit && (
              <button className="outline load" onClick={() => more(limit + 18)}>
                {t("Show more")}
              </button>
            )}
          </section>
        ) : page === "Sell with us" ? (
          <Sell app={app} />
        ) : (
          <Directory
            key={page}
            app={app}
            cities={cities}
            shop={shop}
            story={page === "Stories"}
            rating={rating}
            cat={cat}
          />
        )}
      </main>
      <Footer app={app} go={go} shop={shop} protect={protectedAction} newsletter={page==="Home"||(page==="Account"&&!!user)} />
      {modal && !["Wishlist","Shopping bag"].includes(modal) && (
        <Sheet
          title={typeof modal === "string" ? t(modal) : modal.brand}
          close={close}
        >
          <Info app={app} />
          {modal === "Cities" && (
            <Cities app={app} cities={cities} shop={shop} />
          )}
          {modal === "All categories" && (
            <>
              <div className="quick">
                {["Shop", "Brands", "Stories", "Sell with us"].map((k) => (
                  <button key={k} onClick={() => go(k)}>
                    {t(k)} ↗
                  </button>
                ))}
              </div>
              <div className="all">
                {groups.map((g) => (
                  <div key={g.id}>
                    {option(g.name)}
                    {taxonomy
                      .filter((x) => x.parent === g.name)
                      .map((x) => option(x.name))}
                  </div>
                ))}
              </div>
            </>
          )}
          {modal === "Sign in" && <button className="primary" onClick={()=>go("Sign in")}>{t("Continue to sign in")}</button>}
          {modal === "Account" && user && (
            <>
              <button className="outline" onClick={() => go("My orders")}>
                {t("My orders")}
              </button>
              <Profile app={app} />
            </>
          )}
          {modal === "My orders" && <Orders app={app} items={app.orders} />}
          {modal === "Wishlist" && (
            <>
              {saved.length ? (
                grid(list.filter((p) => saved.includes(p.id)))
              ) : (
                <p>
                  {t(
                    "Save your favourites using the heart.",
                  )}
                </p>
              )}
            </>
          )}
          {modal === "Shopping bag" && (
            <>
              {cart.map((x) => {
                const p = find(x.product);
                const sizeStock = stockForLine(p,x.size||"");
                return (
                  <div key={x.product+":"+(x.size||"")} className="line">
                    {p && <img src={api + p.image} />}
                    <div className="grow">
                      {p ? name(p) : t("Unavailable")}{x.size ? " · "+x.size : ""}
                      <small>{p && money(p.price * x.qty)}</small>
                    </div>
                    <button
                      aria-label={t("Decrease")}
                      onClick={() => bag(x.product, x.qty - 1, null, x.size||"")}
                    >
                      <Minus />
                    </button>
                    {x.qty}
                    <button
                      aria-label={t("Increase")}
                      disabled={!p || x.qty >= sizeStock}
                      onClick={() => bag(x.product, x.qty + 1, null, x.size||"")}
                    >
                      <Plus />
                    </button>
                  </div>
                );
              })}
              {count ? (
                <>
                  <h3>
                    {" "}
                    {t("Total")} {money(total)}
                  </h3>
                  <button
                    disabled={cart.some(x=>{const p=find(x.product);return !p||x.qty>stockForLine(p,x.size||"")})}
                    className="primary"
                    onClick={() => {setBuyProduct(null);go("Checkout")}}
                  >
                    {t("Checkout")}
                  </button>
                </>
              ) : (
                <p>{t("Your bag is empty.")}</p>
              )}
            </>
          )}

        </Sheet>
      )}
    </>
  );
}
start("buyer", Shop);


// Razorpay Checkout for product orders. The server verifies every payment; this only opens the modal.
function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = resolve;
    s.onerror = () => reject(Error("Cannot load payment checkout"));
    document.head.appendChild(s);
  });
}
async function payOnline(order, { act, notify, user }) {
  await loadRazorpayCheckout();
  return new Promise((resolve) => {
    let settled = false;
    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: "INR",
      order_id: order.orderId,
      name: "THULIR",
      description: "Marketplace order",
      prefill: { name: order.name || user?.name || "", email: order.email || user?.email || "" },
      theme: { color: "#A23B63" },
      handler: async (response) => {
        settled = true;
        const result = await act("checkout-verify", {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        }, "Payment confirmed");
        resolve(!!result);
      },
      modal: {
        ondismiss: async () => {
          if (settled) return;
          settled = true;
          await act("checkout-cancel", { razorpay_order_id: order.orderId });
          notify?.("Payment cancelled. No order was placed.");
          resolve(false);
        },
      },
    });
    // A failed attempt keeps the modal open so the customer can retry on the same order.
    rzp.on("payment.failed", (resp) => notify?.(resp?.error?.description || "Payment failed. You can try again."));
    rzp.open();
  });
}


// Splits the saved address text (name, phone, street, area, city, state, PIN, type) back into form fields.
function parseSavedAddress(text) {
  const parts = String(text || "").split(", ").map((s) => s.trim());
  if (parts.length === 7) { const [recipient,phone,street,area,city,state,addressType]=parts; return {recipient,phone:phone.replace(/\s/g,"").replace(/^\+91/,""),street,area,city,state,addressType}; }
  if (parts.length === 8) {
    const [recipient, phone, street, area, city, state, pin, addressType] = parts;
    return { recipient, phone: phone.replace(/\s/g, "").replace(/^\+91/, ""), street, area, city, state, pin, addressType };
  }
  return { street: String(text || "") };
}
