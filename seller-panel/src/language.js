import local from "./tamil-ui.json";

export const tamil=()=>document.documentElement.lang==="ta";
export function language(ta){
  document.documentElement.lang=ta?"ta":"en";
  localStorage.setItem("language",ta?"ta":"en");
}
language(localStorage.getItem("language")==="ta");

// Admin and seller interface labels use the bundled dictionary only.
// Missing entries remain in English; no external translation request is made.
export function t(en){
  if(!tamil()||typeof en!=="string"||!en)return en;
  return Object.hasOwn(local,en)?local[en]:en;
}
export const title=p=>p.title;
export const description=p=>p.description;
export const tamilLabel=t;
