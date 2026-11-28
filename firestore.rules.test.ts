/**
 * Verification specification test cases for Sarkari Saathi Firestore security rules.
 * Maps each of the Dirty Dozen adversarial payloads in security_spec.md to expected PERMISSION_DENIED outcomes.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated scheme creation', path: '/schemes/fake-scheme', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Non-admin scheme tampering', path: '/schemes/pm-kisan', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email admin spoof', path: '/schemes/pm-kisan', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection on session', path: '/sessions/s1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Session identity spoofing', path: '/sessions/s2', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Unbounded cross-user session list', path: '/sessions', op: 'list', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Orphaned application create', path: '/applications/a1', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Cross-user PII read', path: '/applications/b1', op: 'get', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Path ID poisoning', path: '/applications/invalid/../id', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client timestamp forgery', path: '/sessions/s3', op: 'create', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Terminal submitted status revert', path: '/applications/a1', op: 'update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Value poisoning on documentChecklist', path: '/applications/a1', op: 'update', expected: 'PERMISSION_DENIED' },
];
