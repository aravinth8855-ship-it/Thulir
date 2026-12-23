// Round 21 isolated SQLite migration and size-inventory smoke test.
// Run with: node tests/round21-inventory.mjs (Node 22+ and backend dependencies installed).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const temp = await mkdtemp(join(tmpdir(), "thulir-round21-"));
const legacy = new DatabaseSync(join(temp, "thulir.sqlite"));
legacy.exec(`
  CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, seller INT, title VARCHAR(160), category VARCHAR(80), price INT, originalPrice INT, stock INT, image TEXT, description TEXT, status VARCHAR(20));
  CREATE TABLE product_metadata (id INTEGER PRIMARY KEY AUTOINCREMENT, product INT UNIQUE, variantGroup VARCHAR(80), sizeLabel VARCHAR(40), colourLabel VARCHAR(40), sizeGuide TEXT, specifications TEXT);
  CREATE TABLE cart (id INTEGER PRIMARY KEY AUTOINCREMENT, buyer INT, product INT, qty INT, UNIQUE(buyer,product));
  CREATE TABLE purchases (id INTEGER PRIMARY KEY AUTOINCREMENT, buyer INT, seller INT, product INT, title VARCHAR(160), image TEXT, price INT, qty INT, address TEXT, status VARCHAR(30), created VARCHAR(30));
  CREATE TABLE schema_updates (id INTEGER PRIMARY KEY AUTOINCREMENT, code VARCHAR(80) UNIQUE);
  CREATE TABLE marketplace_categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(80) UNIQUE, parent VARCHAR(80));
  INSERT INTO products(seller,title,category,price,originalPrice,stock,image,description,status)
    VALUES(7,'Legacy Kurta','Kurtas',1200,1500,8,'/photos/kurta.webp','test','Live');
  INSERT INTO product_metadata(product,variantGroup,sizeLabel,colourLabel) VALUES(1,'','M','Blue');
  INSERT INTO cart(buyer,product,qty) VALUES(11,1,2);
  INSERT INTO products(seller,title,category,price,originalPrice,stock,image,description,status)
    VALUES(7,'Legacy Dress SKU','Dresses',1800,2000,5,'/photos/dress.webp','legacy size SKU','Live');
  INSERT INTO product_metadata(product,variantGroup,sizeLabel,colourLabel) VALUES(2,'dress-group','L','Red');
  INSERT INTO cart(buyer,product,qty) VALUES(12,2,1);
  INSERT INTO purchases(buyer,seller,product,title,image,price,qty,address,status,created)
    VALUES(11,7,1,'Legacy Kurta','/photos/kurta.webp',1200,1,'address','Placed','2026-01-01');
`);
legacy.close();

const child = `
import assert from 'node:assert/strict';
const db = await import(${JSON.stringify(fileURLToPath(new URL('../backend/database.js', import.meta.url)))});
const columns = await db.sql("SELECT name FROM pragma_table_info('purchases')");
assert(columns.some(row => row.name === 'size'), 'purchases.size migration missing');
const migrated = await db.one('SELECT size,quantity FROM product_sizes WHERE product=?', [1]);
assert.deepEqual({ size: migrated.size, quantity: migrated.quantity }, { size: 'M', quantity: 8 });
const migratedCart = await db.one('SELECT product,size,qty FROM cart_sizes WHERE buyer=?', [11]);
assert.deepEqual({ product: migratedCart.product, size: migratedCart.size, qty: migratedCart.qty }, { product: 1, size: 'M', qty: 2 });
assert.equal(await db.one('SELECT id FROM cart WHERE buyer=?', [11]), undefined, 'legacy cart row was not migrated');
const migratedLegacySkuCart = await db.one('SELECT product,size,qty FROM cart_sizes WHERE buyer=?', [12]);
assert.deepEqual({ product: migratedLegacySkuCart.product, size: migratedLegacySkuCart.size, qty: migratedLegacySkuCart.qty }, { product: 2, size: 'L', qty: 1 });
assert.equal(await db.one('SELECT id FROM cart WHERE buyer=?', [12]), undefined, 'legacy variant-group cart row was not migrated');
assert.equal(await db.one('SELECT id FROM product_sizes WHERE product=?', [2]), undefined, 'legacy variant-group SKU should not be converted to new inventory rows');

// Same conditional stock reservation SQL used by the checkout endpoint.
let result = await db.sql('UPDATE product_sizes SET quantity=quantity-? WHERE product=? AND size=? AND quantity>=?', [3, 1, 'M', 3]);
assert.equal(result.affectedRows, 1);
result = await db.sql('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?', [3, 1, 3]);
assert.equal(result.affectedRows, 1);
assert.equal((await db.one('SELECT quantity FROM product_sizes WHERE product=? AND size=?', [1, 'M'])).quantity, 5);
result = await db.sql('UPDATE product_sizes SET quantity=quantity-? WHERE product=? AND size=? AND quantity>=?', [6, 1, 'M', 6]);
assert.equal(result.affectedRows, 0, 'oversell should not reserve stock');

// Same size-specific stock restoration used by cancellation/return handling.
await db.sql('UPDATE product_sizes SET quantity=quantity+? WHERE product=? AND size=?', [3, 1, 'M']);
await db.sql('UPDATE products SET stock=stock+? WHERE id=?', [3, 1]);
assert.equal((await db.one('SELECT quantity FROM product_sizes WHERE product=? AND size=?', [1, 'M'])).quantity, 8);

// A failed checkout transaction must roll back both the size row and total stock.
await assert.rejects(db.transaction(async () => {
  await db.sql('UPDATE product_sizes SET quantity=quantity-? WHERE product=? AND size=? AND quantity>=?', [2, 1, 'M', 2]);
  await db.sql('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?', [2, 1, 2]);
  throw new Error('simulate payment-row insert failure');
}), /simulate payment-row insert failure/);
assert.equal((await db.one('SELECT quantity FROM product_sizes WHERE product=? AND size=?', [1, 'M'])).quantity, 8);
assert.equal((await db.one('SELECT stock FROM products WHERE id=?', [1])).stock, 8);

// Legacy one-size-per-SKU listings reserve and restore aggregate product stock,
// not a product_sizes row that intentionally does not exist for that SKU.
let legacyReservation = await db.sql('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?', [1, 2, 1]);
assert.equal(legacyReservation.affectedRows, 1);
assert.equal(await db.one('SELECT id FROM product_sizes WHERE product=?', [2]), undefined);
await db.sql('UPDATE products SET stock=stock+? WHERE id=?', [1, 2]);
assert.equal((await db.one('SELECT stock FROM products WHERE id=?', [2])).stock, 5);

// A customer can hold separate cart lines for two sizes of the same product.
await db.sql('INSERT INTO product_sizes(product,size,quantity) VALUES(?,?,?)', [1, 'L', 4]);
await db.sql('INSERT INTO cart_sizes(buyer,product,size,qty) VALUES(?,?,?,?)', [11, 1, 'L', 1]);
const lines = await db.sql('SELECT size,qty FROM cart_sizes WHERE buyer=? AND product=? ORDER BY size', [11, 1]);
assert.deepEqual(lines.map(row => [row.size, row.qty]), [['L', 1], ['M', 2]]);
await db.sql('INSERT INTO purchases(buyer,seller,product,title,image,price,qty,size,address,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [11, 7, 1, 'Kurta · M', '/photos/kurta.webp', 1200, 1, 'M', 'address', 'Placed', new Date().toISOString()]);
assert.equal((await db.one('SELECT size FROM purchases ORDER BY id DESC LIMIT 1')).size, 'M');
console.log('PASS: Round 21 SQLite migration, legacy one-size and variant-SKU cart transfer, size-specific reservation, oversell rejection, cancellation restore, transaction rollback, legacy SKU stock, multiple sizes per cart, and order-size persistence.');
`;

try {
  const proc = spawn(process.execPath, ["--input-type=module", "-e", child], {
    cwd: temp,
    env: { ...process.env, DB_DRIVER: "sqlite", NODE_ENV: "test", SEED_DEMO: "false", DEMO_PAYMENT: "false" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "", stderr = "";
  proc.stdout.on("data", chunk => stdout += chunk);
  proc.stderr.on("data", chunk => stderr += chunk);
  const code = await new Promise((resolve, reject) => {
    proc.once("error", reject);
    proc.once("exit", resolve);
  });
  if (code !== 0) throw new Error(stderr || stdout || `Round 21 test exited with ${code}`);
  process.stdout.write(stdout);
} finally {
  await rm(temp, { recursive: true, force: true });
}
