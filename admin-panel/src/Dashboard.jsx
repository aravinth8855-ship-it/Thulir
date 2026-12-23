import SellerManager from "./SellerManager";
import PaymentsManager from "./PaymentsManager";
import { Wallet } from "lucide-react";
import NewsletterManager from "./NewsletterManager";
import SettingsManager from "./SettingsManager";
import {t,language,tamil} from "./language";
import React, { useState } from "react";
import {
  LayoutDashboard, Bell, CreditCard,
  Store,
  Users,
  Package,
  Receipt,
  LogOut,
  Menu,
  Plus,
  Settings,
  ArrowUpRight,
  Search,
  RefreshCw,
  ChartColumn,
  Star,
  Download,
  Moon, Sun, Mail, MessageCircle, Layers, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { motion } from "motion/react";
import {
  api,
  Logo,
  Sheet,
  Field,
  Profile, PasswordForm,
  Orders,
  money,
  submit,
} from "./core";
import "./panel.css";
import "./notifications-page.css";
import "./rose.css";
import "./premium.css";
import "./market.css";
import "./size-inventory.css";
import StorefrontEditor from "./StorefrontEditor";
import CategoryManager from "./CategoryManager";
const MAX=5*1024*1024;
const adminPages=new Set(["Overview","Products","Orders","Sellers","Subscriptions","Payments","Customers","Categories","Storefront","Newsletter","Coupons","Analytics","Reviews","Support","Notifications","Settings"]);
function readPanelRoute(){const params=new URLSearchParams(location.hash.slice(1));const page=params.get("page");return {page:adminPages.has(page)?page:"Overview",status:params.get("status")||""};}
function panelHash(page,status=""){return "#"+new URLSearchParams(status?{page,status}:{page}).toString();}

function StatValue({value}){const currency=typeof value==="string"&&value.startsWith("₹"),target=Number(String(value).replace(/[^0-9.-]/g,""));const [shown,setShown]=useState(target);React.useEffect(()=>{if(!Number.isFinite(target)||window.matchMedia("(prefers-reduced-motion: reduce)").matches){setShown(target);return;}let frame,start;function tick(time){start??=time;const t=Math.min((time-start)/480,1);setShown(Math.round(target*(1-Math.pow(1-t,3))));if(t<1)frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[target]);return <b>{Number.isFinite(target)?(currency?"₹":"")+shown.toLocaleString("en-IN"):value}</b>;}
function fileData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})}
function sizeOptionsFor(category){
 const value=String(category||"").toLowerCase();
 if(/shoe|footwear|sneaker|boot|sandals?/.test(value))return ["5","6","7","8","9","10","11","12","13","Free Size"];
 if(/dress|clothing|apparel|kurta|saree|ethnic|western|fashion|leggings|innerwear|tops?|shirts?/.test(value))return ["XS","S","M","L","XL","XXL","XXXL","Free Size"];
 return ["Free Size","One Size"];
}
function presetSizeRows(category){
 const value=String(category||"").toLowerCase();
 const defaults=/shoe|footwear|sneaker|boot|sandals?/.test(value)?["6","7","8","9","10"]:/dress|clothing|apparel|kurta|saree|ethnic|western|fashion|leggings|innerwear|tops?|shirts?/.test(value)?["S","M","L","XL","XXL"]:[];
 return defaults.map(size=>({size,quantity:0}));
}
function ProductForm({app,onDone}){
 const {modal:p,categories,act}=app;
 const [photo,setPhoto]=useState(null),[gallery,setGallery]=useState([]),[previews,setPreviews]=useState([]),[busy,setBusy]=useState(false),[previewState,setPreviewState]=useState("idle"),[fit,setFit]=useState("fill"),[clearGallery,setClearGallery]=useState(false),[existingGallery,setExistingGallery]=useState(()=>[...(p.gallery||[])]);
 const [category,setCategory]=useState(p.category||categories[0]||"");
 const [sizeRows,setSizeRows]=useState(()=>Array.isArray(p.sizes)&&p.sizes.length?p.sizes.map(x=>({size:String(x.size),quantity:Number(x.quantity)||0})):p.id?[]:presetSizeRows(p.category||categories[0]||""));
 const totalStock=sizeRows.reduce((sum,row)=>sum+(Number(row.quantity)||0),0);
 const sizeOptions=sizeOptionsFor(category);
 function choose(files,main=false){const selected=Array.from(files);if(selected.some(f=>f.size>MAX||!['image/jpeg','image/png','image/webp'].includes(f.type)))return app.notify("Choose JPG, PNG or WebP images up to 5 MB each");if(selected.length>(main?1:3))return app.notify("Choose up to 3 additional images");setPreviewState("loading");if(main)setPhoto(selected[0]||null);else setGallery(selected)}
 function addSize(){
  const next=sizeOptions.find(size=>!sizeRows.some(row=>row.size.toLowerCase()===size.toLowerCase()));
  if(!next)return app.notify("All standard sizes are already added. Change a row or remove one first.");
  setSizeRows(rows=>[...rows,{size:next,quantity:0}]);
 }
 function updateSize(index,field,value){setSizeRows(rows=>rows.map((row,i)=>i===index?{...row,[field]:field==="quantity"?value:value}:row));}
 function changeCategory(value){
  setCategory(value);
  const preset=presetSizeRows(value);
  setSizeRows(rows=>{
   if(!rows.length)return preset;
   const old=new Map(rows.map(row=>[row.size.toLowerCase(),Number(row.quantity)||0]));
   return preset.map(row=>({...row,quantity:old.get(row.size.toLowerCase())??0}));
  });
 }
 React.useEffect(()=>{let active=true;const files=[photo,...gallery].filter(Boolean);setPreviews([]);if(!files.length){setPreviewState("idle");return;}setPreviewState("loading");(async()=>{const result=[];for(const f of files){if(!active)return;result.push(await app.send("image-preview",{photo:await fileData(f),fit}));}if(active){setPreviews(result);setPreviewState("ready");}})().catch(e=>{if(active){setPreviewState("error");app.notify(e.message||"Image preview failed");}});return()=>{active=false}},[photo,gallery,fit]);
 return <form className="listing-editor" onSubmit={submit(async v=>{if(busy||previewState==="loading"||previewState==="error")return;if(!p.id&&!photo)return app.notify("Select a main product image");setBusy(true);try{const result=await act("product",{...v,id:p.id,category,stock:sizeRows.length?totalStock:v.stock,...((Array.isArray(p.sizes)&&p.sizes.length>0)||sizeRows.length?{sizes:sizeRows.map(row=>({size:row.size,quantity:Number(row.quantity)||0}))}:{}),photo:photo?await fileData(photo):"",gallery:await Promise.all(gallery.map(fileData)),fit,clearGallery,existingGallery:gallery.length?undefined:clearGallery?[]:existingGallery},"Product saved");if(result)onDone()}catch{app.notify("Unable to read image")}finally{setBusy(false)}})}>
  <article className="editor-fields">
   <h3>Product information</h3>
   {app.role==="admin"&&!p.id&&<label>Seller<select name="seller" required><option value="">Select approved seller</option>{app.people.filter(a=>a.kind==="seller"&&a.status==="Approved").map(a=><option key={a.id} value={a.id}>{a.brand||a.name}</option>)}</select></label>}
   <Field name="title" label="Product name" defaultValue={p.title} maxLength={160}/>
   <label>Category<select name="category" value={category} onChange={e=>changeCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
   <div className="field-pair"><Field name="price" label="Selling price (₹)" type="number" min={1} defaultValue={p.price}/>{sizeRows.length?<label className="total-stock-field">Total stock<input type="number" value={totalStock} readOnly/><small>Calculated from all size quantities</small></label>:<Field name="stock" label="Stock quantity" type="number" min={0} defaultValue={p.stock??0}/>}</div>
   {sizeRows.length>0&&<input type="hidden" name="stock" value={totalStock}/>}
   <Field name="originalPrice" label="Original price (optional)" type="number" min={1} required={false} defaultValue={p.originalPrice||""}/>
   <Field name="description" label="Product description" area maxLength={1200} defaultValue={p.description}/>
   <section className="size-inventory-card">
    <header><div><h3>Size-wise inventory</h3><p>Set the quantity available for each size. Stock totals update automatically.</p></div><button type="button" className="outline add-size-button" onClick={addSize}>＋ Add Size</button></header>
    {sizeRows.length? <>
     <div className="size-inventory-table-wrap"><table className="size-inventory-table"><thead><tr><th>Size</th><th>Available Quantity</th><th>Action</th></tr></thead><tbody>{sizeRows.map((row,index)=><tr key={index}><td><select aria-label={`Size ${index+1}`} value={row.size} onChange={e=>updateSize(index,"size",e.target.value)}>{[...new Set([...sizeOptions,row.size])].filter(size=>size===row.size||!sizeRows.some((other,j)=>j!==index&&other.size.toLowerCase()===size.toLowerCase())).map(size=><option key={size} value={size}>{size}</option>)}</select></td><td><input aria-label={`Quantity for ${row.size}`} type="number" min="0" max="1000000" value={row.quantity} onChange={e=>updateSize(index,"quantity",e.target.value)}/></td><td><button type="button" className="remove-size-button" onClick={()=>setSizeRows(rows=>rows.filter((_,i)=>i!==index))}>Remove</button></td></tr>)}</tbody></table></div>
     <div className="size-total-row"><span>Total Stock</span><strong>{totalStock.toLocaleString("en-IN")}</strong></div>
    </>:<div className="size-inventory-empty"><b>No sizes added</b><span>Add sizes for footwear, clothing, or Free Size products. Leave this empty for products that do not need a size selector.</span></div>}
   </section>
   <h3>Specifications & variants</h3>
   <Field name="variantGroup" label="Legacy variant family code (optional)" required={false} maxLength={80} defaultValue={p.variantGroup||""}/>
   <div className="field-pair"><Field name="colourLabel" label="Colour (optional)" required={false} maxLength={40} defaultValue={p.colourLabel||""}/><label>Legacy SKU size<input name="sizeLabel" defaultValue={p.sizeLabel||""} readOnly={!p.sizeLabel}/><small>Kept for older separate-size listings.</small></label></div>
   <Field name="sizeGuide" label="Size guide" area required={false} maxLength={1200} defaultValue={p.sizeGuide||""}/>
   <Field name="specifications" label="Specifications / materials / care" area required={false} maxLength={2000} defaultValue={p.specifications||""}/>
   <small>Footwear uses numeric sizes. Clothing uses XS–XXXL. Free Size can be added as a single stock row. Products without size rows will not show a size selector.</small>
  </article>
  <article className="editor-media"><h3>Product images</h3><p>JPG, PNG or WebP · Maximum 5 MB per image. Automatically compressed and fitted to 1200 × 1200.</p><label>Image fit<select value={fit} onChange={e=>setFit(e.target.value)}><option value="fill">Stretch to fill</option><option value="cover">Crop to square</option><option value="contain">Fit without cropping</option></select></label><label className="upload-zone" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files,true)}}><Package/><b>Choose or drop main photo</b><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>choose(e.target.files,true)}/></label><div className="image-previews">{!photo&&p.image&&<img src={api+p.image} alt="Current main photo"/>}{previews.map((item,i)=><figure key={i}><img src={item.image} alt="Processed product photo"/><figcaption>1200 × 1200 · {Math.ceil(item.bytes/1024)} KB</figcaption></figure>)}{!clearGallery&&!gallery.length&&existingGallery.map((im,i)=><figure key={im}><img src={api+im} alt="Current gallery photo"/><figcaption><button type="button" disabled={i===0} onClick={()=>setExistingGallery(rows=>{const next=[...rows];[next[i-1],next[i]]=[next[i],next[i-1]];return next})}>↑</button><button type="button" disabled={i===existingGallery.length-1} onClick={()=>setExistingGallery(rows=>{const next=[...rows];[next[i],next[i+1]]=[next[i+1],next[i]];return next})}>↓</button><button type="button" onClick={()=>setExistingGallery(rows=>rows.filter((_,j)=>j!==i))}>Remove</button></figcaption></figure>)}</div>{photo&&<button type="button" onClick={()=>setPhoto(null)}>Remove selected main photo</button>}<label>Additional gallery photos (up to 3)<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>choose(e.target.files)}/></label>{gallery.length>0&&<button type="button" onClick={()=>setGallery([])}>Remove selected gallery images</button>}{!!p.gallery?.length&&<label><input type="checkbox" checked={clearGallery} onChange={e=>setClearGallery(e.target.checked)}/> Remove existing gallery on save</label>}<small>Preview uses the same server processing as the final upload. New gallery files replace the previous gallery. Stretch mode may distort proportions. New and edited products require approval.</small>{previewState==="loading"&&<p role="status" className="preview-status">Optimising preview…</p>}{previewState==="error"&&<p role="alert">Preview failed. Remove or select the image again.</p>}</article>
  <div className="editor-actions"><button className="outline" type="button" onClick={onDone}>Cancel</button><button className="primary" disabled={busy||previewState==="loading"||previewState==="error"}>{busy?"Optimising and saving…":app.role==="admin"?"Save changes":"Submit for approval"}</button></div>
 </form>
}
export default function Dashboard({ app }) {
  const { role, user, orders, list, people, modal, open, act } = app,
    admin = role === "admin";
  const [page, setPage] = useState(()=>readPanelRoute().page),
    [q, search] = useState(""),
    [status, filter] = useState(()=>readPanelRoute().status);
  const storefrontDraft=React.useRef(null);
  const [target,setTarget]=useState(null);
  const notices=app.notifications||[];const pendingSellers=people.filter(p=>p.kind==="seller"&&p.status==="Pending").sort((a,b)=>b.id-a.id);
  const [collapsed,setCollapsed]=useState(true);
  const [ta,setTa]=useState(tamil);
  const [monthly,setMonthly]=useState(false);
  const [welcome,setWelcome]=useState(()=>!admin&&!user.email.endsWith("@thulir.test")&&!localStorage.getItem("seller-welcome-"+user.id));
  const [pageLimit,setPageLimit]=useState(20);
  const [dark,setDark]=useState(()=>localStorage.getItem("thulir-panel-theme")==="dark");
  React.useEffect(()=>{document.documentElement.dataset.theme=dark?"dark":"light";localStorage.setItem("thulir-panel-theme",dark?"dark":"light")},[dark]);
  React.useEffect(()=>setPageLimit(20),[page,q,status]);
  React.useEffect(()=>{if(collapsed)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";const esc=e=>{if(e.key==="Escape")setCollapsed(true)};window.addEventListener("keydown",esc);return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",esc)}},[collapsed]);
  function applyRoute(next, s = "") {
    setCollapsed(true);
    setTarget(null);
    open(null);
    search("");
    filter(s);
    setPage(next);
    requestAnimationFrame(()=>{window.scrollTo(0,0);document.querySelector(".panel main")?.scrollTo(0,0)});
  }
  function go(next,s=""){
    const hash=panelHash(next,s);
    if(location.hash!==hash) history.pushState(null,"",hash);
    applyRoute(next,s);
  }
  React.useEffect(()=>{
    const initial=readPanelRoute();
    if(location.hash!==panelHash(initial.page,initial.status))history.replaceState(null,"",panelHash(initial.page,initial.status));
    const sync=()=>{const next=readPanelRoute();applyRoute(next.page,next.status)};
    window.addEventListener("popstate",sync);
    window.addEventListener("hashchange",sync);
    return()=>{window.removeEventListener("popstate",sync);window.removeEventListener("hashchange",sync)};
  },[]);
  const tabs = [
    ["Overview", LayoutDashboard],
    ["Products", Package],
    ["Orders", Receipt],
    ["Notifications", Bell],
    ...(admin
      ? [
          ["Sellers", Store],
          ["Subscriptions", CreditCard],
          ["Payments", Wallet],
          ["Customers", Users],
          ["Categories", Layers],
          ["Storefront", Store],
          ["Newsletter", Mail],
          ["Coupons", Receipt],
        ]
      : []),
    ["Analytics", ChartColumn],
    ["Reviews", Star],
    ["Support", MessageCircle],
    ["Settings", Settings],
  ];
  const nav = (
    <>
      <Logo />
      <small>{admin ? "Marketplace admin" : user.brand}</small>
      {tabs.map(([label, I]) => (
        <button
          key={label}
          className={page === label ? "active" : ""}
          onClick={() => go(label)}
        >
          <I />
          <span>{t(label)}</span>
        </button>
      ))}
      <button onClick={app.logout}>
        <LogOut />
        <span>Sign out</span>
      </button>
    </>
  );
  const valid = orders.filter(
    (o) => !["Returned", "Cancelled"].includes(o.status),
  );
  const sales = (rows) => rows.reduce((n, o) => n + o.price * o.qty - (o.discount||0), 0);
  const commission=valid.reduce((n,o)=>n+(o.commission||0),0);
  const pending = list.filter((p) => p.status === "Pending"),
    queue = admin
      ? pending
      : list
          .filter((p) => p.status === "Live")
          .sort((a, b) => a.stock - b.stock);
  const days = monthly ? Array.from({length:6},(_,i)=>{const date=new Date();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-(5-i));return {label:date.toLocaleDateString("en",{month:"short",timeZone:"UTC"}),value:sales(valid.filter(o=>o.created.slice(0,7)===date.toISOString().slice(0,7)))}}) : Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() - (6 - i) * 86400000);
    return {
      label: date.toLocaleDateString("en", {
        weekday: "short",
        timeZone: "UTC",
      }),
      value: sales(
        valid.filter(
          (o) => o.created.slice(0, 10) === date.toISOString().slice(0, 10),
        ),
      ),
    };
  });
  const stats = [
    ["Order value", money(sales(valid)), "Analytics"],
    ["Orders", orders.length, "Orders"],
    [
      "Live products",
      list.filter((p) => p.status === "Live" && p.sellerStatus === "Approved")
        .length,
      "Products",
      "Live",
    ],
    ["Awaiting review", pending.length, "Products", "Pending"],
    [admin?"Commission estimate":"Commission estimate",money(commission),"Analytics"],
    ...(!admin?[["Net order value (estimate)",money(sales(valid)-commission),"Analytics"]]:[]),
    ["Pending orders", orders.filter(o=>["Placed","Packed","Shipped"].includes(o.status)).length,"Orders"],
    ["Delivered orders",orders.filter(o=>o.status==="Delivered").length,"Orders","Delivered"],
    ["Low stock (≤5)",list.filter(p=>p.stock<=5&&p.status==="Live").length,"Products","Live"],
    ["Return requests",orders.filter(o=>o.status==="Return requested").length,"Orders","Return requested"],
    ...(admin?[["Customers",people.filter(p=>p.kind==="buyer").length,"Customers"],["Sellers",people.filter(p=>p.kind==="seller").length,"Sellers"],["Pending sellers",people.filter(p=>p.kind==="seller"&&p.status==="Pending").length,"Sellers","Pending"],["Newsletter subscribers",app.subscribers?.length||0,"Newsletter"]]:[["Available stock",list.reduce((n,p)=>n+p.stock,0),"Products"],["Delivered order value",money(sales(orders.filter(o=>o.status==="Delivered"))),"Analytics"]]),
  ];
  const matches = (p) =>
    (!target || p.id===target) && (!status || status === p.status) &&
    [
      p.title,
      p.email,
      p.name,
      p.brand,
      p.city,
      p.category,
      p.id,
      p.status,
      p.body,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
  const overview = ["Overview", "Analytics"].includes(page);
  function actions(p, url, opts) {
    return opts
      .filter((s) => s !== p.status)
      .map((s) => (
        <button
          className="outline"
          key={s}
          title={url==="account"&&s==="Approved"&&p.subscriptionRequired&&(!p.subscription||Date.parse(p.subscription.expires)<=Date.now())?"Active verified subscription payment required":undefined} disabled={url==="account"&&s==="Approved"&&p.subscriptionRequired&&(!p.subscription||Date.parse(p.subscription.expires)<=Date.now())}
          onClick={() => {
            if (["Archived","Suspended","Rejected"].includes(s) && !confirm("Confirm "+s.toLowerCase()+"?")) return;
            act(url, { id: p.id, status: s }, "Status updated");
          }}
        >
          {
            {
              Live: "Approve",
              Approved: "Approve",
              Suspended: "Suspend",
              Rejected: "Reject",
              Archived: "Archive",
            }[s]
          }
        </button>
      ));
  }
  function products(rows, short = false) {
    return (
      <>
        {rows.length === 0 && <p>No products here.</p>}
        {rows.map((p) => (
          <div className="line" key={p.id}>
            <img src={api + p.image} />
            <button className="grow" onClick={() => open({ ...p, view: true })}>
              <div>
                <b>{p.title}</b>
                <small>
                  {admin ? p.brand + " · " : ""}
                  {p.stock} left
                </small>
              </div>
            </button>
            {!short && (
              <>
                <b>{money(p.price)}</b>
                <span className="badge">{p.status}</span>
              </>
            )}
            {admin ? (
              <>{actions(p, "publish", short ? ["Live"] : ["Live", "Rejected", "Archived"])}{!short&&<button className="outline" onClick={()=>{open(p);window.scrollTo(0,0)}}>Edit</button>}</>
            ) : (
              <>
                <button className="outline" onClick={() => {open(p);window.scrollTo(0,0)}}>
                  Edit
                </button>
                {!short && actions(p, "publish", ["Archived"])}
              </>
            )}
          </div>
        ))}
      </>
    );
  }
  const peak=Math.max(1,...days.map(d=>d.value));const points=days.map((d,i)=>[40+i*500/Math.max(1,days.length-1),145-110*d.value/peak]);const line=points.map(([x,y],i)=>`${i?"L":"M"}${x} ${y}`).join(" ");const area=line+` L540 145 L40 145 Z`;
  const chart=(<article className="sales-visual"><div className="between"><h3>{t("Order value")}</h3><button className="outline" onClick={()=>setMonthly(!monthly)}>{monthly?"Last 6 months":"Last 7 days"} · UTC</button></div><small>Includes unpaid COD; excludes cancelled and returned orders.</small><svg className="sales-svg" viewBox="0 0 570 180" preserveAspectRatio="none" role="img" aria-label="Order value chart"><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c85d91" stopOpacity=".35"/><stop offset="100%" stopColor="#c85d91" stopOpacity=".02"/></linearGradient></defs>{[35,72,108,145].map(y=><line key={y} x1="40" y1={y} x2="540" y2={y} stroke="currentColor" opacity=".15"/>)}<path d={area} fill="url(#salesFill)"/><motion.path d={line} fill="none" stroke="#ba497e" strokeWidth="3" strokeLinecap="round" initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:.8}}/>{points.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="4" fill="#ba497e"><title>{days[i].label}: {money(days[i].value)}</title></circle><text x={x} y="166" fontSize="11" textAnchor="middle" fill="currentColor">{days[i].label}</text></g>)}</svg><div className="chart-values">{days.map(d=><span key={d.label}>{d.label} <b>{money(d.value)}</b></span>)}</div></article>);
  const rank = list
    .map((p) => ({
      ...p,
      value: sales(valid.filter((o) => o.product === p.id)),
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            "Order,Date,Product,Qty,Total INR,Status",
            ...orders.map((o) =>
              [
                o.id,
                o.created,
                o.product,
                o.qty,
                o.qty * o.price - (o.discount||0),
                o.status,
              ].join(","),
            ),
          ].join("\n"),
        ],
        { type: "text/csv" },
      ),
    );
    a.download = "order-report.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <div className={"panel " + role + (collapsed?" collapsed":"")}>
      {!collapsed&&<><button className="nav-scrim" aria-label="Close navigation" onClick={()=>setCollapsed(true)}/><aside className="nav-drawer"><button className="nav-close" onClick={()=>setCollapsed(true)}>Close menu ×</button>{nav}</aside></>}
      <main>
        <div className="between top">
          <div className="flex panel-brand"><button className="collapse-toggle" aria-label="Open navigation" aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><Menu/></button><Logo/><small>{role.toUpperCase()}</small></div>
          <div className="flex">
            {admin&&<button className="notification-toggle" aria-label="Open notifications" title="Notifications" onClick={()=>go("Notifications")}><Bell/>{notices.some(x=>!x.read)&&<span>{notices.filter(x=>!x.read).length}</span>}</button>}
            <button aria-label="Switch language" onClick={()=>{language(!ta);setTa(!ta)}}>{ta?"EN":"தமிழ்"}</button><button aria-label={dark?"Light theme":"Dark theme"} onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button>
            <button aria-label="Refresh" onClick={app.load}>
              <RefreshCw />
            </button>
            <button onClick={() => go("Settings")}>
              <b className="avatar">{user.name[0]}</b>
              {user.name}
            </button>
          </div>
        </div>
        {modal&&typeof modal==="object"&&!modal.view?<><div className="between title"><h1>{modal.id?"Edit product":"Add new product"}</h1><button className="outline" onClick={()=>open(null)}>Back to products</button></div><ProductForm key={modal.id||"new"} app={app} onDone={()=>go("Products")}/></>:<>
        <div className="between title">
          <h1>
            {page === "Overview"
              ? admin
                ? t("Marketplace overview")
                : "Welcome, " + user.name.split(" ")[0]
              : page}
          </h1>
          {(!admin&&["Overview","Products"].includes(page)||admin&&page==="Products")?<button className="primary" onClick={()=>{open({});window.scrollTo(0,0)}}><Plus/> Add product</button>:page==="Orders"||page==="Analytics"?<button className="outline" onClick={download}><Download/> Export orders</button>:null}
        </div>
        {target&&<button className="outline" onClick={()=>{setTarget(null);search("");filter("")}}>Clear selected request ×</button>}
        {!admin&&<div className="between approved-banner"><span>Seller account · Approved</span>{app.subscription&&<span className="subscription-summary">{app.subscription.plan} · {app.subscription.paymentMode==="demo"?"Demo subscription":app.subscription.paymentMode==="test"?"Test subscription":"Paid subscription"} · Valid until {new Date(app.subscription.expires).toLocaleDateString("en-IN")} · {app.subscription.productLimit||"Unlimited"} products</span>}{welcome&&<motion.div initial={{opacity:0,scale:.9}} animate={{opacity:1,scale:1}}><b>Congratulations! Your store is approved.</b> <button className="outline" onClick={()=>{localStorage.setItem("seller-welcome-"+user.id,"1");setWelcome(false)}}>Dismiss</button></motion.div>}</div>}
        <motion.div
          key={page}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {overview ? (
            <>

              <section className="stats">
                {(page==="Overview"?(admin?[stats[0],stats[1],stats.find(x=>x[0]==="Customers"),stats.find(x=>x[0]==="Pending sellers")].filter(Boolean):stats.slice(0,4)):stats).map(([label, v, next, s]) => (
                  <button key={label} onClick={() => go(next, s)}>
                    <div>
                      <small>{t(label)}</small>
                      <StatValue value={v}/>
                    </div>
                    <ArrowUpRight />
                  </button>
                ))}
              </section>
              <article className="dashboard-actions"><h3>{t("Quick actions")}</h3><div>{(admin?[["Add product","Products"],["Approve sellers","Sellers","Pending"],["Approve products","Products","Pending"],["Create offer","Coupons"],["Send newsletter","Newsletter"],["Manage banners","Storefront"]]:[["Add product","Products"],["Manage orders","Orders"],["Manage inventory","Products","Live"],["View analytics","Analytics"]]).map(([label,next,status])=><button className="outline" key={label} onClick={()=>{go(next,status);if(label==="Add product")open({})}}>{t(label)} <ArrowUpRight/></button>)}</div></article>
              <div className="duo">
                {chart}
                <article><div className="between"><h3>Product performance</h3><button onClick={()=>go("Analytics")}>View all ↗</button></div>{rank.filter(p=>p.value>0).length?rank.filter(p=>p.value>0).slice(0,4).map(p=><div key={p.id} className="line"><img src={api+p.image} alt=""/><b className="grow">{p.title}</b><b>{money(p.value)}</b></div>):<p>No completed sales data yet.</p>}</article>
              </div><div className="dashboard-extra"><article>
                  <div className="between">
                    <h3>{admin ? "Review queue" : "Lowest stock"}</h3>
                    <button
                      onClick={() => go("Products", admin ? "Pending" : "Live")}
                    >
                      View all ↗
                    </button>
                  </div>
                  {products(queue.slice(0, 3), true)}
                </article>
              </div>
              {admin&&page==="Overview"&&<article className="seller-requests"><div className="between"><div><h3>Pending seller requests</h3><small>{pendingSellers.length} applications awaiting review</small></div><button className="outline" onClick={()=>go("Sellers","Pending")}>View all ↗</button></div>{pendingSellers.length?pendingSellers.slice(0,5).map(a=><div className="request-row" key={a.id}><div><b>{a.brand||a.name}</b><small>{a.name} · {a.city} · {a.created?new Date(a.created).toLocaleString():"Existing application"}</small><small>{a.emailVerified||a.phoneVerified?"Contact verified":"Verification not recorded"} · {a.subscription?`${a.subscription.plan} · ${a.subscription.paymentMode==="demo"?"Demo payment successful":a.subscription.paymentMode==="test"?"Razorpay test payment successful":"Payment Successful"}`:a.subscriptionRequired?(a.pendingPayment?.status==="Failed"?"Payment Failed":a.pendingPayment?.status==="Cancelled"?"Payment Cancelled":"Payment Pending"):"Legacy account"}</small></div><button className="outline" onClick={()=>{go("Sellers","Pending");setTarget(a.id)}}>View details</button><button className="primary" disabled={a.subscriptionRequired&&(!a.subscription||Date.parse(a.subscription.expires)<=Date.now())} onClick={()=>{if(confirm("Approve seller?"))act("account",{id:a.id,status:"Approved"},"Seller approved")}}>Approve</button><button className="outline" onClick={()=>{if(confirm("Reject this application?"))act("account",{id:a.id,status:"Rejected"},"Seller rejected")}}>Reject</button></div>):<p>No pending seller applications.</p>}</article>}
              {page==="Overview"&&<details className="more-metrics"><summary>More marketplace metrics</summary><section className="stats">{stats.map(([label,v,next,status])=><button key={label} onClick={()=>go(next,status)}><div><small>{t(label)}</small><StatValue value={v}/></div><ArrowUpRight/></button>)}</section></details>}
              {page === "Analytics" ? (
                <article>
                  <h3>Top products by order value</h3>
                  {rank.map((p) => (
                    <div className="line" key={p.id}>
                      <img src={api + p.image} />
                      <b className="grow">{p.title}</b>
                      {money(p.value)}
                    </div>
                  ))}
                  <small>
                    Excludes cancelled and returned orders. Order value includes
                    unpaid cash-on-delivery orders.
                  </small>
                </article>
              ) : (
                <article>
                  <div className="between">
                    <h3>{t("Recent orders")}</h3>
                    <button onClick={() => go("Orders")}>View all ↗</button>
                  </div>
                  <Orders app={app} items={orders.slice(0, 5)} />
                </article>
              )}
            </>
          ) : page === "Notifications" ? (
            <article className="stack notifications-page">
              <div className="between"><div><h3>Notifications</h3><small>{notices.filter(x=>!x.read).length} unread · {notices.length} total</small></div>{notices.some(x=>!x.read)&&<button className="outline" onClick={async()=>{for(const n of notices.filter(x=>!x.read))await act("notice-read",{key:n.key});}}>Mark all as read</button>}</div>
              {!notices.length?<div className="notification-empty"><Bell/><b>No notifications yet</b><p>Seller applications, product reviews and marketplace updates will appear here.</p></div>:notices.map(n=><div className={"notification-page-row "+(n.read?"read":"unread")} key={n.key}><span className="notification-status-dot"/><div className="notification-page-copy"><b>{n.title}</b><small>{n.read?"Read":"New"} · {n.target?`#${n.target}`:"Marketplace update"}</small></div><button className="outline" onClick={async()=>{if(!n.read)await act("notice-read",{key:n.key});if(n.page){go(n.page,n.status||"");setTarget(n.target||null);}}}>{n.page?"View details":"Open"}</button></div>)}
            </article>
          ) : page === "Subscriptions" && admin ? (
            <article className="stack"><h3>Subscription management</h3><p>Verified subscription payments: {money((app.subscriptions||[]).filter(s=>s.status==="Paid"&&s.paymentMode==="live").reduce((n,s)=>n+s.amount/100,0))}</p><small>Live captured payments only; demo and test payments are excluded. Refund and settlement reconciliation is not included.</small><form className="plan-admin-form" onSubmit={submit(v=>act("subscription-plan",{...v,amount:Math.round(Number(v.rupees)*100)},"Plan saved"))}><Field name="code" label="Plan code (existing code updates plan)"/><Field name="name" label="Plan name"/><Field name="rupees" label="Price (₹)" type="number" min="1" step="0.01"/><Field name="days" label="Validity in days" type="number" min="1"/><Field name="productLimit" label="Product limit (0 = unlimited)" type="number" min="0"/><label>Status<select name="active"><option value="1">Active</option><option value="0">Disabled</option></select></label><button className="primary">Save plan</button></form>{(app.subscriptionPlans||[]).map(p=><div key={p.code} className="line"><b className="grow">{p.name} ({p.code})</b><span>{money(p.amount/100)} · {p.days} days · {p.productLimit||"Unlimited"} listings</span><button className="outline" onClick={()=>act("subscription-plan",{...p,active:p.active?0:1},"Plan updated")}>{p.active?"Disable":"Enable"}</button></div>)}<h3>Payment history</h3>{(app.subscriptions||[]).map(s=><div className="line" key={s.id}><div className="grow"><b>{s.brand||s.email}</b><small>{s.planName} · {s.paymentMode} · {s.providerOrder} · {s.providerPayment||"Not paid"}</small><small>{s.expires?`Expires ${s.expires.slice(0,10)}`:s.status==="Failed"?"Payment Failed":s.status==="Cancelled"?"Payment Cancelled":"Payment Pending"}</small></div><b>{money(s.amount/100)}</b><span className="badge">{s.status}</span></div>)}</article>
          ) : page === "Coupons" && admin ? (
            <article className="stack"><h3>Coupon management</h3><form onSubmit={submit(v=>act("coupon",v,"Coupon saved"))}><Field name="code" label="Coupon code" minLength={3} maxLength={32}/><Field name="percent" label="Discount (%) — use 0 for fixed" type="number" min={0} max={90} defaultValue={0}/><Field name="fixed" label="Fixed discount (₹), 0 for percentage" type="number" min={0} defaultValue={0}/><Field name="expires" label="Expiry (optional)" type="datetime-local" required={false}/><Field name="usageLimit" label="Maximum uses (0 = unlimited)" type="number" min={0} defaultValue={0}/><Field name="minimum" label="Minimum order (₹)" type="number" min={0} defaultValue={0}/><label>Status<select name="active"><option value="1">Active</option><option value="0">Inactive</option></select></label><button className="primary">Save coupon</button></form>{(app.coupons||[]).map(x=><div className="line" key={x.id}><b className="grow">{x.code}</b><small>{x.fixed?money(x.fixed):x.percent+"%"} · Min {money(x.minimum)}</small><button className="outline" onClick={()=>act("coupon",{...x,active:x.active?0:1},"Coupon updated")}>{x.active?"Deactivate":"Activate"}</button></div>)}</article>
          ) : page === "Categories" && admin ? (
            <CategoryManager app={app}/>
          ) : page === "Payments" && admin ? (
            <PaymentsManager app={app}/>
          ) : page === "Newsletter" && admin ? (
            <NewsletterManager app={app}/>
          ) : page === "Support" ? (
            <article className="stack"><h3>{admin?"Customer & seller enquiries":"Contact marketplace support"}</h3>{!admin&&<form onSubmit={submit(v=>act("contact",{...v,email:user.email},"Message received"))}><Field name="body" label="Message" area maxLength={1200}/><button className="primary">Send message</button></form>}<input placeholder="Search messages" value={q} onChange={e=>{setTarget(null);search(e.target.value)}}/>{!(app.enquiries||[]).length&&<p>No enquiries yet.</p>}{(app.enquiries||[]).filter(x=>(!target||x.id===target)&&(x.email+" "+x.body).toLowerCase().includes(q.toLowerCase())).slice(0,pageLimit).map(x=><div className="line" key={x.id}><div className="grow"><b>{x.email}</b><p>{x.body}</p><small>{x.created.slice(0,10)}</small></div><span className="badge">{x.status}</span>{admin&&<button className="outline" onClick={()=>act("enquiry",{id:x.id,status:x.status==="Open"?"Resolved":"Open"},"Enquiry updated")}>{x.status==="Open"?"Resolve":"Reopen"}</button>}</div>)}{(app.enquiries||[]).length>pageLimit&&<button className="outline" onClick={()=>setPageLimit(n=>n+20)}>Show more</button>}</article>
          ) : page === "Storefront" && admin ? (<StorefrontEditor app={app} draftRef={storefrontDraft} onAddProduct={()=>{go("Products");open({})}} onAddCategory={()=>go("Categories")}/>) : page === "Settings" && admin ? (
            <SettingsManager app={app} dark={dark} setDark={setDark}/>
          ) : page === "Settings" ? (<article className="stack"><Profile app={app}/><PasswordForm app={app}/><button className="outline" onClick={()=>setDark(!dark)}>Switch theme</button></article>) : (
            <article>
              {["Sellers","Customers"].includes(page)&&<div className="status-summary">{["All","Approved","Pending","Rejected","Suspended"].map(v=><button key={v} className={status===(v==="All"?"":v)?"primary":"outline"} onClick={()=>filter(v==="All"?"":v)}>{v} · {people.filter(a=>a.kind===(page==="Sellers"?"seller":"buyer")&&(v==="All"||a.status===v)).length}</button>)}</div>}<div className="flex tools">
                <Search />
                <input
                  placeholder="Search"
                  value={q}
                  onChange={(e) => {setTarget(null);search(e.target.value)}}
                />
                {page !== "Reviews" && (
                  <select
                    aria-label="Status"
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {(page === "Products"
                      ? ["Pending", "Live", "Rejected", "Archived"]
                      : page === "Orders"
                        ? [
                            "Placed",
                            "Packed",
                            "Shipped",
                            "Delivered",
                            "Cancelled",
                            "Return requested",
                            "Returned",
                            "Return declined",
                          ]
                        : ["Approved", "Pending", "Suspended", "Rejected"]
                    ).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                )}
              </div>
              {page === "Products" ? (
                products(list.filter(matches).slice(0,pageLimit))
              ) : page === "Orders" ? (
                <Orders app={app} items={orders.filter(matches).slice(0,pageLimit)} />
              ) : page === "Sellers" && admin ? (<SellerManager app={app} rows={people.filter(a=>a.kind==="seller"&&matches(a))} actions={actions}/>) : page === "Reviews" ? (
                <>
                  <small>Verified customer reviews</small>
                  {app.reviews
                    .filter(
                      (r) => matches(r) && list.some((p) => p.id === r.product),
                    )
                    .map((r, i) => (
                      <div key={i} className="line">
                        <b>{list.find((p) => p.id === r.product).title}</b>
                        {"★".repeat(r.stars)} {r.name} · {r.body}
                        {r.image&&<a href={api+r.image} target="_blank" rel="noreferrer">View photo</a>}
                        <button className="outline" onClick={()=>{if(confirm("Remove this review?"))app.act("delete-review",{id:r.id},"Review removed")}}>Remove review</button>
                      </div>
                    ))}
                </>
              ) : (
                people
                  .filter(
                    (a) =>
                      a.kind === (page === "Sellers" ? "seller" : "buyer") &&
                      matches(a),
                  ).sort((a,b)=>(a.status==="Pending"?0:1)-(b.status==="Pending"?0:1)||b.id-a.id).slice(0,pageLimit)
                  .map((a) => (
                    <div className="line account-record" key={a.id}>
                      <div className="grow">
                        <b>{a.brand || a.name}</b>
                        <small>
                          {a.email} · {a.city}
                        </small>
                        {a.kind==="seller"&&<><small>#{a.id} · {a.created?new Date(a.created).toLocaleString():"Existing record"}</small><small>{a.phone||"No phone recorded"} · {a.category||"No category"} · {a.locality||""}</small><small>{a.emailVerified||a.phoneVerified?"Contact verified":"Verification not recorded"} · {a.subscription?`${a.subscription.plan} / ${a.subscription.status} / expires ${a.subscription.expires.slice(0,10)}`:a.subscriptionRequired?"Payment Pending":"Legacy seller"}</small></>}
                        {a.kind==="seller"&&a.pendingPayment&&<small>{a.pendingPayment.planName} · {money(a.pendingPayment.amount/100)} · {a.pendingPayment.status==="Paid"?(a.pendingPayment.paymentMode==="demo"?"Demo payment successful":"Payment Successful"):a.pendingPayment.status==="Failed"?"Payment Failed":a.pendingPayment.status==="Cancelled"?"Payment Cancelled":"Payment Pending"} · {a.pendingPayment.providerOrder}</small>}
                        {a.story && (
                          <details>
                            <summary>{a.name}</summary>
                            {a.story}
                          </details>
                        )}
                      </div>
                      <span className="r3-status" data-status={a.status}>{a.status}</span><details className="account-edit"><summary>Edit details</summary><form onSubmit={submit(v=>act("admin-account-edit",{...v,id:a.id},"Account updated"))}><Field name="name" label="Owner name" defaultValue={a.name}/><Field name="city" label="City" defaultValue={a.city}/><Field name="story" label="Business story" area required={false} defaultValue={a.story}/><button className="primary">Save</button></form></details>{a.status==="Pending"&&a.subscriptionRequired&&!a.subscription&&<small>Approval requires verified payment.</small>}
                      {actions(
                        a,
                        "account",
                        a.status === "Pending"
                          ? ["Approved", "Rejected"]
                          : ["Approved", "Suspended"],
                      )}
                    </div>
                  ))
              )}
              {(["Products","Orders","Customers"].includes(page)) && (page==="Products"?list.filter(matches).length:page==="Orders"?orders.filter(matches).length:people.filter(a=>a.kind===(page==="Sellers"?"seller":"buyer")&&matches(a)).length)>pageLimit&&<button className="outline" onClick={()=>setPageLimit(n=>n+20)}>Show more</button>}
            </article>
          )}
        </motion.div>
        </>}
      </main>
      {modal?.view && (
        <Sheet
          title={
            modal === "Navigation"
              ? "Menu"
              : modal.view
                ? "Listing"
                : modal.id
                  ? "Edit product"
                  : "Add product"
          }
          close={() => open(null)}
        >
          {modal === "Navigation" ? (
            nav
          ) : modal.view ? (
            <>
              <img
                style={{ height: 220, objectFit: "contain" }}
                src={api + modal.image}
              />
              <h3>{modal.title}</h3>
              <b>
                {money(modal.price)} · {modal.brand}
              </b>
              <p>{modal.description}</p>
              <small>
                {modal.status} · Seller {modal.sellerStatus}
              </small>
            </>
          ) : (
            <ProductForm app={app} onDone={()=>go("Products")}/>
          )}
        </Sheet>
      )}
    </div>
  );
}
