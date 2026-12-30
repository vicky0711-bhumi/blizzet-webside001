# Security Specification & Payload-First TDD

## 1. Data Invariants
1. Only verified admin (`baldaniyajayraj2025@gmail.com` with `email_verified == true` or listed in `/admins/{uid}`) may create, update, or delete `/products`, `/collections`, or `/store_config`.
2. Zero secrets or PII are stored in `/products`, `/collections`, or `/store_config` (`capiAccessToken`, `ga4ApiSecret`, `storePassword`, `cashfreeSecretKey`, and customer order PII are strictly excluded).
3. All document IDs (`productId`, `collectionId`, `configId`, `adminUid`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
4. All `store_config` writes are restricted strictly to the 7 known config keys: `meta`, `banners`, `menus`, `marketing`, `settings`, `preferences`, `pixels`.
5. Every `update` validates the complete payload via `isValid[Entity](incoming())`, uses `incoming().diff(existing()).affectedKeys().hasOnly(...)`, and requires `incoming().updatedAt == request.time`.
6. `/admins/{adminUid}` forbids all client writes (`create`, `update`, `delete`).

## 2. Dirty Dozen Malicious Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Product Create**: Anonymous caller sends valid product to `/products/p1`.
2. **Unverified Admin Email Spoof**: Caller with `email: "baldaniyajayraj2025@gmail.com"` and `email_verified: false` writes `/products/p1`.
3. **Non-Admin Product Delete**: Verified random Google user (`attacker@example.com`) deletes `/products/p1`.
4. **Shadow Ghost Field on Product Create**: Admin sends product with extra `{ isAdmin: true }` field (rejected by `hasOnly`).
5. **Poisoned 2KB Product ID**: Admin creates `/products/<2000_chars>`.
6. **Oversized Product Description (>25,000 chars)**: Admin submits 30,000-character description string.
7. **Unbounded Variants Array (>250)**: Admin submits product with 300 variants.
8. **Fake Client Timestamp**: Admin creates product with `updatedAt: 2020-01-01T00:00:00Z` instead of `request.time`.
9. **Unknown Config Key Write**: Admin writes `/store_config/secrets` (outside allowed keys).
10. **Secret Injection in Preferences**: Admin attempts to store `storePassword` inside `/store_config/preferences`.
11. **Secret Injection in Pixels**: Admin attempts to store `capiAccessToken` inside `/store_config/pixels`.
12. **Self-Promote Admin**: Authenticated non-admin writes `/admins/{uid}` with `{ role: "admin" }`.
