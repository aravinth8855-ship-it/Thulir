import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const main = fs.readFileSync(path.join(root, "user-website/src/main.jsx"), "utf8");
const css = fs.readFileSync(path.join(root, "user-website/src/product-page-responsive.css"), "utf8");
const language = fs.readFileSync(path.join(root, "user-website/src/language.js"), "utf8");
const tamil = JSON.parse(fs.readFileSync(path.join(root, "user-website/src/tamil-ui.json"), "utf8"));

// Product routes share one product page component/layout for every product.
assert.match(main, /page === "Product"/);
assert.match(main, /className="product-layout"/);
assert.match(main, /className="product-gallery"/);

// Approved Preview B structure and local-only English/Tamil benefit labels.
for (const key of ["Fast Delivery", "Across India", "Secure Payments", "100% Secure", "Easy Returns", "Within 7 Days"]) {
  assert.ok(main.includes(`t("${key}")`), `Missing benefit label: ${key}`);
  assert.ok(language.includes(`"${key}"`), `Missing Tamil allowlist entry: ${key}`);
  assert.ok(tamil[key], `Missing Tamil translation: ${key}`);
}
assert.match(main, /className="product-benefits"/);
assert.match(main, /<Truck aria-hidden/);
assert.match(main, /<ShieldCheck aria-hidden/);
assert.match(main, /<PackageCheck aria-hidden/);

// The main image follows its intrinsic aspect ratio; no fixed-ratio contain box creates blank side bands.
assert.match(css, /\.product-main-image\s*\{[^}]*aspect-ratio:\s*auto\s*!important/s);
assert.match(css, /\.product-main-image img\.detail\s*\{[^}]*width:\s*100%\s*!important/s);
assert.match(css, /\.product-main-image img\.detail\s*\{[^}]*height:\s*auto\s*!important/s);
assert.match(css, /\.product-main-image img\.detail\s*\{[^}]*max-height:\s*none\s*!important/s);
assert.match(css, /\.gallery-thumbs\s*\{[^}]*flex-direction:\s*column/s);
assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.gallery-thumbs\s*\{[^}]*flex-direction:\s*row/s);

console.log("PASS: shared product layout, edge-to-edge natural-ratio product images, responsive vertical/horizontal thumbnails, and bilingual delivery-benefit strip.");
