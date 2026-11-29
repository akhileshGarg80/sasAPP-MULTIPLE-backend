# Firestore Security Specification

## Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read or created by the authenticated user whose `request.auth.uid == userId`, with `role` restricted to `'user'` or `'developer'` on creation (never `'admin'`), and immutable `uid` / `createdAt`.
2. An `Application` document at `/applications/{appId}` requires `ownerUid == request.auth.uid`, valid `redirectUris` array (`size() <= 10`), and verified email (`request.auth.token.email_verified == true`).
3. An `ApiKey` document at `/apiKeys/{keyId}` requires `ownerUid == request.auth.uid`, an existing parent `/applications/{appId}` owned by the same user, and immutable `keyId`, `appId`, `ownerUid`, `prefix`.
4. An `AuditLog` document at `/auditLogs/{logId}` is append-only for the authenticated `actorUid == request.auth.uid` and cannot be updated or deleted by clients.

## Dirty Dozen Adversarial Payloads
1. Self-assigned admin role on `/users/{uid}` create (`role: "admin"`).
2. Cross-user profile read (`GET /users/other_uid`).
3. Shadow field injection on `/users/{uid}` update (`isVerified: true`).
4. Cross-tenant application creation (`ownerUid: "victim_uid"`).
5. Unbounded array injection on `/applications/{appId}` (`redirectUris` > 10 items).
6. Oversized string ID injection (`appId` > 128 chars).
7. Non-matching ownerUid mutation on `/applications/{appId}` update.
8. Revoked application reactivation without owner check.
9. Orphaned `/apiKeys/{keyId}` creation pointing to non-existent `appId`.
10. Modifying immutable `prefix` on `/apiKeys/{keyId}` update.
11. Unverified email write attempt (`email_verified: false`).
12. Tampering or deleting `/auditLogs/{logId}`.
