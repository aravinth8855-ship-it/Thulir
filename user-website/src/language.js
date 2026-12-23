import local from "./tamil-ui.json";

export const tamil=()=>document.documentElement.lang==="ta";
export function language(ta){
  document.documentElement.lang=ta?"ta":"en";
  localStorage.setItem("language",ta?"ta":"en");
}
language(localStorage.getItem("language")==="ta");

// Interface labels use reviewed local translations. Product names and descriptions
// are deliberately preserved in their original language.
const tamilAllowed=new Set([
  "Shop by budget","Under","Shop by category","New arrivals","Trending products",
  "Best sellers","Premium picks","Daily essentials","Special offers",
  "Featured brands","Everyday Essentials","The Celebration Edit","The celebration edit",
  "Announcements","Pause marquee","Resume marquee",
  "Shopping benefits","Fast Delivery","Across India","Secure Payments","100% Secure","Easy Returns","Within 7 Days",
  "Made for women, inspired by women","Shop with purpose, live with confidence",
  "Fashion, beauty, wellness, lifestyle","Fashion, beauty, wellness & lifestyle"
]);
export function t(en){
  if(!tamil()||typeof en!=="string"||!en)return en;
  return tamilAllowed.has(en)&&Object.hasOwn(local,en)?local[en]:en;
}

// Heading lookup is local-only. Custom homepage section headings use the Tamil
// value entered and saved beside their English heading in the Admin Panel.
export function heading(en){
  if(!tamil()||typeof en!=="string"||!en)return en;
  return Object.hasOwn(local,en)?local[en]:en;
}
export const title=p=>p.title;
export const description=p=>p.description;
export const tamilLabel=t;
