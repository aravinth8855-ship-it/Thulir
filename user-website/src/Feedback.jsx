import React,{useState} from "react"
import {api} from "./core"
import {t} from "./language"

export function Reviews({app,product}){
 const rows=app.reviews.filter(r=>r.product===product.id)
 const mine=rows.find(r=>r.own)
 const allowed=app.user?.kind==="buyer"&&app.orders.some(o=>o.product===product.id&&o.status==="Delivered")
 const [busy,setBusy]=useState(false)
 async function save(e){
  e.preventDefault()
  if(busy)return
  const form=e.currentTarget,data=new FormData(form),file=data.get("photo")
  if(file.size>5242880)return app.notify(t("Maximum upload size is 5 MB per image"))
  setBusy(true)
  try{
   const photo=file.size?await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("Unable to read image"));reader.readAsDataURL(file)}):null
   const ok=await app.act("review",{id:product.id,stars:Number(data.get("stars")),body:data.get("body"),photo,removePhoto:data.has("remove")},t("Review saved"))
   if(ok)form.closest("details").open=false
  }catch(err){app.notify(err.message)}finally{setBusy(false)}
 }
 return <section data-reveal className="shelf feedback"><h2>{t("Customer reviews")}</h2>
 {allowed&&!mine&&<details><summary>{t("Write a review")}</summary>
 <form onSubmit={save}>
 <fieldset><legend>{t("Rating")}</legend>{[1,2,3,4,5].map(n=><label key={n}><input type="radio" name="stars" value={n} required defaultChecked={false}/>{n} ★</label>)}</fieldset>
 <textarea name="body" required maxLength={500} defaultValue="" placeholder={t("Your review")}/>
 <label>{t("Add a photo")} (5 MB)<input type="file" name="photo" accept="image/png,image/jpeg,image/webp"/></label>
 <button disabled={busy} className="primary">{t("Save review")}</button></form></details>}
 {!rows.length&&<small>{t("No reviews yet.")}</small>}
 {rows.map(r=><article key={r.id}><b>{"★".repeat(r.stars)} · {r.name}</b> <small>{t("Verified Purchase")}</small><p>{r.body}</p>
 {r.image&&<a href={api+r.image} target="_blank" rel="noreferrer"><img width="96" src={api+r.image} alt={t("Review photo")}/></a>}
</article>)}</section>
}
export function confirmOrder(total,ta){
 const dialog=document.createElement("dialog")
 dialog.className="order-question"
 dialog.setAttribute("aria-labelledby","order-title")
 dialog.innerHTML='<form method="dialog"><h2 id="order-title"></h2><p></p><strong></strong><div><button class="outline" value="cancel" autofocus></button><button class="primary" value="yes"></button></div></form>'
 const labels=ta?["ஆர்டரை உறுதிப்படுத்தவா?","ஆன்லைனில் பணம் செலுத்தவும்",total,"ரத்து செய்","உறுதிப்படுத்து"]:["Confirm your order?","Pay online with Razorpay",total,"Cancel","Confirm order"]
 dialog.querySelectorAll("h2,p,strong,button").forEach((el,i)=>el.textContent=labels[i])
 document.body.append(dialog)
 return new Promise(resolve=>{
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==="yes")}
  const close=value=>{
   if(dialog.classList.contains("leaving"))return
   dialog.classList.add("leaving")
   setTimeout(()=>dialog.close(value),matchMedia("(prefers-reduced-motion: reduce)").matches?0:150)
  }
  dialog.oncancel=e=>{e.preventDefault();close("cancel")}
  dialog.querySelector("form").onsubmit=e=>{e.preventDefault();close(e.submitter?.value||"cancel")}
  dialog.showModal()
 })
}
