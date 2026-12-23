import React from "react";
import { start, api } from "./core";
import Dashboard from "./Dashboard";
// Exchange a short-lived, single-use Join Us ticket before loading the panel.
async function boot(){
 const ticket=new URLSearchParams(location.search).get("sellerTicket");
 if(ticket){
  const url=new URL(location.href);url.searchParams.delete("sellerTicket");history.replaceState(null,"",url);
  try{const r=await fetch(api+"/seller-handoff-redeem",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ticket})});
   const d=await r.json();if(!r.ok||!d.token)throw Error(d.error||"Sign in again");
   localStorage.removeItem("thulir-seller");sessionStorage.setItem("thulir-seller",d.token);
  }catch(e){alert(e.message);}
 }
 start("seller",Dashboard);
}
boot();
