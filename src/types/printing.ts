export type ProductCategory = 'packaging' | 'offset';

export type ProductType =
  | 'packaging_makanan'
  | 'packaging_souvenir'
  | 'brosur_flyer'
  | 'buku_katalog'
  | 'kalender'
  | 'map_folder';

export type FoodBoxStyle = 'tutup_full' | 'tutup_tidak_full';

export type SouvenirBoxStyle = 'jinjing' | 'tutup_selip';

export type ColorMode = '4/0' | '4/4' | '2/0' | '2/2' | '1/0' | '1/1';

export type LaminationType =
  | 'none'
  | 'glossy_1'
  | 'glossy_2'
  | 'doff_1'
  | 'doff_2'
  | 'uv_glossy_1'
  | 'uv_doff_1';

export type BindingType =
  | 'none'
  | 'fold_1'
  | 'fold_2'
  | 'saddle_stitch'
  | 'perfect_binding'
  | 'spiral'
  | 'klem_seng';

export type GlueType = 'none' | 'machine' | 'manual';

export type RopeType = 'none' | 'kur' | 'pita' | 'kertas';

export type PaperGroup =
  | 'Duplex'
  | 'Ivory'
  | 'Kraft'
  | 'Art Paper'
  | 'Art Carton'
  | 'HVS'
  | 'BC & Fancy'
  | 'Khusus & Stiker';

export type MasterPriceTab =
  | 'papers'
  | 'press'
  | 'pond'
  | 'cutting'
  | 'lamination'
  | 'finishing'
  | 'hotprint'
  | 'addons'
  | 'company'
  | 'saved';

export interface PlanoVariant {
  id: string;
  label: string;
  planoW: number;
  planoH: number;
  pricePerPlano: number;
  isStandardMatrix?: boolean;
}

export interface PaperGrade {
  id: string;
  name: string;
  group: PaperGroup;
  gsm: number;
  suitableFor: 'packaging' | 'offset' | 'both';
  preLaminated?: boolean;
  variants: PlanoVariant[];
}

export interface OffsetMachine {
  id: string;
  name: string;
  shortName: string;
  maxPrintW: number;
  maxPrintH: number;
  minPrintW: number;
  minPrintH: number;
  gripperCm: number;
  platePrice: number;
  basePrintCost: number;
  baseRuns: number;
  extraRunCostPer1000: number;
  standardWasteSheets: number;
}

export interface AddOnPreset {
  id: string;
  name: string;
  pricingMode: 'flat' | 'per_pcs';
  defaultPrice: number;
  description?: string;
}

export interface FinishingRates {
  lamGlossyPerCm2: number;
  lamDoffPerCm2: number;
  lamMinCharge: number;
  uvVernishPerCm2: number;
  uvMinCharge: number;
  spotUvFilmCost: number;
  spotUvPerCm2: number;
  spotUvMinCharge: number;
  hotprintClichePerCm2: number;
  hotprintMinCliche: number;
  hotprintStampPerPcs: number;
  hotprintMinStamp: number;
  embossClichePerCm2: number;
  embossMinCliche: number;
  embossPressPerPcs: number;
  embossMinPress: number;
  pondKnifeBase: number;
  pondKnifePerCm: number;
  pondRepeatKnifePercent: number;
  pondBaseSheets: number;
  pondDieCutPer1000Sheets: number;
  pondMinDieCut: number;
  windowMikaPerPcs: number;
  windowMinCharge: number;
  glueMachinePerPcs: number;
  glueManualPerPcs: number;
  glueMinCharge: number;
  ropeKurPerPcs: number;
  ropePitaPerPcs: number;
  ropeKertasPerPcs: number;
  foldPer1000PerFold: number;
  foldMinCharge: number;
  saddleStitchPerPcs: number;
  perfectBindingPerPcs: number;
  spiralPerPcs: number;
  klemSengPerPcs: number;
  kalenderBoardPerPcs: number;
  bindingMinCharge: number;
  cuttingPerPlano: number;
  cuttingMinCharge: number;
}

export interface MasterPriceConfig {
  papers: PaperGrade[];
  machines: OffsetMachine[];
  finishing: FinishingRates;
  addOnPresets: AddOnPreset[];
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  defaultLeadTime: string;
  defaultPaymentTerms: string;
}

export interface FinishingOptions {
  lamination: LaminationType;
  spotUv: boolean;
  hotprint: boolean;
  hotprintAreaCm2: number;
  emboss: boolean;
  embossAreaCm2: number;
  pondDieCut: boolean;
  reusePondKnife: boolean;
  reusePondKnifePercent?: number;
  windowPatch: boolean;
  glueType: GlueType;
  ropeType: RopeType;
  binding: BindingType;
  calendarStandBoard: boolean;
}

export interface CalculatorInput {
  jobName: string;
  customerName: string;
  productType: ProductType;
  foodBoxStyle: FoodBoxStyle;
  souvenirStyle: SouvenirBoxStyle;
  souvenirHandleCm: number;
  souvenirTuckFlapCm: number;
  qty: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  flatWidthCm: number;
  flatHeightCm: number;
  overrideFlatSize: boolean;
  printCopiesPerSheet: number;
  innerPages: number;
  innerPaperId: string;
  innerColorMode: ColorMode;
  calendarSheets: number;
  paperId: string;
  planoVariantId: string;
  machineId: string;
  colorMode: ColorMode;
  bleedCm: number;
  finishing: FinishingOptions;
  selectedAddOnIds: string[];
  marginPercent: number;
  discountPercent: number;
  includePpn: boolean;
  extraCost: number;
  notes: string;
}

export interface PlacedCutRect {
  x: number; // along plano long side (cm)
  y: number; // along plano short side (cm)
  w: number; // width along plano long side (cm)
  h: number; // height along plano short side (cm)
  rotated: boolean;
}

export interface ImpositionLayout {
  planoW: number; // shorter side (cm)
  planoH: number; // longer side (cm)
  planoLabel: string;
  layoutMode: 'guillotine_cut' | 'press_grid';
  placedRects?: PlacedCutRect[]; // exact 2D guillotine placements on plano (x in 0..planoH, y in 0..planoW)
  isMixedOrientation?: boolean;
  cutCols: number;
  cutRows: number;
  cutsPerPlano: number;
  sheetW: number;
  sheetH: number;
  sheetRotatedOnPlano: boolean;
  itemW: number;
  itemH: number;
  singlePatternW?: number;
  singlePatternH?: number;
  upCols: number;
  upRows: number;
  upPerSheet: number;
  itemRotatedOnSheet: boolean;
  gripperCm: number;
  bleedCm: number;
  efficiencyPercent: number;
  wastePercent: number;
  totalUpPerPlano: number;
}

export interface PlanoComparisonItem {
  variantId: string;
  planoLabel: string;
  pricePerPlano: number;
  machineName: string;
  totalUpPerPlano: number;
  totalPlanoSheets: number;
  efficiencyPercent: number;
  wastePercent: number;
  paperCost: number;
  paperCostPerPcs: number;
  hppTotal: number;
  isSelected: boolean;
  isOptimal: boolean;
}

export interface CostBreakdownItem {
  label: string;
  detail: string;
  amount: number;
}

export interface HppComponentRow {
  key:
    | 'bahan'
    | 'ongkos_cetak'
    | 'plat_cetak'
    | 'ongkos_pond'
    | 'pisau_pond'
    | 'ongkos_potong'
    | 'ongkos_laminasi'
    | 'ongkos_finishing'
    | 'hot_print'
    | 'add_on';
  label: string;
  detail: string;
  amount: number;
  settingsTab: MasterPriceTab;
  subItems?: CostBreakdownItem[];
}

export interface QuantityTier {
  qty: number;
  hppPerUnit: number;
  unitPrice: number;
  grandTotal: number;
  savingsVsFirstPercent: number;
}

export interface CalculationResult {
  valid: boolean;
  isIncomplete?: boolean;
  errorMessage?: string;
  selectedMachine?: OffsetMachine;
  selectedPaper?: PaperGrade;
  selectedPlano?: PlanoVariant;
  isAutoMachine: boolean;
  isAutoPlano: boolean;
  flatSize: {
    width: number; // Panjang bahan cetak (cm)
    height: number; // Lebar bahan cetak (cm)
    printAreaWidth?: number; // Panjang area cetak total sebelum margin bahan (cm)
    printAreaHeight?: number; // Lebar area cetak total sebelum margin bahan (cm)
    singlePrintAreaWidth?: number; // Panjang area cetak 1 pola sebelum isi cetakan (cm)
    singlePrintAreaHeight?: number; // Lebar area cetak 1 pola sebelum isi cetakan (cm)
    isiCetakan?: number; // Jumlah isi cetakan per lembar bahan cetak (default 1)
    isiCols?: number; // Susunan pola sepanjang lebar lembar cetak
    isiRows?: number; // Susunan pola sepanjang panjang lembar cetak
    isiGapCm?: number; // Jarak antar pola (0,5 cm)
    souvenirBreakdown?: {
      style: SouvenirBoxStyle;
      alas: number;
      tinggi: number;
      tutup: number;
      jinjing: number;
      lidahSelip: number;
      lidahLem: number;
      isSplitTwoSheets: boolean;
      sheetsPerBox: 1 | 2;
      glueCountPerBox: 1 | 2;
      fullLengthBeforeSplitCm?: number;
      splitReason?: string;
    };
    formulaNote: string;
    includesTrimAllowance?: boolean;
  };
  imposition?: ImpositionLayout;
  planoComparisons: PlanoComparisonItem[];
  sheets: {
    netPrintSheets: number;
    wasteSheets: number;
    totalPrintSheets: number;
    totalPlanoSheets: number;
    plateCount: number;
    totalImpressions: number;
    innerPlanoSheets?: number;
    innerPlanoLabel?: string;
    innerPlateCount?: number;
    innerSignatures?: number;
  };
  costs: {
    paperCost: number;
    innerPaperCost: number;
    plateCost: number;
    printCost: number;
    pondRunCost: number;
    pondKnifeCost: number;
    cuttingCost: number;
    laminationCost: number;
    otherFinishingCost: number;
    hotprintCost: number;
    addOnCost: number;
    finishingCost: number;
    extraCost: number;
    finishingBreakdown: CostBreakdownItem[];
    hppComponents: HppComponentRow[];
    hppTotal: number;
    hppPerUnit: number;
    marginAmount: number;
    priceBeforeDiscount: number;
    discountAmount: number;
    subtotalPrice: number;
    ppnAmount: number;
    grandTotal: number;
    unitPrice: number;
  };
  tiers: QuantityTier[];
}

export interface SavedEstimate {
  id: string;
  createdAt: string;
  input: CalculatorInput;
  summary: {
    productLabel: string;
    category: ProductCategory;
    paperName: string;
    planoLabel: string;
    machineName: string;
    flatSizeLabel: string;
    qty: number;
    hppTotal: number;
    grandTotal: number;
    unitPrice: number;
    efficiencyPercent: number;
  };
}

export interface QuotationLineItem {
  id: string;
  title: string;
  specSummary: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
  hppTotal: number;
  sourceInput: CalculatorInput;
}

export interface SavedMasterPreset {
  id: string;
  name: string;
  note?: string;
  savedAt: string;
  config: MasterPriceConfig;
}
