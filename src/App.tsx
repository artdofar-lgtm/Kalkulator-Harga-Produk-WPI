import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalculatorInput,
  MasterPriceConfig,
  MasterPriceTab,
  OffsetMachine,
  ProductType,
  QuotationLineItem,
  SavedEstimate,
  SavedMasterPreset,
} from './types/printing';
import {
  DEFAULT_MASTER_CONFIG,
  EMPTY_CALCULATOR_INPUT,
  INITIAL_CALCULATOR_INPUT,
} from './data/masterDefaults';
import {
  buildSpecSummary,
  calculatePrice,
  getProductMeta,
} from './lib/calculator';
import { CalculatorWorkspace } from './components/CalculatorWorkspace';
import { PricingSummaryPanel } from './components/PricingSummaryPanel';
import { MasterPricesView } from './components/MasterPricesView';
import { QuotationBuilderView } from './components/QuotationBuilderView';
import { HistoryView } from './components/HistoryView';
import { User } from 'firebase/auth';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout as googleLogout,
} from './lib/googleAuth';
import {
  DEFAULT_SHEETS_SYNC_SETTINGS,
  extractSheetGid,
  extractSpreadsheetId,
  fetchPublicSheetValues,
  fetchPublishedWebSheetValues,
  fetchSheetValues,
  fetchSpreadsheetMetadata,
  isPublishedWebSheetUrl,
  parseCsvTextToRows,
  parsePapersFromSheetRows,
  pickPreferredSheetTab,
  SheetsSyncSettings,
  SheetTabInfo,
} from './lib/googleSheetsSync';
import {
  checkIsCloudAdmin,
  CloudMasterSnapshot,
  CloudVersionConflictError,
  createCloudPreset,
  deleteCloudPreset,
  publishMasterConfigToCloud,
  subscribeCloudMasterConfig,
  subscribeCloudPresets,
  updateCloudPreset,
} from './lib/cloudMasterSync';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import {
  AlertCircle,
  Calculator,
  Check,
  Clock,
  Cloud,
  CloudUpload,
  Database,
  FileSpreadsheet,
  FileText,
  Menu,
  RefreshCw,
  X,
} from 'lucide-react';

type ActivePage = 'calculator' | 'quotation' | 'master' | 'history';

const STORAGE_KEYS = {
  master: 'cetakhitung_master_v2',
  masterPresets: 'cetakhitung_master_presets_v1',
  history: 'cetakhitung_history_v2',
  quote: 'cetakhitung_quote_v2',
  sheetsSync: 'cetakhitung_sheets_sync_v1',
};

function loadMasterConfig(): MasterPriceConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.master);
    if (!raw) return DEFAULT_MASTER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<MasterPriceConfig>;
    let machines = parsed.machines?.length
      ? parsed.machines
      : DEFAULT_MASTER_CONFIG.machines;
    // Gently prepend Oliver 66 (46x64) if user still has the original 4 default machines
    const hasOliver66 = machines.some((m) => m.id === 'oliver-66');
    const isOldDefaultSet =
      machines.length === 4 &&
      machines.every((m) => ['gto-52', 'sm-52', 'sm-74', 'sm-102'].includes(m.id));
    if (!hasOliver66 && isOldDefaultSet) {
      machines = [DEFAULT_MASTER_CONFIG.machines[0], ...machines];
    }
    const mergedFinishing = {
      ...DEFAULT_MASTER_CONFIG.finishing,
      ...(parsed.finishing || {}),
    };
    if (parsed.finishing && parsed.finishing.pondBaseSheets === undefined) {
      mergedFinishing.pondBaseSheets = DEFAULT_MASTER_CONFIG.finishing.pondBaseSheets;
      if (
        mergedFinishing.pondMinDieCut === 150000 &&
        mergedFinishing.pondDieCutPer1000Sheets === 125000
      ) {
        mergedFinishing.pondMinDieCut = DEFAULT_MASTER_CONFIG.finishing.pondMinDieCut;
        mergedFinishing.pondDieCutPer1000Sheets =
          DEFAULT_MASTER_CONFIG.finishing.pondDieCutPer1000Sheets;
      }
    }
    return {
      ...DEFAULT_MASTER_CONFIG,
      ...parsed,
      finishing: mergedFinishing,
      papers: parsed.papers?.length ? parsed.papers : DEFAULT_MASTER_CONFIG.papers,
      machines,
      addOnPresets: parsed.addOnPresets ?? DEFAULT_MASTER_CONFIG.addOnPresets,
    };
  } catch {
    return DEFAULT_MASTER_CONFIG;
  }
}

function migrateLegacyInput(raw: Partial<CalculatorInput>): CalculatorInput {
  const legacyType = String(raw.productType || '');
  let productType: ProductType = INITIAL_CALCULATOR_INPUT.productType;
  if (
    legacyType === 'packaging_makanan' ||
    legacyType === 'packaging_souvenir' ||
    legacyType === 'brosur_flyer' ||
    legacyType === 'buku_katalog' ||
    legacyType === 'kalender' ||
    legacyType === 'map_folder'
  ) {
    productType = legacyType;
  } else if (legacyType === 'dus_catering' || legacyType === 'packaging_custom') {
    productType = 'packaging_makanan';
  } else if (legacyType === 'dus_tuck_end' || legacyType === 'paper_bag') {
    productType = 'packaging_souvenir';
  }

  const mergedFinishing = {
    ...INITIAL_CALCULATOR_INPUT.finishing,
    ...(raw.finishing || {}),
  };
  if (productType === 'packaging_makanan') {
    mergedFinishing.glueType = 'none';
  }

  return {
    ...INITIAL_CALCULATOR_INPUT,
    ...raw,
    productType,
    foodBoxStyle: raw.foodBoxStyle || 'tutup_full',
    souvenirStyle: raw.souvenirStyle || 'jinjing',
    souvenirHandleCm: raw.souvenirHandleCm ?? 6,
    souvenirTuckFlapCm: raw.souvenirTuckFlapCm ?? 2,
    printCopiesPerSheet: raw.printCopiesPerSheet ?? 1,
    finishing: mergedFinishing,
    selectedAddOnIds: raw.selectedAddOnIds || [],
  };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('calculator');
  const [masterTab, setMasterTab] = useState<MasterPriceTab>('papers');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [config, setConfig] = useState<MasterPriceConfig>(loadMasterConfig);
  const [input, setInput] = useState<CalculatorInput>(INITIAL_CALCULATOR_INPUT);
  const [resetCounter, setResetCounter] = useState(0);
  const [history, setHistory] = useState<SavedEstimate[]>(() =>
    loadJson<SavedEstimate[]>(STORAGE_KEYS.history, [])
  );
  const [quoteItems, setQuoteItems] = useState<QuotationLineItem[]>(() =>
    loadJson<QuotationLineItem[]>(STORAGE_KEYS.quote, [])
  );
  const [savedMasterPresets, setSavedMasterPresets] = useState<SavedMasterPreset[]>(() =>
    loadJson<SavedMasterPreset[]>(STORAGE_KEYS.masterPresets, [])
  );

  // Persistent Firebase Auth user (Cloud Sync & Admin access)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);

  // Shared Cloud Firestore state for Acuan Harga & Presets (isolated from per-user Calculator inputs!)
  const [cloudInitialized, setCloudInitialized] = useState(false);
  const [cloudVersion, setCloudVersion] = useState<number | null>(null);
  const [cloudUpdatedBy, setCloudUpdatedBy] = useState<string | null>(null);
  const [cloudUpdatedAt, setCloudUpdatedAt] = useState<string | null>(null);
  const [hasUnsavedCloudChanges, setHasUnsavedCloudChanges] = useState(false);
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [cloudConflictMessage, setCloudConflictMessage] = useState<string | null>(null);
  const [pendingRemoteSnapshot, setPendingRemoteSnapshot] =
    useState<CloudMasterSnapshot | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudMessage, setCloudMessage] = useState<string | null>(null);

  const hasUnsavedCloudChangesRef = useRef(false);
  useEffect(() => {
    hasUnsavedCloudChangesRef.current = hasUnsavedCloudChanges;
  }, [hasUnsavedCloudChanges]);

  // Google Sheets live sync state (Sheets OAuth access token stays strictly in memory via googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isGoogleAuthenticated, setIsGoogleAuthenticated] = useState(false);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [sheetsSettings, setSheetsSettings] = useState<SheetsSyncSettings>(() => ({
    ...DEFAULT_SHEETS_SYNC_SETTINGS,
    ...loadJson<Partial<SheetsSyncSettings>>(STORAGE_KEYS.sheetsSync, {}),
  }));
  const [availableSheetTabs, setAvailableSheetTabs] = useState<SheetTabInfo[]>([]);
  const [isLoadingSheetMeta, setIsLoadingSheetMeta] = useState(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [sheetSyncError, setSheetSyncError] = useState<string | null>(null);
  const [sheetSyncMessage, setSheetSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsub = initAuth(
      (user) => {
        setGoogleUser(user);
        setIsGoogleAuthenticated(true);
      },
      () => {
        setGoogleUser(null);
        setIsGoogleAuthenticated(false);
      },
      (fbUser) => {
        setFirebaseUser(fbUser);
      }
    );
    return () => unsub();
  }, []);

  // Resolve Admin privileges whenever Firebase user changes
  useEffect(() => {
    let active = true;
    if (!firebaseUser) {
      setIsCloudAdmin(false);
      return;
    }
    checkIsCloudAdmin(firebaseUser)
      .then((allowed) => {
        if (active) setIsCloudAdmin(allowed);
      })
      .catch(() => {
        if (active) setIsCloudAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  // Real-time subscription to shared Cloud Acuan Harga (/app_config/master_prices)
  useEffect(() => {
    const unsub = subscribeCloudMasterConfig(
      (snap) => {
        setCloudInitialized(true);
        setCloudVersion(snap.version);
        setCloudUpdatedBy(snap.updatedByName);
        setCloudUpdatedAt(snap.updatedAtIso);
        setCloudError(null);

        if (hasUnsavedCloudChangesRef.current) {
          // Do not wipe in-progress edits on Admin's screen; hold snapshot for explicit reload
          setPendingRemoteSnapshot(snap);
        } else {
          setConfig(snap.config);
          setPendingRemoteSnapshot(null);
          setCloudConflictMessage(null);
        }
      },
      () => {
        setCloudInitialized(false);
        setCloudVersion(null);
      },
      () => {
        setCloudError(
          'Koneksi ke database Cloud sedang terganggu. Aplikasi tetap berjalan memakai data lokal terbaru.'
        );
      }
    );
    return () => unsub();
  }, []);

  // Real-time subscription to shared Cloud Acuan Harga presets (/master_presets)
  useEffect(() => {
    const unsub = subscribeCloudPresets(
      (presets) => {
        if (presets.length > 0) {
          setSavedMasterPresets(presets);
        }
      },
      () => {
        // Keep local cached presets if network drops
      }
    );
    return () => unsub();
  }, []);

  const handlePublishConfigToCloud = async (
    forceOverwrite = false,
    configOverride?: MasterPriceConfig
  ) => {
    if (!firebaseUser || !isCloudAdmin) {
      setCloudError(
        'Masuk dengan akun Admin Google terlebih dahulu untuk mempublikasikan Acuan Harga ke Cloud.'
      );
      return;
    }

    const targetConfig = configOverride || config;
    setIsSavingCloud(true);
    setCloudError(null);
    setCloudMessage(null);
    setCloudConflictMessage(null);

    try {
      const saved = await publishMasterConfigToCloud(
        targetConfig,
        firebaseUser,
        cloudVersion,
        forceOverwrite
      );
      setConfig(saved.config);
      setCloudInitialized(true);
      setCloudVersion(saved.version);
      setCloudUpdatedBy(saved.updatedByName);
      setCloudUpdatedAt(saved.updatedAtIso);
      setHasUnsavedCloudChanges(false);
      setPendingRemoteSnapshot(null);
      setCloudMessage(
        `Acuan Harga (Versi #${saved.version}) berhasil disimpan ke Cloud & langsung diterapkan ke semua perangkat.`
      );
    } catch (err: any) {
      if (err instanceof CloudVersionConflictError) {
        setCloudConflictMessage(err.message);
        setPendingRemoteSnapshot({
          config: err.latestConfig,
          version: err.latestVersion,
          updatedByName: err.updatedByName,
          updatedAtIso: err.updatedAtIso,
        });
      } else {
        setCloudError(
          'Gagal menyimpan Acuan Harga ke Cloud. Pastikan koneksi internet stabil dan Anda login dengan akun Admin.'
        );
      }
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleAcceptLatestCloud = () => {
    if (!pendingRemoteSnapshot) return;
    setConfig(pendingRemoteSnapshot.config);
    setCloudVersion(pendingRemoteSnapshot.version);
    setCloudUpdatedBy(pendingRemoteSnapshot.updatedByName);
    setCloudUpdatedAt(pendingRemoteSnapshot.updatedAtIso);
    setHasUnsavedCloudChanges(false);
    setPendingRemoteSnapshot(null);
    setCloudConflictMessage(null);
    setCloudMessage(
      `Data lokal diperbarui ke Versi Cloud #${pendingRemoteSnapshot.version}.`
    );
  };

  const handleLocalConfigChange = (next: MasterPriceConfig) => {
    setConfig(next);
    setHasUnsavedCloudChanges(true);
    setCloudMessage(null);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sheetsSync, JSON.stringify(sheetsSettings));
    } catch {
      // ignore
    }
  }, [sheetsSettings]);

  const applySyncedPapers = (
    rows: string[][],
    sourceLabel: string,
    settingsPatch: Partial<SheetsSyncSettings>,
    silent = false
  ) => {
    const parsedPapers = parsePapersFromSheetRows(rows);
    if (parsedPapers.length === 0) {
      throw new Error(
        `Tidak ditemukan tabel harga kertas yang valid di ${sourceLabel}. Pastikan ada kolom nama kertas beserta kolom ukuran plano (mis. 61x86, 65x100, 79x109, 90x120) atau kolom Ukuran Plano & Harga.`
      );
    }

    const updatedConfig: MasterPriceConfig = {
      ...config,
      papers: parsedPapers,
    };
    setConfig(updatedConfig);
    setHasUnsavedCloudChanges(true);

    if (firebaseUser && isCloudAdmin) {
      void handlePublishConfigToCloud(false, updatedConfig);
    }

    const syncedAt = new Date().toISOString();
    setSheetsSettings((prev) => ({
      ...prev,
      ...settingsPatch,
      lastSyncedAt: syncedAt,
      lastSyncedCount: parsedPapers.length,
    }));
    setSheetSyncError(null);
    if (!silent) {
      setSheetSyncMessage(
        `Berhasil sinkronisasi ${parsedPapers.length} jenis kertas dari ${sourceLabel}.`
      );
    }
  };

  const syncPapersFromSheet = async (
    spreadsheetId: string,
    sheetName: string,
    tokenOverride?: string,
    silent = false,
    options?: {
      spreadsheetUrl?: string;
      sheetGid?: number | null;
      forcePublic?: boolean;
    }
  ) => {
    const token = tokenOverride || getAccessToken();
    const targetUrl = options?.spreadsheetUrl ?? sheetsSettings.spreadsheetUrl;
    const targetGid = options?.sheetGid !== undefined ? options.sheetGid : sheetsSettings.sheetGid;
    const isPublishedUrl = isPublishedWebSheetUrl(targetUrl);

    if (!isPublishedUrl && !spreadsheetId) return;

    setIsSyncingSheets(true);
    if (!silent) {
      setSheetSyncError(null);
      setSheetSyncMessage(null);
    }

    try {
      if (isPublishedUrl) {
        const rows = await fetchPublishedWebSheetValues(targetUrl);
        applySyncedPapers(
          rows,
          'Google Sheets (Publikasi Web)',
          {
            spreadsheetUrl: targetUrl,
            spreadsheetTitle: sheetsSettings.spreadsheetTitle || 'Spreadsheet Harga Bahan (Publik)',
            syncMode: 'public',
          },
          silent
        );
        return;
      }

      const useOAuth = Boolean(token) && !options?.forcePublic;
      if (useOAuth && token) {
        let activeTab = sheetName;
        if (!activeTab) {
          const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
          setAvailableSheetTabs(meta.sheets);
          activeTab = pickPreferredSheetTab(meta.sheets, undefined, targetGid);
        }
        if (!activeTab) {
          throw new Error('Spreadsheet tidak memiliki tab sheet yang dapat dibaca.');
        }
        const rows = await fetchSheetValues(spreadsheetId, activeTab, token);
        applySyncedPapers(
          rows,
          `tab "${activeTab}"`,
          {
            spreadsheetId,
            sheetName: activeTab,
            syncMode: 'oauth',
          },
          silent
        );
        return;
      }

      // Direct public/shared spreadsheet mode ("Anyone with the link can view")
      const rows = await fetchPublicSheetValues(spreadsheetId, {
        sheetName: sheetName || undefined,
        gid: targetGid,
      });
      applySyncedPapers(
        rows,
        sheetName ? `tab "${sheetName}" (Publik)` : 'Google Sheets (Link Publik)',
        {
          spreadsheetId,
          sheetName: sheetName || '',
          sheetGid: targetGid ?? null,
          spreadsheetTitle: sheetsSettings.spreadsheetTitle || 'Google Spreadsheet Harga Bahan',
          syncMode: 'public',
        },
        silent
      );
    } catch (err: any) {
      if (err?.message === 'AUTH_EXPIRED') {
        clearAccessToken();
        setIsGoogleAuthenticated(false);
        setSheetSyncError(
          'Sesi Google Sheets berakhir. Klik "Sign in with Google" untuk menyambung kembali.'
        );
      } else if (err?.message === 'SCOPE_INSUFFICIENT') {
        clearAccessToken();
        setIsGoogleAuthenticated(false);
        setSheetSyncError(
          'Izin baca Google Sheets belum dicentang saat login. Klik "Login Google & Beri Izin" lalu centang akses lihat Google Sheets.'
        );
      } else {
        setSheetSyncError(
          err?.message || 'Gagal menyinkronkan data bahan dari Google Sheets.'
        );
      }
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleConnectSpreadsheet = async (urlOrId: string, tokenOverride?: string) => {
    const trimmed = (urlOrId || '').trim();
    if (!trimmed) return;

    const token = tokenOverride || getAccessToken();
    const publishedWeb = isPublishedWebSheetUrl(trimmed);
    const spreadsheetId = extractSpreadsheetId(trimmed);
    const gidFromUrl = extractSheetGid(trimmed);

    if (!publishedWeb && !spreadsheetId) {
      setSheetSyncError(
        'Link atau ID Google Spreadsheet tidak valid. Tempel link penuh dari Google Sheets (https://docs.google.com/spreadsheets/d/...).'
      );
      return;
    }

    setIsLoadingSheetMeta(true);
    setSheetSyncError(null);
    setSheetSyncMessage(null);

    try {
      if (publishedWeb) {
        setAvailableSheetTabs([]);
        setSheetsSettings((prev) => ({
          ...prev,
          spreadsheetUrl: trimmed,
          spreadsheetId: '',
          spreadsheetTitle: 'Spreadsheet Harga Bahan (Publikasi Web)',
          sheetName: '',
          sheetGid: gidFromUrl,
          syncMode: 'public',
        }));
        await syncPapersFromSheet('', '', undefined, false, {
          spreadsheetUrl: trimmed,
          sheetGid: gidFromUrl,
          forcePublic: true,
        });
        return;
      }

      if (token && spreadsheetId) {
        const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
        if (meta.sheets.length === 0) {
          throw new Error('Spreadsheet tidak memiliki tab sheet.');
        }
        setAvailableSheetTabs(meta.sheets);
        const chosenTab = pickPreferredSheetTab(
          meta.sheets,
          sheetsSettings.spreadsheetId === spreadsheetId ? sheetsSettings.sheetName : undefined,
          gidFromUrl
        );

        setSheetsSettings((prev) => ({
          ...prev,
          spreadsheetUrl: trimmed,
          spreadsheetId,
          spreadsheetTitle: meta.title,
          sheetName: chosenTab,
          sheetGid: gidFromUrl,
          syncMode: 'oauth',
        }));

        await syncPapersFromSheet(spreadsheetId, chosenTab, token, false, {
          spreadsheetUrl: trimmed,
          sheetGid: gidFromUrl,
        });
        return;
      }

      // Not signed in: connect directly via public/shared sheet link
      if (spreadsheetId) {
        setAvailableSheetTabs([]);
        const sameSheet = sheetsSettings.spreadsheetId === spreadsheetId;
        const tabToUse = gidFromUrl !== null ? '' : sameSheet ? sheetsSettings.sheetName : '';
        setSheetsSettings((prev) => ({
          ...prev,
          spreadsheetUrl: trimmed,
          spreadsheetId,
          spreadsheetTitle: sameSheet
            ? prev.spreadsheetTitle || 'Google Spreadsheet Harga Bahan'
            : 'Google Spreadsheet Harga Bahan',
          sheetName: tabToUse,
          sheetGid: gidFromUrl,
          syncMode: 'public',
        }));

        await syncPapersFromSheet(spreadsheetId, tabToUse, undefined, false, {
          spreadsheetUrl: trimmed,
          sheetGid: gidFromUrl,
          forcePublic: true,
        });
      }
    } catch (err: any) {
      if (err?.message === 'AUTH_EXPIRED') {
        clearAccessToken();
        setIsGoogleAuthenticated(false);
        setSheetSyncError(
          'Sesi Google Sheets berakhir. Klik "Sign in with Google" untuk menyambung kembali.'
        );
      } else if (err?.message === 'SCOPE_INSUFFICIENT') {
        clearAccessToken();
        setIsGoogleAuthenticated(false);
        setSheetSyncError(
          'Izin baca Google Sheets belum dicentang saat login. Klik "Login Google & Beri Izin" lalu centang akses lihat Google Sheets.'
        );
      } else {
        setSheetSyncError(err?.message || 'Gagal membaca Google Spreadsheet.');
      }
    } finally {
      setIsLoadingSheetMeta(false);
    }
  };

  const handleGoogleSignIn = async (forceConsent = false) => {
    setIsSigningInGoogle(true);
    setSheetSyncError(null);
    setSheetSyncMessage(null);
    try {
      const { user, accessToken } = await googleSignIn(forceConsent);
      setGoogleUser(user);
      setIsGoogleAuthenticated(true);

      // Immediately refresh tabs & sync if a spreadsheet was already linked
      if (sheetsSettings.spreadsheetId || sheetsSettings.spreadsheetUrl) {
        await handleConnectSpreadsheet(
          sheetsSettings.spreadsheetUrl || sheetsSettings.spreadsheetId,
          accessToken
        );
      } else {
        setSheetSyncMessage(
          'Berhasil masuk dengan Google. Tempel link Google Spreadsheet harga bahan di bawah untuk mulai sinkronisasi.'
        );
        setMasterTab('papers');
        setActivePage('master');
      }
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setSheetSyncError(err?.message || 'Gagal masuk dengan Google.');
      }
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleLogout();
    setGoogleUser(null);
    setIsGoogleAuthenticated(false);
    setSheetSyncMessage(null);
    setSheetSyncError(null);
  };

  const handleSelectSheetTab = async (nextTab: string) => {
    setSheetsSettings((prev) => ({ ...prev, sheetName: nextTab }));
    if (sheetsSettings.spreadsheetId) {
      await syncPapersFromSheet(sheetsSettings.spreadsheetId, nextTab, undefined, false, {
        spreadsheetUrl: sheetsSettings.spreadsheetUrl,
        sheetGid: nextTab ? null : sheetsSettings.sheetGid,
      });
    }
  };

  const handleUpdateAutoSync = (enabled: boolean, intervalMinutes: number) => {
    setSheetsSettings((prev) => ({
      ...prev,
      autoSyncEnabled: enabled,
      autoSyncIntervalMinutes: intervalMinutes,
    }));
  };

  const handleDisconnectSpreadsheet = () => {
    setSheetsSettings(DEFAULT_SHEETS_SYNC_SETTINGS);
    setAvailableSheetTabs([]);
    setSheetSyncError(null);
    setSheetSyncMessage('Tautan Google Spreadsheet diputus. Data bahan terakhir tetap tersimpan lokal.');
  };

  const handleImportCsvFile = (file: File) => {
    setSheetSyncError(null);
    setSheetSyncMessage(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const rows = parseCsvTextToRows(text);
        applySyncedPapers(
          rows,
          `file "${file.name}"`,
          {
            spreadsheetTitle: file.name,
          },
          false
        );
      } catch (err: any) {
        setSheetSyncError(err?.message || 'Gagal mengimpor data bahan dari file CSV.');
      }
    };
    reader.onerror = () => {
      setSheetSyncError('Gagal membaca file CSV dari perangkat Anda.');
    };
    reader.readAsText(file);
  };

  // Automatic periodic sync + auto-refresh when user returns from editing Google Sheets
  useEffect(() => {
    const hasLinkedSheet = Boolean(sheetsSettings.spreadsheetId || sheetsSettings.spreadsheetUrl);
    const canAutoSync =
      hasLinkedSheet &&
      sheetsSettings.autoSyncEnabled &&
      ((isGoogleAuthenticated && Boolean(sheetsSettings.sheetName)) ||
        sheetsSettings.syncMode === 'public');

    if (!canAutoSync) {
      return;
    }

    const intervalMs = Math.max(1, sheetsSettings.autoSyncIntervalMinutes || 5) * 60 * 1000;
    const timer = window.setInterval(() => {
      syncPapersFromSheet(
        sheetsSettings.spreadsheetId,
        sheetsSettings.sheetName,
        undefined,
        true
      );
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const lastMs = sheetsSettings.lastSyncedAt
        ? Date.parse(sheetsSettings.lastSyncedAt)
        : 0;
      if (Date.now() - lastMs > 20000) {
        syncPapersFromSheet(
          sheetsSettings.spreadsheetId,
          sheetsSettings.sheetName,
          undefined,
          true
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    isGoogleAuthenticated,
    sheetsSettings.autoSyncEnabled,
    sheetsSettings.autoSyncIntervalMinutes,
    sheetsSettings.spreadsheetId,
    sheetsSettings.spreadsheetUrl,
    sheetsSettings.sheetName,
    sheetsSettings.sheetGid,
    sheetsSettings.syncMode,
    sheetsSettings.lastSyncedAt,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.master, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.masterPresets,
        JSON.stringify(savedMasterPresets)
      );
    } catch {
      // ignore
    }
  }, [savedMasterPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.quote, JSON.stringify(quoteItems));
    } catch {
      // ignore
    }
  }, [quoteItems]);

  const result = useMemo(() => calculatePrice(input, config, true), [input, config]);

  const handleOpenMasterTab = (tab: MasterPriceTab) => {
    setMasterTab(tab);
    setActivePage('master');
    setMobileMenuOpen(false);
  };

  const handleUpdateMachine = (machineId: string, patch: Partial<OffsetMachine>) => {
    setConfig((prev) => ({
      ...prev,
      machines: prev.machines.map((m) => (m.id === machineId ? { ...m, ...patch } : m)),
    }));
    setHasUnsavedCloudChanges(true);
  };

  // Ensure input.machineId falls back cleanly if a custom machine is deleted
  useEffect(() => {
    if (
      input.machineId !== 'auto' &&
      !config.machines.some((m) => m.id === input.machineId)
    ) {
      setInput((prev) => ({ ...prev, machineId: 'auto' }));
    }
  }, [config.machines, input.machineId]);

  // Ensure input.paperId, innerPaperId, and planoVariantId fall back cleanly after spreadsheet sync
  useEffect(() => {
    if (config.papers.length === 0) return;
    const selectedPaper = config.papers.find((p) => p.id === input.paperId);
    const hasInnerPaper = config.papers.some((p) => p.id === input.innerPaperId);
    const hasPlanoVariant =
      input.planoVariantId === 'auto' ||
      Boolean(selectedPaper?.variants.some((v) => v.id === input.planoVariantId));

    if (!selectedPaper || !hasInnerPaper || !hasPlanoVariant) {
      setInput((prev) => ({
        ...prev,
        paperId: selectedPaper ? prev.paperId : config.papers[0].id,
        innerPaperId: hasInnerPaper ? prev.innerPaperId : config.papers[0].id,
        planoVariantId: selectedPaper && hasPlanoVariant ? prev.planoVariantId : 'auto',
      }));
    }
  }, [config.papers, input.paperId, input.innerPaperId, input.planoVariantId]);

  const handleSaveEstimate = () => {
    if (!result.valid || !result.selectedPaper || !result.selectedPlano || !result.selectedMachine) {
      return;
    }
    const meta = getProductMeta(input.productType);
    const entry: SavedEstimate = {
      id: `est-${Date.now()}`,
      createdAt: new Date().toISOString(),
      input: {
        ...input,
        finishing: { ...input.finishing },
        selectedAddOnIds: [...(input.selectedAddOnIds || [])],
      },
      summary: {
        productLabel: meta.shortLabel,
        category: meta.category,
        paperName: result.selectedPaper.name,
        planoLabel: result.selectedPlano.label,
        machineName: result.selectedMachine.shortName,
        flatSizeLabel: `${result.flatSize.width}×${result.flatSize.height} cm`,
        qty: input.qty,
        hppTotal: result.costs.hppTotal,
        grandTotal: result.costs.grandTotal,
        unitPrice: result.costs.unitPrice,
        efficiencyPercent: result.imposition?.efficiencyPercent || 0,
      },
    };
    setHistory((prev) => [entry, ...prev].slice(0, 100));
  };

  const handleAddToQuotation = () => {
    if (!result.valid) return;
    const meta = getProductMeta(input.productType);
    const item: QuotationLineItem = {
      id: `q-${Date.now()}`,
      title: input.jobName.trim() || meta.label,
      specSummary: buildSpecSummary(input, result, config),
      qty: input.qty,
      unitPrice: result.costs.unitPrice,
      totalPrice: result.costs.subtotalPrice,
      hppTotal: result.costs.hppTotal,
      sourceInput: {
        ...input,
        finishing: { ...input.finishing },
        selectedAddOnIds: [...(input.selectedAddOnIds || [])],
      },
    };
    setQuoteItems((prev) => [...prev, item]);
  };

  const handleAddHistoryToQuote = (estimate: SavedEstimate) => {
    const safeInput = migrateLegacyInput(estimate.input);
    const res = calculatePrice(safeInput, config, false);
    if (!res.valid) return;
    const meta = getProductMeta(safeInput.productType);
    const item: QuotationLineItem = {
      id: `q-${Date.now()}`,
      title: safeInput.jobName.trim() || meta.label,
      specSummary: buildSpecSummary(safeInput, res, config),
      qty: safeInput.qty,
      unitPrice: res.costs.unitPrice,
      totalPrice: res.costs.subtotalPrice,
      hppTotal: res.costs.hppTotal,
      sourceInput: safeInput,
    };
    setQuoteItems((prev) => [...prev, item]);
    setActivePage('quotation');
  };

  const handleLoadEstimate = (estimate: SavedEstimate) => {
    setInput(migrateLegacyInput(estimate.input));
    setActivePage('calculator');
  };

  const navItems: {
    id: ActivePage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'calculator', label: 'Hitung Harga', icon: Calculator },
    {
      id: 'quotation',
      label: 'Penawaran',
      icon: FileText,
      count: quoteItems.length > 0 ? quoteItems.length : undefined,
    },
    { id: 'master', label: 'Acuan Harga', icon: Database },
    {
      id: 'history',
      label: 'Riwayat',
      icon: Clock,
      count: history.length > 0 ? history.length : undefined,
    },
  ];

  const navigate = (page: ActivePage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const activePress =
    (input.machineId === 'auto'
      ? result.selectedMachine
      : config.machines.find((m) => m.id === input.machineId)) || config.machines[0];

  return (
    <div className="min-h-screen flex flex-col text-slate-800">
      {/* Clean Single-Row 3-Zone Top Bar with Pastel Studio Tint */}
      <header className="no-print sticky top-0 z-30 bg-[#eef3ff]/90 backdrop-blur-md border-b border-indigo-200/80 shadow-[0_2px_14px_-6px_rgba(79,70,229,0.2)]">
        <div className="h-[3px] w-full bg-gradient-to-r from-sky-400 via-rose-300 via-55% via-amber-300 to-emerald-400" />
        <div className="h-13 max-w-[1580px] mx-auto px-4 sm:px-5 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark (single line, no descriptor/badges) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 -ml-1.5 text-indigo-700 hover:text-indigo-900 cursor-pointer"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('calculator')}
              className="text-lg font-bold tracking-tight bg-gradient-to-r from-indigo-700 via-sky-700 to-teal-700 bg-clip-text text-transparent whitespace-nowrap shrink-0 cursor-pointer"
            >
              CetakHitung
            </button>
          </div>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 h-full"
          >
            {navItems.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative h-full inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-indigo-800 font-semibold' : 'text-slate-600 hover:text-indigo-700'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-indigo-500' : 'text-slate-400'
                      }`}
                    >
                      ({item.count})
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-sky-400 via-indigo-500 to-violet-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            {activePage === 'quotation' ? (
              <button
                type="button"
                onClick={() => navigate('calculator')}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                + Hitung Baru
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('quotation')}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Surat Penawaran{quoteItems.length > 0 ? ` (${quoteItems.length})` : ''}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-indigo-950/35 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-white h-full border-r border-indigo-100 flex flex-col">
            <div className="h-[3px] w-full bg-gradient-to-r from-sky-300 via-rose-300 to-teal-300" />
            <div className="h-14 flex items-center justify-between px-4 border-b border-indigo-100">
              <span className="text-base font-bold tracking-tight bg-gradient-to-r from-indigo-700 via-sky-700 to-teal-700 bg-clip-text text-transparent">
                CetakHitung
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-indigo-900 cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-50 text-indigo-800 font-semibold'
                        : 'text-slate-600 hover:text-indigo-800 hover:bg-sky-50/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.count !== undefined && (
                      <span className="text-xs font-mono tabular-nums text-indigo-500">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-indigo-100 bg-gradient-to-r from-sky-50/60 to-violet-50/50 text-xs text-slate-600 space-y-1">
              <div className="font-medium text-indigo-950 truncate">{config.companyName}</div>
              <div>
                {config.papers.length} kertas · {config.machines.length} mesin
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <main
        className={`flex-1 px-3 sm:px-5 py-3 w-full mx-auto ${
          activePage === 'calculator' ? 'max-w-[1580px]' : 'max-w-[1440px] py-4'
        }`}
      >
        {activePage === 'calculator' && (
          <div className="space-y-3">
            {/* Ultra-Compact Operational Cockpit Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#dff0ff]/95 via-[#ebe7ff]/95 to-[#dcf7ee]/95 border border-indigo-200/80 shadow-xs shadow-indigo-950/5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
                <h1 className="text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  Kalkulator Estimasi Packaging
                </h1>
                <span aria-hidden="true" className="text-indigo-300 hidden sm:inline">·</span>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                  <span className="font-medium text-indigo-950">{config.companyName}</span>
                  <span aria-hidden="true" className="text-indigo-300">·</span>
                  <span className="font-mono tabular-nums text-teal-800">
                    {activePress?.shortName} ({activePress?.maxPrintW}×{activePress?.maxPrintH} cm)
                  </span>
                  <span aria-hidden="true" className="text-indigo-300">·</span>
                  <span className="text-sky-800">{config.papers.length} kertas</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isCloudAdmin && (!cloudInitialized || hasUnsavedCloudChanges) && (
                  <button
                    type="button"
                    disabled={isSavingCloud}
                    onClick={() => void handlePublishConfigToCloud(false)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    {isSavingCloud
                      ? 'Menyimpan Cloud...'
                      : !cloudInitialized
                        ? 'Publikasikan Acuan ke Cloud'
                        : 'Simpan Update ke Cloud'}
                  </button>
                )}

                {cloudInitialized && !hasUnsavedCloudChanges && (
                  <span
                    title={`Acuan Harga tersinkron dari Cloud (Versi #${cloudVersion ?? 1})`}
                    className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-indigo-800/85"
                  >
                    <Cloud className="w-3.5 h-3.5 text-sky-600" />
                    Cloud v{cloudVersion ?? 1}
                  </span>
                )}

                {(sheetsSettings.spreadsheetId || sheetsSettings.spreadsheetUrl) &&
                (isGoogleAuthenticated || sheetsSettings.syncMode === 'public') ? (
                  <button
                    type="button"
                    onClick={() =>
                      syncPapersFromSheet(
                        sheetsSettings.spreadsheetId,
                        sheetsSettings.sheetName,
                        undefined,
                        false
                      )
                    }
                    disabled={isSyncingSheets}
                    title={`Sumber: ${sheetsSettings.spreadsheetTitle || sheetsSettings.spreadsheetId}${
                      sheetsSettings.sheetName ? ` (${sheetsSettings.sheetName})` : ''
                    }`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-emerald-900 bg-emerald-50/95 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`}
                    />
                    {isSyncingSheets ? 'Menyinkronkan...' : 'Sync Bahan Sheets'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenMasterTab('papers')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-teal-900 bg-teal-50/95 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Sinkronisasi Bahan
                  </button>
                )}

                {!firebaseUser && (
                  <GoogleSignInButton
                    onClick={() => handleGoogleSignIn(false)}
                    disabled={isSigningInGoogle}
                    label={isSigningInGoogle ? 'Menghubungkan...' : 'Sign in with Google'}
                    compact
                  />
                )}
              </div>
            </div>

            {/* Cloud Sync Notification Strip on Calculator */}
            {(cloudError || cloudMessage || cloudConflictMessage) && (
              <div
                className={`no-print flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs ${
                  cloudError || cloudConflictMessage
                    ? 'bg-amber-50/95 border-amber-300 text-amber-950'
                    : 'bg-emerald-50/95 border-emerald-200 text-emerald-900'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  {cloudError || cloudConflictMessage ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  ) : (
                    <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  )}
                  <span>{cloudConflictMessage || cloudError || cloudMessage}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {cloudConflictMessage && (
                    <button
                      type="button"
                      onClick={() => handleOpenMasterTab('press')}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-amber-300 text-amber-950 hover:bg-amber-100 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      Selesaikan di Acuan Harga
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCloudError(null);
                      setCloudMessage(null);
                      setCloudConflictMessage(null);
                    }}
                    aria-label="Tutup pesan cloud"
                    className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Inline Sync Feedback on Calculator Page (so errors/successes are never hidden) */}
            {(sheetSyncError || sheetSyncMessage) && (
              <div
                className={`no-print flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs ${
                  sheetSyncError
                    ? 'bg-rose-50/95 border-rose-200 text-rose-900'
                    : 'bg-emerald-50/95 border-emerald-200 text-emerald-900'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  {sheetSyncError ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  ) : (
                    <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  )}
                  <span>{sheetSyncError || sheetSyncMessage}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {sheetSyncError && (
                    <button
                      type="button"
                      onClick={() => handleOpenMasterTab('papers')}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-rose-300 text-rose-900 hover:bg-rose-100 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      Buka Pengaturan Sync
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSheetSyncError(null);
                      setSheetSyncMessage(null);
                    }}
                    aria-label="Tutup pesan sinkronisasi"
                    className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.42fr)_minmax(440px,1fr)] gap-3.5 items-start">
              <div className="min-w-0">
                <CalculatorWorkspace
                  key={resetCounter}
                  input={input}
                  onChange={setInput}
                  config={config}
                  result={result}
                  onReset={() => {
                    const activeMeta = getProductMeta(input.productType);
                    setInput({
                      ...EMPTY_CALCULATOR_INPUT,
                      productType: input.productType,
                      foodBoxStyle: input.foodBoxStyle,
                      souvenirStyle: input.souvenirStyle,
                      overrideFlatSize: !activeMeta.uses3D,
                    });
                    setResetCounter((c) => c + 1);
                  }}
                  onUpdateMachine={handleUpdateMachine}
                  onOpenMasterTab={handleOpenMasterTab}
                />
              </div>
              <div className="xl:sticky xl:top-[4rem] min-w-0">
                <PricingSummaryPanel
                  input={input}
                  result={result}
                  config={config}
                  onSelectQty={(qty) => setInput((prev) => ({ ...prev, qty }))}
                  onSelectPlano={(planoVariantId) =>
                    setInput((prev) => ({ ...prev, planoVariantId }))
                  }
                  onSaveEstimate={handleSaveEstimate}
                  onAddToQuotation={handleAddToQuotation}
                  onOpenMasterTab={handleOpenMasterTab}
                />
              </div>
            </div>
          </div>
        )}

          {activePage === 'quotation' && (
            <QuotationBuilderView
              items={quoteItems}
              config={config}
              onRemoveItem={(id) =>
                setQuoteItems((prev) => prev.filter((item) => item.id !== id))
              }
              onClearItems={() => setQuoteItems([])}
              onGoToCalculator={() => navigate('calculator')}
            />
          )}

          {activePage === 'master' && (
            <MasterPricesView
              config={config}
              activeTab={masterTab}
              onChangeTab={setMasterTab}
              onChange={handleLocalConfigChange}
              onResetDefaults={() => {
                handleLocalConfigChange(DEFAULT_MASTER_CONFIG);
              }}
              onGoToCalculator={() => navigate('calculator')}
              savedPresets={savedMasterPresets}
              onSavePreset={(name, note, presetConfig) => {
                const cloned: MasterPriceConfig = JSON.parse(JSON.stringify(presetConfig));
                const presetId = `mp-${Date.now()}`;
                const entry: SavedMasterPreset = {
                  id: presetId,
                  name,
                  note: note || undefined,
                  savedAt: new Date().toISOString(),
                  config: cloned,
                };
                setSavedMasterPresets((prev) => [entry, ...prev]);
                setConfig(cloned);
                if (firebaseUser && isCloudAdmin) {
                  void createCloudPreset(presetId, name, note, cloned, firebaseUser).catch(() => {
                    setCloudError('Gagal menyimpan profil acuan ke Cloud.');
                  });
                  void handlePublishConfigToCloud(false, cloned);
                } else {
                  setHasUnsavedCloudChanges(true);
                }
              }}
              onUpdatePreset={(id, presetConfig) => {
                const cloned: MasterPriceConfig = JSON.parse(JSON.stringify(presetConfig));
                const existing = savedMasterPresets.find((item) => item.id === id);
                setSavedMasterPresets((prev) =>
                  prev.map((item) =>
                    item.id === id
                      ? { ...item, savedAt: new Date().toISOString(), config: cloned }
                      : item
                  )
                );
                setConfig(cloned);
                if (firebaseUser && isCloudAdmin) {
                  void updateCloudPreset(
                    id,
                    existing?.name || 'Profil Acuan',
                    existing?.note || '',
                    cloned,
                    firebaseUser
                  ).catch(() => {
                    setCloudError('Gagal memperbarui profil acuan di Cloud.');
                  });
                  void handlePublishConfigToCloud(false, cloned);
                } else {
                  setHasUnsavedCloudChanges(true);
                }
              }}
              onDeletePreset={(id) => {
                setSavedMasterPresets((prev) => prev.filter((item) => item.id !== id));
                if (firebaseUser && isCloudAdmin) {
                  void deleteCloudPreset(id).catch(() => {
                    setCloudError('Gagal menghapus profil acuan dari Cloud.');
                  });
                }
              }}
              onApplyPreset={(preset) => {
                const cloned: MasterPriceConfig = JSON.parse(JSON.stringify(preset.config));
                const merged: MasterPriceConfig = {
                  ...DEFAULT_MASTER_CONFIG,
                  ...cloned,
                  finishing: {
                    ...DEFAULT_MASTER_CONFIG.finishing,
                    ...(cloned.finishing || {}),
                  },
                };
                setConfig(merged);
                if (firebaseUser && isCloudAdmin) {
                  void handlePublishConfigToCloud(false, merged);
                } else {
                  setHasUnsavedCloudChanges(true);
                }
              }}
              sheetsSync={{
                user: googleUser,
                isAuthenticated: isGoogleAuthenticated,
                isSigningIn: isSigningInGoogle,
                settings: sheetsSettings,
                availableTabs: availableSheetTabs,
                isLoadingMeta: isLoadingSheetMeta,
                isSyncing: isSyncingSheets,
                syncError: sheetSyncError,
                syncMessage: sheetSyncMessage,
                onSignIn: handleGoogleSignIn,
                onSignOut: handleGoogleSignOut,
                onConnectSpreadsheet: (urlOrId) => handleConnectSpreadsheet(urlOrId),
                onSelectSheetTab: handleSelectSheetTab,
                onSyncNow: () =>
                  syncPapersFromSheet(
                    sheetsSettings.spreadsheetId,
                    sheetsSettings.sheetName,
                    undefined,
                    false
                  ),
                onUpdateAutoSync: handleUpdateAutoSync,
                onDisconnectSpreadsheet: handleDisconnectSpreadsheet,
                onImportCsvFile: handleImportCsvFile,
              }}
              cloudSync={{
                firebaseUser,
                isAdmin: isCloudAdmin,
                isInitializedInCloud: cloudInitialized,
                cloudVersion,
                lastUpdatedBy: cloudUpdatedBy,
                lastUpdatedAt: cloudUpdatedAt,
                hasUnsavedChanges: hasUnsavedCloudChanges,
                isSavingCloud,
                conflictMessage: cloudConflictMessage,
                pendingRemoteVersion: pendingRemoteSnapshot?.version ?? null,
                cloudError,
                cloudMessage,
                onSaveToCloud: (forceOverwrite = false) =>
                  handlePublishConfigToCloud(forceOverwrite),
                onAcceptLatestCloud: handleAcceptLatestCloud,
                onSignInAdmin: () => void handleGoogleSignIn(false),
              }}
            />
          )}

          {activePage === 'history' && (
            <HistoryView
              history={history}
              onLoadEstimate={handleLoadEstimate}
              onAddHistoryToQuote={handleAddHistoryToQuote}
              onDeleteEstimate={(id) =>
                setHistory((prev) => prev.filter((item) => item.id !== id))
              }
              onGoToCalculator={() => navigate('calculator')}
            />
          )}
      </main>
    </div>
  );
}
