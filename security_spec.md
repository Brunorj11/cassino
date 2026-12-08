# Security Specification — AurumPlay Platform

## 1. Data Invariants
1. **PII Isolation**: User email and phone reside exclusively in `/users/{userId}` and are readable only by the document owner or a verified administrator. Public player rankings use `/leaderboard/{userId}` which stores zero PII.
2. **Role Escalation Prevention**: Self-registration on `/users/{userId}` strictly enforces `role == 'player'` and `status == 'active'`. Only verified administrators can promote users to `affiliate`, `agent`, or `admin`.
3. **Admin Spoofing Prevention**: `isAdmin()` verifies `request.auth != null && request.auth.token.email_verified == true` before checking the `/admins/{uid}` document or the bootstrapped admin email.
4. **Immutable Ledgers**: `/virtual_transactions`, `/game_sessions`, and `/audit_logs` forbid client `update` and `delete`.
5. **Path Variable Hardening & Size Bounds**: Every single-document operation validates `isValidId()` (`^[a-zA-Z0-9_-]+$`, max 128 chars) and enforces strict `maxLength` and `keys().hasOnly()` checks.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps on created/updated documents must equal `request.time`, and `createdAt` is immutable on updates.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Promotion**: Creating `/users/{uid}` with `role: 'admin'`.
2. **Shadow Field Injection**: Updating `/users/{uid}` with extra field `isVipAdmin: true`.
3. **Unverified Admin Email Spoof**: Request with `email: 'bsvimports@gmail.com'` and `email_verified: false`.
4. **Cross-User PII Read**: Non-admin user reading `/users/{otherUid}`.
5. **Blanket User List Scraping**: Non-admin user querying `list` on `/users`.
6. **Wallet Balance Tampering by Another User**: User A updating `/virtual_wallets/{userB}`.
7. **Transaction Ledger Mutation**: Updating or deleting `/virtual_transactions/{txId}`.
8. **Game Session Tampering**: Updating `/game_sessions/{sessionId}` after creation.
9. **Unauthorized Catalog Modification**: Non-admin creating or modifying `/games/{gameId}`.
10. **Oversized Path ID Poisoning**: Creating a document with a 300-character ID or invalid `/` characters.
11. **Timestamp Forgery**: Creating `/audit_logs/{logId}` with backdated `createdAt`.
12. **Audit Log Deletion**: Any user attempting to delete `/audit_logs/{logId}`.
