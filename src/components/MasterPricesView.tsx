import React, { useMemo, useRef, useState } from 'react';
import {
  AddOnPreset,
  FinishingRates,
  MasterPriceConfig,
  MasterPriceTab,
  OffsetMachine,
  PaperGrade,
  PaperGroup,
  SavedMasterPreset,
} from '../types/printing';
import { User } from 'firebase/auth';
import { DEFAULT_MASTER_CONFIG, STANDARD_PLANO_COLUMNS } from '../data/masterDefaults';
import { formatNumber, formatRupiah } from '../lib/calculator';
import { SheetTabInfo, SheetsSyncSettings } from '../lib/googleSheetsSync';
import { AdminEmailRecord, BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/cloudMasterSync';
import { GoogleSheetsSyncPanel } from './GoogleSheetsSyncPanel';
import { NumberInput } from './NumberInput';
import {
  AlertTriangle,
  BookmarkCheck,
  Calculator,
  Check,
  Cloud,
  CloudUpload,
  Download,
  FolderOpen,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

export interface SheetsSyncBridge {
  user: User | null;
  isAuthenticated: boolean;
  isSigningIn: boolean;
  settings: SheetsSyncSettings;
  availableTabs: SheetTabInfo[];
  isLoadingMeta: boolean;
  isSyncing: boolean;
  syncError: string | null;
  syncMessage: string | null;
  onSignIn: (forceConsent?: boolean) => void;
  onSignOut: () => void;
  onConnectSpreadsheet: (urlOrId: string) => void;
  onSelectSheetTab: (sheetName: string) => void;
  onSyncNow: () => void;
  onUpdateAutoSync: (enabled: boolean, intervalMinutes: number) => void;
  onDisconnectSpreadsheet: () => void;
  onImportCsvFile: (file: File) => void;
}

export interface CloudSyncBridge {
  firebaseUser: User | null;
  isAdmin: boolean;
  isSigningInCloud: boolean;
  isInitializedInCloud: boolean;
  cloudVersion: number | null;
  lastUpdatedBy: string | null;
  lastUpdatedAt: string | null;
  hasUnsavedChanges: boolean;
  isSavingCloud: boolean;
  conflictMessage: string | null;
  pendingRemoteVersion: number | null;
  cloudError: string | null;
  cloudMessage: string | null;
  liveBroadcastNotice: string | null;
  adminEmails: AdminEmailRecord[];
  onDismissLiveNotice: () => void;
  onSaveToCloud: (forceOverwrite?: boolean) => Promise<void>;
  onDiscardChanges: () => void;
  onAcceptLatestCloud: () => void;
  onSignInAdmin: () => void;
  onSignOutCloud: () => void;
  onAddAdminEmail: (email: string, label: string) => Promise<void>;
  onRemoveAdminEmail: (email: string) => Promise<void>;
}

interface MasterPricesViewProps {
  config: MasterPriceConfig;
  activeTab: MasterPriceTab;
  onChangeTab: (tab: MasterPriceTab) => void;
  onChange: (next: MasterPriceConfig) => void;
  onResetDefaults: () => void;
  onGoToCalculator: () => void;
  savedPresets: SavedMasterPreset[];
  onSavePreset: (name: string, note: string, config: MasterPriceConfig) => void;
  onUpdatePreset: (id: string, config: MasterPriceConfig) => void;
  onDeletePreset: (id: string) => void;
  onApplyPreset: (preset: SavedMasterPreset) => void;
  sheetsSync: SheetsSyncBridge;
  cloudSync: CloudSyncBridge;
}

const PAPER_GROUPS: PaperGroup[] = [
  'Duplex',
  'Ivory',
  'Kraft',
  'Art Paper',
  'Art Carton',
  'HVS',
  'BC & Fancy',
  'Khusus & Stiker',
];

const MASTER_MENU_ITEMS: {
  id: MasterPriceTab;
  index: string;
  label: string;
  hint: string;
  activeBg: string;
  indexTone: string;
  activeIndexTone: string;
}[] = [
  { id: 'papers', index: '01', label: 'Bahan / Kertas', hint: 'Matriks harga plano', activeBg: 'bg-sky-50/95 text-sky-950 ring-1 ring-sky-200/80', indexTone: 'text-sky-500', activeIndexTone: 'text-sky-700' },
  { id: 'press', index: '02', label: 'Ongkos Cetak & Plat', hint: 'Tarif mesin & CTP', activeBg: 'bg-indigo-50/95 text-indigo-950 ring-1 ring-indigo-200/80', indexTone: 'text-indigo-500', activeIndexTone: 'text-indigo-700' },
  { id: 'pond', index: '03', label: 'Pond & Pisau Pond', hint: 'Pisau & ongkos pond', activeBg: 'bg-teal-50/95 text-teal-950 ring-1 ring-teal-200/80', indexTone: 'text-teal-500', activeIndexTone: 'text-teal-700' },
  { id: 'cutting', index: '04', label: 'Ongkos Potong', hint: 'Potong plano & jadi', activeBg: 'bg-amber-50/95 text-amber-950 ring-1 ring-amber-200/80', indexTone: 'text-amber-500', activeIndexTone: 'text-amber-700' },
  { id: 'lamination', index: '05', label: 'Ongkos Laminasi', hint: 'Glossy, Doff, UV', activeBg: 'bg-violet-50/95 text-violet-950 ring-1 ring-violet-200/80', indexTone: 'text-violet-500', activeIndexTone: 'text-violet-700' },
  { id: 'finishing', index: '06', label: 'Ongkos Finishing', hint: 'Lem, jilid, emboss, tali', activeBg: 'bg-fuchsia-50/95 text-fuchsia-950 ring-1 ring-fuchsia-200/80', indexTone: 'text-fuchsia-500', activeIndexTone: 'text-fuchsia-700' },
  { id: 'hotprint', index: '07', label: 'Hot Print', hint: 'Klise & poly foil', activeBg: 'bg-orange-50/95 text-orange-950 ring-1 ring-orange-200/80', indexTone: 'text-orange-500', activeIndexTone: 'text-orange-700' },
  { id: 'addons', index: '08', label: 'Add On / Tambahan', hint: 'Desain, packing, ongkir', activeBg: 'bg-rose-50/95 text-rose-950 ring-1 ring-rose-200/80', indexTone: 'text-rose-500', activeIndexTone: 'text-rose-700' },
  { id: 'company', index: '09', label: 'Profil & Kop Surat', hint: 'Info surat penawaran', activeBg: 'bg-emerald-50/95 text-emerald-950 ring-1 ring-emerald-200/80', indexTone: 'text-emerald-500', activeIndexTone: 'text-emerald-700' },
  { id: 'saved', index: '10', label: 'Simpan & Daftar Acuan', hint: 'Simpan & terapkan ulang', activeBg: 'bg-cyan-50/95 text-cyan-950 ring-1 ring-cyan-200/80', indexTone: 'text-cyan-500', activeIndexTone: 'text-cyan-700' },
];

export const MasterPricesView: React.FC<MasterPricesViewProps> = ({
  config,
  activeTab,
  onChangeTab,
  onChange,
  onResetDefaults,
  onGoToCalculator,
  savedPresets,
  onSavePreset,
  onUpdatePreset,
  onDeletePreset,
  onApplyPreset,
  sheetsSync,
  cloudSync,
}) => {
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');
  const [presetNote, setPresetNote] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Team Editor Cloud allowlist form state (Tab 10)
  const [newEditorEmail, setNewEditorEmail] = useState('');
  const [newEditorLabel, setNewEditorLabel] = useState('');
  const [isSavingEditor, setIsSavingEditor] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(null), 2600);
  };

  const handleAddEditorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEditorEmail.trim()) return;
    setIsSavingEditor(true);
    setEditorError(null);
    try {
      await cloudSync.onAddAdminEmail(newEditorEmail, newEditorLabel);
      showNotice(`Email ${newEditorEmail.trim().toLowerCase()} berhasil ditambahkan sebagai Tim Editor Cloud.`);
      setNewEditorEmail('');
      setNewEditorLabel('');
    } catch (err: any) {
      setEditorError(err?.message || 'Gagal menambahkan email Tim Editor Cloud.');
    } finally {
      setIsSavingEditor(false);
    }
  };

  const handleRemoveEditorClick = async (email: string) => {
    setEditorError(null);
    try {
      await cloudSync.onRemoveAdminEmail(email);
      showNotice(`Akses Tim Editor Cloud untuk ${email} telah dicabut.`);
    } catch (err: any) {
      setEditorError(err?.message || 'Gagal menghapus email Tim Editor Cloud.');
    }
  };

  const handleResetAll = () => {
    onResetDefaults();
    showNotice('Acuan harga dikembalikan ke tarif standar bawaan.');
  };

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed, presetNote.trim(), config);
    setPresetName('');
    setPresetNote('');
    showNotice(`Acuan "${trimmed}" tersimpan & langsung diterapkan.`);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'CetakHitung',
      config,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `acuan-harga-hpp-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('File backup acuan harga (.json) berhasil diunduh.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const importedConfig: MasterPriceConfig | undefined = parsed?.config || parsed;
        if (
          !importedConfig ||
          !Array.isArray(importedConfig.papers) ||
          !Array.isArray(importedConfig.machines) ||
          !importedConfig.finishing
        ) {
          setImportError('Format file JSON tidak sesuai struktur Acuan Harga HPP.');
          return;
        }
        const normalizedConfig: MasterPriceConfig = {
          ...DEFAULT_MASTER_CONFIG,
          ...importedConfig,
          finishing: {
            ...DEFAULT_MASTER_CONFIG.finishing,
            ...importedConfig.finishing,
          },
        };
        onChange(normalizedConfig);
        showNotice('Data acuan harga dari file JSON berhasil dimuat & diterapkan.');
      } catch {
        setImportError('Gagal membaca file JSON. Pastikan file backup valid.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [showAddPaperForm, setShowAddPaperForm] = useState(false);

  // Add paper form state
  const [newPaperName, setNewPaperName] = useState('');
  const [newPaperGroup, setNewPaperGroup] = useState<PaperGroup>('Ivory');
  const [newPaperGsm, setNewPaperGsm] = useState(250);
  const [newPlanoW, setNewPlanoW] = useState(79);
  const [newPlanoH, setNewPlanoH] = useState(109);
  const [newPlanoPrice, setNewPlanoPrice] = useState(3500);

  // Add-On form state
  const [newAddOnName, setNewAddOnName] = useState('');
  const [newAddOnMode, setNewAddOnMode] = useState<'flat' | 'per_pcs'>('flat');
  const [newAddOnPrice, setNewAddOnPrice] = useState(100000);
  const [newAddOnDesc, setNewAddOnDesc] = useState('');

  // Add Machine form state
  const [showAddMachineForm, setShowAddMachineForm] = useState(false);
  const [newMachineName, setNewMachineName] = useState('');
  const [newMachineMaxW, setNewMachineMaxW] = useState(46);
  const [newMachineMaxH, setNewMachineMaxH] = useState(64);
  const [newMachineMinW, setNewMachineMinW] = useState(18);
  const [newMachineMinH, setNewMachineMinH] = useState(25);
  const [newMachineGripper, setNewMachineGripper] = useState(1.2);
  const [newMachinePlate, setNewMachinePlate] = useState(75000);
  const [newMachineBaseCost, setNewMachineBaseCost] = useState(400000);

  const filteredPapers = useMemo(() => {
    return config.papers.filter((p) => {
      const matchGroup = groupFilter === 'ALL' || p.group === groupFilter;
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.group.toLowerCase().includes(search.toLowerCase());
      return matchGroup && matchSearch;
    });
  }, [config.papers, search, groupFilter]);

  const standardMatrixPapers = filteredPapers.filter((p) =>
    p.variants.some((v) => v.isStandardMatrix)
  );
  const customSizePapers = filteredPapers.filter((p) =>
    p.variants.some((v) => !v.isStandardMatrix)
  );

  const updateStandardMatrixCell = (
    paperId: string,
    colId: string,
    numericValue: number
  ) => {
    const col = STANDARD_PLANO_COLUMNS.find((c) => c.id === colId);
    if (!col) return;
    const numeric = Math.max(0, Math.round(numericValue || 0));

    const nextPapers = config.papers.map((paper) => {
      if (paper.id !== paperId) return paper;
      const existingIdx = paper.variants.findIndex((v) => v.id === colId);
      const nextVariants = [...paper.variants];

      if (numeric === 0) {
        if (existingIdx !== -1) {
          if (nextVariants.length > 1) {
            nextVariants.splice(existingIdx, 1);
          } else {
            nextVariants[existingIdx] = {
              ...nextVariants[existingIdx],
              pricePerPlano: 0,
            };
          }
        }
      } else if (existingIdx !== -1) {
        nextVariants[existingIdx] = {
          ...nextVariants[existingIdx],
          pricePerPlano: numeric,
        };
      } else {
        nextVariants.push({
          id: col.id,
          label: col.label,
          planoW: col.w,
          planoH: col.h,
          pricePerPlano: numeric,
          isStandardMatrix: true,
        });
      }

      return { ...paper, variants: nextVariants };
    });

    onChange({ ...config, papers: nextPapers });
  };

  const updateCustomVariantPrice = (
    paperId: string,
    variantId: string,
    numericValue: number
  ) => {
    const numeric = Math.max(0, Math.round(numericValue || 0));
    const nextPapers = config.papers.map((paper) => {
      if (paper.id !== paperId) return paper;
      return {
        ...paper,
        variants: paper.variants.map((v) =>
          v.id === variantId ? { ...v, pricePerPlano: numeric } : v
        ),
      };
    });
    onChange({ ...config, papers: nextPapers });
  };

  const handleAddPaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPaperName.trim() || newPlanoPrice <= 0) return;

    const w = Math.min(newPlanoW, newPlanoH);
    const h = Math.max(newPlanoW, newPlanoH);
    const stdMatch = STANDARD_PLANO_COLUMNS.find((c) => c.w === w && c.h === h);
    const variantId = stdMatch ? stdMatch.id : `${w}x${h}`;

    const newGrade: PaperGrade = {
      id: `custom-${Date.now()}`,
      name: newPaperName.trim(),
      group: newPaperGroup,
      gsm: newPaperGsm,
      suitableFor: 'both',
      variants: [
        {
          id: variantId,
          label: stdMatch ? stdMatch.label : `${w}×${h}`,
          planoW: w,
          planoH: h,
          pricePerPlano: Math.round(newPlanoPrice),
          isStandardMatrix: Boolean(stdMatch),
        },
      ],
    };

    onChange({ ...config, papers: [newGrade, ...config.papers] });
    setNewPaperName('');
    setShowAddPaperForm(false);
  };

  const handleDeletePaper = (paperId: string) => {
    if (config.papers.length <= 1) return;
    onChange({
      ...config,
      papers: config.papers.filter((p) => p.id !== paperId),
    });
  };

  const updateMachine = (id: string, patch: Partial<OffsetMachine>) => {
    onChange({
      ...config,
      machines: config.machines.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  const handleAddMachine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachineName.trim()) return;
    const label = newMachineName.trim();
    const created: OffsetMachine = {
      id: `machine-${Date.now()}`,
      name: label,
      shortName: label,
      maxPrintW: Math.max(10, Number(newMachineMaxW) || 46),
      maxPrintH: Math.max(10, Number(newMachineMaxH) || 64),
      minPrintW: Math.max(5, Number(newMachineMinW) || 18),
      minPrintH: Math.max(5, Number(newMachineMinH) || 25),
      gripperCm: Math.max(0, Number(newMachineGripper) || 1.2),
      platePrice: Math.max(0, Math.round(newMachinePlate || 0)),
      basePrintCost: Math.max(0, Math.round(newMachineBaseCost || 0)),
      baseRuns: 1500,
      extraRunCostPer1000: 100000,
      standardWasteSheets: 130,
    };
    onChange({
      ...config,
      machines: [created, ...config.machines],
    });
    setNewMachineName('');
    setShowAddMachineForm(false);
  };

  const handleDeleteMachine = (id: string) => {
    if (config.machines.length <= 1) return;
    onChange({
      ...config,
      machines: config.machines.filter((m) => m.id !== id),
    });
  };

  const updateFinishing = (patch: Partial<FinishingRates>) => {
    onChange({
      ...config,
      finishing: { ...config.finishing, ...patch },
    });
  };

  const updateAddOn = (id: string, patch: Partial<AddOnPreset>) => {
    onChange({
      ...config,
      addOnPresets: (config.addOnPresets || []).map((a) =>
        a.id === id ? { ...a, ...patch } : a
      ),
    });
  };

  const handleAddAddOn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddOnName.trim()) return;
    const item: AddOnPreset = {
      id: `addon-${Date.now()}`,
      name: newAddOnName.trim(),
      pricingMode: newAddOnMode,
      defaultPrice: Math.max(0, Math.round(newAddOnPrice || 0)),
      description: newAddOnDesc.trim() || undefined,
    };
    onChange({
      ...config,
      addOnPresets: [...(config.addOnPresets || []), item],
    });
    setNewAddOnName('');
    setNewAddOnDesc('');
    setNewAddOnPrice(100000);
  };

  const handleDeleteAddOn = (id: string) => {
    onChange({
      ...config,
      addOnPresets: (config.addOnPresets || []).filter((a) => a.id !== id),
    });
  };

  const f = config.finishing;

  // Quick live formula preview helpers
  const sampleLam1000 = Math.max(f.lamMinCharge, Math.round(1000 * (39.5 * 54.5) * f.lamDoffPerCm2));
  const samplePondKnife = Math.round(f.pondKnifeBase + 160 * f.pondKnifePerCm);
  const repeatKnifePercent = Math.min(100, Math.max(0, f.pondRepeatKnifePercent ?? 25));
  const sampleRepeatPondKnife = Math.round(samplePondKnife * (repeatKnifePercent / 100));
  const pondBaseSheets = Math.max(0, Math.round(f.pondBaseSheets ?? 2000));
  const samplePondRun5000 =
    f.pondMinDieCut +
    Math.ceil(Math.max(0, 5000 - pondBaseSheets) / 1000) * f.pondDieCutPer1000Sheets;
  const sampleHotprint =
    Math.max(f.hotprintMinCliche, Math.round(25 * f.hotprintClichePerCm2)) +
    Math.max(f.hotprintMinStamp, Math.round(1000 * f.hotprintStampPerPcs));
  const sampleCut = Math.max(f.cuttingMinCharge, Math.round(500 * f.cuttingPerPlano));

  const showStickyPublishBar =
    cloudSync.hasUnsavedChanges || !cloudSync.isInitializedInCloud;

  const formattedLastUpdated = useMemo(() => {
    if (!cloudSync.lastUpdatedAt) return null;
    const parsed = new Date(cloudSync.lastUpdatedAt);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [cloudSync.lastUpdatedAt]);

  const activeConfigJson = useMemo(() => JSON.stringify(config), [config]);

  return (
    <div className={`space-y-5 ${showStickyPublishBar ? 'pb-24' : ''}`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#e4dbff]/95 via-[#e3e9ff]/95 to-[#d9f0ff]/95 border border-indigo-200/90 shadow-xs">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Pengaturan Harga Acuan HPP
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            {cloudSync.isAdmin
              ? cloudSync.isInitializedInCloud
                ? `Terakhir diperbarui ${formattedLastUpdated || 'baru saja'}${
                    cloudSync.lastUpdatedBy ? ` oleh ${cloudSync.lastUpdatedBy}` : ''
                  }. Edit, tambah, atau hapus data lalu klik Simpan & Terapkan ke Semua User.`
                : 'Acuan Harga belum dipublikasikan ke Cloud. Klik Simpan & Terapkan ke Semua User agar semua perangkat memakai standar ini.'
              : cloudSync.isInitializedInCloud
                ? `Terakhir diperbarui ${formattedLastUpdated || 'baru saja'}${
                    cloudSync.lastUpdatedBy ? ` oleh ${cloudSync.lastUpdatedBy}` : ''
                  }. Klik Simpan & Terapkan ke Semua User untuk login Admin dan menerapkan perubahan ke semua pengguna.`
                : 'Edit, tambah, atau hapus tarif acuan lalu klik Simpan & Terapkan ke Semua User untuk sinkronisasi ke semua pengguna.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={cloudSync.isSavingCloud || cloudSync.isSigningInCloud}
            onClick={() => void cloudSync.onSaveToCloud(false)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              showStickyPublishBar
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-teal-600 hover:bg-teal-700'
            }`}
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {cloudSync.isSavingCloud
              ? 'Menerapkan ke Semua User...'
              : cloudSync.isSigningInCloud
                ? 'Menghubungkan Google...'
                : cloudSync.hasUnsavedChanges
                  ? 'Simpan & Terapkan ke Semua User *'
                  : 'Simpan & Terapkan ke Semua User'}
          </button>

          <button
            type="button"
            onClick={onGoToCalculator}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" />
            Kembali ke Kalkulator
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('saved')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-violet-900 bg-violet-50/95 border border-violet-200 hover:bg-violet-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Profil & Tim{savedPresets.length > 0 ? ` (${savedPresets.length})` : ''}
          </button>

          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white/85 border border-indigo-200/80 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Standar
          </button>
        </div>
      </div>

      {/* Live Broadcast Notice if another Admin just published */}
      {cloudSync.liveBroadcastNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs bg-sky-50/95 border border-sky-300 rounded-xl text-sky-950">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Cloud className="w-4 h-4 shrink-0 text-sky-600" />
            <span>{cloudSync.liveBroadcastNotice}</span>
          </div>
          <button
            type="button"
            onClick={cloudSync.onDismissLiveNotice}
            className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Multi-User Cloud Sync Access Strip */}
      {cloudSync.isAdmin ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs bg-emerald-50/85 border border-emerald-200 rounded-xl text-emerald-950">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>
              Mode Admin/Editor Aktif (<strong>{cloudSync.firebaseUser?.email}</strong>). Semua edit, penambahan, atau penghapusan yang Anda simpan akan langsung diterapkan ke seluruh user.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeTab('saved')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-white border border-emerald-200 hover:bg-emerald-100 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5" />
              Tim Editor ({cloudSync.adminEmails.length + 1})
            </button>
            <button
              type="button"
              onClick={cloudSync.onSignOutCloud}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs bg-sky-50/95 border border-sky-200 rounded-xl text-sky-950">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            {cloudSync.firebaseUser ? (
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-sky-700" />
            ) : (
              <Cloud className="w-4 h-4 shrink-0 mt-0.5 text-sky-700" />
            )}
            <span>
              {cloudSync.firebaseUser
                ? `Masuk sebagai ${cloudSync.firebaseUser.email} (Mode Lihat). Untuk menerapkan perubahan ke semua user, masuk dengan akun Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) atau minta Admin menambahkan email Anda di Tim Editor Cloud.`
                : 'Anda dapat mengedit, menambah, atau menghapus data di bawah ini, lalu klik "Simpan & Terapkan ke Semua User" untuk masuk dengan akun Admin Google dan langsung membagikan perubahan ke seluruh pengguna.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {cloudSync.firebaseUser ? (
              <button
                type="button"
                onClick={cloudSync.onSignOutCloud}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-900 bg-white border border-sky-300 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Ganti Akun Google
              </button>
            ) : (
              <button
                type="button"
                disabled={cloudSync.isSigningInCloud}
                onClick={cloudSync.onSignInAdmin}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                {cloudSync.isSigningInCloud ? 'Menghubungkan...' : 'Masuk Admin Google'}
              </button>
            )}
          </div>
        </div>
      )}

      {cloudSync.conflictMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs bg-amber-50/95 border border-amber-300 rounded-xl text-amber-950">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{cloudSync.conflictMessage}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cloudSync.onAcceptLatestCloud}
              className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Muat Versi Terbaru
            </button>
            <button
              type="button"
              disabled={cloudSync.isSavingCloud}
              onClick={() => void cloudSync.onSaveToCloud(true)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              Timpa & Terapkan ke Semua
            </button>
          </div>
        </div>
      )}

      {!cloudSync.conflictMessage && cloudSync.pendingRemoteVersion !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs bg-indigo-50/95 border border-indigo-200 rounded-xl text-indigo-950">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Cloud className="w-4 h-4 shrink-0 text-indigo-600" />
            <span>
              Ada pembaruan Acuan Harga baru di Cloud (Versi #{cloudSync.pendingRemoteVersion}). Editan Anda yang belum disimpan tetap aman di layar ini.
            </span>
          </div>
          <button
            type="button"
            onClick={cloudSync.onAcceptLatestCloud}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Muat Versi Cloud #{cloudSync.pendingRemoteVersion}
          </button>
        </div>
      )}

      {cloudSync.cloudError && (
        <div className="flex items-start gap-2 px-4 py-2.5 text-xs font-medium text-rose-900 bg-rose-50/95 border border-rose-200 rounded-xl">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{cloudSync.cloudError}</span>
        </div>
      )}

      {/* Action Feedback Banner */}
      {(saveFeedback || cloudSync.cloudMessage) && (
        <div className="flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-emerald-900 bg-emerald-100/90 border border-emerald-300 rounded-xl">
          <Check className="w-4 h-4 shrink-0" />
          <span>{cloudSync.cloudMessage || saveFeedback}</span>
        </div>
      )}

      {/* Two-Column Settings Layout: Left Category Menu + Right Active Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Category Menu matching all HPP items */}
        <aside className="lg:col-span-3 bg-[#f2f4ff]/95 border border-indigo-200/90 rounded-xl shadow-xs shadow-indigo-950/5 p-2.5">
          <div className="px-2.5 py-2 text-[11px] font-semibold text-indigo-900/70 border-b border-indigo-100/80 mb-1.5">
            Komponen Acuan HPP
          </div>
          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
            {MASTER_MENU_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                    active
                      ? item.activeBg
                      : 'text-slate-700 hover:bg-slate-50/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[11px] shrink-0 font-semibold ${
                          active ? item.activeIndexTone : item.indexTone
                        }`}
                      >
                        {item.index}
                      </span>
                      <span className="text-xs font-semibold truncate">{item.label}</span>
                    </div>
                    {item.id === 'saved' && savedPresets.length > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-cyan-700 font-semibold shrink-0">
                        {savedPresets.length}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 pl-6 truncate mt-0.5 hidden sm:block">
                    {item.hint}
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Content Area */}
        <div className="lg:col-span-9 min-w-0 space-y-5">
          {/* 01. BAHAN / KERTAS */}
          {activeTab === 'papers' && (
            <div className="space-y-5">
              <GoogleSheetsSyncPanel {...sheetsSync} />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari jenis kertas..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-700"
                    />
                  </div>
                  <select
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                    className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-700"
                  >
                    <option value="ALL">Semua Grup ({config.papers.length})</option>
                    {PAPER_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddPaperForm((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Kertas
                </button>
              </div>

              {showAddPaperForm && (
                <form
                  onSubmit={handleAddPaper}
                  className="bg-sky-50/60 border border-sky-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
                >
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Jenis Kertas
                    </label>
                    <input
                      type="text"
                      required
                      value={newPaperName}
                      onChange={(e) => setNewPaperName(e.target.value)}
                      placeholder="Contoh: Ivory 320 gr"
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Grup</label>
                    <select
                      value={newPaperGroup}
                      onChange={(e) => setNewPaperGroup(e.target.value as PaperGroup)}
                      className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      {PAPER_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Plano (cm)
                    </label>
                    <div className="flex items-center gap-1">
                      <NumberInput
                        min={10}
                        minOnBlur={10}
                        value={newPlanoW}
                        onValueChange={(val) => setNewPlanoW(val)}
                        placeholder="65"
                        className="w-full h-9 px-2 text-xs font-mono border border-slate-300 rounded-md"
                      />
                      <span className="text-slate-400 text-xs">×</span>
                      <NumberInput
                        min={10}
                        minOnBlur={10}
                        value={newPlanoH}
                        onValueChange={(val) => setNewPlanoH(val)}
                        placeholder="100"
                        className="w-full h-9 px-2 text-xs font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Harga / Plano (Rp)
                    </label>
                    <NumberInput
                      min={0}
                      required
                      value={newPlanoPrice}
                      onValueChange={(val) => setNewPlanoPrice(val)}
                      placeholder="Rp"
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 h-9 px-3 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddPaperForm(false)}
                      className="h-9 px-2.5 text-xs text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white/95 border border-sky-200/80 rounded-xl shadow-xs shadow-sky-950/5 overflow-hidden">
                <div className="px-4 py-3 border-b border-sky-100 bg-gradient-to-r from-sky-50/90 via-indigo-50/40 to-white">
                  <h2 className="text-sm font-semibold text-slate-900">
                    <span className="font-mono text-sky-600 mr-1.5">01.</span>Database Bahan / Kertas — Matriks Plano Standar (Rp / Lembar)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sesuai spreadsheet acuan Anda. Isi harga untuk mengaktifkan ukuran plano, atau isi 0 untuk menonaktifkan.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-sky-100 bg-sky-50/50 text-sky-900/80">
                        <th className="py-2.5 px-3 text-left font-semibold min-w-[175px]">
                          Jenis Kertas
                        </th>
                        {STANDARD_PLANO_COLUMNS.map((col) => (
                          <th
                            key={col.id}
                            className="py-2.5 px-1.5 text-right font-mono font-semibold min-w-[84px]"
                          >
                            {col.label}
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-center font-medium w-9" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {standardMatrixPapers.map((paper) => (
                        <tr key={paper.id} className="perf-row hover:bg-slate-50/70">
                          <td className="py-2 px-3">
                            <div className="font-medium text-slate-900">{paper.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {paper.group} · {paper.gsm} gsm
                            </div>
                          </td>
                          {STANDARD_PLANO_COLUMNS.map((col) => {
                            const variant = paper.variants.find((v) => v.id === col.id);
                            return (
                              <td key={col.id} className="py-1.5 px-1 text-right">
                                <NumberInput
                                  min={0}
                                  step={1}
                                  value={variant ? variant.pricePerPlano : 0}
                                  placeholder="—"
                                  onValueChange={(val) =>
                                    updateStandardMatrixCell(paper.id, col.id, val)
                                  }
                                  className="w-full h-8 px-1.5 text-right font-mono tabular-nums text-xs bg-white border border-slate-200 rounded hover:border-slate-300 focus:outline-none focus:border-sky-700"
                                />
                              </td>
                            );
                          })}
                          <td className="py-2 px-1 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeletePaper(paper.id)}
                              title="Hapus kertas"
                              className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {standardMatrixPapers.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            Tidak ada kertas yang cocok dengan filter pencarian.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {customSizePapers.length > 0 && (
                <div className="perf-section bg-white/95 border border-sky-200/80 rounded-xl shadow-xs shadow-sky-950/5 overflow-hidden">
                  <div className="px-4 py-3 border-b border-sky-100 bg-gradient-to-r from-sky-50/85 via-cyan-50/40 to-white">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Kertas Ukuran Plano Khusus (Kertas Nasi, Dorslag, Hardcover, Bontak, Kraft Khusus)
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-sky-100 bg-sky-50/45 text-sky-900/80">
                          <th className="py-2.5 px-3 text-left font-semibold">Jenis Kertas</th>
                          <th className="py-2.5 px-3 text-left font-semibold">Grup</th>
                          <th className="py-2.5 px-3 text-right font-semibold">Ukuran Plano</th>
                          <th className="py-2.5 px-3 text-right font-semibold">Harga / Lembar (Rp)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {customSizePapers.flatMap((paper) =>
                          paper.variants
                            .filter((v) => !v.isStandardMatrix)
                            .map((v) => (
                              <tr key={`${paper.id}-${v.id}`} className="perf-row hover:bg-slate-50/70">
                                <td className="py-2 px-3 font-medium text-slate-900">{paper.name}</td>
                                <td className="py-2 px-3 text-slate-600">{paper.group}</td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {v.label} cm
                                </td>
                                <td className="py-1.5 px-3 text-right w-40">
                                  <NumberInput
                                    min={0}
                                    value={v.pricePerPlano}
                                    onValueChange={(val) =>
                                      updateCustomVariantPrice(paper.id, v.id, val)
                                    }
                                    placeholder="—"
                                    className="w-28 h-8 px-2 text-right font-mono tabular-nums text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-sky-700"
                                  />
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 02. ONGKOS CETAK & PLAT CETAK */}
          {activeTab === 'press' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-50/90 via-sky-50/45 to-white border border-indigo-200/80 rounded-xl px-5 py-4 shadow-xs shadow-indigo-950/5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    <span className="font-mono text-indigo-600 mr-1.5">02.</span>Mesin Offset, Area Cetak, Ongkos Cetak &amp; Plat Cetak
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Edit nama mesin, area cetak maksimal/minimal, gripper, harga plat CTP, dan ongkos cetak secara langsung.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddMachineForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Mesin
                </button>
              </div>

              {showAddMachineForm && (
                <form
                  onSubmit={handleAddMachine}
                  className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="font-semibold text-slate-900">Tambah Mesin Offset Baru</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="col-span-2">
                      <label className="block font-medium text-slate-700 mb-1">Nama Mesin</label>
                      <input
                        type="text"
                        required
                        value={newMachineName}
                        onChange={(e) => setNewMachineName(e.target.value)}
                        placeholder="Contoh: Oliver 66 / Oliver 58"
                        className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Area Maks (cm)
                      </label>
                      <div className="flex items-center gap-1">
                        <NumberInput
                          min={10}
                          minOnBlur={10}
                          step={0.5}
                          value={newMachineMaxW}
                          onValueChange={(val) => setNewMachineMaxW(val)}
                          placeholder="46"
                          className="w-full h-9 px-2 font-mono border border-slate-300 rounded-md"
                        />
                        <span className="text-slate-400">×</span>
                        <NumberInput
                          min={10}
                          minOnBlur={10}
                          step={0.5}
                          value={newMachineMaxH}
                          onValueChange={(val) => setNewMachineMaxH(val)}
                          placeholder="64"
                          className="w-full h-9 px-2 font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Area Min (cm)
                      </label>
                      <div className="flex items-center gap-1">
                        <NumberInput
                          min={5}
                          minOnBlur={5}
                          value={newMachineMinW}
                          onValueChange={(val) => setNewMachineMinW(val)}
                          placeholder="18"
                          className="w-full h-9 px-2 font-mono border border-slate-300 rounded-md"
                        />
                        <span className="text-slate-400">×</span>
                        <NumberInput
                          min={5}
                          minOnBlur={5}
                          value={newMachineMinH}
                          onValueChange={(val) => setNewMachineMinH(val)}
                          placeholder="25"
                          className="w-full h-9 px-2 font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Gripper (cm)</label>
                      <NumberInput
                        min={0}
                        step={0.1}
                        value={newMachineGripper}
                        onValueChange={(val) => setNewMachineGripper(val)}
                        placeholder="1.2"
                        className="w-full h-9 px-2.5 font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Plat Cetak (Rp/plat)
                      </label>
                      <NumberInput
                        min={0}
                        step={5000}
                        value={newMachinePlate}
                        onValueChange={(val) => setNewMachinePlate(val)}
                        placeholder="Rp"
                        className="w-full h-9 px-2.5 font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Ongkos Min. 4W (Rp)
                      </label>
                      <NumberInput
                        min={0}
                        step={10000}
                        value={newMachineBaseCost}
                        onValueChange={(val) => setNewMachineBaseCost(val)}
                        placeholder="Rp"
                        className="w-full h-9 px-2.5 font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <button
                        type="submit"
                        className="flex-1 h-9 px-3 font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddMachineForm(false)}
                        className="h-9 px-3 text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="bg-white/95 border border-indigo-200/80 rounded-xl shadow-xs shadow-indigo-950/5 divide-y divide-indigo-100/80 overflow-hidden">
                {config.machines.map((m) => (
                  <div key={m.id} className="p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                        <input
                          type="text"
                          value={m.shortName}
                          onChange={(e) =>
                            updateMachine(m.id, {
                              shortName: e.target.value,
                              name: e.target.value,
                            })
                          }
                          aria-label="Nama mesin"
                          className="h-8 px-2.5 text-sm font-semibold text-slate-900 border border-slate-300 rounded-md w-56 focus:outline-none focus:border-sky-700"
                        />
                        <span className="font-mono text-slate-500">
                          Area Maks: {m.maxPrintW}×{m.maxPrintH} cm · Gripper {m.gripperCm} cm
                        </span>
                      </div>

                      {config.machines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMachine(m.id)}
                          title="Hapus mesin"
                          className="inline-flex items-center gap-1 px-2 py-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Maks Lebar (cm)
                        </label>
                        <NumberInput
                          min={10}
                          minOnBlur={10}
                          step={0.5}
                          value={m.maxPrintW}
                          onValueChange={(val) => updateMachine(m.id, { maxPrintW: val })}
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Maks Panjang (cm)
                        </label>
                        <NumberInput
                          min={10}
                          minOnBlur={10}
                          step={0.5}
                          value={m.maxPrintH}
                          onValueChange={(val) => updateMachine(m.id, { maxPrintH: val })}
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Min Area (cm)
                        </label>
                        <div className="flex items-center gap-1">
                          <NumberInput
                            min={5}
                            minOnBlur={5}
                            value={m.minPrintW}
                            onValueChange={(val) => updateMachine(m.id, { minPrintW: val })}
                            className="w-full h-8 px-1 text-right font-mono tabular-nums border border-slate-300 rounded"
                          />
                          <span className="text-slate-400">×</span>
                          <NumberInput
                            min={5}
                            minOnBlur={5}
                            value={m.minPrintH}
                            onValueChange={(val) => updateMachine(m.id, { minPrintH: val })}
                            className="w-full h-8 px-1 text-right font-mono tabular-nums border border-slate-300 rounded"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Gripper (cm)
                        </label>
                        <NumberInput
                          min={0}
                          max={5}
                          maxOnBlur={5}
                          step={0.1}
                          value={m.gripperCm}
                          onValueChange={(val) => updateMachine(m.id, { gripperCm: val })}
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Plat (Rp/plat)
                        </label>
                        <NumberInput
                          step={5000}
                          value={m.platePrice}
                          onValueChange={(val) => updateMachine(m.id, { platePrice: val })}
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Min. 4W (Rp)
                        </label>
                        <NumberInput
                          step={10000}
                          value={m.basePrintCost}
                          onValueChange={(val) => updateMachine(m.id, { basePrintCost: val })}
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Extra/1.000 (Rp)
                        </label>
                        <NumberInput
                          step={5000}
                          value={m.extraRunCostPer1000}
                          onValueChange={(val) =>
                            updateMachine(m.id, { extraRunCostPer1000: val })
                          }
                          className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Drak Min / Insit
                        </label>
                        <div className="flex items-center gap-1">
                          <NumberInput
                            min={100}
                            minOnBlur={100}
                            step={500}
                            value={m.baseRuns}
                            title="Batas drak minimum"
                            onValueChange={(val) => updateMachine(m.id, { baseRuns: val })}
                            className="w-full h-8 px-1 text-right font-mono tabular-nums border border-slate-300 rounded"
                          />
                          <NumberInput
                            min={0}
                            step={10}
                            value={m.standardWasteSheets}
                            title="Insit standar (lembar)"
                            onValueChange={(val) =>
                              updateMachine(m.id, { standardWasteSheets: val })
                            }
                            className="w-14 h-8 px-1 text-right font-mono tabular-nums border border-slate-300 rounded"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="px-5 py-3 bg-indigo-50/55 text-xs text-indigo-950/80">
                  Catatan rumus: Cetak 4/0 menggunakan 4 plat (1× tarif dasar), 4/4 menggunakan 8 plat (2× tarif dasar), 2/0 menggunakan 2 plat (0,65× tarif dasar), dan 1/0 menggunakan 1 plat (0,45× tarif dasar).
                </div>
              </div>
            </div>
          )}

          {/* 03. ONGKOS POND & PISAU POND */}
          {activeTab === 'pond' && (
            <div className="bg-white/95 border border-teal-200/80 rounded-xl shadow-xs shadow-teal-950/5 divide-y divide-teal-100/80 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-teal-50/90 via-emerald-50/45 to-white">
                <h2 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-teal-600 mr-1.5">03.</span>Acuan Pisau Pond &amp; Ongkos Pond (Die-Cut)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Di Ringkasan HPP, <strong>Pisau Pond</strong> dan <strong>Ongkos Pond</strong> ditampilkan secara terpisah agar mudah saat menghitung repeat order.
                </p>
              </div>

              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="space-y-3.5">
                  <h3 className="font-semibold text-slate-900">A. Tarif Pisau Pond</h3>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Biaya Dasar Pembuatan Pisau Pond (Rp)
                    </label>
                    <NumberInput
                      min={0}
                      step={10000}
                      value={f.pondKnifeBase}
                      onValueChange={(val) => updateFinishing({ pondKnifeBase: val })}
                      className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Biaya papan triplek &amp; setup pola dasar.
                    </p>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Tarif Keliling Pisau &amp; Rel (Rp / cm)
                    </label>
                    <NumberInput
                      min={0}
                      step={100}
                      value={f.pondKnifePerCm}
                      onValueChange={(val) => updateFinishing({ pondKnifePerCm: val })}
                      className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Dikalikan estimasi panjang jalur pisau potong &amp; rel lipatan.
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <label className="block font-medium text-slate-700">
                      Biaya Pisau Repeat Order / Pisau Lama (%)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative w-28">
                        <NumberInput
                          min={0}
                          max={100}
                          maxOnBlur={100}
                          step={5}
                          value={f.pondRepeatKnifePercent ?? 25}
                          onValueChange={(val) =>
                            updateFinishing({ pondRepeatKnifePercent: Math.min(100, Math.max(0, val)) })
                          }
                          placeholder="%"
                          className="w-full h-9 pl-3 pr-7 font-mono font-semibold tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-sky-700"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-xs pointer-events-none">
                          %
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {[0, 15, 25, 30, 50].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => updateFinishing({ pondRepeatKnifePercent: pct })}
                            className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                              repeatKnifePercent === pct
                                ? 'border-teal-600 bg-teal-50 text-teal-800 font-semibold'
                                : 'border-slate-200 text-slate-600 hover:border-teal-300 hover:bg-teal-50/40'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Persentase biaya pisau dari harga pisau baru yang tetap dikenakan saat customer repeat order menggunakan pisau lama (standar 25%).
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <h3 className="font-semibold text-slate-900">B. Tarif Ongkos Pond (Mesin Pond)</h3>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Ongkos Pond Minimal (Rp)
                    </label>
                    <NumberInput
                      min={0}
                      step={10000}
                      value={f.pondMinDieCut}
                      onValueChange={(val) => updateFinishing({ pondMinDieCut: val })}
                      className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Batas Minimal Lembar Pond (lbr)
                    </label>
                    <NumberInput
                      min={0}
                      step={500}
                      value={f.pondBaseSheets ?? 2000}
                      onValueChange={(val) => updateFinishing({ pondBaseSheets: val })}
                      className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Lembar cetak bersih hingga batas ini dikenakan tarif minimal (standar 2.000 lbr, insit tidak menambah kelipatan).
                    </p>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Tambahan per 1.000 Lembar Berikutnya (Rp)
                    </label>
                    <NumberInput
                      min={0}
                      step={5000}
                      value={f.pondDieCutPer1000Sheets}
                      onValueChange={(val) =>
                        updateFinishing({ pondDieCutPer1000Sheets: val })
                      }
                      className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </div>

              <div className="px-5 py-3 bg-teal-50/60 text-xs text-slate-700 flex flex-wrap gap-x-6 gap-y-1">
                <span>
                  Simulasi Pisau Baru (keliling 160 cm):{' '}
                  <strong className="font-mono text-slate-900">{formatRupiah(samplePondKnife)}</strong>
                </span>
                <span>
                  Simulasi Pisau Lama ({formatNumber(repeatKnifePercent, repeatKnifePercent % 1 === 0 ? 0 : 1)}%):{' '}
                  <strong className="font-mono text-teal-800">{formatRupiah(sampleRepeatPondKnife)}</strong>
                </span>
                <span>
                  Simulasi Ongkos Pond (≤{formatNumber(pondBaseSheets)} lbr):{' '}
                  <strong className="font-mono text-slate-900">{formatRupiah(f.pondMinDieCut)}</strong>
                </span>
                <span>
                  Simulasi Ongkos Pond (5.000 lbr):{' '}
                  <strong className="font-mono text-teal-900">{formatRupiah(samplePondRun5000)}</strong>
                </span>
              </div>
            </div>
          )}

          {/* 04. ONGKOS POTONG */}
          {activeTab === 'cutting' && (
            <div className="bg-white/95 border border-amber-200/80 rounded-xl shadow-xs shadow-amber-950/5 divide-y divide-amber-100/80 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-amber-50/90 via-orange-50/40 to-white">
                <h2 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-amber-600 mr-1.5">04.</span>Acuan Ongkos Potong (Potong Plano &amp; Potong Jadi)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menghitung biaya potong kertas plano sebelum naik cetak serta potong sisir / potong jadi.
                </p>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Tarif Potong per Lembar Plano (Rp / plano)
                  </label>
                  <NumberInput
                    min={0}
                    step={50}
                    value={f.cuttingPerPlano}
                    onValueChange={(val) => updateFinishing({ cuttingPerPlano: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Minimum Charge Ongkos Potong (Rp)
                  </label>
                  <NumberInput
                    min={0}
                    step={5000}
                    value={f.cuttingMinCharge}
                    onValueChange={(val) => updateFinishing({ cuttingMinCharge: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="px-5 py-3 bg-amber-50/60 text-xs text-slate-700">
                Simulasi Ongkos Potong untuk 500 lembar plano:{' '}
                <strong className="font-mono text-amber-900">{formatRupiah(sampleCut)}</strong>
              </div>
            </div>
          )}

          {/* 05. ONGKOS LAMINASI */}
          {activeTab === 'lamination' && (
            <div className="bg-white/95 border border-violet-200/80 rounded-xl shadow-xs shadow-violet-950/5 divide-y divide-violet-100/80 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-violet-50/90 via-purple-50/40 to-white">
                <h2 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-violet-600 mr-1.5">05.</span>Acuan Ongkos Laminasi &amp; UV Vernish
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dihitung otomatis berdasarkan luas lembar cetak (P × L cm²) dikali jumlah lembar cetak dan sisi laminasi, dengan batas minimum charge.
                </p>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Laminasi Glossy (Rp / cm²)
                  </label>
                  <NumberInput
                    min={0}
                    step={0.01}
                    value={f.lamGlossyPerCm2}
                    onValueChange={(val) => updateFinishing({ lamGlossyPerCm2: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Laminasi Doff / Matte (Rp / cm²)
                  </label>
                  <NumberInput
                    min={0}
                    step={0.01}
                    value={f.lamDoffPerCm2}
                    onValueChange={(val) => updateFinishing({ lamDoffPerCm2: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Minimum Charge Laminasi (Rp)
                  </label>
                  <NumberInput
                    min={0}
                    step={10000}
                    value={f.lamMinCharge}
                    onValueChange={(val) => updateFinishing({ lamMinCharge: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    UV Vernish Glossy (Rp / cm²)
                  </label>
                  <NumberInput
                    min={0}
                    step={0.01}
                    value={f.uvVernishPerCm2}
                    onValueChange={(val) => updateFinishing({ uvVernishPerCm2: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Minimum Charge UV Vernish (Rp)
                  </label>
                  <NumberInput
                    min={0}
                    step={10000}
                    value={f.uvMinCharge}
                    onValueChange={(val) => updateFinishing({ uvMinCharge: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="px-5 py-3 bg-violet-50/60 text-xs text-slate-700">
                Simulasi Laminasi Doff 1 Sisi untuk 1.000 lbr ukuran 39,5×54,5 cm:{' '}
                <strong className="font-mono text-violet-900">{formatRupiah(sampleLam1000)}</strong>
              </div>
            </div>
          )}

          {/* 06. ONGKOS FINISHING */}
          {activeTab === 'finishing' && (
            <div className="bg-white/95 border border-fuchsia-200/80 rounded-xl shadow-xs shadow-fuchsia-950/5 divide-y divide-fuchsia-100/80 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-fuchsia-50/90 via-pink-50/40 to-white">
                <h2 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-fuchsia-600 mr-1.5">06.</span>Acuan Ongkos Finishing (Spot UV, Emboss, Lem, Tali, Lipat &amp; Jilid)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Seluruh proses pasca-cetak di luar Pond, Potong, Laminasi, dan Hot Print masuk ke komponen <strong>Ongkos Finishing</strong>.
                </p>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                {(
                  [
                    ['spotUvFilmCost', 'Spot UV — Biaya Film/Screen (Rp)', 10000],
                    ['spotUvPerCm2', 'Spot UV — Tarif Aplikasi (Rp / cm²)', 0.01],
                    ['spotUvMinCharge', 'Spot UV — Minimum Charge (Rp)', 10000],
                    ['embossClichePerCm2', 'Emboss — Klise (Rp / cm²)', 100],
                    ['embossMinCliche', 'Emboss — Minimum Klise (Rp)', 10000],
                    ['embossPressPerPcs', 'Emboss — Ongkos Tekan (Rp / pcs)', 25],
                    ['embossMinPress', 'Emboss — Minimum Ongkos (Rp)', 10000],
                    ['windowMikaPerPcs', 'Mika Jendela / Window (Rp / pcs)', 25],
                    ['windowMinCharge', 'Minimum Mika Jendela (Rp)', 10000],
                    ['glueMachinePerPcs', 'Lem Mesin Folder Gluer (Rp / pcs)', 10],
                    ['glueManualPerPcs', 'Lipat & Lem Manual (Rp / pcs)', 25],
                    ['glueMinCharge', 'Minimum Ongkos Lem (Rp)', 10000],
                    ['ropeKurPerPcs', 'Tali Kur Paper Bag (Rp / pasang)', 50],
                    ['ropePitaPerPcs', 'Tali Pita Satin (Rp / pasang)', 50],
                    ['ropeKertasPerPcs', 'Tali Kertas Twist (Rp / pasang)', 50],
                    ['foldPer1000PerFold', 'Lipat Brosur (Rp / 1.000 / lipat)', 5000],
                    ['foldMinCharge', 'Minimum Ongkos Lipat (Rp)', 5000],
                    ['saddleStitchPerPcs', 'Jilid Steples Tengah (Rp / pcs)', 50],
                    ['perfectBindingPerPcs', 'Jilid Lem Panas (Rp / pcs)', 100],
                    ['spiralPerPcs', 'Jilid Spiral Kawat (Rp / pcs)', 100],
                    ['klemSengPerPcs', 'Jilid Klem Seng (Rp / pcs)', 50],
                    ['kalenderBoardPerPcs', 'Dudukan Kalender Meja (Rp / pcs)', 250],
                    ['bindingMinCharge', 'Minimum Ongkos Jilid (Rp)', 10000],
                  ] as [keyof FinishingRates, string, number][]
                ).map(([key, label, step]) => (
                  <div key={key} className="space-y-1">
                    <label className="block font-medium text-slate-700">{label}</label>
                    <NumberInput
                      min={0}
                      step={step}
                      value={f[key]}
                      onValueChange={(val) => updateFinishing({ [key]: val })}
                      className="w-full h-9 px-3 font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-700"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 07. HOT PRINT */}
          {activeTab === 'hotprint' && (
            <div className="bg-white/95 border border-orange-200/80 rounded-xl shadow-xs shadow-orange-950/5 divide-y divide-orange-100/80 overflow-hidden">
              <div className="p-5 bg-gradient-to-r from-orange-50/90 via-amber-50/45 to-white">
                <h2 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-orange-600 mr-1.5">07.</span>Acuan Hot Print / Poly Foil (Emas, Perak, Warna)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menghitung biaya pembuatan klise kuningan/tembaga berdasarkan luas cm² ditambah ongkos tekan foil per pcs.
                </p>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Tarif Klise Hot Print (Rp / cm²)
                  </label>
                  <NumberInput
                    min={0}
                    step={100}
                    value={f.hotprintClichePerCm2}
                    onValueChange={(val) =>
                      updateFinishing({ hotprintClichePerCm2: val })
                    }
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Minimum Biaya Klise Hot Print (Rp)
                  </label>
                  <NumberInput
                    min={0}
                    step={10000}
                    value={f.hotprintMinCliche}
                    onValueChange={(val) => updateFinishing({ hotprintMinCliche: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Ongkos Tekan Hot Print (Rp / pcs)
                  </label>
                  <NumberInput
                    min={0}
                    step={25}
                    value={f.hotprintStampPerPcs}
                    onValueChange={(val) =>
                      updateFinishing({ hotprintStampPerPcs: val })
                    }
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Minimum Ongkos Tekan Hot Print (Rp)
                  </label>
                  <NumberInput
                    min={0}
                    step={10000}
                    value={f.hotprintMinStamp}
                    onValueChange={(val) => updateFinishing({ hotprintMinStamp: val })}
                    className="w-full h-9 px-3 font-mono tabular-nums border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="px-5 py-3 bg-orange-50/60 text-xs text-slate-700">
                Simulasi Hot Print klise 25 cm² untuk {formatNumber(1000)} pcs:{' '}
                <strong className="font-mono text-orange-900">{formatRupiah(sampleHotprint)}</strong>
              </div>
            </div>
          )}

          {/* 08. ADD ON / TAMBAHAN LAIN */}
          {activeTab === 'addons' && (
            <div className="space-y-4">
              <div className="bg-white/95 border border-rose-200/80 rounded-xl shadow-xs shadow-rose-950/5 overflow-hidden">
                <div className="px-5 py-4 border-b border-rose-100 bg-gradient-to-r from-rose-50/90 via-pink-50/40 to-white">
                  <h2 className="text-sm font-semibold text-slate-900">
                    <span className="font-mono text-rose-600 mr-1.5">08.</span>Acuan Add On / Tambahan Lain
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Daftar biaya tambahan (desain, dummy sample, packing kardus, wrapping, pengiriman, dll.) yang dapat langsung dicentang di kalkulator.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-rose-100 bg-rose-50/45 text-rose-900/80">
                        <th className="py-2.5 px-4 text-left font-semibold">Nama Add On</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Keterangan</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Satuan Hitung</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Harga Acuan (Rp)</th>
                        <th className="py-2.5 px-3 text-center font-semibold w-12">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(config.addOnPresets || []).map((addon) => (
                        <tr key={addon.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4">
                            <input
                              type="text"
                              value={addon.name}
                              onChange={(e) => updateAddOn(addon.id, { name: e.target.value })}
                              className="w-full h-8 px-2 text-xs font-medium border border-slate-200 rounded focus:outline-none focus:border-sky-700"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={addon.description || ''}
                              onChange={(e) =>
                                updateAddOn(addon.id, { description: e.target.value })
                              }
                              placeholder="Keterangan singkat"
                              className="w-full h-8 px-2 text-xs text-slate-600 border border-slate-200 rounded focus:outline-none focus:border-sky-700"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <select
                              value={addon.pricingMode}
                              onChange={(e) =>
                                updateAddOn(addon.id, {
                                  pricingMode: e.target.value as 'flat' | 'per_pcs',
                                })
                              }
                              className="h-8 px-2 text-xs bg-white border border-slate-200 rounded"
                            >
                              <option value="flat">Flat (per order)</option>
                              <option value="per_pcs">Per Pcs (× oplah)</option>
                            </select>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <NumberInput
                              min={0}
                              step={addon.pricingMode === 'per_pcs' ? 25 : 10000}
                              value={addon.defaultPrice}
                              onValueChange={(val) =>
                                updateAddOn(addon.id, { defaultPrice: val })
                              }
                              className="w-28 h-8 px-2 text-right font-mono tabular-nums border border-slate-200 rounded focus:outline-none focus:border-sky-700"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteAddOn(addon.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              title="Hapus Add On"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Add New Add-On Form */}
              <form
                onSubmit={handleAddAddOn}
                className="bg-rose-50/50 border border-rose-200/80 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs"
              >
                <div className="sm:col-span-4">
                  <label className="block font-medium text-slate-700 mb-1">
                    Tambah Item Add On Baru
                  </label>
                  <input
                    type="text"
                    required
                    value={newAddOnName}
                    onChange={(e) => setNewAddOnName(e.target.value)}
                    placeholder="Contoh: Sticker Segel / Insert Tray"
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-medium text-slate-700 mb-1">Keterangan</label>
                  <input
                    type="text"
                    value={newAddOnDesc}
                    onChange={(e) => setNewAddOnDesc(e.target.value)}
                    placeholder="Opsional"
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Satuan</label>
                  <select
                    value={newAddOnMode}
                    onChange={(e) => setNewAddOnMode(e.target.value as 'flat' | 'per_pcs')}
                    className="w-full h-9 px-2 bg-white border border-slate-300 rounded-md"
                  >
                    <option value="flat">Flat</option>
                    <option value="per_pcs">Per Pcs</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Harga (Rp)</label>
                  <NumberInput
                    min={0}
                    required
                    value={newAddOnPrice}
                    onValueChange={(val) => setNewAddOnPrice(val)}
                    placeholder="Rp"
                    className="w-full h-9 px-2.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-1">
                  <button
                    type="submit"
                    className="w-full h-9 inline-flex items-center justify-center gap-1 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer"
                    title="Tambah Add On"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 09. PROFIL & KOP SURAT */}
          {activeTab === 'company' && (
            <div className="bg-white/95 border border-emerald-200/80 rounded-xl shadow-xs shadow-emerald-950/5 overflow-hidden">
              <div className="p-5 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/90 via-teal-50/40 to-white">
                <h2 className="text-sm font-semibold text-slate-900">
                  <span className="font-mono text-emerald-600 mr-1.5">09.</span>Profil Percetakan &amp; Ketentuan Surat Penawaran
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ditampilkan otomatis pada kop Surat Penawaran PDF dan pesan WhatsApp.
                </p>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Nama Percetakan / Usaha
                  </label>
                  <input
                    type="text"
                    value={config.companyName}
                    onChange={(e) => onChange({ ...config, companyName: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Alamat Workshop / Kantor
                  </label>
                  <input
                    type="text"
                    value={config.companyAddress}
                    onChange={(e) => onChange({ ...config, companyAddress: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    No. Telepon / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={config.companyPhone}
                    onChange={(e) => onChange({ ...config, companyPhone: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={config.companyEmail}
                    onChange={(e) => onChange({ ...config, companyEmail: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Estimasi Waktu Produksi
                  </label>
                  <input
                    type="text"
                    value={config.defaultLeadTime}
                    onChange={(e) => onChange({ ...config, defaultLeadTime: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Ketentuan Pembayaran
                  </label>
                  <input
                    type="text"
                    value={config.defaultPaymentTerms}
                    onChange={(e) => onChange({ ...config, defaultPaymentTerms: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 10. SIMPAN & DAFTAR ACUAN HARGA HPP */}
          {activeTab === 'saved' && (
            <div className="space-y-5">
              {/* Save current edited config as named preset */}
              <form
                onSubmit={handleCreatePreset}
                className="bg-white/95 border border-cyan-200/80 rounded-xl shadow-xs shadow-cyan-950/5 divide-y divide-cyan-100/80 overflow-hidden"
              >
                <div className="p-5 bg-gradient-to-r from-cyan-50/90 via-sky-50/45 to-white">
                  <h2 className="text-sm font-semibold text-slate-900">
                    <span className="font-mono text-cyan-600 mr-1.5">10.</span>Simpan Acuan Harga HPP sebagai Profil
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Simpan seluruh pengaturan harga kertas, mesin, pond, potong, laminasi, finishing, hot print, dan add-on yang sudah Anda edit agar bisa diterapkan kembali kapan saja.
                  </p>
                </div>

                <div className="p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs">
                  <div className="sm:col-span-5">
                    <label className="block font-medium text-slate-700 mb-1">
                      Nama Acuan Harga
                    </label>
                    <input
                      type="text"
                      required
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="Contoh: Harga Bahan Mei 2026 / Tarif Reseller"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-medium text-slate-700 mb-1">
                      Catatan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={presetNote}
                      onChange={(e) => setPresetNote(e.target.value)}
                      placeholder="Misal: Supplier A + Oliver 66"
                      className="w-full h-9 px-3 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan Profil
                    </button>
                  </div>
                </div>
              </form>

              {/* Saved Presets List */}
              <div className="bg-white/95 border border-cyan-200/80 rounded-xl shadow-xs shadow-cyan-950/5 overflow-hidden">
                <div className="px-5 py-4 border-b border-cyan-100 bg-gradient-to-r from-cyan-50/75 via-indigo-50/40 to-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Daftar Acuan Harga Tersimpan ({savedPresets.length})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Klik <strong>Terapkan</strong> untuk memuat kembali data acuan harga ke kalkulator, atau <strong>Perbarui</strong> untuk menimpa dengan editan saat ini.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Ekspor JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Impor JSON
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </div>
                </div>

                {importError && (
                  <div className="px-5 py-2.5 text-xs text-rose-700 bg-rose-50 border-b border-rose-200">
                    {importError}
                  </div>
                )}

                {savedPresets.length === 0 ? (
                  <div className="p-8 text-center space-y-1.5">
                    <div className="w-10 h-10 mx-auto rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center">
                      <BookmarkCheck className="w-5 h-5" />
                    </div>
                    <div className="text-sm font-semibold text-slate-800">
                      Belum Ada Profil Acuan Tersimpan
                    </div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Isi nama acuan pada form di atas lalu klik <strong>Simpan Profil</strong> untuk menyimpan data harga yang sudah Anda edit agar mudah diterapkan kembali.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {savedPresets.map((preset) => {
                      const savedDate = new Date(preset.savedAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      const isActiveMatch =
                        JSON.stringify(preset.config) === activeConfigJson;

                      return (
                        <div
                          key={preset.id}
                          className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isActiveMatch ? 'bg-sky-50/50' : 'hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-sm font-semibold text-slate-900">
                                {preset.name}
                              </span>
                              {isActiveMatch && (
                                <span className="text-[11px] font-semibold text-emerald-700">
                                  Sedang Diterapkan
                                </span>
                              )}
                            </div>
                            {preset.note && (
                              <div className="text-xs text-slate-600">{preset.note}</div>
                            )}
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              Disimpan {savedDate} · {preset.config.papers.length} kertas ·{' '}
                              {preset.config.machines.length} mesin · Lam Glossy{' '}
                              {preset.config.finishing.lamGlossyPerCm2}/cm² · Doff{' '}
                              {preset.config.finishing.lamDoffPerCm2}/cm²
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onApplyPreset(preset);
                                showNotice(`Acuan "${preset.name}" berhasil diterapkan kembali.`);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Terapkan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdatePreset(preset.id, config);
                                showNotice(`Profil "${preset.name}" diperbarui dengan data saat ini.`);
                              }}
                              title="Timpa profil ini dengan data harga yang sedang diedit"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Perbarui
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePreset(preset.id)}
                              title="Hapus profil tersimpan"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Team Editor Cloud Management Card */}
              <div className="bg-white/95 border border-emerald-200/80 rounded-xl shadow-xs shadow-emerald-950/5 overflow-hidden">
                <div className="px-5 py-4 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/85 via-teal-50/45 to-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-emerald-600" />
                      Tim Editor Cloud (Akses Simpan &amp; Terapkan ke Semua User)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Email Google yang terdaftar di bawah ini diizinkan mengedit, menambah, menghapus, dan menerapkan Acuan Harga secara langsung ke semua user.
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  {/* Primary Owner */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
                    <div>
                      <div className="font-semibold text-slate-900 font-mono">
                        {BOOTSTRAPPED_ADMIN_EMAIL}
                      </div>
                      <div className="text-[11px] text-emerald-800">
                        Admin Utama (Akses Permanen)
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700">Aktif</span>
                  </div>

                  {cloudSync.isAdmin ? (
                    <>
                      {/* Additional authorized team emails */}
                      {cloudSync.adminEmails.length > 0 && (
                        <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
                          {cloudSync.adminEmails.map((rec) => (
                            <div
                              key={rec.email}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-white hover:bg-slate-50/70"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 font-mono truncate">
                                  {rec.email}
                                </div>
                                {rec.label && (
                                  <div className="text-[11px] text-slate-500">{rec.label}</div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleRemoveEditorClick(rec.email)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-md cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                Cabut Akses
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {editorError && (
                        <div className="px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                          {editorError}
                        </div>
                      )}

                      {/* Add new team editor email form */}
                      <form
                        onSubmit={handleAddEditorSubmit}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1"
                      >
                        <div className="sm:col-span-5">
                          <label className="block font-medium text-slate-700 mb-1">
                            Email Google Tim Baru
                          </label>
                          <input
                            type="email"
                            required
                            value={newEditorEmail}
                            onChange={(e) => setNewEditorEmail(e.target.value)}
                            placeholder="contoh: estimator.tim@gmail.com"
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <label className="block font-medium text-slate-700 mb-1">
                            Nama / Jabatan (Opsional)
                          </label>
                          <input
                            type="text"
                            value={newEditorLabel}
                            onChange={(e) => setNewEditorLabel(e.target.value)}
                            placeholder="Misal: Admin Estimasi"
                            className="w-full h-9 px-3 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <button
                            type="submit"
                            disabled={isSavingEditor}
                            className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            {isSavingEditor ? 'Menambahkan...' : 'Tambah Editor'}
                          </button>
                        </div>
                      </form>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                      <span>
                        Masuk dengan akun Admin untuk melihat atau menambahkan email Tim Editor Cloud lainnya.
                      </span>
                      {!cloudSync.firebaseUser && (
                        <button
                          type="button"
                          onClick={cloudSync.onSignInAdmin}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md cursor-pointer whitespace-nowrap"
                        >
                          Masuk Admin Google
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Bottom Publish Bar whenever changes (edit/add/delete) are pending */}
      {showStickyPublishBar && (
        <div className="no-print fixed bottom-2 inset-x-3 md:sticky md:bottom-3 md:inset-x-auto z-20 mx-auto max-w-4xl transform-gpu">
          <div className="mobile-keep-shadow flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#ecfdf5] border-2 border-emerald-400/90 shadow-md md:shadow-lg shadow-emerald-950/10">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
              <CloudUpload className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5 sm:mt-0" />
              <div className="text-xs text-emerald-950">
                <span className="font-semibold">
                  {cloudSync.isInitializedInCloud
                    ? 'Ada perubahan Acuan Harga yang belum disimpan ke Cloud.'
                    : 'Acuan Harga belum dipublikasikan ke Cloud.'}
                </span>{' '}
                <span className="text-emerald-900/85">
                  Klik tombol di samping agar semua edit, penambahan, atau penghapusan langsung diterapkan ke seluruh user.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
              {cloudSync.isInitializedInCloud && cloudSync.hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={cloudSync.isSavingCloud}
                  onClick={cloudSync.onDiscardChanges}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  Batal / Muat Ulang
                </button>
              )}
              <button
                type="button"
                disabled={cloudSync.isSavingCloud || cloudSync.isSigningInCloud}
                onClick={() => void cloudSync.onSaveToCloud(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                {cloudSync.isSavingCloud
                  ? 'Menyimpan & Menerapkan...'
                  : cloudSync.isSigningInCloud
                    ? 'Menghubungkan Google...'
                    : 'Simpan & Terapkan ke Semua User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
