import assert from "node:assert/strict";
import { publicEmailImage } from "../backend/services/email-assets.js";

const api = "https://api.thulir.example";
assert.equal(publicEmailImage("/photos/item.webp", api), "https://api.thulir.example/photos/item.webp");
assert.equal(publicEmailImage("photos/item.webp", api), "https://api.thulir.example/photos/item.webp");
assert.equal(publicEmailImage("https://cdn.example/item.webp", api), "https://cdn.example/item.webp");
assert.equal(publicEmailImage("https://fashioncdn.example/item.webp", api), "https://fashioncdn.example/item.webp");
for (const bad of [
  ["/photos/item.webp", "http://api.thulir.example"],
  ["/photos/item.webp", "https://localhost:4000"],
  ["/photos/item.webp", "https://127.0.0.1:4000"],
  ["/photos/item.webp", "https://192.168.1.10"],
  ["http://cdn.example/item.webp", api],
  ["data:image/png;base64,abc", api],
  ["cid:product-image", api],
  ["blob:https://shop.example/abc", api],
  ["https://localhost/item.webp", api],
]) assert.equal(publicEmailImage(...bad), "", `unsafe email image should be omitted: ${bad.join(" ")}`);
console.log("PASS: newsletter images resolve to absolute HTTPS URLs and reject local/private or non-HTTPS addresses.");
