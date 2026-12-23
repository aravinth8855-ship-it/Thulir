import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const onboarding = await readFile(fileURLToPath(new URL('../user-website/src/SellerOnboarding.jsx', import.meta.url)), 'utf8');
const server = await readFile(fileURLToPath(new URL('../backend/server.js', import.meta.url)), 'utf8');
assert.match(onboarding, /thulir-seller-onboarding-token/);
assert.match(onboarding, /thulir-seller-onboarding-stage/);
assert.match(onboarding, /sessionStorage\.getItem\(\"thulir-seller-onboarding-token\"\)\?\"new\":\"choose\"/);
assert.match(onboarding, /await request\("seller-policy-accept"/);
assert.match(server, /if \(path === "\/seller-policy-accept"\) return acceptSellerOnboardingPolicies\(b\)/);
const routeIndex = server.indexOf('app.post("/seller-policy-accept"');
const fallbackIndex = server.indexOf('app.post("/:action"');
assert(routeIndex >= 0 && fallbackIndex > routeIndex, 'Public onboarding route must be registered before the generic action route');
console.log('PASS: onboarding token/stage persist across refresh and the policy endpoint is public and ordered before the generic handler.');
