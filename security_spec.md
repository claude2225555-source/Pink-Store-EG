# Pink Store EG — Security Specification

## 1. Data Invariants
1. **Zero Hardcoded Admin Emails**: No administrator email is hardcoded anywhere in source code, `firestore.rules`, `firebase-blueprint.json`, or documentation.
2. **One-Time First Owner Bootstrap (`/systemConfig/ownerSetup`)**:
   - The first store owner chooses their email during one-time secure setup after signing in with a verified email (`email_verified == true`).
   - Creating `/systemConfig/ownerSetup` requires `!exists(ownerSetupPath())`, `ownerUid == request.auth.uid`, `ownerEmail == callerEmail()`, `initializedAt == request.time`, and an atomic matching `/admins/{uid}` creation with `role == 'owner' && active == true`.
   - `/systemConfig/ownerSetup` is permanently immutable (`allow list, update, delete: if false`).
   - Operators may optionally set `INITIAL_OWNER_EMAIL` on the server to restrict which email can complete first-time setup via `POST /api/setup/verify-owner-email`.
3. **Role-Based Access Control (RBAC)**:
   - Roles are `owner`, `admin`, and `employee`, stored on `/admins/{uid}` with 9 explicit boolean permissions (`manageProducts`, `manageInventory`, `manageOrders`, `manageCustomers`, `manageCoupons`, `manageShipping`, `manageBanners`, `manageReports`, `manageTeam`).
   - Only active Owners (`isOwnerRole()`) or verified users redeeming a matching pending invitation (`adminInvites/{sha256(lowercaseEmail)}`) or the one-time owner bootstrap can create `/admins/{uid}`.
   - Owners cannot demote, deactivate, or delete themselves (prevents store lockout).
   - Non-owner managers with `manageTeam` can only invite/edit/revoke/delete `employee` accounts and cannot grant `manageTeam`.
4. **Email Invitation Security (`/adminInvites/{inviteKey}`)**:
   - Invite documents are keyed by the lowercase SHA-256 hex digest of the invited email.
   - An invitee can only `get` their own document (`existing().email == callerEmail()`) and atomically accept (`status: 'pending' -> 'accepted'`) with the exact `role` and `permissions` stored in the invite while creating `/admins/{uid}` in the same batch.
5. **Order Integrity & Line Item Price Verification**: Every order starts with `status == 'pending'`, `paymentMethod == 'cod'`, `paymentStatus == 'pending'`, `createdAt == request.time`, and `total == subtotal - discount + shippingFee`. Every `/orders/{orderId}/items/{itemId}` create verifies `unitPrice` matches `/products/{productId}.price`.
6. **PII Isolation & Schema Strictness**:
   - `/customers/{uid}` is readable strictly by the customer or staff with `manageCustomers`.
   - `/orders/{orderId}` is readable only by its owner (`customerUid == request.auth.uid`) or staff with `manageOrders` or `manageReports`. Guests cannot read or list `/orders`.
   - `/orderTracking/{trackingKey}` is non-PII, un-listable (`allow list: if false`), and keyed by SHA-256 of `orderNumber:normalizedPhone`.
   - Every write enforces `hasAll` + `hasOnly` and field size bounds.

## 2. Attack Payloads Denied by Firestore Rules
1. **Self-admin escalation**: Customer `PUT /admins/{customerUid}` with `{ role: 'owner' }` -> DENIED.
2. **Second owner bootstrap after lock**: Verified user attempting to overwrite or recreate `/systemConfig/ownerSetup` -> DENIED.
3. **Unverified email claim**: Sign in with `email_verified: false` -> DENIED on setup, invite redemption, and all admin paths.
4. **Invite role tampering**: Invitee accepting an `employee` invite while writing `role: 'owner'` or extra permissions to `/admins/{uid}` -> DENIED.
5. **Manager privilege escalation**: Employee with `manageTeam` editing an `admin`/`owner` or setting `manageTeam: true` on another employee -> DENIED.
6. **Owner self-lockout**: Owner setting own `active: false`, demoting own `role`, or deleting own `/admins/{uid}` -> DENIED.
7. **Guest listing orders**: Unauthenticated `LIST /orders` -> DENIED.
8. **Customer reading another customer's order**: `GET /orders/{otherOrderId}` -> DENIED.
9. **Tampered order total or item price**: Creating an order where `total != subtotal - discount + shippingFee` or `unitPrice != stored price` -> DENIED.
10. **Shadow field / forged timestamp**: Extra fields or `createdAt != request.time` -> DENIED.
11. **PII / coupon scraping**: Customer or unauthorized employee listing `/customers`, `/coupons`, `/expenses`, `/admins`, or `/adminInvites` -> DENIED.
12. **Revoked staff access**: Any member whose `/admins/{uid}.active` is `false` -> immediately DENIED on all admin reads/writes.

## 3. Automated Checks
- `src/shared/commerce.test.ts` tests phone validation, coupon caps, order math, status transitions, stock delta idempotency, tracking key determinism, CSV formula-injection neutralization, and URL safety.
- `src/shared/permissions.test.ts` tests role defaults, permission checks, target management guards, SHA-256 invite keys, email format validation, and normalization.
- `server.ts` provides `POST /api/orders/validate`, `GET /api/setup/config`, and `POST /api/setup/verify-owner-email`.
