# THULIR – Round 21 implementation and verification report

## Scope

This update changes the existing THULIR customer storefront, seller panel, admin panel, Express backend, and database startup migration. It is an implementation update to the supplied project, not a standalone mockup.

## Implemented changes

### Size inventory and customer purchase flow

- Added `product_sizes` rows (`product`, `size`, `quantity`) and `cart_sizes` rows (`buyer`, `product`, `size`, `qty`). `products.stock` remains the aggregate total for older reports and screens.
- Added an idempotent Round 21 startup migration. It adds `purchases.size`, converts eligible legacy one-size products to size inventory, migrates old one-size basket rows, and transfers old separate-size-SKU basket rows into size-tagged cart lines.
- Seller and admin product editors now provide a size inventory table with Size, Available Quantity, Remove, Add Size, and calculated Total Stock. Shoe categories offer numeric sizes; clothing categories offer apparel sizes; Free Size is available. Products without size rows retain the ordinary stock field and do not show a customer size selector.
- Size rows are saved and loaded through the existing product API. Product approval/publishing continues to use the existing workflow.
- Customer product pages show size buttons, selected-state styling, disabled sold-out rows, available quantities, and size-required Add to Bag / Buy Now behavior.
- The selected size is preserved in basket rows, coupon quotes, checkout snapshots, and `purchases.size`. Existing separate-size SKU listings remain supported and now carry the legacy SKU's size through the same basket/order flow.
- Checkout makes conditional size and aggregate stock updates inside the request transaction, after the payment provider accepts an order. A failed database reservation rolls back both quantities; cancellation/return restores the corresponding size or legacy SKU stock. The server rejects unavailable sizes and quantity overruns.
- Removed-size basket lines can still be removed by the customer, even if the seller has since deleted that size.
- Seller and admin order views, and buyer order details, display the stored size.

### Product cards and reviews

- Shared storefront product grids use one-line, ellipsized product names, a single-line seller/brand row, fixed compact spacing, and aligned card content across listing routes. Responsive overrides cover narrow mobile and wide desktop layouts without changing product image assets.
- The supplied project did not contain a rendered Home page section named “What shoppers say” (or an equivalent testimonial section), so there was no such markup to remove. Product reviews, ratings, and the product-detail review component remain intact; no review records were deleted.

### Subscription/newsletter email images

- Product and campaign email templates now use absolute HTTPS image URLs based on `PUBLIC_API_URL`.
- Added `backend/services/email-assets.js` to reject data/CID/blob URLs, HTTP URLs, localhost, and common private/local IP ranges. An image is omitted rather than emitting a known non-public URL.
- `/photos` is served by the public Express static route. Configure `PUBLIC_API_URL` and `PUBLIC_STORE_URL` in `backend/.env` with the deployed public HTTPS origins; the `.env.example` documents this requirement.

## Verification performed

| Check | Result | Notes |
|---|---|---|
| `node --check backend/server.js` | Passed | Backend JavaScript syntax. |
| `node --check backend/database.js` | Passed | Database JavaScript syntax. |
| TypeScript parser on frontend source | Passed | 27 JS/JSX modules parsed with no syntax diagnostics. This is not a Vite bundle build. |
| `tests/round21-inventory.mjs` | Passed | Real SQLite `database.js` migration logic; verifies old one-size and legacy variant-group basket migration, size stock reservation, oversell rejection, cancellation restoration, transaction rollback, legacy SKU stock, multiple sizes in one basket, and order-size persistence. External bcrypt/MySQL imports were stubbed for this isolated SQLite run. |
| `tests/round21-email-images.mjs` | Passed | Absolute HTTPS resolution and rejection of localhost/private/non-HTTPS/data/CID/blob URLs. |
| `tests/studio-config.mjs` | Passed | Existing storefront/category/delivery configuration test. |
| `tests/round2.mjs` | Passed | Existing category/configuration test. |
| `tests/premium-round3.mjs` | Passed | Existing promotion-configuration test. |
| `tests/studio-image-fits.mjs` | Passed | Image fit modes; used the preinstalled system Sharp package. |
| `tests/round4-images.mjs` | Passed | Image sizing/format/validation; used the preinstalled system Sharp package. |
| Vite production build – customer site | Blocked | `vite: not found`; dependencies are not installed. |
| Vite production build – seller panel | Blocked | `vite: not found`; dependencies are not installed. |
| Vite production build – admin panel | Blocked | `vite: not found`; dependencies are not installed. |

## Not verified in this environment

- The package registry was unreachable (DNS/network failure), and a clean dependency install did not complete. Consequently none of the three Vite bundles was produced here.
- No live MySQL instance was available. The schema migration and inventory checks were exercised with SQLite; the MySQL-specific deployment path still needs a deployment/staging run.
- No Gmail account, SMTP credentials, or publicly deployed HTTPS image host was available. The generated URL rules were unit-tested, but an actual Gmail/Outlook inbox render was not performed.
- No Razorpay test credentials/provider session were available for a real capture/webhook round trip. The inventory database logic was tested in isolation, but the complete hosted payment callback/capture flow remains unverified.
- The local browser automation environment did not provide a usable page-rendering session. Responsive rules were added for mobile and desktop, but screenshots/interaction checks at 375px, 390px, tablet, laptop, and 1920×1080 were not completed.

## Deployment notes

1. Install dependencies with `npm ci` in `backend`, `user-website`, `seller-panel`, and `admin-panel`.
2. Configure the backend `.env` with MySQL credentials, production secrets, payment provider credentials, SMTP credentials, `PUBLIC_API_URL=https://<public-api-host>`, and `PUBLIC_STORE_URL=https://<public-store-host>`.
3. Start the backend against the existing MySQL database. The Round 21 migration runs automatically during database initialization; take a database backup before upgrading production.
4. Run `npm run build` in all three frontend directories and deploy the generated `dist` output using the existing hosting setup.
5. On staging, exercise seller approval, product creation/editing, customer size selection, cart, payment capture, cancellation/return, and newsletter delivery with real test credentials before production release.

## Release status

The requested source changes are implemented in the supplied project and the local source/SQLite/helper tests listed above pass. This should **not** be represented as fully production-verified until the blocked builds, MySQL staging test, real payment/email checks, and viewport browser checks are completed.


## Round 22 addendum — built-in bilingual Tamil headings

- Replaced asynchronous Google Translate fallback with local dictionaries. The Admin Panel, seller panel, and customer storefront no longer request `/translate`; the backend Google Cloud Translation proxy was removed. No Google API key, billing account, or external translation service is required for homepage section headings.
- The Admin Panel now shows separate required English heading and Tamil heading fields for homepage sections. Built-in section headings are prefilled from reviewed local Tamil labels. Adding a custom section opens its editor immediately; the publisher and backend both require a non-empty Tamil heading before saving.
- The customer storefront renders the saved Tamil heading when Tamil is selected and the saved English heading when English is selected. Custom product names and descriptions remain unchanged.
- Existing custom sections that do not yet have a Tamil value must be given one in Storefront → Homepage sections before that layout can be republished. Built-in default headings receive local defaults automatically.

### Round 22 verification

| Check | Result | Notes |
|---|---|---|
| `tests/round22-bilingual-headings.mjs` | Passed | Checks local Tamil labels, required Admin fields, saved Tamil-heading rendering, and absence of translation API calls. |
| `tests/studio-config.mjs` | Passed | Storefront config and delivery validation. |
| `tests/round2.mjs` | Passed | Category/configuration tests. |
| `tests/premium-round3.mjs` | Passed | Promotion configuration validation. |
| `tests/round21-email-images.mjs` | Passed | Public email image URL validation. |
| Backend `node --check` | Passed | Express backend syntax. |
| TypeScript parser over 25 JS/JSX files | Passed | Zero syntax diagnostics across admin, seller and customer frontend source. |
| Vite production builds | Not run | Frontend dependencies are not installed in the extracted project (`vite` is unavailable). |


## Round 23 product-page refinement — approved Preview B

### Changes
- Reworked the shared product gallery to keep the product photo at its intrinsic aspect ratio. The image now uses the full available gallery width with natural height; the fixed-ratio contain frame that caused blank side bands has been removed. The image is not stretched or cropped by this layout.
- Desktop product galleries use vertical thumbnails beside the main photo. Tablet and mobile layouts move thumbnails below the photo in a horizontal scroll row.
- Added a three-column benefits strip for Fast Delivery, Secure Payments, and Easy Returns. Its labels have local Tamil translations and make no external translation requests.
- Moved product information and delivery/returns details below the benefits strip to match the approved Preview B layout.
- These changes are in the shared Product route and apply to all products.

### Round 23 verification
| Check | Result | Notes |
|---|---|---|
| `tests/round23-product-preview.mjs` | Passed | Shared product layout, natural-ratio image rules, responsive thumbnail orientation, and local Tamil benefit labels. |
| `tests/round22-bilingual-headings.mjs` | Passed | Existing local bilingual homepage heading flow remains intact. |
| `tests/studio-config.mjs` | Passed | Existing storefront configuration checks. |
| `tests/round2.mjs` | Passed | Category/configuration checks. |
| `tests/premium-round3.mjs` | Passed | Promotion configuration checks. |
| JSX syntax parse | Passed | TypeScript parser returned zero parse diagnostics for `user-website/src/main.jsx`. |
| `node --check backend/server.js` / `database.js` | Passed | Backend syntax checks. |
| `tests/round21-email-images.mjs` | Passed | Public HTTPS email image validation. |
| Round 21 inventory and image-processing tests | Blocked | Missing installed project dependencies (`bcryptjs`, `sharp`) in this environment. |
| Vite production build | Not run | Frontend dependencies are not installed in the extracted project. |

This is a source-code update. It has not been visually verified in a running browser or deployed to the user's localhost instance.
