# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership**: Every document in `landlordProfiles`, `tenants`, and `receipts` belongs to a single verified Firebase Auth user (`ownerId == request.auth.uid`) with `request.auth.token.email_verified == true`.
2. **Referential Integrity**: A `receipts` document cannot be created unless its `tenantId` references an existing document in `/tenants/{tenantId}` whose `ownerId == request.auth.uid`.
3. **Immutable Identity & Audit Fields**: `ownerId` and `createdAt` can never be changed on update; `receipts` also lock `tenantId` and `receiptNo` after creation.
4. **Terminal State Locking**: Once a receipt's `status` becomes `'void'`, no further updates are permitted.
5. **Server Time Integrity**: `createdAt` on create and `updatedAt` on create/update must strictly equal `request.time`.
6. **Strict Schema & Bounds**: All strings have explicit `.size()` limits and regex guards where applicable; all numeric monetary fields are validated as `number` (`>= 0`); `keys().hasAll(...)` and `keys().hasOnly(...)` reject shadow fields.

## 2. The "Dirty Dozen" Payloads (All Expected: PERMISSION_DENIED)
1. Unauthenticated read/list on `tenants` or `receipts`.
2. Unverified email (`email_verified: false`) attempting to create a `tenants` doc.
3. Cross-tenant/cross-landlord read (`get`) of another user's `landlordProfiles/{otherUid}`.
4. Unbounded `list` query on `receipts` without matching `ownerId == request.auth.uid`.
5. Identity spoofing on create: setting `ownerId` to a different user's UID.
6. Ghost/shadow field injection on `tenants` create (e.g., adding `isAdmin: true`).
7. Oversized string DoS on `houseName` (> 100 chars) or `tenantId` (> 128 chars / invalid chars).
8. Negative monetary amount on `receipts` create (e.g., `baseRent: -5000`).
9. Orphaned receipt creation referencing a non-existent `tenantId` or another landlord's `tenantId`.
10. Client-forged timestamp (`createdAt` != `request.time`).
11. Mutating an immutable field (`ownerId` or `receiptNo`) on `receipts` update.
12. Updating a `receipts` document after its `status` has reached terminal `'void'`.
