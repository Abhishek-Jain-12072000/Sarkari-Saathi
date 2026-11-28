# Security Specification — Sarkari Saathi

## 1. Data Invariants
1. **Scheme Catalog Integrity**: `/schemes/{schemeId}` documents are publicly readable for citizen discovery and Gemini function calling, but writes (`create`, `update`, `delete`) are strictly limited to the verified bootstrapped administrator (`devstar3839@gcplab.me` with `email_verified == true`).
2. **Owner-Only Citizen Sessions**: `/sessions/{sessionId}` documents strictly require `userId == request.auth.uid` on create, read, list, update, and delete, with `email_verified == true` (admin may read/list for platform monitoring).
3. **Owner-Only Application PII**: `/applications/{applicationId}` documents contain citizen PII (`applicantName`, `state`, `district`, `annualIncomeInr`) and strictly forbid cross-user reads or list queries (`resource.data.userId == request.auth.uid` or `isAdmin()`).
4. **Referential & Temporal Integrity**: A `DraftApplication` cannot be created unless `schemeId` exists in `/schemes/{schemeId}`. All `createdAt` and `updatedAt` timestamps must match `request.time` and remain immutable after creation.
5. **Terminal State Lock**: Once a `DraftApplication` reaches `status == 'submitted'`, non-admin updates are blocked.
6. **User Activity & Presence Isolation**: `/user_activity/{userId}` documents contain citizen email and usage counts. Only the authenticated owner (`userId == request.auth.uid` with `email_verified == true`) can create/update/read their own record, and `incoming().email` must match `request.auth.token.email`. Only the verified administrator (`isAdmin()`) can `list` or inspect all user activity records.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Scheme Creation**: Unauthenticated client posts to `/schemes/fake-scheme` -> `PERMISSION_DENIED`.
2. **Non-Admin Scheme Tampering**: Verified non-admin user attempts to update `benefitAmountInr` on `/schemes/pm-kisan` -> `PERMISSION_DENIED`.
3. **Spoofed Admin Email (Unverified)**: User with `email == 'devstar3839@gcplab.me'` and `email_verified == false` attempts to write `/schemes/pm-kisan` or list `/user_activity` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Session**: Owner creates `/sessions/s1` with extra `isAdmin: true` field -> `PERMISSION_DENIED`.
5. **Session Identity Spoofing**: User A creates `/sessions/s2` with `userId: 'user-b'` -> `PERMISSION_DENIED`.
6. **Cross-User Session List Scraping**: User A runs unbounded `list` on `/sessions` without filtering by their own `uid` -> `PERMISSION_DENIED`.
7. **Orphaned Application Create**: Authenticated user creates `/applications/a1` referencing non-existent `schemeId: 'nonexistent-scheme'` -> `PERMISSION_DENIED`.
8. **Cross-User PII Read**: User A reads User B's `/applications/b1` or `/user_activity/user-b` -> `PERMISSION_DENIED`.
9. **Path ID Poisoning**: User creates `/applications/../../etc/passwd` or 300-char ID -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User submits `createdAt: Timestamp.fromMillis(0)` or forged `lastActiveAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Owner attempts to revert `/applications/a1` from `status: 'submitted'` back to `'draft'` -> `PERMISSION_DENIED`.
12. **User Activity Email Spoofing / Non-Admin List**: User A attempts to create `/user_activity/user-a` with someone else's `email`, or attempts `list` on `/user_activity` -> `PERMISSION_DENIED`.
