import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { DEFAULT_MASTER_CONFIG } from '../data/masterDefaults';
import {
  AddOnPreset,
  MasterPriceConfig,
  OffsetMachine,
  PaperGrade,
  SavedMasterPreset,
} from '../types/printing';
import { db, handleFirestoreError, OperationType } from './firebase';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'artdofar@gmail.com';
export const MASTER_CONFIG_COLLECTION = 'app_config';
export const MASTER_CONFIG_DOC_ID = 'master_prices';
export const MASTER_PRESETS_COLLECTION = 'master_presets';
export const ADMINS_COLLECTION = 'admins';
export const ADMIN_EMAILS_COLLECTION = 'admin_emails';

export interface CloudMasterSnapshot {
  config: MasterPriceConfig;
  version: number;
  updatedByName: string;
  updatedAtIso: string | null;
}

export interface AdminEmailRecord {
  email: string;
  label: string;
  createdAtIso: string | null;
}

const VALID_EMAIL_REGEX = /^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeEmailKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailAddress(raw: string): boolean {
  const clean = normalizeEmailKey(raw);
  return clean.length >= 5 && clean.length <= 120 && VALID_EMAIL_REGEX.test(clean);
}

export function formatCloudErrorMessage(error: unknown, userEmail?: string | null): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    if (userEmail) {
      return `Akun ${userEmail} belum memiliki izin Admin/Editor Cloud. Masuk dengan akun Admin utama (${BOOTSTRAPPED_ADMIN_EMAIL}) atau minta Admin menambahkan email Anda di menu Acuan Harga → 10. Simpan & Daftar Acuan.`;
    }
    return `Akses tulis ke Cloud ditolak. Pastikan Anda masuk dengan akun Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) atau email Tim Editor yang terdaftar.`;
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Koneksi internet ke database Cloud terputus. Periksa jaringan lalu klik Simpan & Terapkan ke Semua User lagi.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Batas kuota harian database Cloud sedang penuh. Coba lagi beberapa saat nanti.';
  }
  return 'Gagal menyimpan perubahan ke Cloud. Pastikan koneksi stabil dan Anda masuk dengan akun Admin/Editor.';
}

export class CloudVersionConflictError extends Error {
  latestVersion: number;
  latestConfig: MasterPriceConfig;
  updatedByName: string;
  updatedAtIso: string | null;

  constructor(info: {
    latestVersion: number;
    latestConfig: MasterPriceConfig;
    updatedByName: string;
    updatedAtIso: string | null;
  }) {
    super(
      `Acuan Harga di Cloud baru saja diperbarui oleh ${info.updatedByName || 'sesi lain'} (Versi #${info.latestVersion}). Muat versi terbaru atau pilih Timpa Paksa.`
    );
    this.name = 'CloudVersionConflictError';
    this.latestVersion = info.latestVersion;
    this.latestConfig = info.latestConfig;
    this.updatedByName = info.updatedByName;
    this.updatedAtIso = info.updatedAtIso;
  }
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value : fallback;
  return str.slice(0, maxLen);
}

function safeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function timestampToIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof (value as any)?.toDate === 'function') {
    try {
      return (value as any).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (typeof value === 'string') return value;
  return null;
}

/**
 * Strips undefined values and enforces exact firebase-blueprint.json bounds
 * so Firestore writes never fail schema validation or exceed size constraints.
 */
export function sanitizeMasterConfigForCloud(config: MasterPriceConfig): MasterPriceConfig {
  const rawPapers = Array.isArray(config.papers) && config.papers.length > 0
    ? config.papers
    : DEFAULT_MASTER_CONFIG.papers;

  const papers: PaperGrade[] = rawPapers.slice(0, 250).map((p, idx) => {
    const cleanVariants = (Array.isArray(p.variants) ? p.variants : [])
      .filter((v) => v && safeNumber(v.planoW, 0) > 0 && safeNumber(v.planoH, 0) > 0)
      .slice(0, 20)
      .map((v, vIdx) => ({
        id: clampString(v.id || `v-${vIdx}`, 60),
        label: clampString(v.label || `${v.planoW}×${v.planoH}`, 60),
        planoW: Math.max(1, safeNumber(v.planoW, 65)),
        planoH: Math.max(1, safeNumber(v.planoH, 100)),
        pricePerPlano: Math.max(0, Math.round(safeNumber(v.pricePerPlano, 0))),
        isStandardMatrix: Boolean(v.isStandardMatrix),
      }));

    const grade: PaperGrade = {
      id: clampString(p.id || `paper-${idx}`, 80),
      name: clampString(p.name || 'Kertas', 120),
      group: p.group || 'Khusus & Stiker',
      gsm: Math.max(10, Math.round(safeNumber(p.gsm, 250))),
      suitableFor: p.suitableFor || 'both',
      variants:
        cleanVariants.length > 0
          ? cleanVariants
          : [
              {
                id: '65x100',
                label: '65×100',
                planoW: 65,
                planoH: 100,
                pricePerPlano: 2500,
                isStandardMatrix: true,
              },
            ],
    };
    if (p.preLaminated) {
      grade.preLaminated = true;
    }
    return grade;
  });

  const rawMachines = Array.isArray(config.machines) && config.machines.length > 0
    ? config.machines
    : DEFAULT_MASTER_CONFIG.machines;

  const machines: OffsetMachine[] = rawMachines.slice(0, 50).map((m, idx) => ({
    id: clampString(m.id || `machine-${idx}`, 80),
    name: clampString(m.name || m.shortName || 'Mesin Offset', 120),
    shortName: clampString(m.shortName || m.name || 'Mesin', 80),
    maxPrintW: Math.max(5, safeNumber(m.maxPrintW, 46)),
    maxPrintH: Math.max(5, safeNumber(m.maxPrintH, 64)),
    minPrintW: Math.max(1, safeNumber(m.minPrintW, 18)),
    minPrintH: Math.max(1, safeNumber(m.minPrintH, 25)),
    gripperCm: Math.max(0, safeNumber(m.gripperCm, 1.2)),
    platePrice: Math.max(0, Math.round(safeNumber(m.platePrice, 75000))),
    basePrintCost: Math.max(0, Math.round(safeNumber(m.basePrintCost, 280000))),
    baseRuns: Math.max(1, Math.round(safeNumber(m.baseRuns, 2000))),
    extraRunCostPer1000: Math.max(0, Math.round(safeNumber(m.extraRunCostPer1000, 140000))),
    standardWasteSheets: Math.max(0, Math.round(safeNumber(m.standardWasteSheets, 130))),
  }));

  const finishing = { ...DEFAULT_MASTER_CONFIG.finishing };
  if (config.finishing && typeof config.finishing === 'object') {
    for (const key of Object.keys(finishing) as (keyof typeof finishing)[]) {
      const val = (config.finishing as any)[key];
      if (val !== undefined && Number.isFinite(Number(val))) {
        finishing[key] = Number(val);
      }
    }
  }

  const rawAddOns = Array.isArray(config.addOnPresets) ? config.addOnPresets : [];
  const addOnPresets: AddOnPreset[] = rawAddOns.slice(0, 60).map((a, idx) => {
    const item: AddOnPreset = {
      id: clampString(a.id || `addon-${idx}`, 80),
      name: clampString(a.name || 'Tambahan', 120),
      pricingMode: a.pricingMode === 'per_pcs' ? 'per_pcs' : 'flat',
      defaultPrice: Math.max(0, Math.round(safeNumber(a.defaultPrice, 0))),
    };
    if (a.description && a.description.trim()) {
      item.description = clampString(a.description.trim(), 200);
    }
    return item;
  });

  return {
    companyName: clampString(config.companyName, 160, DEFAULT_MASTER_CONFIG.companyName),
    companyAddress: clampString(config.companyAddress, 300, DEFAULT_MASTER_CONFIG.companyAddress),
    companyPhone: clampString(config.companyPhone, 60, DEFAULT_MASTER_CONFIG.companyPhone),
    companyEmail: clampString(config.companyEmail, 120, DEFAULT_MASTER_CONFIG.companyEmail),
    defaultLeadTime: clampString(config.defaultLeadTime, 200, DEFAULT_MASTER_CONFIG.defaultLeadTime),
    defaultPaymentTerms: clampString(
      config.defaultPaymentTerms,
      240,
      DEFAULT_MASTER_CONFIG.defaultPaymentTerms
    ),
    papers,
    machines,
    finishing,
    addOnPresets,
  };
}

export function normalizeCloudMasterConfig(data: Record<string, any>): MasterPriceConfig {
  return sanitizeMasterConfigForCloud({
    companyName: data.companyName ?? DEFAULT_MASTER_CONFIG.companyName,
    companyAddress: data.companyAddress ?? DEFAULT_MASTER_CONFIG.companyAddress,
    companyPhone: data.companyPhone ?? DEFAULT_MASTER_CONFIG.companyPhone,
    companyEmail: data.companyEmail ?? DEFAULT_MASTER_CONFIG.companyEmail,
    defaultLeadTime: data.defaultLeadTime ?? DEFAULT_MASTER_CONFIG.defaultLeadTime,
    defaultPaymentTerms: data.defaultPaymentTerms ?? DEFAULT_MASTER_CONFIG.defaultPaymentTerms,
    papers: Array.isArray(data.papers) && data.papers.length > 0 ? data.papers : DEFAULT_MASTER_CONFIG.papers,
    machines: Array.isArray(data.machines) && data.machines.length > 0 ? data.machines : DEFAULT_MASTER_CONFIG.machines,
    finishing: {
      ...DEFAULT_MASTER_CONFIG.finishing,
      ...(data.finishing && typeof data.finishing === 'object' ? data.finishing : {}),
    },
    addOnPresets: Array.isArray(data.addOnPresets)
      ? data.addOnPresets
      : DEFAULT_MASTER_CONFIG.addOnPresets,
  });
}

export async function checkIsCloudAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  const emailLower = user.email ? normalizeEmailKey(user.email) : '';
  if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }

  // Check UID admin registry first
  try {
    const uidSnap = await getDoc(doc(db, ADMINS_COLLECTION, user.uid));
    if (uidSnap.exists()) return true;
  } catch {
    // Non-fatal: continue to check email allowlist
  }

  // Check team editor email allowlist (/admin_emails/{email})
  if (emailLower && isValidEmailAddress(emailLower)) {
    const emailPath = `${ADMIN_EMAILS_COLLECTION}/${emailLower}`;
    try {
      const emailSnap = await getDoc(doc(db, ADMIN_EMAILS_COLLECTION, emailLower));
      return emailSnap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, emailPath);
    }
  }

  return false;
}

export async function fetchLatestCloudMasterConfig(): Promise<CloudMasterSnapshot | null> {
  const path = `${MASTER_CONFIG_COLLECTION}/${MASTER_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, MASTER_CONFIG_COLLECTION, MASTER_CONFIG_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    return {
      config: normalizeCloudMasterConfig(data),
      version: Math.max(1, Math.round(safeNumber(data.version, 1))),
      updatedByName: clampString(data.updatedByName, 120, 'Admin'),
      updatedAtIso: timestampToIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeCloudMasterConfig(
  onData: (snapshot: CloudMasterSnapshot) => void,
  onNotInitialized: () => void,
  onError: (err: Error) => void
): () => void {
  const path = `${MASTER_CONFIG_COLLECTION}/${MASTER_CONFIG_DOC_ID}`;
  const ref = doc(db, MASTER_CONFIG_COLLECTION, MASTER_CONFIG_DOC_ID);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onNotInitialized();
        return;
      }
      const data = snap.data() || {};
      const config = normalizeCloudMasterConfig(data);
      const version = Math.max(1, Math.round(safeNumber(data.version, 1)));
      const updatedByName = clampString(data.updatedByName, 120, 'Admin');
      const updatedAtIso = timestampToIso(data.updatedAt);
      onData({ config, version, updatedByName, updatedAtIso });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Publishes Acuan Harga atomically using a Firestore transaction + monotonic version check
 * so multiple simultaneous users/tabs never silently overwrite each other.
 */
export async function publishMasterConfigToCloud(
  config: MasterPriceConfig,
  user: User,
  expectedVersion: number | null,
  forceOverwrite = false
): Promise<CloudMasterSnapshot> {
  const path = `${MASTER_CONFIG_COLLECTION}/${MASTER_CONFIG_DOC_ID}`;
  const ref = doc(db, MASTER_CONFIG_COLLECTION, MASTER_CONFIG_DOC_ID);
  const sanitized = sanitizeMasterConfigForCloud(config);
  const updatedByName = clampString(
    user.displayName || user.email || 'Admin',
    120,
    'Admin'
  );

  try {
    const resultVersion = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          ...sanitized,
          version: 1,
          createdByUid: user.uid,
          updatedByUid: user.uid,
          updatedByName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return 1;
      }

      const existingData = snap.data() || {};
      const currentVersion = Math.max(1, Math.round(safeNumber(existingData.version, 1)));

      if (!forceOverwrite && expectedVersion !== null && currentVersion !== expectedVersion) {
        throw new CloudVersionConflictError({
          latestVersion: currentVersion,
          latestConfig: normalizeCloudMasterConfig(existingData),
          updatedByName: clampString(existingData.updatedByName, 120, 'Admin'),
          updatedAtIso: timestampToIso(existingData.updatedAt),
        });
      }

      const nextVersion = currentVersion + 1;
      tx.update(ref, {
        ...sanitized,
        version: nextVersion,
        updatedByUid: user.uid,
        updatedByName,
        updatedAt: serverTimestamp(),
      });
      return nextVersion;
    });

    return {
      config: sanitized,
      version: resultVersion,
      updatedByName,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof CloudVersionConflictError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCloudPresets(
  onPresets: (presets: SavedMasterPreset[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = MASTER_PRESETS_COLLECTION;
  const q = query(
    collection(db, MASTER_PRESETS_COLLECTION),
    where('isPublic', '==', true),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SavedMasterPreset[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data() || {};
        const savedAt =
          timestampToIso(d.updatedAt) ||
          timestampToIso(d.createdAt) ||
          new Date().toISOString();
        return {
          id: docSnap.id,
          name: clampString(d.name, 120, 'Profil Acuan'),
          note: d.note ? clampString(d.note, 240) : undefined,
          savedAt,
          config: normalizeCloudMasterConfig(d.config || {}),
        };
      });
      list.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
      onPresets(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createCloudPreset(
  presetId: string,
  name: string,
  note: string,
  config: MasterPriceConfig,
  user: User
): Promise<void> {
  const safeId = presetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `mp-${Date.now()}`;
  const path = `${MASTER_PRESETS_COLLECTION}/${safeId}`;
  const ref = doc(db, MASTER_PRESETS_COLLECTION, safeId);
  const sanitizedConfig = sanitizeMasterConfigForCloud(config);

  try {
    await setDoc(ref, {
      name: clampString(name.trim() || 'Profil Acuan', 120),
      note: clampString(note.trim(), 240),
      isPublic: true,
      config: sanitizedConfig,
      createdByUid: user.uid,
      updatedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudPreset(
  presetId: string,
  name: string,
  note: string,
  config: MasterPriceConfig,
  user: User
): Promise<void> {
  const path = `${MASTER_PRESETS_COLLECTION}/${presetId}`;
  const ref = doc(db, MASTER_PRESETS_COLLECTION, presetId);
  const sanitizedConfig = sanitizeMasterConfigForCloud(config);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          name: clampString(name.trim() || 'Profil Acuan', 120),
          note: clampString(note.trim(), 240),
          isPublic: true,
          config: sanitizedConfig,
          createdByUid: user.uid,
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      }
      tx.update(ref, {
        name: clampString(name.trim() || 'Profil Acuan', 120),
        note: clampString(note.trim(), 240),
        config: sanitizedConfig,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPreset(presetId: string): Promise<void> {
  const path = `${MASTER_PRESETS_COLLECTION}/${presetId}`;
  try {
    await deleteDoc(doc(db, MASTER_PRESETS_COLLECTION, presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAdminEmails(
  onEmails: (records: AdminEmailRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = ADMIN_EMAILS_COLLECTION;
  const q = query(
    collection(db, ADMIN_EMAILS_COLLECTION),
    where('role', '==', 'admin'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: AdminEmailRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data() || {};
        return {
          email: clampString(d.email || docSnap.id, 120),
          label: clampString(d.label, 120),
          createdAtIso: timestampToIso(d.createdAt),
        };
      });
      list.sort((a, b) => a.email.localeCompare(b.email));
      onEmails(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addAdminEmail(
  rawEmail: string,
  rawLabel: string,
  user: User
): Promise<string> {
  const email = normalizeEmailKey(rawEmail);
  if (!isValidEmailAddress(email)) {
    throw new Error('Format alamat email Google tidak valid (contoh: tim.admin@gmail.com).');
  }
  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error(`${BOOTSTRAPPED_ADMIN_EMAIL} sudah terdaftar permanen sebagai Admin Utama.`);
  }

  const path = `${ADMIN_EMAILS_COLLECTION}/${email}`;
  const ref = doc(db, ADMIN_EMAILS_COLLECTION, email);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(`Email ${email} sudah terdaftar sebagai Tim Editor Cloud.`);
    }
    await setDoc(ref, {
      email,
      label: clampString(rawLabel.trim() || 'Tim Editor', 120),
      role: 'admin',
      grantedByUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return email;
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('sudah terdaftar')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminEmail(rawEmail: string): Promise<void> {
  const email = normalizeEmailKey(rawEmail);
  const path = `${ADMIN_EMAILS_COLLECTION}/${email}`;
  try {
    await deleteDoc(doc(db, ADMIN_EMAILS_COLLECTION, email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
