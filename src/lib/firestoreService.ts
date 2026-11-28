import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { SEED_SCHEMES } from '../data/seedSchemes';
import {
  CitizenSessionRecord,
  DraftApplicationRecord,
  DraftApplicationSeed,
  LanguageCode,
  SchemeRecord,
  UserActivityRecord,
} from '../types/sarkari';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id-${Date.now()}`;
}

function clampStr(val: string | undefined | null, max: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.slice(0, max);
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function fetchSchemesOnce(): Promise<SchemeRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'schemes'));
    return snap.docs.map((d) => d.data() as SchemeRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schemes');
  }
}

export function subscribeSchemes(
  onData: (schemes: SchemeRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'schemes'),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as SchemeRecord);
      items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'schemes');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function seedSchemesCatalog(): Promise<number> {
  let count = 0;
  for (const scheme of SEED_SCHEMES) {
    const path = `schemes/${scheme.schemeId}`;
    try {
      await setDoc(doc(db, 'schemes', scheme.schemeId), {
        schemeId: sanitizeId(scheme.schemeId),
        name: clampStr(scheme.name, 120),
        category: scheme.category,
        ministry: clampStr(scheme.ministry, 120),
        benefitSummary: clampStr(scheme.benefitSummary, 240),
        benefitAmountInr: Number(scheme.benefitAmountInr) || 0,
        maxIncomeInr: Number(scheme.maxIncomeInr) || 0,
        maxLandHectares: Number(scheme.maxLandHectares) || 0,
        eligibilitySummary: clampStr(scheme.eligibilitySummary, 500),
        requiredDocuments: scheme.requiredDocuments.slice(0, 10).map((d) => clampStr(d, 160)),
        officialPortal: clampStr(scheme.officialPortal, 200),
        stateScope: clampStr(scheme.stateScope, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
  return count;
}

export function subscribeUserSessions(
  uid: string,
  onData: (sessions: CitizenSessionRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'sessions'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as CitizenSessionRecord);
      rows.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'sessions');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCitizenSession(
  uid: string,
  input: {
    sessionId?: string;
    language: LanguageCode;
    title: string;
    lastQuery: string;
    summary: string;
    matchedSchemeIds: string[];
    extractedFacts: string;
  }
): Promise<string> {
  const sessionId = sanitizeId(input.sessionId || `sess-${Date.now()}`);
  const path = `sessions/${sessionId}`;
  try {
    if (input.sessionId) {
      await updateDoc(doc(db, 'sessions', sessionId), {
        language: input.language,
        title: clampStr(input.title, 160, 'Citizen Consultation'),
        lastQuery: clampStr(input.lastQuery, 1000, 'Scheme inquiry'),
        summary: clampStr(input.summary, 2000),
        matchedSchemeIds: input.matchedSchemeIds.slice(0, 10).map((s) => clampStr(s, 64)),
        extractedFacts: clampStr(input.extractedFacts, 2000),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'sessions', sessionId), {
        sessionId,
        userId: sanitizeId(uid),
        language: input.language,
        title: clampStr(input.title, 160, 'Citizen Consultation'),
        lastQuery: clampStr(input.lastQuery, 1000, 'Scheme inquiry'),
        summary: clampStr(input.summary, 2000),
        matchedSchemeIds: input.matchedSchemeIds.slice(0, 10).map((s) => clampStr(s, 64)),
        extractedFacts: clampStr(input.extractedFacts, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, input.sessionId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function subscribeUserApplications(
  uid: string,
  onData: (apps: DraftApplicationRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'applications'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as DraftApplicationRecord);
      rows.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'applications');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createDraftApplication(
  uid: string,
  seed: DraftApplicationSeed,
  language: LanguageCode
): Promise<string> {
  const applicationId = sanitizeId(`app-${seed.schemeId}-${Date.now()}`);
  const path = `applications/${applicationId}`;
  try {
    await setDoc(doc(db, 'applications', applicationId), {
      applicationId,
      userId: sanitizeId(uid),
      schemeId: sanitizeId(seed.schemeId),
      schemeName: clampStr(seed.schemeName, 140, 'Government Scheme'),
      applicantName: clampStr(seed.applicantName, 120, 'Citizen Applicant'),
      state: clampStr(seed.state, 80, 'Maharashtra'),
      district: clampStr(seed.district, 80, ''),
      annualIncomeInr: Math.max(0, Number(seed.annualIncomeInr) || 0),
      landHectares: Math.max(0, Number(seed.landHectares) || 0),
      category: clampStr(seed.category, 60, 'General'),
      language,
      status: 'draft',
      documentChecklist: seed.documentChecklist.slice(0, 12).map((d) => clampStr(d, 160)),
      notes: clampStr(seed.notes, 1000, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return applicationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDraftApplication(
  applicationId: string,
  patch: Partial<
    Pick<
      DraftApplicationRecord,
      | 'applicantName'
      | 'state'
      | 'district'
      | 'annualIncomeInr'
      | 'landHectares'
      | 'category'
      | 'language'
      | 'status'
      | 'documentChecklist'
      | 'notes'
    >
  >
): Promise<void> {
  const cleanId = sanitizeId(applicationId);
  const path = `applications/${cleanId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.applicantName !== undefined) payload.applicantName = clampStr(patch.applicantName, 120, 'Citizen Applicant');
    if (patch.state !== undefined) payload.state = clampStr(patch.state, 80, 'India');
    if (patch.district !== undefined) payload.district = clampStr(patch.district, 80, '');
    if (patch.annualIncomeInr !== undefined) payload.annualIncomeInr = Math.max(0, Number(patch.annualIncomeInr) || 0);
    if (patch.landHectares !== undefined) payload.landHectares = Math.max(0, Number(patch.landHectares) || 0);
    if (patch.category !== undefined) payload.category = clampStr(patch.category, 60, 'General');
    if (patch.language !== undefined) payload.language = patch.language;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.documentChecklist !== undefined) {
      payload.documentChecklist = patch.documentChecklist.slice(0, 12).map((d) => clampStr(d, 160));
    }
    if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 1000, '');

    await updateDoc(doc(db, 'applications', cleanId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeDraftApplication(applicationId: string): Promise<void> {
  const cleanId = sanitizeId(applicationId);
  const path = `applications/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'applications', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordUserActivity(input: {
  uid: string;
  displayName: string;
  email: string;
  language: LanguageCode;
  incrementConsultations?: boolean;
}): Promise<void> {
  const cleanUid = sanitizeId(input.uid);
  const path = `user_activity/${cleanUid}`;
  const docRef = doc(db, 'user_activity', cleanUid);
  try {
    const snap = await getDoc(docRef);
    const safeName = clampStr(input.displayName, 120, 'Citizen User');
    const safeEmail = clampStr(input.email, 160, 'unknown@example.com');
    if (snap.exists()) {
      const current = snap.data() as Partial<UserActivityRecord>;
      const nextCount = Math.min(
        100000,
        (Number(current.consultationsCount) || 0) + (input.incrementConsultations ? 1 : 0)
      );
      await updateDoc(docRef, {
        displayName: safeName,
        language: input.language,
        consultationsCount: nextCount,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        userId: cleanUid,
        displayName: safeName,
        email: safeEmail,
        language: input.language,
        consultationsCount: input.incrementConsultations ? 1 : 0,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeAllUserActivity(
  onData: (users: UserActivityRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'user_activity'),
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as UserActivityRecord);
      rows.sort((a, b) => toMillis(b.lastActiveAt) - toMillis(a.lastActiveAt));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'user_activity');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllSessionsAdmin(
  onData: (sessions: CitizenSessionRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'sessions'),
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as CitizenSessionRecord);
      rows.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'sessions');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllApplicationsAdmin(
  onData: (apps: DraftApplicationRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'applications'),
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as DraftApplicationRecord);
      rows.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'applications');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
