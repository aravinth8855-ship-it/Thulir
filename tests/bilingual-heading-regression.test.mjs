import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const expectedHeadings = [
  'New arrivals', 'Trending products', 'Best sellers', 'Premium picks',
  'Daily essentials', 'Special offers', 'Sweets, snacks & bakery',
  'Under ₹1,500', 'Recommended for you'
];

for (const file of [
  'user-website/src/tamil-ui.json',
  'admin-panel/src/tamil-ui.json',
  'seller-panel/src/tamil-ui.json',
  'backend/services/tamil-ui.json'
]) {
  const labels = JSON.parse(read(file));
  for (const heading of expectedHeadings) assert.ok(labels[heading], `${file} missing Tamil label: ${heading}`);
}

const sectionEditor = read('admin-panel/src/Shelves.jsx');
assert.match(sectionEditor, /English heading/);
assert.match(sectionEditor, /Tamil heading/);
assert.match(sectionEditor, /required maxLength=\{120\}/);
assert.match(sectionEditor, /tamilHeadings\[x\.title\]/);
assert.match(sectionEditor, /expand\(current=>\[\.\.\.current,row\.key\]\)/);

const editor = read('admin-panel/src/StorefrontEditor.jsx');
assert.match(editor, /both English and Tamil headings/);
assert.match(editor, /withDefaultTamilHeadings/);

const storefront = read('user-website/src/main.jsx');
assert.match(storefront, /String\(x\?\.ta\|\|""\)\.trim\(\)\|\|translatedHeading\(english\)/);

for (const file of [
  'user-website/src/language.js',
  'admin-panel/src/language.js',
  'seller-panel/src/language.js'
]) {
  const source = read(file);
  assert.doesNotMatch(source, /fetch\s*\(|\/translate|translation\.googleapis\.com/);
}

const backend = read('backend/server.js');
assert.doesNotMatch(backend, /GOOGLE_TRANSLATE_API_KEY|translation\.googleapis\.com|if\s*\(path\s*===?\s*["']\/translate/);
assert.match(backend, /ta:str\(x\.ta,120\)/);

console.log('PASS: built-in headings have local Tamil labels; Admin requires and persists bilingual custom headings; storefront uses saved Tamil headings; no external translation API remains.');
