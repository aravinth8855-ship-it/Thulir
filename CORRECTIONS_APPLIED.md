# THULIR – Complete correction tracker

This package carries the complete THULIR correction set through correction 15.

## 1. Same-Wi-Fi access
- User Website, Admin Panel and Seller Panel bind Vite to `0.0.0.0` by default.
- Backend binds to `0.0.0.0` by default.
- In development, each panel resolves private/local API URLs against the host used to open the frontend, so a phone can use the computer's current Wi-Fi IP without editing the database connection settings.
- Development CORS permits local/private IPv4 origins for ports 3000, 3001 and 3002; production origins remain configurable/restricted.

## 2. Descriptive file naming
- Source and test filenames use purpose-based names rather than numbered round/correction names.
- Existing imports and references are retained/updated with the named files; dependency files under `node_modules` are left untouched.

## 3–5. Admin/Seller login redesign and responsive layouts
- Admin and Seller login pages share the simple THULIR burgundy, warm ivory and subtle-gold visual direction.
- Desktop uses a split brand/form layout; mobile stacks the branding and sign-in card with compact inputs and no intended horizontal overflow.
- Existing password, remember-me, OTP, registration and recovery controls are retained.

## 6. Seller Payments page
- Seller Payments uses a compact settlement summary, search/date filters, desktop history table, touch-friendly mobile settlement cards and a payment-details sheet.
- Existing payout records and settlement workflow are used; payment logic is not replaced.

## 7. Notifications
- Admin and Seller notification bells navigate to dedicated Notifications pages.
- The persistent notification dropdown behavior is removed.
- Empty states, read status and existing notice-read actions are retained.

## 8. Terms, Seller Policy and Subscription Policy
- Starter policy wording is updated to describe THULIR as the marketplace platform and assign packing, shipping, dispatch and delivery to sellers.
- Existing administrator-edited policy text is preserved; required delivery and promotion disclosures are appended where missing and the policy version is advanced.
- Seller onboarding requires acceptance of the Seller Policy, Subscription Policy and Terms & Conditions before plan checkout.
- ₹3,000 Growth describes Offer Banner promotion eligibility; ₹6,000 Premium describes homepage Hero Section promotion eligibility. Placement remains subject to product approval and available slots.

## 9. Direct Seller Deletion
- Admin has a direct Delete button on every seller row; no test-label step is required.
- The selected seller can be permanently deleted from Seller Management, regardless of Pending/Approved/Rejected/Suspended status or transaction history; historical orders and financial records are retained separately.
- Deletion removes the selected seller account, product listings and seller-specific account data; the seller email (and phone contact) is released for re-registration.
- Admin can delete a seller regardless of Pending, Approved, Rejected or Suspended status.
- Seller login, shop/catalogue and personal account records are removed. Customer orders, seller payouts/settlements and subscription payment history are preserved and remain attributable through an archived seller identity snapshot in Admin reporting.
- Admin does not need to mark an account as a test seller before deletion. A confirmation dialog appears for each selected seller. The Admin Panel checks the API health marker and shows a clear restart warning rather than forwarding an old backend’s rejected-only restriction.

## 10. Join Us / Seller Registration UI
- Added a cleaner, balanced registration layout with refined heading, five-step progress, compact seller introduction/delivery notice, aligned form fields and responsive mobile stacking.
- Existing fields, validation, OTP, registration and subscription workflow are retained.

## 11. Email-only verification UI
- Removed the “Verify using” selector from public seller registration.
- Registration now displays a fixed Email OTP Verification notice and sends the registration OTP through email only.
- SMS verification is not presented as a seller-registration option. OTP login also supports legacy registered accounts whose contact verification flag is unset; the login OTP itself verifies current control of the registered email/mobile.

## Preserved settings
- Existing `.env` files and database connection settings are preserved.
- No database reset, table drop, or bulk data-clearing command is included.
- The `accounts.isTest` field is added using an idempotent migration; existing account rows default to `0` and remain intact.


## 12. New-seller policy acceptance without normal login
- A seller who completes email OTP verification receives a short-lived onboarding token and can accept the Seller Policy, Subscription Policy and Terms & Conditions without a normal seller login session.
- The dedicated `/seller-policy-accept` HTTP route is registered before the generic action handler and validates the onboarding token directly. It does not require a normal account Authorization header.
- The onboarding token and current policy/plan step are persisted in session storage, and the seller is returned directly to the same step after a page refresh.
- Policy acceptances are idempotent per account, policy code and version. Subscription checkout still verifies all current policy acceptances before creating or completing payment.
- Existing-seller renewal continues to use the seller's email/password to create an onboarding session; normal seller sign-in and Seller Panel access rules are unchanged.


## 13. Seller policy acceptance route hardening
- The public seller-policy acceptance endpoint is registered immediately after core middleware, before authentication aliases and the generic dynamic action route.
- Both `/seller-policy-accept` and `/api/seller-policy-accept` are supported and use the verified short-lived onboarding token; neither requires a normal seller login token.
- This prevents the policy-acceptance request from falling through to the generic authenticated action handler and returning “Sign in first”.


## 14. Admin can delete every seller
- Removed the order/payout/subscription-history deletion block from the admin delete action. Any seller account can now be deleted directly regardless of status or transaction history.
- Seller login, products and non-financial seller account details are removed. Existing purchases, payouts and subscription orders are retained.
- A minimal archived seller identity snapshot keeps historical orders and financial reports attributable after the live account is removed. The seller email becomes available for re-registration.

## 15. Seller and user OTP sign-in
- OTP sign-in no longer silently suppresses delivery for older registered accounts whose emailVerified or phoneVerified flags are unset. OTP possession is the verification step for login; registration/reset verification rules remain separate.
- Added regression coverage for both buyer and seller OTP login using legacy accounts with unset contact-verification flags.


## Follow-up: Admin/backend version mismatch guard
- Added a startup check in the Admin Panel for `sellerDeletion: archive-v1` from the backend health endpoint.
- When an older API is still bound to port 4000, Admin displays a visible warning with restart instructions and blocks delete calls to that stale API.
- If the older API returns its legacy “Only rejected sellers can be deleted” response, Admin translates it into the backend-restart warning.
- Added direct regression coverage for deleting a Pending seller, in addition to Approved, Suspended and Rejected sellers.
