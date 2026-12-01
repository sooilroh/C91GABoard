# C91GA Security Specification & Payload-First TDD

## 1. Data Invariants
1. **User Profile PII Isolation**: `/users/{userId}` contains `email` and `displayName` and is strictly readable/writable only by the owning verified user (`request.auth.uid == userId`) or the bootstrapped admin.
2. **Club Ownership & Membership**: `/clubs/{clubId}` can only be created by an authenticated verified user setting `ownerUid == request.auth.uid`. Access to `/clubs/{clubId}/rounds` and `/clubs/{clubId}/goals` requires active membership in `/clubs/{clubId}/members/{request.auth.uid}` or being the club owner / admin.
3. **No Self-Assigned Admin Role**: When joining `/clubs/{clubId}/members/{memberId}` via invite code, non-owners may only create their own membership doc (`memberId == request.auth.uid`) with `role == 'editor'` and a matching `inviteCodeUsed` verified against the parent club document.
4. **Strict Field & Type Whitelisting**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, bounded string lengths, and server-verified timestamps (`request.time`).
5. **Immutable Audit Fields**: `createdBy`, `createdAt`, and `ownerUid` cannot be modified after creation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read/write attempt on `/clubs/c91ga/rounds/r1` -> `PERMISSION_DENIED`
2. Unverified email (`email_verified: false`) attempting write on `/clubs/c91ga/rounds/r1` -> `PERMISSION_DENIED`
3. Shadow field injection (`{ ..., isAdmin: true }`) on `/users/{uid}` or `/clubs/c91ga/rounds/r1` -> `PERMISSION_DENIED`
4. Identity spoofing (`createdBy: "other-uid"`) when creating a round -> `PERMISSION_DENIED`
5. Self-assigned admin role (`role: "admin"`) when joining `/clubs/c91ga/members/{uid}` -> `PERMISSION_DENIED`
6. Wrong invite code (`inviteCodeUsed: "GUESS"`) when joining `/clubs/c91ga/members/{uid}` -> `PERMISSION_DENIED`
7. Oversized `courseName` (> 80 chars) or `note` (> 300 chars) -> `PERMISSION_DENIED`
8. Invalid path variable ID (`clubs/bad$id!...`) -> `PERMISSION_DENIED`
9. Client-forged `createdAt` or `updatedAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
10. Cross-user PII read (`get /users/another-uid`) -> `PERMISSION_DENIED`
11. Out-of-range golf score (`scores.kdw: 9999`) or malformed `date` (`"2026/11/08"`) -> `PERMISSION_DENIED`
12. Mutating immutable `createdBy` or `createdAt` during round update -> `PERMISSION_DENIED`
