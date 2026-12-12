# Security Specification — CetakHitung Cloud Sync

## 1. Data Invariants
1. **Shared Master Config Singleton (`/app_config/master_prices`)**:
   - Only document ID `master_prices` is permitted inside `/app_config/{configId}`.
   - Read (`get`) is allowed for all visitors so anyone opening the shared app URL receives the latest master price configuration (machines, papers, finishing rates, add-ons). `list` is explicitly denied.
   - Only verified Admins (`request.auth.token.email_verified == true` and either bootstrapped owner `artdofar@gmail.com` or an existing `/admins/{uid}` record) can create or update `/app_config/master_prices`. Delete is denied to prevent wiping live pricing.
   - Optimistic concurrency invariant: `create` must start at `version == 1`; every `update` must strictly satisfy `incoming().version == existing().version + 1` so simultaneous multi-device edits cannot silently clobber each other.
   - Immutable fields: `createdByUid` and `createdAt` must never change after creation.
   - Temporal integrity: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
   - Bounded arrays: `papers` (1..250 maps), `machines` (1..50 maps), `addOnPresets` (0..60 maps).
2. **Shared Master Presets (`/master_presets/{presetId}`)**:
   - Document ID must pass `isValidId(presetId)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
   - Shared presets must have `isPublic == true` to be read or listed by team members; `allow list` enforces `resource.data.isPublic == true` directly in rules.
   - Only verified Admins can create, update, or delete presets, with strict identity (`createdByUid == request.auth.uid`, `updatedByUid == request.auth.uid`), server timestamps, and exact allowlisted keys.
3. **Admin Registry (`/admins/{adminUid}`)**:
   - Only verified Admins can read, create, or delete admin role documents; no self-escalation is permitted.
   - `role` is strictly `'admin'`; `grantedByUid == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Write to Master Config**: Anonymous user attempts `setDoc('/app_config/master_prices', ...)`.
2. **Non-Admin Authenticated Write**: Verified regular user (`staff@example.com`, not in `/admins`) attempts `updateDoc('/app_config/master_prices', ...)`.
3. **Unverified Admin Email Spoof**: User with email `artdofar@gmail.com` but `email_verified: false` attempts write to `/app_config/master_prices`.
4. **Shadow Field Injection on Master Config**: Admin includes extra ghost field `isSuperAdmin: true` on `create` or `update` of `/app_config/master_prices`.
5. **Version Replay / Concurrent Clobber**: Admin sends `version: existing.version` (or `version: existing.version + 5`) instead of `existing.version + 1` during update.
6. **Immutable Field Tampering**: Admin attempts to modify `createdByUid` or `createdAt` on `/app_config/master_prices`.
7. **Forged Client Timestamp**: Admin supplies a client Date instead of `request.time` (`serverTimestamp()`) for `updatedAt`.
8. **ID Poisoning**: Admin attempts to create `/app_config/evil_doc` (not `master_prices`) or `/master_presets/bad$id!!` with invalid characters or length > 128.
9. **Resource Exhaustion / Oversized String**: Admin attempts to write `companyName` with length > 160 characters or `machines` array of 0 items / > 50 items.
10. **Value Poisoning on Update**: Admin updates whitelisted field `machines` with a string `"oliver"` instead of a list of maps.
11. **Self-Role Escalation**: Verified non-admin user attempts `setDoc('/admins/' + uid, { role: 'admin', ... })`.
12. **Unscoped Private Preset Scrape**: Anonymous or non-admin user attempts `list` on `/master_presets` without filtering `where('isPublic', '==', true)` when a non-public doc exists or attempts `list` on `/app_config` or `/admins`.
