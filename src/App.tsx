import React, { useEffect, useMemo, useState } from 'react';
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
  extractSpreadsheetId,
  fetchSheetValues,
  fetchSpreadsheetMetadata,
  parsePapersFromSheetRows,
  pickPreferredSheetTab,
  SheetsSyncSettings,
  SheetTabInfo,
} from './lib/googleSheetsSync';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import {
  Calculator,
  Clock,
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

  // Google Sheets live sync state (token stays strictly in memory via googleAuth.ts)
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
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sheetsSync, JSON.stringify(sheetsSettings));
    } catch {
      // ignore
    }
  }, [sheetsSettings]);

  const syncPapersFromSheet = async (
    spreadsheetId: string,
    sheetName: string,
    tokenOverride?: string,
    silent = false
  ) => {
    const token = tokenOverride || getAccessToken();
    if (!token) {
      setIsGoogleAuthenticated(false);
      if (!silent) {
        setSheetSyncError(
          'Sesi Google berakhir. Silakan klik Sign in with Google untuk menyinkronkan ulang.'
        );
      }
      return;
    }
    if (!spreadsheetId || !sheetName) return;

    setIsSyncingSheets(true);
    if (!silent) {
      setSheetSyncError(null);
      setSheetSyncMessage(null);
    }

    try {
      const rows = await fetchSheetValues(spreadsheetId, sheetName, token);
      const parsedPapers = parsePapersFromSheetRows(rows);
      if (parsedPapers.length === 0) {
        throw new Error(
          `Tidak ditemukan tabel harga kertas yang valid di tab "${sheetName}". Pastikan ada kolom ukuran plano (mis. 61x86, 65x100, 79x109, 90x120) dan nominal harga.`
        );
      }

      setConfig((prev) => ({
        ...prev,
        papers: parsedPapers,
      }));

      const syncedAt = new Date().toISOString();
      setSheetsSettings((prev) => ({
        ...prev,
        spreadsheetId,
        sheetName,
        lastSyncedAt: syncedAt,
        lastSyncedCount: parsedPapers.length,
      }));
      setSheetSyncError(null);
      if (!silent) {
        setSheetSyncMessage(
          `Berhasil sinkronisasi ${parsedPapers.length} jenis kertas dari tab "${sheetName}".`
        );
      }
    } catch (err: any) {
      if (err?.message === 'AUTH_EXPIRED') {
        clearAccessToken();
        setIsGoogleAuthenticated(false);
        setSheetSyncError(
          'Akses Google Sheets kedaluwarsa. Klik Sign in with Google untuk menyambung kembali.'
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
    const token = tokenOverride || getAccessToken();
    if (!token) {
      setIsGoogleAuthenticated(false);
      setSheetSyncError('Silakan Sign in with Google terlebih dahulu.');
      return;
    }

    const spreadsheetId = extractSpreadsheetId(urlOrId);
    if (!spreadsheetId) {
      setSheetSyncError(
        'Link atau ID Google Spreadsheet tidak valid. Tempel link penuh dari Google Sheets.'
      );
      return;
    }

    setIsLoadingSheetMeta(true);
    setSheetSyncError(null);
    setSheetSyncMessage(null);

    try {
      const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
      if (meta.sheets.length === 0) {
        throw new Error('Spreadsheet tidak memiliki tab sheet.');
      }
      setAvailableSheetTabs(meta.sheets);
      const chosenTab = pickPreferredSheetTab(
        meta.sheets,
        sheetsSettings.spreadsheetId === spreadsheetId ? sheetsSettings.sheetName : undefined
      );

      setSheetsSettings((prev) => ({
        ...prev,
        spreadsheetUrl: urlOrId,
        spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetName: chosenTab,
      }));

      await syncPapersFromSheet(spreadsheetId, chosenTab, token, false);
    } catch (err: any) {
      if (err?.message === 'AUTH_EXPIRED') {
        clearAccessToken();
        setIsGoogleAuthenticated(false);
        setSheetSyncError(
          'Akses Google Sheets kedaluwarsa. Klik Sign in with Google untuk menyambung kembali.'
        );
      } else {
        setSheetSyncError(err?.message || 'Gagal membaca Google Spreadsheet.');
      }
    } finally {
      setIsLoadingSheetMeta(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningInGoogle(true);
    setSheetSyncError(null);
    setSheetSyncMessage(null);
    try {
      const { user, accessToken } = await googleSignIn();
      setGoogleUser(user);
      setIsGoogleAuthenticated(true);

      // Immediately refresh tabs & sync if a spreadsheet was already linked
      if (sheetsSettings.spreadsheetId) {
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
    if (sheetsSettings.spreadsheetId && nextTab) {
      await syncPapersFromSheet(sheetsSettings.spreadsheetId, nextTab, undefined, false);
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

  // Automatic periodic sync + auto-refresh when user returns from editing Google Sheets
  useEffect(() => {
    if (
      !isGoogleAuthenticated ||
      !sheetsSettings.autoSyncEnabled ||
      !sheetsSettings.spreadsheetId ||
      !sheetsSettings.sheetName
    ) {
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
    sheetsSettings.sheetName,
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

  // Ensure input.paperId falls back cleanly if synced spreadsheet removes the selected paper
  useEffect(() => {
    if (
      config.papers.length > 0 &&
      !config.papers.some((p) => p.id === input.paperId)
    ) {
      setInput((prev) => ({
        ...prev,
        paperId: config.papers[0].id,
        planoVariantId: 'auto',
      }));
    }
  }, [config.papers, input.paperId]);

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
                {isGoogleAuthenticated &&
                sheetsSettings.spreadsheetId &&
                sheetsSettings.sheetName ? (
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
                    title={`Sumber: ${sheetsSettings.spreadsheetTitle} (${sheetsSettings.sheetName})`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-emerald-900 bg-emerald-50/95 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`}
                    />
                    {isSyncingSheets ? 'Menyinkronkan...' : 'Sync Bahan Sheets'}
                  </button>
                ) : isGoogleAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => handleOpenMasterTab('papers')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-teal-900 bg-teal-50/95 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Hubungkan Google Sheets
                  </button>
                ) : (
                  <GoogleSignInButton
                    onClick={handleGoogleSignIn}
                    disabled={isSigningInGoogle}
                    label={isSigningInGoogle ? 'Menghubungkan...' : 'Sign in with Google'}
                    compact
                  />
                )}
              </div>
            </div>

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
              onChange={setConfig}
              onResetDefaults={() => setConfig(DEFAULT_MASTER_CONFIG)}
              onGoToCalculator={() => navigate('calculator')}
              savedPresets={savedMasterPresets}
              onSavePreset={(name, note, presetConfig) => {
                const cloned: MasterPriceConfig = JSON.parse(JSON.stringify(presetConfig));
                const entry: SavedMasterPreset = {
                  id: `mp-${Date.now()}`,
                  name,
                  note: note || undefined,
                  savedAt: new Date().toISOString(),
                  config: cloned,
                };
                setSavedMasterPresets((prev) => [entry, ...prev]);
                setConfig(cloned);
              }}
              onUpdatePreset={(id, presetConfig) => {
                const cloned: MasterPriceConfig = JSON.parse(JSON.stringify(presetConfig));
                setSavedMasterPresets((prev) =>
                  prev.map((item) =>
                    item.id === id
                      ? { ...item, savedAt: new Date().toISOString(), config: cloned }
                      : item
                  )
                );
                setConfig(cloned);
              }}
              onDeletePreset={(id) => {
                setSavedMasterPresets((prev) => prev.filter((item) => item.id !== id));
              }}
              onApplyPreset={(preset) => {
                const cloned: MasterPriceConfig = JSON.parse(JSON.stringify(preset.config));
                setConfig({
                  ...DEFAULT_MASTER_CONFIG,
                  ...cloned,
                  finishing: {
                    ...DEFAULT_MASTER_CONFIG.finishing,
                    ...(cloned.finishing || {}),
                  },
                });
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
