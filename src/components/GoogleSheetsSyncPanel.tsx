import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  SheetTabInfo,
  SheetsSyncSettings,
} from '../lib/googleSheetsSync';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  AlertCircle,
  Check,
  FileSpreadsheet,
  Link2,
  LogOut,
  RefreshCw,
  Unlink,
  Upload,
} from 'lucide-react';

interface GoogleSheetsSyncPanelProps {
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

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Belum pernah disinkronkan';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const GoogleSheetsSyncPanel: React.FC<GoogleSheetsSyncPanelProps> = ({
  user,
  isAuthenticated,
  isSigningIn,
  settings,
  availableTabs,
  isLoadingMeta,
  isSyncing,
  syncError,
  syncMessage,
  onSignIn,
  onSignOut,
  onConnectSpreadsheet,
  onSelectSheetTab,
  onSyncNow,
  onUpdateAutoSync,
  onDisconnectSpreadsheet,
  onImportCsvFile,
}) => {
  const [urlInput, setUrlInput] = useState(
    settings.spreadsheetUrl || settings.spreadsheetId || ''
  );
  const [manualTabInput, setManualTabInput] = useState(settings.sheetName || '');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setUrlInput(settings.spreadsheetUrl || settings.spreadsheetId || '');
  }, [settings.spreadsheetUrl, settings.spreadsheetId]);

  useEffect(() => {
    setManualTabInput(settings.sheetName || '');
  }, [settings.sheetName]);

  const handleSubmitConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    onConnectSpreadsheet(urlInput.trim());
  };

  const handleCsvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCsvFile(file);
    }
    if (csvInputRef.current) {
      csvInputRef.current.value = '';
    }
  };

  const hasLinkedSource = Boolean(settings.spreadsheetId || settings.spreadsheetUrl);
  const canSyncNow = hasLinkedSource && (isAuthenticated || settings.syncMode === 'public');

  return (
    <div className="bg-[#e8faf2]/95 border border-emerald-200/90 rounded-xl shadow-xs shadow-emerald-950/5 overflow-hidden">
      <div className="px-4 py-3 bg-gradient-to-r from-[#d2f4e5] via-[#daf6ee] to-[#dff2ff] border-b border-emerald-200/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900">
              Sinkronisasi Database Bahan dengan Google Sheets
            </div>
            <div className="text-[11px] text-slate-600 truncate">
              {hasLinkedSource
                ? `${settings.spreadsheetTitle || settings.spreadsheetId || 'Google Sheets'}${
                    settings.sheetName ? ` · Tab "${settings.sheetName}"` : ''
                  } · Terakhir: ${formatSyncTime(settings.lastSyncedAt)}`
                : 'Hubungkan Google Spreadsheet harga kertas (privat via Google atau publik via link) agar acuan bahan selalu ter-update.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing || isLoadingMeta}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
            </button>
          )}

          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={handleCsvChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            disabled={isSyncing || isLoadingMeta}
            title="Impor langsung dari file CSV hasil unduhan Google Sheets / Excel"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-teal-900 bg-white/90 border border-teal-200 hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor CSV
          </button>

          {!isAuthenticated ? (
            <GoogleSignInButton
              onClick={() => onSignIn(false)}
              disabled={isSigningIn}
              label={isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
              compact
            />
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              title="Keluar dari akun Google"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-3">
        {/* Connection status line */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          {isAuthenticated ? (
            <span>
              Terhubung dengan Google sebagai{' '}
              <strong className="text-slate-900">{user?.email || user?.displayName}</strong>{' '}
              (mendukung spreadsheet privat &amp; pemilihan tab otomatis)
            </span>
          ) : (
            <span>
              Tempel link Google Spreadsheet yang dibagikan (<em>Siapa saja yang memiliki link dapat melihat</em>) untuk sinkronisasi langsung, atau klik <strong>Sign in with Google</strong> untuk sheet privat.
            </span>
          )}
          {settings.lastSyncedCount > 0 && (
            <span className="font-mono tabular-nums text-emerald-800 font-semibold">
              {settings.lastSyncedCount} jenis kertas tersinkron · {formatSyncTime(settings.lastSyncedAt)}
            </span>
          )}
        </div>

        {/* Spreadsheet URL / ID Connect Form — ALWAYS visible */}
        <form onSubmit={handleSubmitConnect} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Tempel link Google Spreadsheet (https://docs.google.com/spreadsheets/d/...) atau ID"
              className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={isLoadingMeta || isSyncing || !urlInput.trim()}
            className="h-9 px-3.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoadingMeta || isSyncing
              ? 'Memuat Sheet...'
              : hasLinkedSource
                ? 'Muat / Sinkronkan Sheet'
                : 'Hubungkan & Sinkronkan'}
          </button>
        </form>

        {/* Tab selector + Auto-sync settings when connected */}
        {hasLinkedSource && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-emerald-200/70 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tab Sheet Sumber Harga Bahan
              </label>
              {availableTabs.length > 0 ? (
                <select
                  value={settings.sheetName}
                  onChange={(e) => onSelectSheetTab(e.target.value)}
                  disabled={isLoadingMeta || isSyncing}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-700"
                >
                  {availableTabs.map((tab) => (
                    <option key={tab.sheetId} value={tab.title}>
                      {tab.title}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={manualTabInput}
                    onChange={(e) => setManualTabInput(e.target.value)}
                    placeholder="Otomatis dari link (opsional: ketik nama tab)"
                    className="flex-1 h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-700"
                  />
                  {manualTabInput.trim() !== (settings.sheetName || '').trim() && (
                    <button
                      type="button"
                      onClick={() => onSelectSheetTab(manualTabInput.trim())}
                      disabled={isSyncing}
                      className="h-9 px-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      Pakai Tab
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="sm:col-span-5 flex items-center gap-3 h-9">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={settings.autoSyncEnabled}
                  onChange={(e) =>
                    onUpdateAutoSync(e.target.checked, settings.autoSyncIntervalMinutes)
                  }
                  className="rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                />
                Auto-update setiap
              </label>
              <select
                value={settings.autoSyncIntervalMinutes}
                disabled={!settings.autoSyncEnabled}
                onChange={(e) =>
                  onUpdateAutoSync(settings.autoSyncEnabled, Number(e.target.value))
                }
                className="h-9 px-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md disabled:opacity-50"
              >
                <option value={1}>1 menit</option>
                <option value={5}>5 menit</option>
                <option value={15}>15 menit</option>
                <option value={30}>30 menit</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex sm:justify-end">
              <button
                type="button"
                onClick={onDisconnectSpreadsheet}
                className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium text-slate-500 hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Unlink className="w-3.5 h-3.5" />
                Putus Link
              </button>
            </div>
          </div>
        )}

        {syncError && (
          <div className="flex flex-wrap items-start justify-between gap-2 px-3 py-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{syncError}</span>
            </div>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onSignIn(true)}
                disabled={isSigningIn}
                className="px-2.5 py-1 text-[11px] font-semibold text-rose-900 bg-white border border-rose-300 hover:bg-rose-100 rounded cursor-pointer whitespace-nowrap shrink-0"
              >
                Login Google &amp; Beri Izin
              </button>
            )}
          </div>
        )}

        {syncMessage && !syncError && (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
            <Check className="w-4 h-4 shrink-0" />
            <span>{syncMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
};
