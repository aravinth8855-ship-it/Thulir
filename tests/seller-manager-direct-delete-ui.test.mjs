import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const component = await readFile(fileURLToPath(new URL('../admin-panel/src/SellerManager.jsx', import.meta.url)), 'utf8');
const styles = await readFile(fileURLToPath(new URL('../admin-panel/src/seller-management.css', import.meta.url)), 'utf8');

assert.match(component, /className="seller-delete-button"/);
assert.match(component, /onClick=\{\(\) => deleteSeller\(seller\)\}/);
assert.match(component, /"account-delete"/);
assert.doesNotMatch(component, /Mark as test|Delete test seller|toggleTestFlag/);
assert.match(styles, /\.seller-delete-button/);
assert.match(component, /Order, payout and subscription history will be retained/);
assert.doesNotMatch(component, /server will block this deletion/);
console.log('PASS: Seller Management shows a direct Delete button for each seller row without a mark-as-test step.');

const core = await readFile(fileURLToPath(new URL('../admin-panel/src/core.jsx', import.meta.url)), 'utf8');
assert.match(core, /health\.sellerDeletion === "archive-v1"/);
assert.match(core, /backend-version-warning/);
assert.match(core, /older backend/i);
console.log('PASS: Admin warns when an older API is active instead of showing the legacy rejected-only deletion error.');
