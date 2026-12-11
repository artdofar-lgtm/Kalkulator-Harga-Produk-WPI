import {
  CalculationResult,
  CalculatorInput,
  ColorMode,
  CostBreakdownItem,
  HppComponentRow,
  ImpositionLayout,
  MasterPriceConfig,
  OffsetMachine,
  PaperGrade,
  PlacedCutRect,
  PlanoComparisonItem,
  PlanoVariant,
  QuantityTier,
} from '../types/printing';
import { PRODUCT_CATALOG } from '../data/masterDefaults';

export function formatRupiah(value: number): string {
  const rounded = Math.round(value || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value || 0);
}

export function parseColorMode(mode: ColorMode): {
  frontColors: number;
  backColors: number;
  sides: 1 | 2;
  totalPlatesPerForm: number;
  costFactor: number;
} {
  const [f, b] = mode.split('/').map(Number);
  const sides: 1 | 2 = b > 0 ? 2 : 1;
  const totalPlatesPerForm = f + b;
  const frontFactor = f === 4 ? 1 : f === 2 ? 0.65 : 0.45;
  const backFactor = b === 0 ? 0 : b === 4 ? 1 : b === 2 ? 0.65 : 0.45;
  return {
    frontColors: f,
    backColors: b,
    sides,
    totalPlatesPerForm,
    costFactor: frontFactor + backFactor,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const MULTI_UP_GAP_CM = 0.5;

/**
 * Compute total Area Cetak & Bahan Cetak when placing N copies (isi cetakan)
 * on one printed sheet with a 0.5 cm gap between adjacent copies.
 * For N > 1:
 * - Evaluates all grid layouts (c × r = N)
 * - Adds 0.5 cm between adjacent copies: (w × c + (c-1)×0.5) and (h × r + (r-1)×0.5)
 * - Longer side gets +1 cm (Panjang bahan), shorter side gets +2 cm (Lebar bahan / sisi gripper)
 * - Chooses the layout that fits the active press machine and is most compact
 */
function computePackagingMultiUp(
  singleW: number,
  singleH: number,
  isiCetakan: number,
  machine: OffsetMachine | undefined,
  singleMarginW: number,
  singleMarginH: number
): {
  printAreaWidth: number;
  printAreaHeight: number;
  bahanWidth: number;
  bahanHeight: number;
  isiCols: number; // copies along shorter press side (sheetW)
  isiRows: number; // copies along longer press side (sheetH)
} {
  const n = Math.max(1, Math.round(isiCetakan || 1));
  if (n <= 1) {
    return {
      printAreaWidth: round1(singleW),
      printAreaHeight: round1(singleH),
      bahanWidth: round1(singleW + singleMarginW),
      bahanHeight: round1(singleH + singleMarginH),
      isiCols: 1,
      isiRows: 1,
    };
  }

  const machineMaxLong = machine
    ? Math.max(machine.maxPrintW, machine.maxPrintH)
    : Infinity;
  const machineMaxShort = machine
    ? Math.min(machine.maxPrintW, machine.maxPrintH)
    : Infinity;

  let best: {
    printAreaWidth: number;
    printAreaHeight: number;
    bahanWidth: number;
    bahanHeight: number;
    isiCols: number;
    isiRows: number;
    fits: boolean;
    maxSide: number;
    perimeter: number;
  } | null = null;

  for (let c = 1; c <= n; c++) {
    if (n % c !== 0) continue;
    const r = n / c;
    const dimA = round1(singleW * c + (c - 1) * MULTI_UP_GAP_CM);
    const dimB = round1(singleH * r + (r - 1) * MULTI_UP_GAP_CM);

    const aIsLong = dimA >= dimB;
    const areaLong = aIsLong ? dimA : dimB;
    const areaShort = aIsLong ? dimB : dimA;

    // Bahan cetak: +1 cm on Panjang (long side), +2 cm on Lebar (short/gripper side)
    const bahanLong = round1(areaLong + 1);
    const bahanShort = round1(areaShort + 2);

    const fits =
      bahanLong <= machineMaxLong + 0.15 && bahanShort <= machineMaxShort + 0.15;
    const maxSide = Math.max(bahanLong, bahanShort);
    const perimeter = bahanLong + bahanShort;

    // isiRows = copies along longer side (sheetH), isiCols = copies along shorter side (sheetW)
    const isiRows = aIsLong ? c : r;
    const isiCols = aIsLong ? r : c;

    const isBetter =
      !best ||
      (fits && !best.fits) ||
      (fits === best.fits && maxSide < best.maxSide - 0.01) ||
      (fits === best.fits &&
        Math.abs(maxSide - best.maxSide) <= 0.01 &&
        perimeter < best.perimeter);

    if (isBetter) {
      best = {
        printAreaWidth: areaLong,
        printAreaHeight: areaShort,
        bahanWidth: bahanLong,
        bahanHeight: bahanShort,
        isiCols,
        isiRows,
        fits,
        maxSide,
        perimeter,
      };
    }
  }

  return best!;
}

/**
 * Compute unfolded flat size (Ukuran Bahan Cetak) from 3D box dimensions.
 * Packaging Makanan:
 * - Box Landscape & Tutup Full:
 *     Panjang Bahan = (L × 2) + (T × 3) + 1
 *     Lebar Bahan   = P + (T × 2) + 1.5
 * - Box Tutup Tidak Full (tutup = T / 2):
 *     Panjang Area  = (T × 2) + (L × 2) + (T / 2)  | Panjang Bahan = Panjang Area + 1
 *     Lebar Area    = (T × 2) + P                  | Lebar Bahan   = Lebar Area + 2
 * Multi-up (Isi Cetakan > 1):
 * - Adds 0.5 cm gap between copies, then +1 cm Panjang and +2 cm Lebar for Ukuran Bahan Cetak.
 */
export function computeFlatSize(
  input: CalculatorInput,
  machine?: OffsetMachine
): {
  width: number;
  height: number;
  printAreaWidth?: number;
  printAreaHeight?: number;
  singlePrintAreaWidth?: number;
  singlePrintAreaHeight?: number;
  isiCetakan?: number;
  isiCols?: number;
  isiRows?: number;
  isiGapCm?: number;
  souvenirBreakdown?: {
    style: 'jinjing' | 'tutup_selip';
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
} {
  const isPackagingProduct =
    input.productType === 'packaging_makanan' || input.productType === 'packaging_souvenir';
  const isiCetakan = isPackagingProduct
    ? Math.max(1, Math.min(24, Math.round(Number(input.printCopiesPerSheet) || 1)))
    : 1;

  if (input.overrideFlatSize) {
    const fw = Number(input.flatWidthCm) || 0;
    const fh = Number(input.flatHeightCm) || 0;
    if (fw <= 0 || fh <= 0) {
      return {
        width: 0,
        height: 0,
        isiCetakan,
        formulaNote: 'Masukkan lebar dan tinggi bahan cetak terlebih dahulu.',
        includesTrimAllowance: isPackagingProduct,
      };
    }
    if (isPackagingProduct && isiCetakan > 1) {
      const multi = computePackagingMultiUp(fw, fh, isiCetakan, machine, 0, 0);
      return {
        width: multi.bahanWidth,
        height: multi.bahanHeight,
        printAreaWidth: multi.printAreaWidth,
        printAreaHeight: multi.printAreaHeight,
        singlePrintAreaWidth: round1(fw),
        singlePrintAreaHeight: round1(fh),
        isiCetakan,
        isiCols: multi.isiCols,
        isiRows: multi.isiRows,
        isiGapCm: MULTI_UP_GAP_CM,
        formulaNote: `Isi ${isiCetakan} cetakan (${multi.isiCols}×${multi.isiRows}, +0,5 cm jarak) dari area ${round1(fw)}×${round1(fh)} cm · Bahan +1 cm panjang, +2 cm lebar`,
        includesTrimAllowance: true,
      };
    }
    return {
      width: round1(fw),
      height: round1(fh),
      isiCetakan: 1,
      isiCols: 1,
      isiRows: 1,
      formulaNote: 'Ukuran bahan cetak input manual',
      includesTrimAllowance: isPackagingProduct,
    };
  }

  switch (input.productType) {
    case 'packaging_makanan': {
      const P = Number(input.lengthCm) || 0;
      const L = Number(input.widthCm) || 0;
      const T = Number(input.heightCm) || 0;
      if (P <= 0 || L <= 0 || T <= 0) {
        return {
          width: 0,
          height: 0,
          isiCetakan,
          formulaNote: 'Masukkan Panjang (P), Lebar (L), dan Tinggi (T) box terlebih dahulu.',
          includesTrimAllowance: true,
        };
      }
      if (input.foodBoxStyle === 'tutup_tidak_full') {
        // Aturan area cetak box makanan tutup tidak full:
        // Tutup tidak full = T / 2 (setengah dari tinggi packaging)
        // Panjang area = (T × 2) + (L × 2) + (T / 2) -> Bahan +1 cm
        // Lebar area   = (T × 2) + P                 -> Bahan +2 cm
        const tutupTidakFull = round1(T / 2);
        const singleW = round1(T * 2 + L * 2 + tutupTidakFull);
        const singleH = round1(T * 2 + P);
        const multi = computePackagingMultiUp(singleW, singleH, isiCetakan, machine, 1, 2);
        return {
          width: multi.bahanWidth,
          height: multi.bahanHeight,
          printAreaWidth: multi.printAreaWidth,
          printAreaHeight: multi.printAreaHeight,
          singlePrintAreaWidth: singleW,
          singlePrintAreaHeight: singleH,
          isiCetakan,
          isiCols: multi.isiCols,
          isiRows: multi.isiRows,
          isiGapCm: isiCetakan > 1 ? MULTI_UP_GAP_CM : 0,
          formulaNote:
            isiCetakan > 1
              ? `Area 1 pola: ${singleW}×${singleH} cm · Isi ${isiCetakan} (${multi.isiCols}×${multi.isiRows}, +0,5 cm) → Area ${multi.printAreaWidth}×${multi.printAreaHeight} cm · Bahan +1/+2 cm`
              : `Area Cetak: (T×2)+(L×2)+T/2 (${tutupTidakFull} cm) × (T×2)+P · Bahan Cetak: +1 cm panjang, +2 cm lebar`,
          includesTrimAllowance: true,
        };
      }
      // Default: Box Landscape & Tutup Full
      // Exact spreadsheet Row 3: E3 = (B3*2)+(C3*3)+1 | F3 = A3+(C3*2)+1.5
      const singleW = round1(L * 2 + T * 3);
      const singleH = round1(P + T * 2);
      const multi = computePackagingMultiUp(singleW, singleH, isiCetakan, machine, 1, 1.5);
      return {
        width: multi.bahanWidth,
        height: multi.bahanHeight,
        printAreaWidth: multi.printAreaWidth,
        printAreaHeight: multi.printAreaHeight,
        singlePrintAreaWidth: singleW,
        singlePrintAreaHeight: singleH,
        isiCetakan,
        isiCols: multi.isiCols,
        isiRows: multi.isiRows,
        isiGapCm: isiCetakan > 1 ? MULTI_UP_GAP_CM : 0,
        formulaNote:
          isiCetakan > 1
            ? `Area 1 pola: ${singleW}×${singleH} cm · Isi ${isiCetakan} (${multi.isiCols}×${multi.isiRows}, +0,5 cm) → Area ${multi.printAreaWidth}×${multi.printAreaHeight} cm · Bahan +1/+2 cm`
            : `Landscape & Tutup Full · Panjang=(L×2)+(T×3)+1 cm · Lebar=P+(T×2)+1,5 cm`,
        includesTrimAllowance: true,
      };
    }
    case 'packaging_souvenir': {
      const P = Number(input.lengthCm) || 0;
      const L = Number(input.widthCm) || 0;
      const T = Number(input.heightCm) || 0;
      if (P <= 0 || L <= 0 || T <= 0) {
        return {
          width: 0,
          height: 0,
          isiCetakan,
          formulaNote: 'Masukkan Panjang (P), Lebar (L), dan Tinggi (T) box souvenir terlebih dahulu.',
          includesTrimAllowance: true,
        };
      }

      const style = input.souvenirStyle || 'jinjing';
      const lidahLem = 1.5;
      const alas = round1(L / 2 + 1.5);

      let tutup = 0;
      let jinjing = 0;
      let lidahSelip = 0;

      if (style === 'tutup_selip') {
        // Model tanpa jinjing (tutup selip biasa): Tutup = L penuh + Lidah Selip 1,5–2 cm
        tutup = round1(L);
        lidahSelip = round1(Math.max(0, Number(input.souvenirTuckFlapCm) || 0));
      } else {
        // Model jinjing (PDF): Tutup = L/2 + Jinjing 5–6 cm
        tutup = round1(L / 2);
        jinjing = round1(Math.max(0, Number(input.souvenirHandleCm) || 0));
      }

      const printAreaWFull = round1(P * 2 + L * 2 + lidahLem);
      const printAreaH = round1(alas + T + tutup + jinjing + lidahSelip);
      const bahanWFull = round1(printAreaWFull + 1);
      const bahanHFull = round1(printAreaH + 2);

      // Auto-split into 2 glued sheets (sambung 2 lembar, 2× lem) when Panjang Bahan exceeds machine max print area
      let isSplitTwoSheets = false;
      let splitReason: string | undefined;
      if (machine) {
        const machineMaxLong = Math.max(machine.maxPrintW, machine.maxPrintH);
        const machineMaxShort = Math.min(machine.maxPrintW, machine.maxPrintH);
        const fitsSingleSheet =
          Math.max(bahanWFull, bahanHFull) <= machineMaxLong + 0.001 &&
          Math.min(bahanWFull, bahanHFull) <= machineMaxShort + 0.001;

        if (!fitsSingleSheet && bahanWFull > machineMaxShort + 0.001) {
          isSplitTwoSheets = true;
          splitReason = `Panjang bahan utuh ${bahanWFull} cm melebihi area mesin ${machine.shortName} (${machine.maxPrintW}×${machine.maxPrintH} cm) — otomatis dipecah 2 lembar sambung (2× lem).`;
        }
      }

      // Per-pattern dimensions (before multi-up isiCetakan)
      const singleW = isSplitTwoSheets ? round1(P + L + lidahLem) : printAreaWFull;
      const singleH = printAreaH;
      const multi = computePackagingMultiUp(singleW, singleH, isiCetakan, machine, 1, 2);

      const verticalFormula =
        style === 'tutup_selip'
          ? 'Alas+T+Tutup(L)+Lidah Selip'
          : 'Alas+T+Tutup(L/2)+Jinjing';
      const horizontalFormula = isSplitTwoSheets
        ? 'P+L+1,5 (per lembar, sambung 2 lembar)'
        : '2×(P+L)+1,5';

      return {
        width: multi.bahanWidth,
        height: multi.bahanHeight,
        printAreaWidth: multi.printAreaWidth,
        printAreaHeight: multi.printAreaHeight,
        singlePrintAreaWidth: singleW,
        singlePrintAreaHeight: singleH,
        isiCetakan,
        isiCols: multi.isiCols,
        isiRows: multi.isiRows,
        isiGapCm: isiCetakan > 1 ? MULTI_UP_GAP_CM : 0,
        souvenirBreakdown: {
          style,
          alas,
          tinggi: round1(T),
          tutup,
          jinjing,
          lidahSelip,
          lidahLem,
          isSplitTwoSheets,
          sheetsPerBox: isSplitTwoSheets ? 2 : 1,
          glueCountPerBox: isSplitTwoSheets ? 2 : 1,
          fullLengthBeforeSplitCm: isSplitTwoSheets ? bahanWFull : undefined,
          splitReason,
        },
        formulaNote:
          isiCetakan > 1
            ? `Area 1 pola: ${singleW}×${singleH} cm · Isi ${isiCetakan} (${multi.isiCols}×${multi.isiRows}, +0,5 cm) → Area ${multi.printAreaWidth}×${multi.printAreaHeight} cm · Bahan +1/+2 cm`
            : `Area Cetak: ${horizontalFormula} × (${verticalFormula}) · Bahan Cetak: +1 cm panjang, +2 cm lebar`,
        includesTrimAllowance: true,
      };
    }
    case 'buku_katalog': {
      const fw = Number(input.flatWidthCm) || 0;
      const fh = Number(input.flatHeightCm) || 0;
      if (fw <= 0 || fh <= 0) {
        return {
          width: 0,
          height: 0,
          formulaNote: 'Masukkan lebar dan tinggi jadi buku/katalog terlebih dahulu.',
          includesTrimAllowance: false,
        };
      }
      const pages = Math.max(4, Number(input.innerPages) || 0);
      const spineCm = round1(Math.max(0.2, (pages / 2) * 0.012));
      const coverW = round1(2 * fw + spineCm);
      const coverH = round1(fh);
      return {
        width: coverW,
        height: coverH,
        formulaNote: `Bentangan Cover: 2×Lebar + Punggung ${spineCm} cm`,
        includesTrimAllowance: false,
      };
    }
    case 'map_folder': {
      const fw = Number(input.flatWidthCm) || 0;
      const fh = Number(input.flatHeightCm) || 0;
      if (fw <= 0 || fh <= 0) {
        return {
          width: 0,
          height: 0,
          formulaNote: 'Masukkan lebar dan tinggi map folder terlebih dahulu.',
          includesTrimAllowance: false,
        };
      }
      const w = round1(Math.max(44, fw * 2 + 1));
      const h = round1(Math.max(38, fh + 8));
      return {
        width: w,
        height: h,
        formulaNote: `Bentangan Map + Kantong Bawah 8 cm`,
        includesTrimAllowance: false,
      };
    }
    default: {
      const fw = Number(input.flatWidthCm) || 0;
      const fh = Number(input.flatHeightCm) || 0;
      if (fw <= 0 || fh <= 0) {
        return {
          width: 0,
          height: 0,
          formulaNote: 'Masukkan ukuran lebar dan tinggi cetak terlebih dahulu.',
          includesTrimAllowance: false,
        };
      }
      return {
        width: round1(fw),
        height: round1(fh),
        formulaNote: 'Ukuran jadi cetak',
        includesTrimAllowance: false,
      };
    }
  }
}

/**
 * 2D Guillotine Paper-Cutting Optimizer (equivalent to the "Cutting Paper" app).
 * Finds the maximum number of (cutA × cutB) rectangles that fit inside a Plano sheet
 * of size (W = planoH horizontal, H = planoW vertical), supporting normal, rotated,
 * and mixed-orientation guillotine L-cuts.
 */
function packUniformInRect(
  ox: number,
  oy: number,
  W: number,
  H: number,
  a: number,
  b: number,
  rotated: boolean
): PlacedCutRect[] {
  const cols = Math.floor((W + 0.01) / a);
  const rows = Math.floor((H + 0.01) / b);
  const rects: PlacedCutRect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      rects.push({
        x: round1(ox + c * a),
        y: round1(oy + r * b),
        w: round1(a),
        h: round1(b),
        rotated,
      });
    }
  }
  return rects;
}

export function packGuillotineOnPlano(
  planoW: number,
  planoH: number,
  cutA: number,
  cutB: number
): { rects: PlacedCutRect[]; isMixed: boolean } {
  const W = Math.max(planoW, planoH); // horizontal axis
  const H = Math.min(planoW, planoH); // vertical axis

  let bestRects: PlacedCutRect[] = [];
  let bestMixed = false;

  const consider = (rects: PlacedCutRect[]) => {
    if (rects.length === 0) return;
    const hasRot = rects.some((r) => r.rotated);
    const hasNorm = rects.some((r) => !r.rotated);
    const mixed = hasRot && hasNorm;

    if (
      rects.length > bestRects.length ||
      (rects.length === bestRects.length && bestMixed && !mixed)
    ) {
      bestRects = rects;
      bestMixed = mixed;
    }
  };

  const tryOrientations: [number, number, boolean][] = [
    [cutA, cutB, false],
    [cutB, cutA, true],
  ];

  for (const [a, b, rotPrimary] of tryOrientations) {
    const altA = b;
    const altB = a;
    const rotAlt = !rotPrimary;

    // 1. Horizontal splits: k rows of primary on top + alt in right leftover + alt in bottom strip
    const maxRows = Math.floor((H + 0.01) / b);
    for (let k = 0; k <= maxRows; k++) {
      const topH = k * b;
      const topCols = Math.floor((W + 0.01) / a);
      const topRects = packUniformInRect(0, 0, topCols * a, topH, a, b, rotPrimary);
      const rightRects =
        k > 0
          ? packUniformInRect(topCols * a, 0, W - topCols * a, topH, altA, altB, rotAlt)
          : [];
      const bottomRects = packUniformInRect(0, topH, W, H - topH, altA, altB, rotAlt);
      consider([...topRects, ...rightRects, ...bottomRects]);
    }

    // 2. Vertical splits: k cols of primary on left + alt in bottom leftover + alt in right strip
    const maxCols = Math.floor((W + 0.01) / a);
    for (let k = 0; k <= maxCols; k++) {
      const leftW = k * a;
      const leftRows = Math.floor((H + 0.01) / b);
      const leftRects = packUniformInRect(0, 0, leftW, leftRows * b, a, b, rotPrimary);
      const bottomLeftRects =
        k > 0
          ? packUniformInRect(0, leftRows * b, leftW, H - leftRows * b, altA, altB, rotAlt)
          : [];
      const rightRects = packUniformInRect(leftW, 0, W - leftW, H, altA, altB, rotAlt);
      consider([...leftRects, ...bottomLeftRects, ...rightRects]);
    }
  }

  return { rects: bestRects, isMixed: bestMixed };
}

/**
 * Find the optimal plano cutting & machine imposition layout.
 * - For `guillotineDirect` (Packaging Makanan where Ukuran Bahan Cetak already includes
 *   trim/gripper margins from the spreadsheet formula): runs the exact 2D Guillotine
 *   Cutting Paper optimizer on the Plano AND validates against the press machine's max area.
 * - For standard offset / souvenir boxes: runs both 2D Guillotine & machine-sheet grid
 *   optimization respecting machine gripper and bleed.
 */
export function findBestImposition(
  plano: PlanoVariant,
  machine: OffsetMachine,
  itemW: number,
  itemH: number,
  bleedCm: number,
  guillotineDirect = false,
  isiCetakan = 1,
  isiCols = 1,
  isiRows = 1,
  singlePatternW?: number,
  singlePatternH?: number
): ImpositionLayout | null {
  const planoW = Math.min(plano.planoW, plano.planoH);
  const planoH = Math.max(plano.planoW, plano.planoH);
  const machineMaxShort = Math.max(10, Math.min(machine.maxPrintW, machine.maxPrintH));
  const machineMaxLong = Math.max(10, Math.max(machine.maxPrintW, machine.maxPrintH));
  const machineMinShort = Math.max(5, Math.min(machine.minPrintW, machine.minPrintH));
  const machineMinLong = Math.max(5, Math.max(machine.minPrintW, machine.minPrintH));

  if (guillotineDirect) {
    // Ukuran Bahan Cetak already includes multi-up isiCetakan + trim/gripper margin (+1 / +1.5 / +2 cm)
    const cutA = round1(itemW + bleedCm * 2);
    const cutB = round1(itemH + bleedCm * 2);
    const cutShort = Math.min(cutA, cutB);
    const cutLong = Math.max(cutA, cutB);

    // Must fit inside selected press machine's max area (e.g., Oliver 66 46x64 cm)
    if (cutShort > machineMaxShort + 0.15 || cutLong > machineMaxLong + 0.15) {
      return null;
    }

    const packed = packGuillotineOnPlano(planoW, planoH, cutA, cutB);
    const cutsPerPlano = packed.rects.length;
    if (cutsPerPlano < 1) return null;

    const copiesPerSheet = Math.max(1, Math.round(isiCetakan || 1));
    const upCols = Math.max(1, Math.round(isiCols || 1));
    const upRows = Math.max(1, Math.round(isiRows || 1));
    const upPerSheet = copiesPerSheet;
    const totalUpPerPlano = cutsPerPlano * upPerSheet;

    const sheetW = round1(cutShort);
    const sheetH = round1(cutLong);
    const usedArea = cutsPerPlano * cutA * cutB;
    const planoArea = planoW * planoH;
    const efficiencyPercent = Math.min(99.5, round1((usedArea / planoArea) * 100));
    const wastePercent = round1(Math.max(0, 100 - efficiencyPercent));

    return {
      planoW,
      planoH,
      planoLabel: plano.label,
      layoutMode: 'guillotine_cut',
      placedRects: packed.rects,
      isMixedOrientation: packed.isMixed,
      cutCols: 1,
      cutRows: cutsPerPlano,
      cutsPerPlano,
      sheetW: Math.min(sheetW, machineMaxShort),
      sheetH: Math.min(sheetH, machineMaxLong),
      sheetRotatedOnPlano: false,
      itemW: cutA,
      itemH: cutB,
      singlePatternW,
      singlePatternH,
      upCols,
      upRows,
      upPerSheet,
      itemRotatedOnSheet: false,
      gripperCm: machine.gripperCm,
      bleedCm,
      efficiencyPercent,
      wastePercent,
      totalUpPerPlano,
    };
  }

  // Standard Offset / Packaging Souvenir imposition
  const effItemW = itemW + bleedCm * 2;
  const effItemH = itemH + bleedCm * 2;

  const cutGrids: [number, number][] = [
    [1, 1],
    [1, 2],
    [2, 1],
    [1, 3],
    [3, 1],
    [2, 2],
    [2, 3],
    [3, 2],
    [1, 4],
    [4, 1],
    [2, 4],
    [4, 2],
    [3, 3],
  ];

  let best: ImpositionLayout | null = null;
  let bestScore = -1;

  for (const [cutCols, cutRows] of cutGrids) {
    const rawW = planoW / cutCols;
    const rawH = planoH / cutRows;

    const orientations: { sW: number; sH: number; rotated: boolean }[] = [
      { sW: rawW, sH: rawH, rotated: false },
      { sW: rawH, sH: rawW, rotated: true },
    ];

    for (const ori of orientations) {
      const effSheetW = Math.min(ori.sW, machineMaxShort);
      const effSheetH = Math.min(ori.sH, machineMaxLong);

      const fitsMin =
        effSheetW >= machineMinShort - 0.15 && effSheetH >= machineMinLong - 0.15;

      if (!fitsMin) continue;

      const usableW = effSheetW - machine.gripperCm - 0.4;
      const usableH = effSheetH - 0.8;
      if (usableW <= 0 || usableH <= 0) continue;

      const itemTries: { cols: number; rows: number; itemRotated: boolean }[] = [
        {
          cols: Math.floor(usableW / effItemW),
          rows: Math.floor(usableH / effItemH),
          itemRotated: false,
        },
        {
          cols: Math.floor(usableW / effItemH),
          rows: Math.floor(usableH / effItemW),
          itemRotated: true,
        },
      ];

      for (const t of itemTries) {
        const upPerSheet = t.cols * t.rows;
        if (upPerSheet < 1) continue;

        const cutsPerPlano = cutCols * cutRows;
        const totalUpPerPlano = upPerSheet * cutsPerPlano;
        const usedArea = totalUpPerPlano * itemW * itemH;
        const planoArea = planoW * planoH;
        const efficiencyPercent = Math.min(99.5, round1((usedArea / planoArea) * 100));
        const wastePercent = round1(Math.max(0, 100 - efficiencyPercent));

        const trimmedPenalty =
          ori.sW > machineMaxShort + 0.15 || ori.sH > machineMaxLong + 0.15 ? 2 : 0;
        const score = totalUpPerPlano * 1000 + upPerSheet * 10 - cutsPerPlano - trimmedPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = {
            planoW,
            planoH,
            planoLabel: plano.label,
            layoutMode: 'press_grid',
            cutCols,
            cutRows,
            cutsPerPlano,
            sheetW: round1(effSheetW),
            sheetH: round1(effSheetH),
            sheetRotatedOnPlano: ori.rotated,
            itemW,
            itemH,
            upCols: t.cols,
            upRows: t.rows,
            upPerSheet,
            itemRotatedOnSheet: t.itemRotated,
            gripperCm: machine.gripperCm,
            bleedCm,
            efficiencyPercent,
            wastePercent,
            totalUpPerPlano,
          };
        }
      }
    }
  }

  return best;
}

function calcPressCost(
  machine: OffsetMachine,
  impressionsPerForm: number,
  forms: number,
  colorMode: ColorMode
): {
  plateCost: number;
  printCost: number;
  plateCount: number;
  totalImpressions: number;
  extraThousands: number;
  costFactor: number;
  effectiveBaseCost: number;
  effectiveExtraCost: number;
} {
  const cm = parseColorMode(colorMode);
  const plateCount = cm.totalPlatesPerForm * forms;
  const plateCost = plateCount * machine.platePrice;

  const extraRuns = Math.max(0, impressionsPerForm - machine.baseRuns);
  const extraThousands = Math.ceil(extraRuns / 1000);

  const effectiveBaseCost = Math.round(machine.basePrintCost * cm.costFactor);
  const effectiveExtraCost = Math.round(machine.extraRunCostPer1000 * cm.costFactor);
  const costPerForm =
    machine.basePrintCost * cm.costFactor +
    extraThousands * machine.extraRunCostPer1000 * cm.costFactor;

  return {
    plateCost,
    printCost: Math.round(costPerForm * forms),
    plateCount,
    totalImpressions: impressionsPerForm * cm.sides * forms,
    extraThousands,
    costFactor: cm.costFactor,
    effectiveBaseCost,
    effectiveExtraCost,
  };
}

function calculateForCombination(
  input: CalculatorInput,
  config: MasterPriceConfig,
  paper: PaperGrade,
  plano: PlanoVariant,
  machine: OffsetMachine
): CalculationResult {
  const qty = Math.max(1, Math.round(input.qty || 1));
  const flatSize = computeFlatSize(input, machine);
  const sheetsPerBox = flatSize.souvenirBreakdown?.sheetsPerBox ?? 1;
  const isGuillotineDirect = Boolean(flatSize.includesTrimAllowance);
  const effectiveBleed = isGuillotineDirect ? 0 : Math.max(0, input.bleedCm ?? 0.3);

  const imposition = findBestImposition(
    plano,
    machine,
    flatSize.width,
    flatSize.height,
    effectiveBleed,
    isGuillotineDirect,
    flatSize.isiCetakan ?? 1,
    flatSize.isiCols ?? 1,
    flatSize.isiRows ?? 1,
    flatSize.singlePrintAreaWidth,
    flatSize.singlePrintAreaHeight
  );

  if (!imposition) {
    const splitNote = flatSize.souvenirBreakdown?.isSplitTwoSheets
      ? ' (meski sudah dipecah 2 lembar sambung)'
      : '';
    return {
      valid: false,
      errorMessage: `Ukuran bahan cetak ${flatSize.width}×${flatSize.height} cm${splitNote} melebihi area maksimal mesin ${machine.shortName} (${machine.maxPrintW}×${machine.maxPrintH} cm) atau tidak muat di plano ${plano.label} cm.`,
      selectedPaper: paper,
      selectedPlano: plano,
      isAutoMachine: input.machineId === 'auto',
      isAutoPlano: input.planoVariantId === 'auto',
      flatSize,
      planoComparisons: [],
      sheets: {
        netPrintSheets: 0,
        wasteSheets: 0,
        totalPrintSheets: 0,
        totalPlanoSheets: 0,
        plateCount: 0,
        totalImpressions: 0,
      },
      costs: {
        paperCost: 0,
        innerPaperCost: 0,
        plateCost: 0,
        printCost: 0,
        pondRunCost: 0,
        pondKnifeCost: 0,
        cuttingCost: 0,
        laminationCost: 0,
        otherFinishingCost: 0,
        hotprintCost: 0,
        addOnCost: 0,
        finishingCost: 0,
        extraCost: 0,
        finishingBreakdown: [],
        hppComponents: [],
        hppTotal: 0,
        hppPerUnit: 0,
        marginAmount: 0,
        priceBeforeDiscount: 0,
        discountAmount: 0,
        subtotalPrice: 0,
        ppnAmount: 0,
        grandTotal: 0,
        unitPrice: 0,
      },
      tiers: [],
    };
  }

  const calendarForms =
    input.productType === 'kalender' ? Math.max(1, input.calendarSheets || 1) : 1;

  let mainForms = 1;
  let netPrintSheets = 0;

  if (input.productType === 'kalender') {
    mainForms = Math.max(1, Math.ceil(calendarForms / imposition.upPerSheet));
    const setsPerSheet = Math.max(
      1,
      Math.floor(imposition.upPerSheet / Math.min(calendarForms, imposition.upPerSheet))
    );
    netPrintSheets = Math.ceil(qty / setsPerSheet) * mainForms;
  } else {
    mainForms = 1;
    const totalBlanksNeeded = qty * sheetsPerBox;
    netPrintSheets = Math.ceil(totalBlanksNeeded / imposition.upPerSheet);
  }

  const wastePerForm = Math.max(0, Math.round(machine.standardWasteSheets || 0));
  const wasteSheets = wastePerForm * mainForms;
  const totalPrintSheets = netPrintSheets + wasteSheets;

  // Exact plano sheet count:
  // In guillotine mode, total items printed (including insit) divided by exact pcs/plano from Cutting Paper!
  const totalPlanoSheets =
    imposition.layoutMode === 'guillotine_cut'
      ? Math.ceil((totalPrintSheets * imposition.upPerSheet) / imposition.totalUpPerPlano)
      : Math.ceil(totalPrintSheets / imposition.cutsPerPlano);

  const paperCost = Math.round(totalPlanoSheets * plano.pricePerPlano);

  // Ongkos cetak dihitung dari lembar cetak bersih (oplah tanpa insit); insit hanya menambah kebutuhan bahan/plano
  const netSheetsPerForm = Math.ceil(netPrintSheets / mainForms);
  const mainPress = calcPressCost(machine, netSheetsPerForm, mainForms, input.colorMode);

  let innerPaperCost = 0;
  let innerPlateCost = 0;
  let innerPrintCost = 0;
  let innerPlanoSheets = 0;
  let innerPlanoLabel = '';
  let innerPlateCount = 0;
  let innerSignatures = 0;
  let innerImpressions = 0;

  if (input.productType === 'buku_katalog') {
    const innerPaper =
      config.papers.find((p) => p.id === input.innerPaperId) || config.papers[0];
    const pages = Math.max(4, Math.ceil((input.innerPages || 16) / 4) * 4);
    const pageW = Math.max(5, input.flatWidthCm || 21);
    const pageH = Math.max(5, input.flatHeightCm || 29.7);

    let bestInnerCost = Infinity;
    for (const iv of innerPaper.variants) {
      const innerImp = findBestImposition(iv, machine, pageW, pageH, 0.3, false);
      if (!innerImp) continue;
      const pagesPerSheetBothSides = innerImp.upPerSheet * 2;
      const sigs = Math.max(1, Math.ceil(pages / pagesPerSheetBothSides));
      const innerWastePerSig = Math.max(0, Math.round(machine.standardWasteSheets || 0));
      const innerTotalSheetsPerSig = qty + innerWastePerSig;
      const innerTotalPrintSheets = innerTotalSheetsPerSig * sigs;
      const planosNeeded = Math.ceil(innerTotalPrintSheets / innerImp.cutsPerPlano);
      const cost = Math.round(planosNeeded * iv.pricePerPlano);
      const innerPress = calcPressCost(machine, qty, sigs, input.innerColorMode);
      const totalInner = cost + innerPress.plateCost + innerPress.printCost;

      if (totalInner < bestInnerCost) {
        bestInnerCost = totalInner;
        innerPaperCost = cost;
        innerPlanoSheets = planosNeeded;
        innerPlanoLabel = iv.label;
        innerSignatures = sigs;
        innerPlateCost = innerPress.plateCost;
        innerPrintCost = innerPress.printCost;
        innerPlateCount = innerPress.plateCount;
        innerImpressions = innerPress.totalImpressions;
      }
    }
  }

  const f = input.finishing;
  const rates = config.finishing;
  const sheetAreaCm2 = imposition.sheetW * imposition.sheetH;

  let laminationCost = 0;
  let laminationDetail = 'Tidak digunakan';

  let pondRunCost = 0;
  let pondRunDetail = 'Tidak digunakan';

  let pondKnifeCost = 0;
  let pondKnifeDetail = 'Tidak digunakan';

  let hotprintCost = 0;
  let hotprintDetail = 'Tidak digunakan';

  const otherFinishingBreakdown: CostBreakdownItem[] = [];
  const allFinishingBreakdown: CostBreakdownItem[] = [];

  // 1. Ongkos Laminasi (matches spreadsheet: Panjang Bahan × Lebar Bahan × tarif/cm²)
  if (f.lamination !== 'none') {
    let rate = 0;
    let sides = 1;
    let label = '';
    let minCharge = rates.lamMinCharge;

    switch (f.lamination) {
      case 'glossy_1':
        rate = rates.lamGlossyPerCm2;
        sides = 1;
        label = 'Laminasi Glossy 1 Sisi';
        break;
      case 'glossy_2':
        rate = rates.lamGlossyPerCm2;
        sides = 2;
        label = 'Laminasi Glossy 2 Sisi';
        break;
      case 'doff_1':
        rate = rates.lamDoffPerCm2;
        sides = 1;
        label = 'Laminasi Doff 1 Sisi';
        break;
      case 'doff_2':
        rate = rates.lamDoffPerCm2;
        sides = 2;
        label = 'Laminasi Doff 2 Sisi';
        break;
      case 'uv_glossy_1':
        rate = rates.uvVernishPerCm2;
        sides = 1;
        minCharge = rates.uvMinCharge;
        label = 'UV Vernish Glossy 1 Sisi';
        break;
      case 'uv_doff_1':
        rate = rates.uvVernishPerCm2 * 1.15;
        sides = 1;
        minCharge = rates.uvMinCharge;
        label = 'UV Vernish Doff 1 Sisi';
        break;
    }

    const perSheetLam = sheetAreaCm2 * rate * sides;
    const rawLam = Math.round(totalPrintSheets * perSheetLam);
    laminationCost = Math.max(minCharge, rawLam);
    laminationDetail = `${label} · ${formatRupiah(perSheetLam)}/lbr × ${formatNumber(totalPrintSheets)} lbr (${imposition.sheetW}×${imposition.sheetH} cm)`;
    allFinishingBreakdown.push({
      label,
      detail: `${formatNumber(totalPrintSheets)} lbr cetak`,
      amount: laminationCost,
    });
  }

  // 2. Ongkos Pond & Pisau Pond
  if (f.pondDieCut) {
    const isiCount = Math.max(1, flatSize.isiCetakan ?? 1);
    const singlePerimeter =
      isiCount > 1 && flatSize.singlePrintAreaWidth && flatSize.singlePrintAreaHeight
        ? 2 * (flatSize.singlePrintAreaWidth + flatSize.singlePrintAreaHeight) * 1.45
        : 2 * (flatSize.width + flatSize.height) * 1.45;
    const perimeter = round1(singlePerimeter * isiCount);
    const fullKnifeCost = Math.round(rates.pondKnifeBase + perimeter * rates.pondKnifePerCm);
    const repeatKnifePercent = Math.min(
      100,
      Math.max(0, f.reusePondKnifePercent ?? rates.pondRepeatKnifePercent ?? 25)
    );
    const repeatPctLabel = formatNumber(
      repeatKnifePercent,
      repeatKnifePercent % 1 === 0 ? 0 : 1
    );

    if (f.reusePondKnife) {
      pondKnifeCost = Math.round(fullKnifeCost * (repeatKnifePercent / 100));
      pondKnifeDetail =
        repeatKnifePercent > 0
          ? `Repeat order pisau lama (${repeatPctLabel}% × ${formatRupiah(fullKnifeCost)})`
          : 'Repeat order (pisau pond lama · 0%)';
    } else {
      pondKnifeCost = fullKnifeCost;
      pondKnifeDetail =
        isiCount > 1
          ? `Pisau baru (isi ${isiCount}) · estimasi keliling ±${formatNumber(perimeter, 1)} cm`
          : `Pisau baru · estimasi keliling ±${formatNumber(perimeter, 1)} cm`;
    }

    // Ongkos pond dihitung dari lembar cetak bersih (tanpa insit): minimal Rp 100.000 (≤ 2.000 lbr) + Rp 50.000 per 1.000 lbr berikutnya
    const pondBaseSheets = Math.max(0, Math.round(rates.pondBaseSheets ?? 2000));
    const pondExtraSheets = Math.max(0, netPrintSheets - pondBaseSheets);
    const pondExtraThousands = Math.ceil(pondExtraSheets / 1000);
    pondRunCost =
      rates.pondMinDieCut + pondExtraThousands * rates.pondDieCutPer1000Sheets;
    pondRunDetail =
      pondExtraThousands > 0
        ? `${formatNumber(netPrintSheets)} lbr (+${formatNumber(wasteSheets)} insit) · Min ${formatRupiah(rates.pondMinDieCut)} (≤${formatNumber(pondBaseSheets)}) + ${pondExtraThousands}×${formatRupiah(rates.pondDieCutPer1000Sheets)}`
        : `${formatNumber(netPrintSheets)} lbr (+${formatNumber(wasteSheets)} insit) · Min ${formatRupiah(rates.pondMinDieCut)} (≤${formatNumber(pondBaseSheets)} lbr)`;

    allFinishingBreakdown.push({
      label: f.reusePondKnife
        ? repeatKnifePercent > 0
          ? `Pond + Pisau Lama (${repeatPctLabel}%)`
          : 'Pond (Pisau Lama)'
        : 'Pond + Pisau Pond',
      detail: `${formatNumber(netPrintSheets)} lbr`,
      amount: pondKnifeCost + pondRunCost,
    });
  }

  // 3. Hot Print
  if (f.hotprint) {
    const area = Math.max(4, f.hotprintAreaCm2 || 20);
    const clicheCost = Math.max(
      rates.hotprintMinCliche,
      Math.round(area * rates.hotprintClichePerCm2)
    );
    const stampCost = Math.max(
      rates.hotprintMinStamp,
      Math.round(qty * rates.hotprintStampPerPcs)
    );
    hotprintCost = clicheCost + stampCost;
    hotprintDetail = `Klise ${area} cm² (${formatRupiah(clicheCost)}) + Tekan ${formatNumber(qty)} pcs (${formatRupiah(stampCost)})`;
    allFinishingBreakdown.push({
      label: 'Hot Print / Poly Foil',
      detail: `Klise ${area} cm² + ${formatNumber(qty)} pcs`,
      amount: hotprintCost,
    });
  }

  // 4. Ongkos Finishing Lainnya
  if (f.spotUv) {
    const rawSpot = Math.round(totalPrintSheets * sheetAreaCm2 * rates.spotUvPerCm2);
    const spotCost = rates.spotUvFilmCost + Math.max(rates.spotUvMinCharge, rawSpot);
    const item = {
      label: 'Spot UV',
      detail: `Film + ${formatNumber(totalPrintSheets)} lbr`,
      amount: spotCost,
    };
    otherFinishingBreakdown.push(item);
    allFinishingBreakdown.push(item);
  }

  if (f.emboss) {
    const area = Math.max(4, f.embossAreaCm2 || 20);
    const clicheCost = Math.max(
      rates.embossMinCliche,
      Math.round(area * rates.embossClichePerCm2)
    );
    const pressCost = Math.max(
      rates.embossMinPress,
      Math.round(qty * rates.embossPressPerPcs)
    );
    const item = {
      label: 'Emboss / Deboss',
      detail: `Klise ${area} cm² + ${formatNumber(qty)} pcs`,
      amount: clicheCost + pressCost,
    };
    otherFinishingBreakdown.push(item);
    allFinishingBreakdown.push(item);
  }

  if (f.windowPatch) {
    const winCost = Math.max(rates.windowMinCharge, Math.round(qty * rates.windowMikaPerPcs));
    const item = {
      label: 'Mika Jendela (Window)',
      detail: `${formatNumber(qty)} pcs`,
      amount: winCost,
    };
    otherFinishingBreakdown.push(item);
    allFinishingBreakdown.push(item);
  }

  // Packaging Makanan = Tanpa Finishing Lem (forced none), Souvenir & Map allow glue
  if (input.productType !== 'packaging_makanan' && f.glueType !== 'none') {
    const glueMultiplier = flatSize.souvenirBreakdown?.glueCountPerBox ?? 1;
    const perPcs = f.glueType === 'machine' ? rates.glueMachinePerPcs : rates.glueManualPerPcs;
    const glueOps = qty * glueMultiplier;
    const glueCost = Math.max(rates.glueMinCharge, Math.round(glueOps * perPcs));
    const baseLabel =
      f.glueType === 'machine' ? 'Lem Mesin (Folder Gluer)' : 'Lipat & Lem Manual';
    const item = {
      label: glueMultiplier > 1 ? `${baseLabel} (2× Lem)` : baseLabel,
      detail:
        glueMultiplier > 1
          ? `${formatNumber(qty)} pcs × ${glueMultiplier} lem (sambung 2 lembar)`
          : `${formatNumber(qty)} pcs`,
      amount: glueCost,
    };
    otherFinishingBreakdown.push(item);
    allFinishingBreakdown.push(item);
  }

  if (f.binding !== 'none') {
    let bindCost = 0;
    let bindLabel = '';
    if (f.binding === 'fold_1' || f.binding === 'fold_2') {
      const folds = f.binding === 'fold_1' ? 1 : 2;
      bindLabel = folds === 1 ? 'Lipat 2' : 'Lipat 3';
      bindCost = Math.max(
        rates.foldMinCharge,
        Math.ceil(qty / 1000) * rates.foldPer1000PerFold * folds
      );
    } else if (f.binding === 'saddle_stitch') {
      bindLabel = 'Jilid Steples Tengah';
      bindCost = Math.max(rates.bindingMinCharge, Math.round(qty * rates.saddleStitchPerPcs));
    } else if (f.binding === 'perfect_binding') {
      bindLabel = 'Jilid Lem Panas';
      bindCost = Math.max(rates.bindingMinCharge, Math.round(qty * rates.perfectBindingPerPcs));
    } else if (f.binding === 'spiral') {
      bindLabel = 'Jilid Spiral Kawat';
      bindCost = Math.max(rates.bindingMinCharge, Math.round(qty * rates.spiralPerPcs));
    } else if (f.binding === 'klem_seng') {
      bindLabel = 'Jilid Klem Seng';
      bindCost = Math.max(rates.bindingMinCharge, Math.round(qty * rates.klemSengPerPcs));
    }

    if (bindCost > 0) {
      const item = {
        label: bindLabel,
        detail: `${formatNumber(qty)} pcs`,
        amount: bindCost,
      };
      otherFinishingBreakdown.push(item);
      allFinishingBreakdown.push(item);
    }
  }

  if (input.productType === 'kalender' && f.calendarStandBoard) {
    const item = {
      label: 'Dudukan Hardboard Kalender',
      detail: `${formatNumber(qty)} pcs`,
      amount: Math.round(qty * rates.kalenderBoardPerPcs),
    };
    otherFinishingBreakdown.push(item);
    allFinishingBreakdown.push(item);
  }

  const otherFinishingCost = otherFinishingBreakdown.reduce((sum, i) => sum + i.amount, 0);

  // 5. Ongkos Potong
  const totalAllPlanos = totalPlanoSheets + innerPlanoSheets;
  const cuttingCost = Math.max(
    rates.cuttingMinCharge,
    Math.round(totalAllPlanos * rates.cuttingPerPlano)
  );
  const cuttingDetail = `${formatNumber(totalAllPlanos)} lbr plano × ${formatRupiah(rates.cuttingPerPlano)} (min ${formatRupiah(rates.cuttingMinCharge)})`;

  // 6. Add On / Tambahan Lain
  const addOnSubItems: CostBreakdownItem[] = [];
  const presets = config.addOnPresets || [];
  for (const addonId of input.selectedAddOnIds || []) {
    const preset = presets.find((a) => a.id === addonId);
    if (!preset) continue;
    const amt =
      preset.pricingMode === 'per_pcs'
        ? Math.round(preset.defaultPrice * qty)
        : Math.round(preset.defaultPrice);
    addOnSubItems.push({
      label: preset.name,
      detail:
        preset.pricingMode === 'per_pcs'
          ? `${formatNumber(qty)} pcs × ${formatRupiah(preset.defaultPrice)}`
          : 'Biaya tetap (flat)',
      amount: amt,
    });
  }

  const extraCost = Math.max(0, Math.round(input.extraCost || 0));
  if (extraCost > 0) {
    addOnSubItems.push({
      label: 'Tambahan Manual',
      detail: 'Input nominal langsung',
      amount: extraCost,
    });
  }

  const addOnCost = addOnSubItems.reduce((sum, i) => sum + i.amount, 0);

  const totalPlateCost = mainPress.plateCost + innerPlateCost;
  const totalPrintCost = mainPress.printCost + innerPrintCost;
  const totalPaperCost = paperCost + innerPaperCost;
  const finishingCost =
    laminationCost + pondRunCost + pondKnifeCost + hotprintCost + otherFinishingCost;

  const hppComponents: HppComponentRow[] = [
    {
      key: 'bahan',
      label: 'Bahan / Kertas',
      detail:
        innerPaperCost > 0
          ? `${paper.name} (${plano.label}): ${formatNumber(totalPlanoSheets)} lbr + Isi ${formatNumber(innerPlanoSheets)} lbr (${innerPlanoLabel})`
          : sheetsPerBox > 1
            ? `${paper.name} (${plano.label}) · ${formatNumber(totalPlanoSheets)} lbr (${imposition.totalUpPerPlano} lbr bahan/plano · 2 lbr/box) × ${formatRupiah(plano.pricePerPlano)}`
            : `${paper.name} (${plano.label}) · ${formatNumber(totalPlanoSheets)} lbr (${imposition.totalUpPerPlano} pcs/plano) × ${formatRupiah(plano.pricePerPlano)}`,
      amount: totalPaperCost,
      settingsTab: 'papers',
    },
    {
      key: 'ongkos_cetak',
      label: 'Ongkos Cetak',
      detail:
        innerPrintCost > 0
          ? `Mesin ${machine.shortName} · Cover ${formatNumber(netPrintSheets)} lbr (+${formatNumber(wasteSheets)} insit) + Isi ${innerSignatures} katern (${formatNumber(mainPress.totalImpressions + innerImpressions)} drak)`
          : mainPress.extraThousands > 0
            ? `Mesin ${machine.shortName} · ${formatNumber(netPrintSheets)} lbr (+${formatNumber(wasteSheets)} insit) · Min ${formatRupiah(mainPress.effectiveBaseCost)} (≤${formatNumber(machine.baseRuns)}) + ${mainPress.extraThousands}×${formatRupiah(mainPress.effectiveExtraCost)}`
            : `Mesin ${machine.shortName} · ${formatNumber(netPrintSheets)} lbr (+${formatNumber(wasteSheets)} insit) · Min ${formatRupiah(mainPress.effectiveBaseCost)} (≤${formatNumber(machine.baseRuns)} drak)`,
      amount: totalPrintCost,
      settingsTab: 'press',
    },
    {
      key: 'plat_cetak',
      label: 'Plat Cetak',
      detail: `${mainPress.plateCount + innerPlateCount} plat CTP × ${formatRupiah(machine.platePrice)}`,
      amount: totalPlateCost,
      settingsTab: 'press',
    },
    {
      key: 'ongkos_pond',
      label: 'Ongkos Pond',
      detail: pondRunDetail,
      amount: pondRunCost,
      settingsTab: 'pond',
    },
    {
      key: 'pisau_pond',
      label: 'Pisau Pond',
      detail: pondKnifeDetail,
      amount: pondKnifeCost,
      settingsTab: 'pond',
    },
    {
      key: 'ongkos_potong',
      label: 'Ongkos Potong',
      detail: cuttingDetail,
      amount: cuttingCost,
      settingsTab: 'cutting',
    },
    {
      key: 'ongkos_laminasi',
      label: 'Ongkos Laminasi',
      detail: laminationDetail,
      amount: laminationCost,
      settingsTab: 'lamination',
    },
    {
      key: 'ongkos_finishing',
      label: 'Ongkos Finishing',
      detail:
        otherFinishingBreakdown.length > 0
          ? otherFinishingBreakdown.map((i) => i.label).join(', ')
          : input.productType === 'packaging_makanan'
            ? 'Tanpa finishing lem'
            : 'Tidak digunakan',
      amount: otherFinishingCost,
      settingsTab: 'finishing',
      subItems: otherFinishingBreakdown,
    },
    {
      key: 'hot_print',
      label: 'Hot Print',
      detail: hotprintDetail,
      amount: hotprintCost,
      settingsTab: 'hotprint',
    },
    {
      key: 'add_on',
      label: 'Add On / Tambahan Lain',
      detail:
        addOnSubItems.length > 0
          ? addOnSubItems.map((i) => i.label).join(', ')
          : 'Tidak ada tambahan',
      amount: addOnCost,
      settingsTab: 'addons',
      subItems: addOnSubItems,
    },
  ];

  const hppTotal =
    totalPaperCost +
    totalPrintCost +
    totalPlateCost +
    pondRunCost +
    pondKnifeCost +
    cuttingCost +
    laminationCost +
    otherFinishingCost +
    hotprintCost +
    addOnCost;

  const hppPerUnit = hppTotal / qty;
  // Pure Margin (Margin Murni): Harga Jual = HPP ÷ (1 − Margin%), sehingga Untung ÷ Harga Jual = Margin%
  const marginPercent = Math.min(95, Math.max(0, input.marginPercent || 0));
  const discountPercent = Math.min(90, Math.max(0, input.discountPercent || 0));
  const priceBeforeDiscount =
    marginPercent > 0 ? Math.round(hppTotal / (1 - marginPercent / 100)) : hppTotal;
  const marginAmount = Math.max(0, priceBeforeDiscount - hppTotal);
  const discountAmount = Math.round(priceBeforeDiscount * (discountPercent / 100));
  const subtotalPrice = priceBeforeDiscount - discountAmount;
  const ppnAmount = input.includePpn ? Math.round(subtotalPrice * 0.11) : 0;
  const grandTotal = subtotalPrice + ppnAmount;
  const unitPrice = grandTotal / qty;

  return {
    valid: true,
    selectedMachine: machine,
    selectedPaper: paper,
    selectedPlano: plano,
    isAutoMachine: input.machineId === 'auto',
    isAutoPlano: input.planoVariantId === 'auto',
    flatSize,
    imposition,
    planoComparisons: [],
    sheets: {
      netPrintSheets,
      wasteSheets,
      totalPrintSheets,
      totalPlanoSheets,
      plateCount: mainPress.plateCount + innerPlateCount,
      totalImpressions: mainPress.totalImpressions + innerImpressions,
      innerPlanoSheets: input.productType === 'buku_katalog' ? innerPlanoSheets : undefined,
      innerPlanoLabel: input.productType === 'buku_katalog' ? innerPlanoLabel : undefined,
      innerPlateCount: input.productType === 'buku_katalog' ? innerPlateCount : undefined,
      innerSignatures: input.productType === 'buku_katalog' ? innerSignatures : undefined,
    },
    costs: {
      paperCost,
      innerPaperCost,
      plateCost: totalPlateCost,
      printCost: totalPrintCost,
      pondRunCost,
      pondKnifeCost,
      cuttingCost,
      laminationCost,
      otherFinishingCost,
      hotprintCost,
      addOnCost,
      finishingCost,
      extraCost,
      finishingBreakdown: allFinishingBreakdown,
      hppComponents,
      hppTotal,
      hppPerUnit,
      marginAmount,
      priceBeforeDiscount,
      discountAmount,
      subtotalPrice,
      ppnAmount,
      grandTotal,
      unitPrice,
    },
    tiers: [],
  };
}

function buildComparisonQuantities(currentQty: number): number[] {
  if (currentQty <= 300) return [250, 500, 1000, 2000];
  if (currentQty <= 750) return [500, 1000, 2000, 5000];
  if (currentQty <= 1500) return [500, 1000, 2500, 5000];
  if (currentQty <= 3500) return [1000, 2000, 3000, 5000];
  if (currentQty <= 7500) return [2000, 5000, 10000, 20000];
  const set = new Set<number>([
    Math.round(currentQty * 0.5),
    currentQty,
    Math.round(currentQty * 2),
    Math.round(currentQty * 4),
  ]);
  return Array.from(set)
    .sort((a, b) => a - b)
    .slice(0, 4);
}

export function calculatePrice(
  input: CalculatorInput,
  config: MasterPriceConfig,
  includeTiers = true
): CalculationResult {
  const flatSize = computeFlatSize(input);
  const missingDims = flatSize.width <= 0 || flatSize.height <= 0;
  const missingQty = !(Number(input.qty) > 0);
  const missingPages =
    input.productType === 'buku_katalog' && !(Number(input.innerPages) > 0);

  if (missingDims || missingQty || missingPages) {
    const missingParts: string[] = [];
    if (missingDims) missingParts.push('ukuran produk');
    if (missingQty) missingParts.push('oplah / jumlah pesanan');
    if (missingPages) missingParts.push('jumlah halaman isi');

    return {
      valid: false,
      isIncomplete: true,
      errorMessage: `Silakan isi ${missingParts.join(' dan ')} untuk mulai menghitung estimasi HPP dan harga jual.`,
      isAutoMachine: input.machineId === 'auto',
      isAutoPlano: input.planoVariantId === 'auto',
      flatSize,
      planoComparisons: [],
      sheets: {
        netPrintSheets: 0,
        wasteSheets: 0,
        totalPrintSheets: 0,
        totalPlanoSheets: 0,
        plateCount: 0,
        totalImpressions: 0,
      },
      costs: {
        paperCost: 0,
        innerPaperCost: 0,
        plateCost: 0,
        printCost: 0,
        pondRunCost: 0,
        pondKnifeCost: 0,
        cuttingCost: 0,
        laminationCost: 0,
        otherFinishingCost: 0,
        hotprintCost: 0,
        addOnCost: 0,
        finishingCost: 0,
        extraCost: 0,
        finishingBreakdown: [],
        hppComponents: [],
        hppTotal: 0,
        hppPerUnit: 0,
        marginAmount: 0,
        priceBeforeDiscount: 0,
        discountAmount: 0,
        subtotalPrice: 0,
        ppnAmount: 0,
        grandTotal: 0,
        unitPrice: 0,
      },
      tiers: [],
    };
  }

  const paper = config.papers.find((p) => p.id === input.paperId) || config.papers[0];
  const candidateMachines =
    input.machineId === 'auto'
      ? config.machines
      : config.machines.filter((m) => m.id === input.machineId);

  const machinesToTry = candidateMachines.length > 0 ? candidateMachines : [config.machines[0]];

  const bestByVariant = new Map<string, CalculationResult>();

  const pricedVariants = paper.variants.filter((v) => v.pricePerPlano > 0);
  const variantsToEvaluate = pricedVariants.length > 0 ? pricedVariants : paper.variants;

  for (const variant of variantsToEvaluate) {
    let bestForVariant: CalculationResult | null = null;
    for (const machine of machinesToTry) {
      const cand = calculateForCombination(input, config, paper, variant, machine);
      if (cand.valid) {
        if (!bestForVariant || cand.costs.hppTotal < bestForVariant.costs.hppTotal) {
          bestForVariant = cand;
        }
      }
    }
    if (bestForVariant) {
      bestByVariant.set(variant.id, bestForVariant);
    }
  }

  let overallBest: CalculationResult | null = null;
  for (const res of bestByVariant.values()) {
    if (!overallBest || res.costs.hppTotal < overallBest.costs.hppTotal) {
      overallBest = res;
    }
  }

  let chosenResult: CalculationResult | null = null;
  if (input.planoVariantId === 'auto') {
    chosenResult = overallBest;
  } else {
    chosenResult = bestByVariant.get(input.planoVariantId) || null;
    if (!chosenResult) {
      const lockedPlano =
        paper.variants.find((v) => v.id === input.planoVariantId) || paper.variants[0];
      chosenResult = calculateForCombination(
        input,
        config,
        paper,
        lockedPlano,
        machinesToTry[machinesToTry.length - 1]
      );
    }
  }

  if (!chosenResult || !chosenResult.valid) {
    const fallbackPlano = paper.variants[paper.variants.length - 1];
    const fallbackMachine = machinesToTry[machinesToTry.length - 1];
    return (
      chosenResult ||
      calculateForCombination(input, config, paper, fallbackPlano, fallbackMachine)
    );
  }

  const optimalVariantId = overallBest?.selectedPlano?.id;
  const planoComparisons: PlanoComparisonItem[] = paper.variants
    .map((v) => {
      const r = bestByVariant.get(v.id);
      if (!r || !r.imposition || !r.selectedMachine) return null;
      const rSheetsPerBox = r.flatSize.souvenirBreakdown?.sheetsPerBox ?? 1;
      return {
        variantId: v.id,
        planoLabel: v.label,
        pricePerPlano: v.pricePerPlano,
        machineName: r.selectedMachine.shortName,
        totalUpPerPlano: r.imposition.totalUpPerPlano,
        totalPlanoSheets: r.sheets.totalPlanoSheets,
        efficiencyPercent: r.imposition.efficiencyPercent,
        wastePercent: r.imposition.wastePercent,
        paperCost: r.costs.paperCost,
        paperCostPerPcs: Math.round(
          (v.pricePerPlano / Math.max(1, r.imposition.totalUpPerPlano)) * rSheetsPerBox
        ),
        hppTotal: r.costs.hppTotal,
        isSelected: chosenResult?.selectedPlano?.id === v.id,
        isOptimal: optimalVariantId === v.id,
      };
    })
    .filter((x): x is PlanoComparisonItem => x !== null)
    .sort((a, b) => a.hppTotal - b.hppTotal);

  let tiers: QuantityTier[] = [];
  if (includeTiers) {
    const tierQtys = buildComparisonQuantities(input.qty);
    const tierResults = tierQtys.map((tq) => {
      const subRes = calculatePrice({ ...input, qty: tq }, config, false);
      return {
        qty: tq,
        hppPerUnit: subRes.valid ? subRes.costs.hppPerUnit : 0,
        unitPrice: subRes.valid ? subRes.costs.unitPrice : 0,
        grandTotal: subRes.valid ? subRes.costs.grandTotal : 0,
        savingsVsFirstPercent: 0,
      };
    });
    const baseUnit = tierResults[0]?.unitPrice || 1;
    tiers = tierResults.map((t, idx) => ({
      ...t,
      savingsVsFirstPercent:
        idx === 0 || baseUnit <= 0
          ? 0
          : Math.max(0, round1(((baseUnit - t.unitPrice) / baseUnit) * 100)),
    }));
  }

  return {
    ...chosenResult,
    planoComparisons,
    tiers,
  };
}

export function getProductMeta(type: CalculatorInput['productType']) {
  return PRODUCT_CATALOG.find((p) => p.id === type) || PRODUCT_CATALOG[0];
}

export function buildSpecSummary(
  input: CalculatorInput,
  result: CalculationResult,
  config: MasterPriceConfig
): string {
  const paper = result.selectedPaper || config.papers.find((p) => p.id === input.paperId);
  const planoTag = result.selectedPlano ? `Plano ${result.selectedPlano.label} cm` : '';
  const meta = getProductMeta(input.productType);
  const parts: string[] = [];

  if (meta.uses3D && !input.overrideFlatSize) {
    let styleLabel = '';
    if (input.productType === 'packaging_makanan') {
      styleLabel =
        input.foodBoxStyle === 'tutup_tidak_full'
          ? ' (Tutup Tidak Full)'
          : ' (Tutup Full)';
    } else if (input.productType === 'packaging_souvenir') {
      const isTuck = input.souvenirStyle === 'tutup_selip';
      const splitTag = result.flatSize.souvenirBreakdown?.isSplitTwoSheets
        ? ', Sambung 2 Lembar / 2× Lem'
        : '';
      styleLabel = isTuck
        ? ` (Tutup Selip${splitTag})`
        : ` (Jinjing ${input.souvenirHandleCm} cm${splitTag})`;
    }
    const isiTag =
      (result.flatSize.isiCetakan ?? 1) > 1
        ? ` · Isi ${result.flatSize.isiCetakan} cetakan/lbr`
        : '';
    const bahanLabel = result.flatSize.souvenirBreakdown?.isSplitTwoSheets
      ? `Bahan ${result.flatSize.width}×${result.flatSize.height} cm (×2 lbr/box${isiTag})`
      : `Bahan ${result.flatSize.width}×${result.flatSize.height} cm${isiTag}`;
    parts.push(
      `Ukuran ${input.lengthCm}×${input.widthCm}×${input.heightCm} cm${styleLabel} · ${bahanLabel}`
    );
  } else {
    parts.push(`Ukuran ${result.flatSize.width}×${result.flatSize.height} cm`);
  }

  if (input.productType === 'buku_katalog') {
    const innerPaper = config.papers.find((p) => p.id === input.innerPaperId);
    parts.push(`Cover ${paper?.name || '-'} (${input.colorMode})`);
    parts.push(`Isi ${input.innerPages} hal ${innerPaper?.name || '-'} (${input.innerColorMode})`);
  } else if (input.productType === 'kalender') {
    parts.push(`${input.calendarSheets} lembar · ${paper?.name || '-'} · Cetak ${input.colorMode}`);
  } else {
    parts.push(`${paper?.name || '-'} (${planoTag}) · Cetak ${input.colorMode}`);
  }

  const finNames = result.costs.finishingBreakdown.map((f) => f.label);
  if (finNames.length > 0) {
    parts.push(`Finishing: ${finNames.join(', ')}`);
  }

  return parts.join(' · ');
}

export function generateWhatsAppText(
  input: CalculatorInput,
  result: CalculationResult,
  config: MasterPriceConfig
): string {
  const spec = buildSpecSummary(input, result, config);
  const lines = [
    `*ESTIMASI PENAWARAN CETAK — ${config.companyName}*`,
    `--------------------------------`,
    `Produk: ${input.jobName || getProductMeta(input.productType).label}`,
    input.customerName ? `Kepada: ${input.customerName}` : null,
    `Spesifikasi: ${spec}`,
    `Oplah: ${formatNumber(input.qty)} pcs`,
    `Harga Satuan: *${formatRupiah(result.costs.unitPrice)} / pcs*`,
    `Total Harga${input.includePpn ? ' (termasuk PPN 11%)' : ''}: *${formatRupiah(result.costs.grandTotal)}*`,
    ``,
    `Simulasi Oplah Lainnya:`,
    ...result.tiers.map(
      (t) =>
        `• ${formatNumber(t.qty)} pcs: ${formatRupiah(t.unitPrice)}/pcs (Total ${formatRupiah(t.grandTotal)})`
    ),
    ``,
    `Estimasi Produksi: ${config.defaultLeadTime}`,
    `Pembayaran: ${config.defaultPaymentTerms}`,
  ].filter(Boolean);

  return lines.join('\n');
}
