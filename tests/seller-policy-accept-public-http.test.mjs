// Public onboarding policy acceptance must work before a seller has a normal login token.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, cp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import net from 'node:net';

const source = fileURLToPath(new URL('../backend/', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'thulir-policy-onboarding-'));
const backend = join(temp, 'backend');
await cp(source, backend, { recursive: true });
const serverPath = join(backend, 'server.js');
let serverSource = await readFile(serverPath, 'utf8');
serverSource = serverSource.replace(
  'import { saveImage, optimizeImage, savePromotionImage } from "./services/media.js";',
  'const saveImage=async()=>"/photos/test.webp"; const optimizeImage=async()=>Buffer.from("test"); const savePromotionImage=async()=>"/photos/promotion.webp";'
);
await writeFile(serverPath, serverSource);

const port = await new Promise((resolve, reject) => {
  const socket = net.createServer();
  socket.once('error', reject);
  socket.listen(0, '127.0.0.1', () => {
    const value = socket.address().port;
    socket.close(() => resolve(value));
  });
});
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  DB_DRIVER: 'sqlite',
  DEMO_PAYMENT: 'true',
  SEED_DEMO: 'false',
  OTP_LOG_DEMO: 'false',
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: String(port),
  SMTP_HOST: '', SMTP_USER: '', SMTP_PASSWORD: '', SMTP_FROM: '',
  MAIL_RELAY_URL: '', MAIL_RELAY_TOKEN: '', SMS_RELAY_URL: '', SMS_RELAY_TOKEN: ''
};
const proc = spawn(process.execPath, [serverPath], { cwd: backend, env, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
proc.stdout.on('data', chunk => output += chunk);
proc.stderr.on('data', chunk => output += chunk);
async function post(action, body, expected = 200, headers = {}) {
  const response = await fetch(`${base}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  assert.equal(response.status, expected, `${action}: ${JSON.stringify(data)}\n${output}`);
  return data;
}
try {
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    try { if ((await fetch(`${base}/health`)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(ready, `Backend did not become ready.\n${output}`);
  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.sellerPolicyAcceptance, 'onboarding-token-v1');

  const dbPath = join(backend, 'thulir-demo.sqlite');
  const db = new DatabaseSync(dbPath);
  const created = db.prepare('INSERT INTO accounts(name,email,password,kind,brand,city,status,story,address) VALUES(?,?,?,?,?,?,?,?,?)')
    .run('Pending seller', 'pending-seller@example.test', 'not-used-in-this-test', 'seller', 'Test Store', 'Salem', 'Pending', 'Test', '');
  const accountId = Number(created.lastInsertRowid);
  db.prepare('INSERT INTO seller_applications(account,created,category,locality,pin,referral) VALUES(?,?,?,?,?,?)')
    .run(accountId, new Date().toISOString(), 'Sarees', 'Town', '', '');
  const plan = db.prepare("SELECT code FROM subscription_plans WHERE active=1 AND amount=300000 LIMIT 1").get();
  db.close();
  assert(plan, 'Growth plan was not seeded');

  const secret = await readFile(join(backend, '.secret.demo'), 'utf8');
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = encode({ onboarding: accountId, iat: now, exp: now + 1800 });
  const unsigned = `${header}.${payload}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  const onboardingToken = `${unsigned}.${signature}`;

  const accepted = await post('seller-policy-accept', {
    onboardingToken, sellerPolicy: true, subscriptionPolicy: true
  });
  assert.equal(accepted.accepted, true);

  // Repeating the request must remain safe and must not create duplicate acceptances.
  await post('seller-policy-accept', {
    onboardingToken, sellerPolicy: true, subscriptionPolicy: true
  }, 200, { Authorization: 'Bearer stale-normal-login-token' });

  const verifyDb = new DatabaseSync(dbPath);
  const acceptanceCount = verifyDb.prepare("SELECT COUNT(*) AS count FROM policy_acceptances WHERE account=? AND context='seller-subscription'").get(accountId).count;
  verifyDb.close();
  assert.equal(acceptanceCount, 3, 'Expected one acceptance per policy version');

  const payment = await post('subscription-demo', { onboardingToken, plan: plan.code, outcome: 'success' });
  assert.equal(payment.subscription.paymentMode, 'demo');
  assert.equal(payment.subscription.amount, 300000);
  console.log('PASS: a verified seller accepts policies and continues to plans without a normal sign-in session.');
} finally {
  if (proc.exitCode === null && proc.signalCode === null) {
    const exited = new Promise(resolve => proc.once('exit', resolve));
    proc.kill();
    await exited;
  }
  await rm(temp, { recursive: true, force: true });
}
