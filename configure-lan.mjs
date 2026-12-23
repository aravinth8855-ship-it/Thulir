// Local development only. No dependencies required.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const ip = process.argv[2] || ''; 
const parts = ip.split('.');
if (parts.length !== 4 || parts.some(x => !/^\d{1,3}$/.test(x) || Number(x)>255) || !(parts[0]==='10' || (parts[0]==='192'&&parts[1]==='168') || (parts[0]==='172'&&Number(parts[1])>=16&&Number(parts[1])<=31))) {
  throw new Error('Supply your private Wi-Fi IPv4 address, e.g. 192.168.1.38.');
}
function update(file, values, template) {
  const existed = fs.existsSync(file);
  let old = existed ? fs.readFileSync(file,'utf8') : fs.readFileSync(template,'utf8');
  const lines = old.split(/\r?\n/);
  const written = new Set();
  const result = lines.flatMap(line => {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (!m || !Object.hasOwn(values,m[1])) return [line];
    if (written.has(m[1])) return [];
    written.add(m[1]); return [`${m[1]}=${values[m[1]]}`];
  });
  for (const [k,v] of Object.entries(values)) if (!written.has(k)) result.push(`${k}=${v}`);
  fs.writeFileSync(file,result.join('\n').trimEnd()+'\n');
  return existed;
}
const backend=path.join(root,'backend','.env');
const hasBackend=fs.existsSync(backend);
if (hasBackend && /^\s*(?:export\s+)?NODE_ENV\s*=\s*['"]?production['"]?\s*(?:#.*)?$/m.test(fs.readFileSync(backend,'utf8'))) throw new Error('Refusing to change a production environment. Use a separate development copy.');
const origins = ['localhost','127.0.0.1',ip].flatMap(h=>[3000,3001,3002].map(p=>`http://${h}:${p}`)).join(',');
update(backend,{DB_HOST:'127.0.0.1',HOST:'0.0.0.0',PORT:'4000',NODE_ENV:'development',DEMO_PAYMENT:'false',CLIENT_ORIGINS:origins,...(!hasBackend?{DB_NAME:'thulir_demo',SEED_DEMO:'false',OTP_LOG_DEMO:'false'}:{})},path.join(root,'backend','.env.example'));
for (const [folder, port, links] of [ ['user-website',3000,{VITE_SELLER_URL:`http://${ip}:3002`}], ['admin-panel',3001,{}], ['seller-panel',3002,{VITE_STOREFRONT_URL:`http://${ip}:3000`}] ]) {
  update(path.join(root,folder,'.env'),{VITE_API:`http://${ip}:4000`,PORT:String(port),DEV_HOST:'0.0.0.0',...links},path.join(root,folder,'.env.example'));
}
console.log('LAN settings updated. Demo payments disabled.');
if(!hasBackend) console.log('NEW backend/.env created: enter your existing DB_PASSWORD and confirm DB_NAME before starting. Restore your existing JWT secret and other service settings if needed.');
else console.log('Existing database name, password and service credentials retained.');
console.log(`User website: http://${ip}:3000\nBackend: http://${ip}:4000/health`);
