// Render actual components in memory, with isolated fixture data only.
import { buildSync } from "../admin-panel/node_modules/esbuild/lib/main.js";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
globalThis.document = { documentElement: {} };
globalThis.localStorage = { getItem() { }, setItem() { } };
function renderModule(dir, entry) {
    const root = resolve(dir);
    const code = buildSync({ stdin: { contents: 'import React from "react";import {renderToStaticMarkup} from "react-dom/server";export const render=(c,p)=>renderToStaticMarkup(React.createElement(c,p));' + entry, resolveDir: root }, write: false, bundle: true, platform: "node", format: "cjs", loader: { ".css": "empty" }, define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' } }).outputFiles[0].text;
    const mod = { exports: {} };
    new Function("module", "exports", "require", code)(mod, mod.exports, createRequire(resolve(root, "package.json")));
    return mod.exports;
}
const admin = renderModule("admin-panel", 'export {default as Editor} from "./src/StorefrontEditor";');
const seller = { kind: "seller", name: "Test owner", brand: "New brand", id: 77, status: "Approved", activeSeller: true };
const item = { seller: 77, brand: seller.brand, id: 3, title: "New item", deliveredUnits: 0, stock: 5, price: 120, status: "Live", sellerStatus: "Approved", image: "/photos/0.webp" };
const config = { bestAuto: false, bestIds: [3], sections: ["Best sellers"], slides: [], offerSettings: [{}, {}], offerProductIds: [3, 3] };
function editor(tab, auto = false) {
    const storefront = { ...config, bestAuto: auto };
    return admin.render(admin.Editor, { app: { storefront, list: [item], people: [seller], orders: [], categories: [] }, draftRef: { current: { tab } } });
}
assert.match(editor(9), /Test owner/);
assert.match(editor(9), /1\/6 products/);
assert.match(editor(9, true), /0\/6 products/);
assert.match(editor(5), /section-line/);
assert.match(editor(3), /campaign-tile offer-0/);
assert.match(editor(4), /campaign-tile offer-1/);
const buyer = renderModule("user-website", 'export {Orders} from "./src/core";');
const order = (status, reviews = []) => buyer.render(buyer.Orders, { app: { role: "buyer", reviews }, items: [{ id: 8, created: "2026-12-10", product: 3, status, title: "New item", price: 120, qty: 1 }] });
assert.equal(order("Delivered").match(/type="radio"/g).length, 5);
assert.match(order("Delivered", [{ own: 1, product: 3, stars: 4, body: "Liked it" }]), /Liked it/);
assert.doesNotMatch(order("Shipped"), /order-review/);
console.log("PASS: rendered seller picker, manual and automatic previews, homepage sections, A/B previews, review form and edit state.");
