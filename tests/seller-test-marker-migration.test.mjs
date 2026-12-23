import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const temp = await mkdtemp(join(tmpdir(), "thulir-test-marker-migration-"));
try {
  const dbPath = join(temp, "thulir.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(120), email VARCHAR(180) UNIQUE, password VARCHAR(200), kind VARCHAR(20), brand VARCHAR(120), city VARCHAR(80), status VARCHAR(20), story TEXT, address TEXT)");
  db.prepare("INSERT INTO accounts(name,email,password,kind,brand,city,status,story,address) VALUES(?,?,?,?,?,?,?,?,?)").run("Existing seller", "existing@example.test", "test", "seller", "Old Shop", "Salem", "Approved", "", "");
  db.close();

  const source = new URL("../backend/database.js", import.meta.url).pathname;
  const script = `process.env.DB_DRIVER="sqlite";process.env.SEED_DEMO="false";process.env.DEMO_PAYMENT="false";process.env.NODE_ENV="test";await import(${JSON.stringify(source)});`;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: temp, encoding: "utf8", env: process.env });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const verify = new DatabaseSync(dbPath);
  const columns = verify.prepare("SELECT name FROM pragma_table_info('accounts')").all().map((row) => row.name);
  assert(columns.includes("isTest"), "the existing accounts table should receive the isTest marker");
  const existing = verify.prepare("SELECT email,isTest FROM accounts WHERE email=?").get("existing@example.test");
  assert.equal(existing.email, "existing@example.test");
  assert.equal(existing.isTest, 0);
  verify.close();
  console.log("PASS: existing database receives the test-seller marker without clearing existing account records.");
} finally {
  await rm(temp, { recursive: true, force: true });
}
