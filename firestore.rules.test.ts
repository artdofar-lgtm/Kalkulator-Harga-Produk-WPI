/**
 * Phase 0 Security Rules Specification Tests (Dirty Dozen Payloads)
 *
 * Documents the 12 adversarial payloads that must return PERMISSION_DENIED
 * against firestore.rules for /app_config, /master_presets, and /admins.
 */

export interface SecurityRuleTestCase {
  id: string;
  pillar: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: {
    uid: string | null;
    email?: string;
    emailVerified?: boolean;
    inAdminsCollection?: boolean;
  };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityRuleTestCase[] = [
  {
    id: 'DD-01-unauth-master-write',
    pillar: 'Authentication Gate',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: null },
    payload: { companyName: 'Hacked Print', version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02-non-admin-master-write',
    pillar: 'Tiered Identity Logic',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'user_staff_1', email: 'staff@example.com', emailVerified: true },
    payload: { companyName: 'Unauthorized Edit', version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03-unverified-admin-email-spoof',
    pillar: 'Email Spoofing Protection',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'spoof_uid', email: 'artdofar@gmail.com', emailVerified: false },
    payload: { companyName: 'Spoofed Admin', version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04-shadow-field-injection',
    pillar: 'Anti-Update-Gap / Strict Keys',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { companyName: 'Valid', version: 2, ghostField: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05-version-clobber-replay',
    pillar: 'Optimistic Concurrency Guard',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { version: 1 }, // Must strictly be existing.version + 1
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06-immutable-created-by-tamper',
    pillar: 'Immortal Field Rule',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { createdByUid: 'other_uid', version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07-forged-client-timestamp',
    pillar: 'Temporal Integrity',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { updatedAt: '2020-01-01T00:00:00Z', version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08-path-id-poisoning',
    pillar: 'Path Variable Hardening',
    path: '/master_presets/invalid$id!with*spaces',
    operation: 'create',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { name: 'Injected ID', isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09-oversized-string-exhaustion',
    pillar: 'Mandatory Size Enforcement',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { companyName: 'A'.repeat(500), version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10-value-poisoning-wrong-type',
    pillar: 'Total Array Guarding',
    path: '/app_config/master_prices',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'artdofar@gmail.com', emailVerified: true },
    payload: { machines: 'not-a-list', version: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11-self-role-escalation',
    pillar: 'RBAC Privilege Escalation Guard',
    path: '/admins/attacker_uid',
    operation: 'create',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', emailVerified: true },
    payload: { role: 'admin', displayName: 'Attacker', grantedByUid: 'attacker_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12-unscoped-collection-list',
    pillar: 'Secure List Queries',
    path: '/app_config',
    operation: 'list',
    actor: { uid: 'user_staff_1', email: 'staff@example.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
];
