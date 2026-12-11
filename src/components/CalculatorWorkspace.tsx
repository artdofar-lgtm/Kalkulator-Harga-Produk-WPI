import React, { useState } from 'react';
import {
  BindingType,
  CalculationResult,
  CalculatorInput,
  ColorMode,
  FoodBoxStyle,
  GlueType,
  LaminationType,
  MasterPriceConfig,
  MasterPriceTab,
  OffsetMachine,
  PaperGroup,
  ProductType,
  SouvenirBoxStyle,
} from '../types/printing';
import {
  PRODUCT_CATALOG,
  STANDARD_OFFSET_SIZES,
} from '../data/masterDefaults';
import { formatRupiah, getProductMeta } from '../lib/calculator';
import { PackagingDimensionPreview } from './PackagingDimensionPreview';
import { NumberInput } from './NumberInput';
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface CalculatorWorkspaceProps {
  input: CalculatorInput;
  onChange: (next: CalculatorInput) => void;
  config: MasterPriceConfig;
  result: CalculationResult;
  onReset: () => void;
  onUpdateMachine: (machineId: string, patch: Partial<OffsetMachine>) => void;
  onOpenMasterTab: (tab: MasterPriceTab) => void;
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

const COLOR_OPTIONS: { value: ColorMode; label: string }[] = [
  { value: '4/0', label: '4/0 (Full Color 1 Sisi)' },
  { value: '4/4', label: '4/4 (Full Color Bolak-Balik)' },
  { value: '2/0', label: '2/0 (2 Warna 1 Sisi)' },
  { value: '2/2', label: '2/2 (2 Warna Bolak-Balik)' },
  { value: '1/0', label: '1/0 (1 Warna / Hitam 1 Sisi)' },
  { value: '1/1', label: '1/1 (1 Warna Bolak-Balik)' },
];

const LAMINATION_OPTIONS: { value: LaminationType; label: string }[] = [
  { value: 'none', label: 'Tanpa Laminasi' },
  { value: 'doff_1', label: 'Laminasi Doff / Matte 1 Sisi' },
  { value: 'doff_2', label: 'Laminasi Doff / Matte 2 Sisi' },
  { value: 'glossy_1', label: 'Laminasi Glossy 1 Sisi' },
  { value: 'glossy_2', label: 'Laminasi Glossy 2 Sisi' },
  { value: 'uv_glossy_1', label: 'UV Vernish Glossy 1 Sisi' },
  { value: 'uv_doff_1', label: 'UV Vernish Doff 1 Sisi' },
];

export const CalculatorWorkspace: React.FC<CalculatorWorkspaceProps> = ({
  input,
  onChange,
  config,
  result,
  onReset,
  onUpdateMachine,
  onOpenMasterTab,
}) => {
  const [editingMachine, setEditingMachine] = useState(false);
  const [showAddOns, setShowAddOns] = useState(
    () => (input.selectedAddOnIds || []).length > 0 || (input.extraCost || 0) > 0
  );

  const meta = getProductMeta(input.productType);
  const selectedPaper =
    config.papers.find((p) => p.id === input.paperId) || config.papers[0];
  const activeMachine =
    (input.machineId === 'auto'
      ? result.selectedMachine
      : config.machines.find((m) => m.id === input.machineId)) || config.machines[0];

  const update = (patch: Partial<CalculatorInput>) => {
    onChange({ ...input, ...patch });
  };

  const updateFinishing = (patch: Partial<CalculatorInput['finishing']>) => {
    onChange({
      ...input,
      finishing: { ...input.finishing, ...patch },
    });
  };

  const handleProductTypeChange = (nextType: ProductType) => {
    const nextMeta = getProductMeta(nextType);
    const patch: Partial<CalculatorInput> = {
      productType: nextType,
      overrideFlatSize: !nextMeta.uses3D,
      printCopiesPerSheet: 1,
    };

    if (nextType === 'packaging_makanan') {
      patch.foodBoxStyle = input.foodBoxStyle || 'tutup_full';
      patch.lengthCm = 20;
      patch.widthCm = 20;
      patch.heightCm = 7;
      patch.bleedCm = 0;
      patch.paperId = 'duplex-310';
      patch.planoVariantId = 'auto';
      patch.colorMode = '4/0';
      patch.finishing = {
        ...input.finishing,
        lamination: 'none',
        pondDieCut: true,
        glueType: 'none',
        ropeType: 'none',
        binding: 'none',
        calendarStandBoard: false,
      };
    } else if (nextType === 'packaging_souvenir') {
      patch.souvenirStyle = input.souvenirStyle || 'jinjing';
      patch.lengthCm = 21;
      patch.widthCm = 5;
      patch.heightCm = 21;
      patch.souvenirHandleCm = 6;
      patch.souvenirTuckFlapCm = 2;
      patch.bleedCm = 0;
      patch.paperId = 'ivory-300';
      patch.planoVariantId = 'auto';
      patch.colorMode = '4/0';
      patch.finishing = {
        ...input.finishing,
        lamination: 'doff_1',
        pondDieCut: true,
        glueType: 'machine',
        ropeType: 'none',
        binding: 'none',
        calendarStandBoard: false,
      };
    } else if (nextType === 'brosur_flyer') {
      patch.flatWidthCm = 21;
      patch.flatHeightCm = 14.8;
      patch.bleedCm = 0.3;
      patch.paperId = 'ap-150';
      patch.planoVariantId = 'auto';
      patch.colorMode = '4/4';
      patch.finishing = {
        ...input.finishing,
        lamination: 'none',
        pondDieCut: false,
        windowPatch: false,
        glueType: 'none',
        ropeType: 'none',
        binding: 'none',
        calendarStandBoard: false,
      };
    } else if (nextType === 'buku_katalog') {
      patch.flatWidthCm = 21;
      patch.flatHeightCm = 29.7;
      patch.bleedCm = 0.3;
      patch.innerPages = 16;
      patch.paperId = 'ac-260';
      patch.innerPaperId = 'ap-150';
      patch.planoVariantId = 'auto';
      patch.colorMode = '4/4';
      patch.innerColorMode = '4/4';
      patch.finishing = {
        ...input.finishing,
        lamination: 'doff_1',
        pondDieCut: false,
        windowPatch: false,
        glueType: 'none',
        ropeType: 'none',
        binding: 'saddle_stitch',
        calendarStandBoard: false,
      };
    } else if (nextType === 'kalender') {
      patch.flatWidthCm = 21;
      patch.flatHeightCm = 15;
      patch.bleedCm = 0.3;
      patch.calendarSheets = 7;
      patch.paperId = 'ac-260';
      patch.planoVariantId = 'auto';
      patch.colorMode = '4/4';
      patch.finishing = {
        ...input.finishing,
        lamination: 'none',
        pondDieCut: false,
        windowPatch: false,
        glueType: 'none',
        ropeType: 'none',
        binding: 'spiral',
        calendarStandBoard: true,
      };
    } else if (nextType === 'map_folder') {
      patch.flatWidthCm = 23;
      patch.flatHeightCm = 31;
      patch.bleedCm = 0.3;
      patch.paperId = 'ac-310';
      patch.planoVariantId = 'auto';
      patch.colorMode = '4/0';
      patch.finishing = {
        ...input.finishing,
        lamination: 'doff_1',
        pondDieCut: true,
        windowPatch: false,
        glueType: 'manual',
        ropeType: 'none',
        binding: 'none',
        calendarStandBoard: false,
      };
    }

    onChange({ ...input, ...patch });
  };

  const handlePaperChange = (nextPaperId: string) => {
    const nextPaper = config.papers.find((p) => p.id === nextPaperId);
    const patch: Partial<CalculatorInput> = {
      paperId: nextPaperId,
      planoVariantId: 'auto',
    };
    if (nextPaper?.preLaminated && input.finishing.lamination !== 'none') {
      patch.finishing = { ...input.finishing, lamination: 'none' };
    }
    update(patch);
  };

  const packagingTypes = PRODUCT_CATALOG.filter((p) => p.category === 'packaging');
  const activeAddOnCount =
    (input.selectedAddOnIds || []).length + ((input.extraCost || 0) > 0 ? 1 : 0);

  const masterRepeatPct = Math.min(
    100,
    Math.max(0, config.finishing.pondRepeatKnifePercent ?? 25)
  );
  const activeRepeatPct = Math.min(
    100,
    Math.max(0, input.finishing.reusePondKnifePercent ?? masterRepeatPct)
  );
  const isRepeatOverridden =
    input.finishing.reusePondKnifePercent !== undefined &&
    input.finishing.reusePondKnifePercent !== masterRepeatPct;

  const hasFinishingSubControls =
    (input.finishing.pondDieCut && input.finishing.reusePondKnife) ||
    input.finishing.hotprint ||
    input.finishing.emboss;

  return (
    <div className="space-y-3">
      {/* CARD 01: PRODUK, UKURAN, OPLAH & 3D PREVIEW (Pastel Sky Bento Module) */}
      <section
        id="step-produk"
        className="bg-[#eaf4ff]/95 border border-sky-200/90 rounded-xl shadow-[0_2px_14px_-8px_rgba(14,116,144,0.22)] overflow-hidden"
      >
        <div className="px-3.5 py-2 bg-gradient-to-r from-[#d6ebff] via-[#dfe6ff] to-[#e7f3ff] border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xs font-bold text-sky-700">01</span>
            <h2 className="text-sm font-semibold text-slate-900">
              Produk, Ukuran, Oplah &amp; Preview
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {meta.uses3D && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={input.overrideFlatSize}
                  onChange={(e) =>
                    update({
                      overrideFlatSize: e.target.checked,
                      flatWidthCm: result.flatSize.width,
                      flatHeightCm: result.flatSize.height,
                    })
                  }
                  className="rounded border-sky-300 text-sky-600 focus:ring-sky-500"
                />
                Input bentangan manual
              </label>
            )}
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50/90 border border-rose-200 hover:bg-rose-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Kosong
            </button>
          </div>
        </div>

        <div className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left 7 cols: Compact Product + Model + Dimensions + Oplah + Isi */}
          <div className="lg:col-span-7 space-y-2.5 min-w-0">
            {/* Row 1: Packaging Type + Box Style side-by-side compact */}
            <div className="grid grid-cols-2 gap-2">
              {packagingTypes.map((item) => {
                const active = input.productType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleProductTypeChange(item.id)}
                    className={`px-3 py-2 rounded-lg border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white/85 text-slate-700 border-sky-200/80 hover:border-sky-400 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight truncate">{item.label}</div>
                    <div
                      className={`text-[10.5px] mt-0.5 truncate ${
                        active ? 'text-sky-100' : 'text-slate-500'
                      }`}
                    >
                      {item.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Row 2: Model Sub-Selector */}
            {meta.uses3D && !input.overrideFlatSize && input.productType === 'packaging_makanan' && (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      value: 'tutup_full' as FoodBoxStyle,
                      title: 'Tutup Full (Landscape)',
                      formula: 'Pjg (L×2)+(T×3)+1 · Lbr P+(T×2)+1,5',
                    },
                    {
                      value: 'tutup_tidak_full' as FoodBoxStyle,
                      title: 'Tutup Tidak Full (½ T)',
                      formula: 'Area (T×2)+(L×2)+T/2 × (T×2)+P',
                    },
                  ] as const
                ).map((opt) => {
                  const active = (input.foodBoxStyle || 'tutup_full') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update({ foodBoxStyle: opt.value })}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-500 bg-sky-100/90 text-sky-950'
                          : 'border-sky-200/70 bg-white/75 text-slate-700 hover:border-sky-300 hover:bg-white'
                      }`}
                    >
                      <div className="text-[11.5px] font-semibold truncate">{opt.title}</div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                        {opt.formula}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {meta.uses3D && !input.overrideFlatSize && input.productType === 'packaging_souvenir' && (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      value: 'jinjing' as SouvenirBoxStyle,
                      title: 'Box Souvenir Jinjing',
                      formula: 'Tutup L/2 + Jinjing 5–6 cm',
                    },
                    {
                      value: 'tutup_selip' as SouvenirBoxStyle,
                      title: 'Tutup Selip (Tanpa Jinjing)',
                      formula: 'Tutup L penuh + Lidah 1,5–2 cm',
                    },
                  ] as const
                ).map((opt) => {
                  const active = (input.souvenirStyle || 'jinjing') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update({ souvenirStyle: opt.value })}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-indigo-500 bg-indigo-100/85 text-indigo-950'
                          : 'border-sky-200/70 bg-white/75 text-slate-700 hover:border-indigo-300 hover:bg-white'
                      }`}
                    >
                      <div className="text-[11.5px] font-semibold truncate">{opt.title}</div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                        {opt.formula}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Row 3: Dimensions + Oplah on ONE crisp horizontal row */}
            {meta.uses3D && !input.overrideFlatSize ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-sky-950/80 mb-0.5">
                      Panjang P (cm)
                    </label>
                    <NumberInput
                      min={0}
                      step={0.5}
                      value={input.lengthCm}
                      onValueChange={(val) => update({ lengthCm: val })}
                      placeholder="cm"
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-sky-950/80 mb-0.5">
                      Lebar L (cm)
                    </label>
                    <NumberInput
                      min={0}
                      step={0.5}
                      value={input.widthCm}
                      onValueChange={(val) => update({ widthCm: val })}
                      placeholder="cm"
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-sky-950/80 mb-0.5">
                      Tinggi T (cm)
                    </label>
                    <NumberInput
                      min={0}
                      step={0.5}
                      value={input.heightCm}
                      onValueChange={(val) => update({ heightCm: val })}
                      placeholder="cm"
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-900 mb-0.5">
                      Oplah / Qty (pcs)
                    </label>
                    <NumberInput
                      min={1}
                      step={100}
                      value={input.qty}
                      onValueChange={(val) => update({ qty: val })}
                      placeholder="1000"
                      className="w-full h-9 px-2.5 text-sm font-mono font-semibold tabular-nums bg-white border-2 border-indigo-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600"
                    />
                  </div>
                </div>

                {/* Compact Quick Oplah Strip */}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-slate-600 mr-0.5">Oplah:</span>
                  {[500, 1000, 2000, 3000, 5000, 10000].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => update({ qty: q })}
                      className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        input.qty === q
                          ? 'border-indigo-500 bg-indigo-100 text-indigo-950 font-semibold'
                          : 'border-sky-200/80 bg-white/80 text-slate-600 hover:border-indigo-300 hover:bg-white'
                      }`}
                    >
                      {q.toLocaleString('id-ID')}
                    </button>
                  ))}
                </div>

                {/* Compact Isi Cetakan + Optional Souvenir Handle/Flap */}
                <div className="pt-1.5 border-t border-sky-200/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] font-medium text-sky-950 mr-0.5">Isi/lbr:</span>
                    {[1, 2, 3, 4, 6].map((cnt) => {
                      const active = (input.printCopiesPerSheet || 1) === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => update({ printCopiesPerSheet: cnt })}
                          className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-sky-500 bg-sky-200/75 text-sky-950 font-semibold'
                              : 'border-sky-200/80 bg-white/80 text-slate-600 hover:border-sky-400 hover:bg-white'
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                    <NumberInput
                      min={1}
                      max={24}
                      maxOnBlur={24}
                      step={1}
                      value={input.printCopiesPerSheet}
                      onValueChange={(val) =>
                        update({
                          printCopiesPerSheet: Math.min(24, Math.max(0, Math.round(val))),
                        })
                      }
                      placeholder="isi"
                      title="Custom jumlah isi cetakan per lembar"
                      className="w-12 h-6.5 px-1.5 text-xs font-mono tabular-nums text-center bg-white border border-sky-200 rounded-md focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  {input.productType === 'packaging_souvenir' && (
                    <div className="flex flex-wrap items-center gap-1">
                      {(input.souvenirStyle || 'jinjing') === 'jinjing' ? (
                        <>
                          <span className="text-[11px] font-medium text-indigo-950">Jinjing:</span>
                          {[5, 5.5, 6].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => update({ souvenirHandleCm: val })}
                              className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                                input.souvenirHandleCm === val
                                  ? 'border-indigo-500 bg-indigo-100 text-indigo-950 font-semibold'
                                  : 'border-sky-200 bg-white/80 text-slate-600 hover:bg-white'
                              }`}
                            >
                              {String(val).replace('.', ',')}
                            </button>
                          ))}
                          <NumberInput
                            min={0}
                            step={0.5}
                            value={input.souvenirHandleCm}
                            onValueChange={(val) => update({ souvenirHandleCm: val })}
                            placeholder="cm"
                            className="w-12 h-6.5 px-1.5 text-xs font-mono tabular-nums text-center bg-white border border-sky-200 rounded-md"
                          />
                        </>
                      ) : (
                        <>
                          <span className="text-[11px] font-medium text-indigo-950">Lidah:</span>
                          {[1.5, 1.8, 2].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => update({ souvenirTuckFlapCm: val })}
                              className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                                input.souvenirTuckFlapCm === val
                                  ? 'border-indigo-500 bg-indigo-100 text-indigo-950 font-semibold'
                                  : 'border-sky-200 bg-white/80 text-slate-600 hover:bg-white'
                              }`}
                            >
                              {String(val).replace('.', ',')}
                            </button>
                          ))}
                          <NumberInput
                            min={0}
                            step={0.1}
                            value={input.souvenirTuckFlapCm}
                            onValueChange={(val) => update({ souvenirTuckFlapCm: val })}
                            placeholder="cm"
                            className="w-12 h-6.5 px-1.5 text-xs font-mono tabular-nums text-center bg-white border border-sky-200 rounded-md"
                          />
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Single-line concise hint */}
                {input.productType === 'packaging_makanan' ? (
                  <p className="text-[10.5px] text-amber-900 bg-amber-100/75 border border-amber-200/90 rounded-md px-2.5 py-1">
                    Pastikan <strong>P</strong> &amp; <strong>L</strong> tidak terbalik — rumus mengacu sisi tutup box.
                  </p>
                ) : (
                  <p className="text-[10.5px] text-sky-900/90 bg-white/70 border border-sky-200/70 rounded-md px-2.5 py-1">
                    <strong>P</strong> muka · <strong>L</strong> samping · <strong>T</strong> tinggi. Melebihi mesin → otomatis <strong>2 lbr sambung</strong>.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {!meta.uses3D && (
                  <div className="flex flex-wrap gap-1">
                    {STANDARD_OFFSET_SIZES.map((sz) => (
                      <button
                        key={sz.label}
                        type="button"
                        onClick={() =>
                          update({
                            flatWidthCm: sz.w,
                            flatHeightCm: sz.h,
                            overrideFlatSize:
                              input.productType !== 'buku_katalog' &&
                              input.productType !== 'map_folder',
                          })
                        }
                        className="px-2 py-0.5 text-[11px] rounded border border-sky-200 bg-white/85 text-slate-600 hover:border-sky-500 hover:text-sky-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-sky-950/80 mb-0.5">
                      {input.productType === 'buku_katalog' ? 'Lebar Jadi (cm)' : 'Panjang (cm)'}
                    </label>
                    <NumberInput
                      min={0}
                      step={0.5}
                      value={input.flatWidthCm}
                      onValueChange={(val) => update({ flatWidthCm: val })}
                      placeholder="cm"
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-sky-950/80 mb-0.5">
                      {input.productType === 'buku_katalog' ? 'Tinggi Jadi (cm)' : 'Lebar (cm)'}
                    </label>
                    <NumberInput
                      min={0}
                      step={0.5}
                      value={input.flatHeightCm}
                      onValueChange={(val) => update({ flatHeightCm: val })}
                      placeholder="cm"
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-sky-950/80 mb-0.5">
                      Bleed (cm)
                    </label>
                    <NumberInput
                      min={0}
                      max={2}
                      maxOnBlur={2}
                      step={0.1}
                      value={input.bleedCm}
                      onValueChange={(val) => update({ bleedCm: val })}
                      placeholder="0"
                      className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-sky-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-900 mb-0.5">
                      Oplah (pcs)
                    </label>
                    <NumberInput
                      min={1}
                      step={100}
                      value={input.qty}
                      onValueChange={(val) => update({ qty: val })}
                      placeholder="1000"
                      className="w-full h-9 px-2.5 text-sm font-mono font-semibold tabular-nums bg-white border-2 border-indigo-400 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] text-slate-600">Oplah:</span>
                    {[500, 1000, 2000, 3000, 5000, 10000].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => update({ qty: q })}
                        className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                          input.qty === q
                            ? 'border-indigo-500 bg-indigo-100 text-indigo-950 font-semibold'
                            : 'border-sky-200 bg-white/80 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {q.toLocaleString('id-ID')}
                      </button>
                    ))}
                  </div>

                  {meta.category === 'packaging' && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-medium text-sky-950">Isi/lbr:</span>
                      {[1, 2, 3, 4].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => update({ printCopiesPerSheet: cnt })}
                          className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border cursor-pointer ${
                            (input.printCopiesPerSheet || 1) === cnt
                              ? 'border-sky-500 bg-sky-200/75 text-sky-950 font-semibold'
                              : 'border-sky-200 bg-white/80 text-slate-600'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                      <NumberInput
                        min={1}
                        max={24}
                        maxOnBlur={24}
                        step={1}
                        value={input.printCopiesPerSheet}
                        onValueChange={(val) =>
                          update({
                            printCopiesPerSheet: Math.min(24, Math.max(0, Math.round(val))),
                          })
                        }
                        placeholder="1"
                        className="w-12 h-6.5 px-1.5 text-xs font-mono tabular-nums text-center bg-white border border-sky-200 rounded-md"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Legacy Buku / Kalender extra fields */}
            {input.productType === 'buku_katalog' && (
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-sky-200/70">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Hal. Isi
                  </label>
                  <NumberInput
                    min={4}
                    minOnBlur={4}
                    step={4}
                    value={input.innerPages}
                    onValueChange={(val) => update({ innerPages: val })}
                    className="w-full h-8 px-2 text-xs font-mono bg-white border border-sky-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Kertas Isi
                  </label>
                  <select
                    value={input.innerPaperId}
                    onChange={(e) => update({ innerPaperId: e.target.value })}
                    className="w-full h-8 px-2 text-xs bg-white border border-sky-200 rounded-md"
                  >
                    {PAPER_GROUPS.map((grp) => {
                      const items = config.papers.filter((p) => p.group === grp);
                      if (items.length === 0) return null;
                      return (
                        <optgroup key={grp} label={grp}>
                          {items.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Warna Isi
                  </label>
                  <select
                    value={input.innerColorMode}
                    onChange={(e) => update({ innerColorMode: e.target.value as ColorMode })}
                    className="w-full h-8 px-2 text-xs bg-white border border-sky-200 rounded-md"
                  >
                    {COLOR_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {input.productType === 'kalender' && (
              <div className="pt-1.5 border-t border-sky-200/70">
                <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                  Jumlah Lembar Kalender
                </label>
                <select
                  value={input.calendarSheets}
                  onChange={(e) => update({ calendarSheets: Number(e.target.value) })}
                  className="w-40 h-8 px-2 text-xs bg-white border border-sky-200 rounded-md"
                >
                  {[1, 3, 4, 6, 7, 12, 13].map((n) => (
                    <option key={n} value={n}>
                      {n} Lembar
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Right 5 cols: Live 3D Packaging Preview directly beside inputs */}
          <div className="lg:col-span-5 min-w-0">
            <PackagingDimensionPreview
              input={input}
              flatWidth={result.flatSize.width}
              flatHeight={result.flatSize.height}
              formulaNote={result.flatSize.formulaNote}
              printAreaWidth={result.flatSize.printAreaWidth}
              printAreaHeight={result.flatSize.printAreaHeight}
              singlePrintAreaWidth={result.flatSize.singlePrintAreaWidth}
              singlePrintAreaHeight={result.flatSize.singlePrintAreaHeight}
              isiCetakan={result.flatSize.isiCetakan}
              isiCols={result.flatSize.isiCols}
              isiRows={result.flatSize.isiRows}
              souvenirBreakdown={result.flatSize.souvenirBreakdown}
              compact
            />
          </div>
        </div>
      </section>

      {/* MIDDLE BENTO ROW: CARD 02 (Pastel Mint) + CARD 04 (Pastel Peach-Rose) SIDE-BY-SIDE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* CARD 02: BAHAN KERTAS, PLANO & MESIN (Pastel Mint) */}
        <section
          id="step-bahan"
          className="lg:col-span-6 bg-[#e5f8f0]/95 border border-emerald-200/90 rounded-xl shadow-[0_2px_14px_-8px_rgba(5,150,105,0.2)] overflow-hidden flex flex-col"
        >
          <div className="px-3.5 py-2 bg-gradient-to-r from-[#cbf0e0] via-[#d7f5ea] to-[#e6f9f2] border-b border-emerald-200/80 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-mono text-xs font-bold text-emerald-700">02</span>
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Kertas, Plano &amp; Mesin
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenMasterTab('papers')}
              className="text-[11px] font-medium text-emerald-800 hover:text-emerald-950 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Atur / Sheets
            </button>
          </div>

          <div className="p-3 space-y-2.5 flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-emerald-950/80 mb-0.5">
                  {input.productType === 'buku_katalog' ? 'Kertas Cover' : 'Jenis Kertas Utama'}
                </label>
                <select
                  value={input.paperId}
                  onChange={(e) => handlePaperChange(e.target.value)}
                  className="w-full h-9 px-2 text-xs bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  {PAPER_GROUPS.map((grp) => {
                    const items = config.papers.filter((p) => p.group === grp);
                    if (items.length === 0) return null;
                    return (
                      <optgroup key={grp} label={grp}>
                        {items.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.variants.length} uk.)
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-emerald-950/80 mb-0.5 truncate">
                  Ukuran Plano
                </label>
                <select
                  value={input.planoVariantId}
                  onChange={(e) => update({ planoVariantId: e.target.value })}
                  className="w-full h-9 px-2 text-xs bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  <option value="auto">
                    Otomatis Termurah ({selectedPaper.variants.length} opsi)
                  </option>
                  {selectedPaper.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} cm — {formatRupiah(v.pricePerPlano)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <label className="block text-[11px] font-medium text-emerald-950/80">
                    Mesin Offset
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditingMachine((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-teal-800 hover:text-teal-950 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {editingMachine ? (
                      <>
                        <X className="w-3 h-3" />
                        Tutup
                      </>
                    ) : (
                      <>
                        <Pencil className="w-2.5 h-2.5" />
                        Edit mesin
                      </>
                    )}
                  </button>
                </div>
                <select
                  value={input.machineId}
                  onChange={(e) => update({ machineId: e.target.value })}
                  className="w-full h-9 px-2 text-xs bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  <option value="auto">Otomatis Termurah</option>
                  {config.machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.shortName} ({m.maxPrintW}×{m.maxPrintH})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-emerald-950/80 mb-0.5">
                  {input.productType === 'buku_katalog' ? 'Warna Cover' : 'Warna Cetak'}
                </label>
                <select
                  value={input.colorMode}
                  onChange={(e) => update({ colorMode: e.target.value as ColorMode })}
                  className="w-full h-9 px-2 text-xs bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  {COLOR_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedPaper.preLaminated && (
              <p className="text-[10.5px] text-amber-900 bg-amber-100/80 border border-amber-200 rounded-md px-2.5 py-1">
                <strong>{selectedPaper.name}</strong> sudah berlaminasi food-grade dari pabrik.
              </p>
            )}

            {editingMachine && activeMachine && (
              <div className="p-2.5 rounded-lg bg-white/85 border border-emerald-300 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-emerald-100">
                  <span className="font-semibold text-emerald-950 truncate">
                    Edit: {activeMachine.shortName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenMasterTab('press')}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Semua Mesin
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Nama Mesin
                    </label>
                    <input
                      type="text"
                      value={activeMachine.shortName}
                      onChange={(e) =>
                        onUpdateMachine(activeMachine.id, {
                          shortName: e.target.value,
                          name: e.target.value,
                        })
                      }
                      className="w-full h-7.5 px-2 bg-white border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Maks Lbr
                    </label>
                    <NumberInput
                      min={10}
                      minOnBlur={10}
                      step={0.5}
                      value={activeMachine.maxPrintW}
                      onValueChange={(val) =>
                        onUpdateMachine(activeMachine.id, { maxPrintW: val })
                      }
                      className="w-full h-7.5 px-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Maks Pjg
                    </label>
                    <NumberInput
                      min={10}
                      minOnBlur={10}
                      step={0.5}
                      value={activeMachine.maxPrintH}
                      onValueChange={(val) =>
                        onUpdateMachine(activeMachine.id, { maxPrintH: val })
                      }
                      className="w-full h-7.5 px-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Plat (Rp)
                    </label>
                    <NumberInput
                      min={0}
                      step={5000}
                      value={activeMachine.platePrice}
                      onValueChange={(val) =>
                        onUpdateMachine(activeMachine.id, { platePrice: val })
                      }
                      className="w-full h-7.5 px-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Min. 4W (Rp)
                    </label>
                    <NumberInput
                      min={0}
                      step={10000}
                      value={activeMachine.basePrintCost}
                      onValueChange={(val) =>
                        onUpdateMachine(activeMachine.id, { basePrintCost: val })
                      }
                      className="w-full h-7.5 px-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Extra/1.000
                    </label>
                    <NumberInput
                      min={0}
                      step={5000}
                      value={activeMachine.extraRunCostPer1000}
                      onValueChange={(val) =>
                        onUpdateMachine(activeMachine.id, { extraRunCostPer1000: val })
                      }
                      className="w-full h-7.5 px-1.5 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                      Drak / Insit
                    </label>
                    <div className="flex items-center gap-1">
                      <NumberInput
                        min={100}
                        minOnBlur={100}
                        step={500}
                        value={activeMachine.baseRuns}
                        title="Batas drak minimum"
                        onValueChange={(val) =>
                          onUpdateMachine(activeMachine.id, { baseRuns: val })
                        }
                        className="w-full h-7.5 px-1 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                      />
                      <NumberInput
                        min={0}
                        step={10}
                        value={activeMachine.standardWasteSheets}
                        title="Insit standar (lbr)"
                        onValueChange={(val) =>
                          onUpdateMachine(activeMachine.id, { standardWasteSheets: val })
                        }
                        className="w-12 h-7.5 px-1 font-mono tabular-nums bg-white border border-slate-300 rounded-md text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* CARD 04: MARGIN, DISKON, ADD-ON & IDENTITAS ORDER (Pastel Peach-Rose) */}
        <section
          id="step-harga"
          className="lg:col-span-6 bg-[#fff0f2]/95 border border-rose-200/90 rounded-xl shadow-[0_2px_14px_-8px_rgba(225,29,72,0.18)] overflow-hidden flex flex-col"
        >
          <div className="px-3.5 py-2 bg-gradient-to-r from-[#ffdce2] via-[#ffe8d8] to-[#fff1f2] border-b border-rose-200/80 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-mono text-xs font-bold text-rose-700">04</span>
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Margin, Diskon &amp; Info Order
              </h2>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-900 cursor-pointer select-none whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={input.includePpn}
                onChange={(e) => update({ includePpn: e.target.checked })}
                className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
              />
              + PPN 11%
            </label>
          </div>

          <div className="p-3 space-y-2.5 flex-1">
            {/* Margin + Diskon + Quick Margin Buttons */}
            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-4">
                <label className="block text-[11px] font-medium text-rose-950/80 mb-0.5">
                  Margin Murni (%)
                </label>
                <NumberInput
                  min={0}
                  max={95}
                  maxOnBlur={95}
                  step={1}
                  value={input.marginPercent}
                  onValueChange={(val) =>
                    update({ marginPercent: Math.min(95, Math.max(0, val)) })
                  }
                  placeholder="%"
                  className="w-full h-9 px-2.5 text-sm font-mono font-semibold tabular-nums bg-white border border-rose-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>
              <div className="col-span-3">
                <label className="block text-[11px] font-medium text-rose-950/80 mb-0.5">
                  Diskon (%)
                </label>
                <NumberInput
                  min={0}
                  max={80}
                  maxOnBlur={80}
                  step={1}
                  value={input.discountPercent}
                  onValueChange={(val) => update({ discountPercent: val })}
                  placeholder="0"
                  className="w-full h-9 px-2 text-sm font-mono tabular-nums bg-white border border-rose-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>
              <div className="col-span-5">
                <div className="text-[10.5px] font-medium text-slate-500 mb-1">Margin cepat</div>
                <div className="flex flex-wrap items-center gap-1">
                  {[20, 23, 25, 30, 35, 40].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => update({ marginPercent: m })}
                      className={`px-1.5 py-1 text-[10.5px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                        input.marginPercent === m
                          ? 'border-rose-500 bg-rose-200/75 text-rose-950 font-semibold'
                          : 'border-rose-200/80 bg-white/85 text-slate-600 hover:border-rose-400 hover:bg-white'
                      }`}
                    >
                      {m}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Directly visible Job Name + Customer Name (Zero extra click!) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-rose-950/80 mb-0.5">
                  Nama Produk / Order
                </label>
                <input
                  type="text"
                  value={input.jobName}
                  onChange={(e) => update({ jobName: e.target.value })}
                  placeholder="Box Nasi 20×20×7"
                  className="w-full h-8.5 px-2.5 text-xs bg-white border border-rose-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-rose-950/80 mb-0.5">
                  Nama Klien / Brand
                </label>
                <input
                  type="text"
                  value={input.customerName}
                  onChange={(e) => update({ customerName: e.target.value })}
                  placeholder="PT / Brand Pelanggan"
                  className="w-full h-8.5 px-2.5 text-xs bg-white border border-rose-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>
            </div>

            {/* Compact Add-On Trigger Drawer */}
            <div className="pt-1.5 border-t border-rose-200/70">
              <button
                type="button"
                onClick={() => setShowAddOns((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <span className="text-[11.5px] font-semibold text-rose-950 group-hover:text-rose-700 transition-colors">
                  Add-On &amp; Biaya Tambahan
                  <span className="ml-1.5 font-normal text-slate-600">
                    {activeAddOnCount > 0
                      ? `(${activeAddOnCount} aktif · ${formatRupiah(result.costs.addOnCost)})`
                      : '(Desain, packing, ongkir)'}
                  </span>
                </span>
                <span className="text-rose-500 shrink-0">
                  {showAddOns ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {showAddOns && (
                <div className="mt-2 space-y-2">
                  {(config.addOnPresets || []).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {config.addOnPresets.map((addon) => {
                        const checked = (input.selectedAddOnIds || []).includes(addon.id);
                        const toggleAddOn = () => {
                          const prev = input.selectedAddOnIds || [];
                          const next = checked
                            ? prev.filter((id) => id !== addon.id)
                            : [...prev, addon.id];
                          update({ selectedAddOnIds: next });
                        };
                        return (
                          <label
                            key={addon.id}
                            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border cursor-pointer transition-colors text-[11px] ${
                              checked
                                ? 'border-amber-400 bg-amber-100/80'
                                : 'border-rose-200/70 bg-white/80 hover:bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={toggleAddOn}
                                className="rounded border-slate-300 text-amber-600"
                              />
                              <span className="font-medium text-slate-900 truncate">
                                {addon.name}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-[10.5px] font-medium text-slate-700 whitespace-nowrap shrink-0">
                              {formatRupiah(addon.defaultPrice)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-medium text-slate-700 whitespace-nowrap">
                      Tambahan Manual (Rp):
                    </label>
                    <NumberInput
                      min={0}
                      step={25000}
                      value={input.extraCost}
                      onValueChange={(val) => update({ extraCost: val })}
                      placeholder="0"
                      className="w-36 h-7.5 px-2 text-xs font-mono tabular-nums bg-white border border-rose-200 rounded-md"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* BOTTOM CARD 03: FINISHING PRODUKSI (Pastel Lavender Full-Width Compact Strip) */}
      <section
        id="step-finishing"
        className="bg-[#f1ebff]/95 border border-violet-200/90 rounded-xl shadow-[0_2px_14px_-8px_rgba(124,58,237,0.18)] overflow-hidden"
      >
        <div className="px-3.5 py-2 bg-gradient-to-r from-[#e2d4ff] via-[#ecdaff] to-[#f4ecff] border-b border-violet-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xs font-bold text-violet-700">03</span>
            <h2 className="text-sm font-semibold text-slate-900">Finishing Produksi</h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenMasterTab('pond')}
            className="text-[11px] font-medium text-violet-800 hover:text-violet-950 hover:underline cursor-pointer whitespace-nowrap"
          >
            Atur Tarif Finishing
          </button>
        </div>

        <div className="p-3 space-y-2.5">
          {/* Row 1: Laminasi + Lem/Jilid side-by-side */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-violet-950/80 mb-0.5">
                Laminasi / Vernish
              </label>
              <select
                value={input.finishing.lamination}
                onChange={(e) =>
                  updateFinishing({ lamination: e.target.value as LaminationType })
                }
                className="w-full h-9 px-2.5 text-xs bg-white border border-violet-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
              >
                {LAMINATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {input.productType === 'packaging_makanan' ? (
              <div>
                <label className="block text-[11px] font-medium text-violet-950/80 mb-0.5">
                  Finishing Lem &amp; Lipat
                </label>
                <div className="w-full h-9 px-2.5 flex items-center text-xs font-medium text-violet-900/75 bg-violet-100/70 border border-violet-200 rounded-lg truncate">
                  Tanpa Finishing Lem (model kancing / lipat)
                </div>
              </div>
            ) : meta.category === 'packaging' || input.productType === 'map_folder' ? (
              <div>
                <label className="block text-[11px] font-medium text-violet-950/80 mb-0.5">
                  Finishing Lem &amp; Lipat
                </label>
                <select
                  value={input.finishing.glueType}
                  onChange={(e) => updateFinishing({ glueType: e.target.value as GlueType })}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-violet-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                >
                  <option value="machine">Lem Mesin (Folder Gluer)</option>
                  <option value="manual">Lipat &amp; Lem Manual</option>
                  <option value="none">Tanpa Lem (Kirim Lembaran)</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-violet-950/80 mb-0.5">
                  Lipat / Jilid
                </label>
                <select
                  value={input.finishing.binding}
                  onChange={(e) => updateFinishing({ binding: e.target.value as BindingType })}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-violet-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                >
                  <option value="none">Tanpa Lipat / Jilid (Potong Rata)</option>
                  <option value="fold_1">Lipat 2 (1 Garis Lipat)</option>
                  <option value="fold_2">Lipat 3 (2 Garis Lipat)</option>
                  <option value="saddle_stitch">Jilid Steples Tengah (Saddle Stitch)</option>
                  <option value="perfect_binding">Jilid Lem Panas (Perfect Binding)</option>
                  <option value="spiral">Jilid Spiral Kawat</option>
                  <option value="klem_seng">Jilid Klem Seng Kalender</option>
                </select>
              </div>
            )}
          </div>

          {/* Row 2: Compact 3/6-Column Interactive Finishing Toggles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <label
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer text-xs ${
                input.finishing.pondDieCut
                  ? 'border-teal-400 bg-teal-100/80 text-teal-950 font-semibold'
                  : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-white'
              }`}
            >
              <input
                type="checkbox"
                checked={input.finishing.pondDieCut}
                onChange={(e) => updateFinishing({ pondDieCut: e.target.checked })}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
              />
              <span className="truncate">Pond / Die-Cut</span>
            </label>

            <label
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors text-xs ${
                !input.finishing.pondDieCut
                  ? 'border-slate-200 bg-white/40 text-slate-400 cursor-not-allowed'
                  : input.finishing.reusePondKnife
                    ? 'border-teal-400 bg-teal-100/80 text-teal-950 font-semibold cursor-pointer'
                    : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-white cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                disabled={!input.finishing.pondDieCut}
                checked={input.finishing.pondDieCut && input.finishing.reusePondKnife}
                onChange={(e) =>
                  updateFinishing({
                    reusePondKnife: e.target.checked,
                    reusePondKnifePercent: e.target.checked
                      ? input.finishing.reusePondKnifePercent
                      : undefined,
                  })
                }
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
              />
              <span className="truncate">Pisau Lama {activeRepeatPct}%</span>
            </label>

            <label
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer text-xs ${
                input.finishing.spotUv
                  ? 'border-violet-500 bg-violet-200/75 text-violet-950 font-semibold'
                  : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-white'
              }`}
            >
              <input
                type="checkbox"
                checked={input.finishing.spotUv}
                onChange={(e) => updateFinishing({ spotUv: e.target.checked })}
                className="rounded border-slate-300 text-violet-600 focus:ring-violet-500 shrink-0"
              />
              <span className="truncate">Spot UV</span>
            </label>

            <label
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer text-xs ${
                input.finishing.hotprint
                  ? 'border-amber-400 bg-amber-100/85 text-amber-950 font-semibold'
                  : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-white'
              }`}
            >
              <input
                type="checkbox"
                checked={input.finishing.hotprint}
                onChange={(e) => updateFinishing({ hotprint: e.target.checked })}
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
              />
              <span className="truncate">Hotprint Foil</span>
            </label>

            <label
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer text-xs ${
                input.finishing.emboss
                  ? 'border-fuchsia-400 bg-fuchsia-100/80 text-fuchsia-950 font-semibold'
                  : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-white'
              }`}
            >
              <input
                type="checkbox"
                checked={input.finishing.emboss}
                onChange={(e) => updateFinishing({ emboss: e.target.checked })}
                className="rounded border-slate-300 text-fuchsia-600 focus:ring-fuchsia-500 shrink-0"
              />
              <span className="truncate">Emboss</span>
            </label>

            {meta.category === 'packaging' && (
              <label
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer text-xs ${
                  input.finishing.windowPatch
                    ? 'border-sky-400 bg-sky-100/85 text-sky-950 font-semibold'
                    : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={input.finishing.windowPatch}
                  onChange={(e) => updateFinishing({ windowPatch: e.target.checked })}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 shrink-0"
                />
                <span className="truncate">Mika Jendela</span>
              </label>
            )}
          </div>

          {/* Inline Sub-Controls Bar (appears cleanly only when Repeat / Hotprint / Emboss active) */}
          {hasFinishingSubControls && (
            <div className="flex flex-wrap items-center gap-3 px-3 py-2 rounded-lg bg-white/80 border border-violet-200/80 text-xs">
              {input.finishing.pondDieCut && input.finishing.reusePondKnife && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-teal-900">Tarif Pisau Lama:</span>
                  <div className="relative w-14">
                    <NumberInput
                      min={0}
                      max={100}
                      maxOnBlur={100}
                      step={5}
                      value={activeRepeatPct}
                      onValueChange={(val) =>
                        updateFinishing({
                          reusePondKnifePercent: Math.min(100, Math.max(0, val)),
                        })
                      }
                      className="w-full h-7 pl-1.5 pr-4 text-xs font-mono font-semibold tabular-nums bg-white border border-teal-300 rounded"
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-mono">
                      %
                    </span>
                  </div>
                  {[0, 25, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => updateFinishing({ reusePondKnifePercent: pct })}
                      className={`px-1.5 py-0.5 text-[11px] font-mono rounded border cursor-pointer ${
                        activeRepeatPct === pct
                          ? 'border-teal-600 bg-teal-100 text-teal-900 font-semibold'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                  {isRepeatOverridden && (
                    <button
                      type="button"
                      onClick={() => updateFinishing({ reusePondKnifePercent: undefined })}
                      className="text-[11px] text-teal-700 hover:underline cursor-pointer"
                    >
                      Reset {masterRepeatPct}%
                    </button>
                  )}
                </div>
              )}

              {input.finishing.hotprint && (
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-amber-900">Klise Hotprint:</span>
                  <NumberInput
                    min={1}
                    value={input.finishing.hotprintAreaCm2}
                    onValueChange={(val) => updateFinishing({ hotprintAreaCm2: val })}
                    className="w-16 h-7 px-2 text-xs font-mono tabular-nums bg-white border border-amber-300 rounded"
                  />
                  <span className="text-[11px] text-slate-500">cm²</span>
                </div>
              )}

              {input.finishing.emboss && (
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-fuchsia-900">Klise Emboss:</span>
                  <NumberInput
                    min={1}
                    value={input.finishing.embossAreaCm2}
                    onValueChange={(val) => updateFinishing({ embossAreaCm2: val })}
                    className="w-16 h-7 px-2 text-xs font-mono tabular-nums bg-white border border-fuchsia-300 rounded"
                  />
                  <span className="text-[11px] text-slate-500">cm²</span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
