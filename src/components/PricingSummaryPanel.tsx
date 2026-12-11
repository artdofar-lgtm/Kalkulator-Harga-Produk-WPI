import React, { useState } from 'react';
import {
  CalculationResult,
  CalculatorInput,
  MasterPriceConfig,
  MasterPriceTab,
} from '../types/printing';
import {
  formatNumber,
  formatRupiah,
  generateWhatsAppText,
} from '../lib/calculator';
import { PlanoImpositionDiagram } from './PlanoImpositionDiagram';
import {
  AlertTriangle,
  BookmarkPlus,
  Calculator,
  Check,
  Copy,
  FilePlus2,
  Grid2x2,
  Layers,
  ReceiptText,
  SlidersHorizontal,
} from 'lucide-react';

interface PricingSummaryPanelProps {
  input: CalculatorInput;
  result: CalculationResult;
  config: MasterPriceConfig;
  onSelectQty: (qty: number) => void;
  onSelectPlano: (variantId: string) => void;
  onSaveEstimate: () => void;
  onAddToQuotation: () => void;
  onOpenMasterTab: (tab: MasterPriceTab) => void;
}

type SummaryTab = 'hpp' | 'plano' | 'tiers';

export const PricingSummaryPanel: React.FC<PricingSummaryPanelProps> = ({
  input,
  result,
  config,
  onSelectQty,
  onSelectPlano,
  onSaveEstimate,
  onAddToQuotation,
  onOpenMasterTab,
}) => {
  const [activeTab, setActiveTab] = useState<SummaryTab>('hpp');
  const [copiedWa, setCopiedWa] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [addedQuoteNotice, setAddedQuoteNotice] = useState(false);

  const handleCopyWhatsApp = async () => {
    if (!result.valid) return;
    const text = generateWhatsAppText(input, result, config);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2000);
    }
  };

  const handleSave = () => {
    onSaveEstimate();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleAddQuote = () => {
    onAddToQuotation();
    setAddedQuoteNotice(true);
    setTimeout(() => setAddedQuoteNotice(false), 1800);
  };

  if (!result.valid) {
    if (result.isIncomplete) {
      return (
        <div className="bg-[#f1f4ff]/95 border border-indigo-200/90 rounded-xl p-8 text-center space-y-2.5 shadow-xs">
          <div className="w-10 h-10 mx-auto rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
            <Calculator className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Siap Menghitung Estimasi HPP
          </h3>
          <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
            {result.errorMessage}
          </p>
        </div>
      );
    }

    return (
      <div className="bg-rose-50/95 border border-rose-200 rounded-xl p-5 space-y-3 shadow-xs">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-rose-900">
              Ukuran Tidak Muat di Plano / Mesin
            </h3>
            <p className="text-xs text-rose-700 mt-1 leading-relaxed">
              {result.errorMessage}
            </p>
            <p className="text-xs text-slate-600 mt-2">
              Saran: Ubah pilihan <strong>Ukuran Plano</strong> atau <strong>Mesin Offset</strong> ke mode <strong>Otomatis</strong>, atau pilih kertas dengan ukuran plano 79×109 / 90×120 cm.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { costs, sheets, imposition, selectedMachine, selectedPaper, selectedPlano } = result;
  const totalPaperCost = costs.paperCost + costs.innerPaperCost;

  const hppSafe = Math.max(1, costs.hppTotal);
  const segments = [
    { label: 'Bahan / Kertas', value: totalPaperCost, color: 'bg-sky-400' },
    { label: 'Cetak & Plat', value: costs.printCost + costs.plateCost, color: 'bg-indigo-400' },
    { label: 'Pond & Pisau', value: costs.pondRunCost + costs.pondKnifeCost, color: 'bg-teal-400' },
    {
      label: 'Laminasi, Finishing & Hot Print',
      value: costs.laminationCost + costs.otherFinishingCost + costs.hotprintCost,
      color: 'bg-violet-400',
    },
    { label: 'Potong & Add On', value: costs.cuttingCost + costs.addOnCost, color: 'bg-rose-400' },
  ].filter((s) => s.value > 0);

  const hppIndexColor: Record<string, string> = {
    bahan: 'text-sky-600',
    ongkos_cetak: 'text-indigo-600',
    plat_cetak: 'text-indigo-500',
    ongkos_pond: 'text-teal-600',
    pisau_pond: 'text-teal-500',
    ongkos_potong: 'text-amber-600',
    ongkos_laminasi: 'text-violet-600',
    ongkos_finishing: 'text-fuchsia-600',
    hot_print: 'text-orange-500',
    add_on: 'text-rose-500',
  };

  return (
    <div className="bg-[#eef2ff]/95 border border-indigo-200/90 rounded-xl overflow-hidden shadow-[0_4px_20px_-10px_rgba(79,70,229,0.22)]">
      {/* 1. Always-Visible Focal Price Banner (Compact Twilight Indigo-Teal Studio Gradient) */}
      <div className="h-[3px] w-full bg-gradient-to-r from-sky-300 via-violet-300 via-55% via-rose-300 to-emerald-300" />
      <div className="px-4 py-3.5 bg-gradient-to-br from-[#2C3766] via-[#2B4E78] to-[#236574] text-white">
        <div className="flex items-baseline justify-between gap-2 text-[11px] text-sky-100/90">
          <span>
            Harga Jual · <span className="font-mono tabular-nums font-semibold text-white">{formatNumber(input.qty)}</span> pcs
          </span>
          <span className="font-mono tabular-nums text-indigo-100">
            Margin {input.marginPercent}%{input.discountPercent > 0 ? ` · Diskon ${input.discountPercent}%` : ''}
            {input.includePpn ? ' · +PPN 11%' : ''}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <div className="text-2xl sm:text-[26px] font-mono font-semibold tabular-nums tracking-tight text-white">
            {formatRupiah(costs.unitPrice)}
            <span className="text-xs font-sans font-normal text-sky-200 ml-1">/ pcs</span>
          </div>
          <div className="text-right">
            <span className="text-[10.5px] text-sky-200/90 mr-1.5">Grand Total</span>
            <span className="text-base font-mono font-semibold tabular-nums text-amber-200">
              {formatRupiah(costs.grandTotal)}
            </span>
          </div>
        </div>

        <div className="mt-2.5 pt-2.5 border-t border-white/15 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg bg-white/10 px-2 py-1.5">
            <div className="text-sky-200/90 text-[10px]">HPP / pcs</div>
            <div className="font-mono font-semibold tabular-nums text-white text-xs">
              {formatRupiah(costs.hppPerUnit)}
            </div>
          </div>
          <div className="rounded-lg bg-white/10 px-2 py-1.5">
            <div className="text-indigo-200/90 text-[10px]">Total HPP</div>
            <div className="font-mono font-semibold tabular-nums text-white text-xs">
              {formatRupiah(costs.hppTotal)}
            </div>
          </div>
          <div className="rounded-lg bg-emerald-400/15 border border-emerald-200/25 px-2 py-1.5">
            <div className="text-emerald-200 text-[10px]">Laba Kotor</div>
            <div className="font-mono font-semibold tabular-nums text-emerald-200 text-xs">
              {formatRupiah(costs.subtotalPrice - costs.hppTotal)}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Primary Action Bar */}
      <div className="px-3.5 py-2 bg-gradient-to-r from-[#e2e8ff] via-[#e4f1ff] to-[#dff5ee] border-b border-indigo-200/80 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleAddQuote}
          className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {addedQuoteNotice ? (
            <>
              <Check className="w-3.5 h-3.5" />
              Masuk Penawaran
            </>
          ) : (
            <>
              <FilePlus2 className="w-3.5 h-3.5" />
              Masukkan ke Penawaran
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopyWhatsApp}
          className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium text-teal-900 bg-white/95 border border-teal-200 hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedWa ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-700" />
              Tersalin
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-teal-600" />
              Salin WA
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium text-violet-900 bg-white/95 border border-violet-200 hover:bg-violet-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {savedNotice ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-700" />
              Tersimpan
            </>
          ) : (
            <>
              <BookmarkPlus className="w-3.5 h-3.5 text-violet-600" />
              Simpan
            </>
          )}
        </button>
      </div>

      {/* Auto-Split 2 Lembar Sambung Notice */}
      {result.flatSize.souvenirBreakdown?.isSplitTwoSheets && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 leading-snug">
          <span className="font-semibold">Mode Sambung 2 Lembar (2× Lem):</span>{' '}
          Panjang utuh{' '}
          <span className="font-mono font-semibold tabular-nums">
            {result.flatSize.souvenirBreakdown.fullLengthBeforeSplitCm} cm
          </span>{' '}
          melebihi {selectedMachine?.shortName}. Dihitung otomatis{' '}
          <span className="font-mono font-semibold tabular-nums">
            {result.flatSize.width}×{result.flatSize.height} cm
          </span>{' '}
          (2 lembar bahan/box &amp; 2× lem).
        </div>
      )}

      {/* 3. Compact 4-Tone Pastel Production Spec Strip */}
      <div className="p-2.5 text-xs grid grid-cols-2 sm:grid-cols-4 gap-1.5 border-b border-indigo-200/70 bg-[#e8eeff]/75">
        <div className="rounded-lg bg-[#dff0ff] border border-sky-200/80 px-2 py-1.5">
          <div className="text-[10px] text-sky-800 font-medium">Plano Terpilih</div>
          <div className="font-mono font-semibold tabular-nums text-sky-950 text-xs">
            {selectedPlano?.label} cm
          </div>
          <div className="text-[10px] font-mono tabular-nums text-sky-800/80">
            {imposition?.totalUpPerPlano} pcs/plano
          </div>
        </div>
        <div className="rounded-lg bg-[#d9f5e9] border border-emerald-200/80 px-2 py-1.5">
          <div className="text-[10px] text-emerald-800 font-medium">Kebutuhan Plano</div>
          <div className="font-mono font-semibold tabular-nums text-emerald-950 text-xs">
            {formatNumber(sheets.totalPlanoSheets)} lbr
          </div>
          <div className="text-[10px] font-mono tabular-nums text-emerald-800/80">
            {formatNumber(sheets.netPrintSheets)}+{formatNumber(sheets.wasteSheets)} insit
          </div>
        </div>
        <div className="rounded-lg bg-[#ebe3ff] border border-violet-200/80 px-2 py-1.5">
          <div className="text-[10px] text-violet-800 font-medium">Mesin Offset</div>
          <div className="font-semibold text-violet-950 text-xs truncate">
            {selectedMachine?.shortName}
          </div>
          <div className="text-[10px] text-violet-800/80">
            {result.isAutoMachine ? 'Auto termurah' : 'Manual'}
          </div>
        </div>
        <div className="rounded-lg bg-[#ffefd6] border border-amber-200/80 px-2 py-1.5">
          <div className="text-[10px] text-amber-800 font-medium">Plat / Lintasan</div>
          <div className="font-mono font-semibold tabular-nums text-amber-950 text-xs">
            {sheets.plateCount} plat
          </div>
          <div className="text-[10px] font-mono tabular-nums text-amber-800/80">
            {formatNumber(sheets.totalImpressions)} drak
          </div>
        </div>
      </div>

      {/* 4. Tabbed Operational Insights */}
      <div className="px-3 pt-2 bg-[#e4eaff]/90 border-b border-indigo-200/80">
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: 'hpp' as SummaryTab, label: 'Ringkasan HPP', icon: ReceiptText },
              { id: 'plano' as SummaryTab, label: 'Potong Plano', icon: Grid2x2 },
              { id: 'tiers' as SummaryTab, label: 'Simulasi Oplah', icon: Layers },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-indigo-600 text-indigo-950 font-semibold bg-[#f6f8ff] rounded-t-lg shadow-2xs'
                    : 'border-transparent text-indigo-900/70 hover:text-indigo-950'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content 1: Compact Ringkasan HPP (10 Components) */}
      {activeTab === 'hpp' && (
        <div className="p-3 space-y-2.5 bg-[#f6f8ff]/95">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <span className="font-semibold text-slate-900">Komposisi 10 Komponen HPP</span>
              <button
                type="button"
                onClick={() => onOpenMasterTab('papers')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:text-indigo-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Atur Acuan
              </button>
            </div>
            <div className="h-2 w-full rounded-full overflow-hidden flex bg-indigo-100 gap-[1px]">
              {segments.map((seg) => (
                <div
                  key={seg.label}
                  style={{ width: `${(seg.value / hppSafe) * 100}%` }}
                  className={seg.color}
                  title={`${seg.label}: ${formatRupiah(seg.value)}`}
                />
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-indigo-100/70">
                {costs.hppComponents.map((comp, idx) => {
                  const isZero = comp.amount === 0;
                  const idxTone = isZero
                    ? 'text-slate-300'
                    : hppIndexColor[comp.key] || 'text-indigo-500';
                  return (
                    <tr key={comp.key} className="group hover:bg-sky-50/70 transition-colors">
                      <td className="py-1.5 pr-2 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-mono text-[10px] font-semibold w-4 shrink-0 ${idxTone}`}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`font-medium leading-tight ${
                              isZero ? 'text-slate-400' : 'text-slate-800'
                            }`}
                          >
                            {comp.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenMasterTab(comp.settingsTab)}
                            title={`Atur harga acuan ${comp.label}`}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-[10px] text-indigo-700 hover:underline ml-0.5 transition-opacity cursor-pointer"
                          >
                            atur
                          </button>
                        </div>
                        <div
                          className={`text-[10.5px] pl-5.5 leading-snug ${
                            isZero ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {comp.detail}
                        </div>
                      </td>
                      <td
                        className={`py-1.5 text-right align-top font-mono tabular-nums whitespace-nowrap ${
                          isZero ? 'text-slate-300' : 'text-slate-900 font-medium'
                        }`}
                      >
                        {formatRupiah(comp.amount)}
                      </td>
                    </tr>
                  );
                })}

                <tr className="border-t border-emerald-200 bg-[#dcf5ea] font-semibold">
                  <td className="py-2 px-2 text-emerald-950 rounded-l-md">
                    Total HPP Produksi
                    <span className="ml-1.5 font-mono font-normal text-[10.5px] text-emerald-800">
                      ({formatRupiah(costs.hppPerUnit)}/pcs)
                    </span>
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-950 whitespace-nowrap rounded-r-md">
                    {formatRupiah(costs.hppTotal)}
                  </td>
                </tr>

                <tr>
                  <td className="py-1.5 pr-2 text-slate-600">
                    Margin Profit ({Math.min(95, Math.max(0, input.marginPercent || 0))}%)
                    {input.marginPercent > 0 && (
                      <span className="ml-1 font-mono text-[10.5px] text-slate-400">
                        · HPP ÷ {formatNumber(1 - Math.min(95, Math.max(0, input.marginPercent || 0)) / 100, 2)}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                    + {formatRupiah(costs.marginAmount)}
                  </td>
                </tr>

                {costs.discountAmount > 0 && (
                  <tr>
                    <td className="py-1.5 pr-2 text-slate-600">
                      Diskon ({input.discountPercent}%)
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-rose-600 whitespace-nowrap">
                      - {formatRupiah(costs.discountAmount)}
                    </td>
                  </tr>
                )}

                {costs.ppnAmount > 0 && (
                  <tr>
                    <td className="py-1.5 pr-2 text-slate-600">PPN 11%</td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      + {formatRupiah(costs.ppnAmount)}
                    </td>
                  </tr>
                )}

                <tr className="border-t border-indigo-200 bg-[#dfe6ff] font-semibold text-sm">
                  <td className="py-2 px-2 text-indigo-950 rounded-l-md">Grand Total Penawaran</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-indigo-900 whitespace-nowrap rounded-r-md">
                    {formatRupiah(costs.grandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Content 2: Skema Potong Plano + Perbandingan Ukuran Plano */}
      {activeTab === 'plano' && (
        <div className="divide-y divide-slate-200">
          {imposition && selectedMachine && (
            <PlanoImpositionDiagram
              imposition={imposition}
              machineName={selectedMachine.shortName}
              embedded
            />
          )}

          {result.planoComparisons.length > 1 && (
            <div>
              <div className="px-4 py-3 bg-gradient-to-r from-sky-50/75 to-indigo-50/45 border-b border-indigo-100">
                <h3 className="text-xs font-semibold text-indigo-950">
                  Perbandingan Ukuran Plano ({selectedPaper?.name})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Klik baris plano untuk mengunci pilihan ukuran plano tertentu.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-indigo-100 text-indigo-900/70 text-left bg-indigo-50/35">
                      <th className="py-2 px-3 font-medium">Ukuran Plano</th>
                      <th className="py-2 px-2 font-medium text-right">Isi/Plano</th>
                      <th className="py-2 px-2 font-medium text-right">Bahan/Pcs</th>
                      <th className="py-2 px-2 font-medium text-right">Sisa</th>
                      <th className="py-2 px-3 font-medium text-right">HPP Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-50">
                    {result.planoComparisons.map((row) => (
                      <tr
                        key={row.variantId}
                        onClick={() => onSelectPlano(row.variantId)}
                        className={`cursor-pointer transition-colors ${
                          row.isSelected ? 'bg-sky-50/90' : 'hover:bg-indigo-50/35'
                        }`}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono font-medium text-slate-900">
                            {row.planoLabel} cm
                            {row.isOptimal && (
                              <span className="ml-1.5 font-sans text-[11px] font-semibold text-emerald-700">
                                Termurah
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            {formatRupiah(row.pricePerPlano)}/lbr
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {row.totalUpPerPlano} pcs
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatRupiah(row.paperCostPerPcs)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatNumber(row.wastePercent, 1)}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatRupiah(row.hppTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Content 3: Simulasi Skala Ekonomi Oplah */}
      {activeTab === 'tiers' && (
        <div>
          <div className="px-4 py-3 bg-gradient-to-r from-violet-50/75 to-rose-50/45 border-b border-indigo-100">
            <h3 className="text-xs font-semibold text-violet-950">
              Simulasi Skala Ekonomi Oplah
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik baris oplah untuk langsung menerapkan jumlah pesanan ke kalkulator.
            </p>
          </div>
          {result.tiers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-indigo-100 text-indigo-900/70 text-left bg-indigo-50/35">
                    <th className="py-2.5 px-4 font-medium">Oplah</th>
                    <th className="py-2.5 px-2 font-medium text-right">HPP / pcs</th>
                    <th className="py-2.5 px-2 font-medium text-right">Jual / pcs</th>
                    <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-50">
                  {result.tiers.map((tier) => {
                    const isCurrent = tier.qty === input.qty;
                    return (
                      <tr
                        key={tier.qty}
                        onClick={() => onSelectQty(tier.qty)}
                        className={`cursor-pointer transition-colors ${
                          isCurrent ? 'bg-violet-50/85' : 'hover:bg-indigo-50/35'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatNumber(tier.qty)} pcs
                          {tier.savingsVsFirstPercent > 0 && (
                            <span className="ml-2 font-sans text-[11px] font-medium text-emerald-700">
                              -{formatNumber(tier.savingsVsFirstPercent, 0)}%
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatRupiah(tier.hppPerUnit)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold tabular-nums text-indigo-700 whitespace-nowrap">
                          {formatRupiah(tier.unitPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatRupiah(tier.grandTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-500">
              Isi spesifikasi dan oplah untuk melihat simulasi harga bertingkat.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
