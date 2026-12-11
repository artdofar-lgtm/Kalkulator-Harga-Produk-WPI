import { PaperGrade, PaperGroup, PlanoVariant } from '../types/printing';
import { STANDARD_PLANO_COLUMNS } from '../data/masterDefaults';

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}

export interface SheetsSyncSettings {
  spreadsheetUrl: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  autoSyncEnabled: boolean;
  autoSyncIntervalMinutes: number;
  lastSyncedAt: string | null;
  lastSyncedCount: number;
}

export const DEFAULT_SHEETS_SYNC_SETTINGS: SheetsSyncSettings = {
  spreadsheetUrl: '',
  spreadsheetId: '',
  spreadsheetTitle: '',
  sheetName: '',
  autoSyncEnabled: true,
  autoSyncIntervalMinutes: 5,
  lastSyncedAt: null,
  lastSyncedCount: 0,
};

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  // Accept raw spreadsheet ID directly (usually 25-60 URL-safe chars)
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMeta> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties(sheetId,title)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    throw new Error('AUTH_EXPIRED');
  }
  if (res.status === 403) {
    throw new Error(
      'Akses ditolak. Pastikan akun Google Anda memiliki izin lihat pada spreadsheet ini.'
    );
  }
  if (res.status === 404) {
    throw new Error('Spreadsheet tidak ditemukan. Periksa kembali link atau ID spreadsheet.');
  }
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Gagal membaca metadata spreadsheet (${res.status}): ${errBody}`);
  }

  const data = await res.json();
  const sheets: SheetTabInfo[] = Array.isArray(data.sheets)
    ? data.sheets.map((s: any) => ({
        sheetId: Number(s?.properties?.sheetId ?? 0),
        title: String(s?.properties?.title ?? ''),
      }))
    : [];

  return {
    spreadsheetId,
    title: String(data?.properties?.title || 'Spreadsheet Harga Bahan'),
    sheets,
  };
}

export async function fetchSheetValues(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string
): Promise<string[][]> {
  const escapedTab = `'${sheetName.replace(/'/g, "''")}'`;
  const range = encodeURIComponent(`${escapedTab}!A1:Z300`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}?valueRenderOption=FORMATTED_VALUE`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    throw new Error('AUTH_EXPIRED');
  }
  if (res.status === 403) {
    throw new Error(
      'Tidak memiliki izin membaca tab spreadsheet ini. Cek akses akun Google Anda.'
    );
  }
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Gagal mengambil data sheet "${sheetName}" (${res.status}): ${errBody}`);
  }

  const data = await res.json();
  const rows: unknown[][] = Array.isArray(data.values) ? data.values : [];
  return rows.map((row) => row.map((cell) => String(cell ?? '')));
}

export function pickPreferredSheetTab(sheets: SheetTabInfo[], preferred?: string): string {
  if (preferred && sheets.some((s) => s.title === preferred)) {
    return preferred;
  }
  const keywordMatch = sheets.find((s) =>
    /kertas|bahan|harga|paper|plano|database/i.test(s.title)
  );
  if (keywordMatch) return keywordMatch.title;
  return sheets[0]?.title || '';
}

/**
 * Parse an Indonesian currency/number cell such as " Rp 2.783 ", "Rp -", "3,850", "4297".
 */
export function parseRupiahCell(raw: string): number {
  const cleaned = (raw || '').trim();
  if (!cleaned) return 0;
  // Ignore dash placeholders like "Rp -" or "-"
  if (/^(rp\.?\s*)?-+\s*$/i.test(cleaned)) return 0;

  // Strip currency prefix & spaces
  let numStr = cleaned.replace(/rp\.?/gi, '').replace(/\s+/g, '');

  // Determine whether dots/commas are thousands separators or decimals
  const hasDot = numStr.includes('.');
  const hasComma = numStr.includes(',');

  if (hasDot && hasComma) {
    // e.g. "2.783,50" -> Indonesian format
    if (numStr.lastIndexOf(',') > numStr.lastIndexOf('.')) {
      numStr = numStr.replace(/\./g, '').replace(',', '.');
    } else {
      // e.g. "2,783.50" -> US format
      numStr = numStr.replace(/,/g, '');
    }
  } else if (hasDot) {
    // e.g. "2.783" or "12.500" -> thousands separator when 3 digits follow dot
    if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
      numStr = numStr.replace(/\./g, '');
    }
  } else if (hasComma) {
    if (/^\d{1,3}(,\d{3})+$/.test(numStr)) {
      numStr = numStr.replace(/,/g, '');
    } else {
      numStr = numStr.replace(',', '.');
    }
  }

  const parsed = Number(numStr);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed);
}

function parseDimensionPair(text: string): { w: number; h: number } | null {
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i);
  if (!match) return null;
  const a = Number(match[1].replace(',', '.'));
  const b = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 10 || b < 10) return null;
  return { w: Math.min(a, b), h: Math.max(a, b) };
}

function detectPaperGroup(name: string): PaperGroup {
  const lower = name.toLowerCase();
  if (lower.includes('duplex')) return 'Duplex';
  if (lower.includes('ivory')) return 'Ivory';
  if (lower.includes('kraf') || lower.includes('samson')) return 'Kraft';
  if (/\bap\b|art\s*paper/.test(lower)) return 'Art Paper';
  if (/\bac\b|art\s*carton|art\s*karton/.test(lower)) return 'Art Carton';
  if (lower.includes('hvs')) return 'HVS';
  if (/\bbc\b|brief\s*card|concorde|linen|jasmine|fancy/.test(lower)) return 'BC & Fancy';
  return 'Khusus & Stiker';
}

function detectGsm(name: string, group: PaperGroup): number {
  // Strip dimension substrings first so "49x120" doesn't get parsed as 120 gsm
  const withoutDims = name.replace(/\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?/gi, ' ');
  const explicit = withoutDims.match(/(\d{2,4})\s*(?:gr|gsm|gram)\b/i);
  if (explicit) return Number(explicit[1]);
  const trailing = withoutDims.match(/\b(\d{2,3})\b/);
  if (trailing) {
    const val = Number(trailing[1]);
    if (val >= 25 && val <= 600) return val;
  }
  if (name.toLowerCase().includes('hardcover') || name.toLowerCase().includes('karton 30')) {
    return 1800;
  }
  if (group === 'Duplex' || group === 'Ivory') return 300;
  if (group === 'HVS') return 80;
  return 200;
}

function detectSuitableFor(
  group: PaperGroup,
  gsm: number
): 'packaging' | 'offset' | 'both' {
  if (group === 'Duplex' || group === 'Ivory' || group === 'Kraft') return 'packaging';
  if (group === 'Art Paper' || group === 'HVS') return 'offset';
  if (group === 'Art Carton') return gsm >= 260 ? 'both' : 'offset';
  return 'both';
}

function isPreLaminatedName(name: string): boolean {
  return /laminasi|lmnasi|lam\b/i.test(name);
}

/**
 * Maps spreadsheet paper names to stable canonical IDs matching USER_PAPER_DATABASE
 * so existing calculator selections, quotations, and saved estimates keep matching.
 */
function resolveCanonicalPaperKey(rawName: string): {
  id: string;
  displayName: string;
  inlineDim: { w: number; h: number } | null;
} {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  const lower = trimmed.toLowerCase();
  const inlineDim = parseDimensionPair(trimmed);
  const preLam = isPreLaminatedName(trimmed);

  // Known canonical merge rules (matching USER_PAPER_DATABASE IDs)
  if (/^duplex\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^duplex\s*(\d+)/i)![1];
    return { id: `duplex-${gsm}`, displayName: `Duplex ${gsm} gr`, inlineDim };
  }
  if (/^ivory\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^ivory\s*(\d+)/i)![1];
    return { id: `ivory-${gsm}`, displayName: `Ivory ${gsm} gr`, inlineDim };
  }
  if (/^kraf?t?\s*290/i.test(trimmed) && preLam) {
    return { id: 'kraft-290-lam', displayName: 'Kraft 290 + Laminasi', inlineDim };
  }
  if (/^kraf?t?\s*315/i.test(trimmed) && preLam) {
    return { id: 'kraft-315-lam', displayName: 'Kraft 315 + Laminasi', inlineDim };
  }
  if (/^bkraf?t?\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^bkraf?t?\s*(\d+)/i)![1];
    return { id: `bkraft-${gsm}`, displayName: `B-Kraft ${gsm} gr`, inlineDim };
  }
  if (/^kraf?t?\s*(\d+)\b/i.test(trimmed) && !inlineDim) {
    const gsm = trimmed.match(/^kraf?t?\s*(\d+)\b/i)![1];
    return {
      id: preLam ? `kraft-${gsm}-lam` : `kraft-${gsm}`,
      displayName: preLam ? `Kraft ${gsm} + Laminasi` : `Kraft ${gsm} gr`,
      inlineDim: null,
    };
  }
  if (/^kraf?t?\s+\d+(?:[.,]\d+)?\s*[x×]\s*\d+/i.test(trimmed) && inlineDim) {
    return {
      id: `kraft-${inlineDim.w}x${inlineDim.h}`,
      displayName: `Kraft (${inlineDim.w}×${inlineDim.h})`,
      inlineDim,
    };
  }
  if (/^samson\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^samson\s*(\d+)/i)![1];
    return { id: `samson-${gsm}`, displayName: `Samson ${gsm} gr`, inlineDim };
  }
  if (/^ap\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^ap\s*(\d+)/i)![1];
    return { id: `ap-${gsm}`, displayName: `Art Paper ${gsm} gr (AP ${gsm})`, inlineDim };
  }
  if (/^ac\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^ac\s*(\d+)/i)![1];
    return { id: `ac-${gsm}`, displayName: `Art Carton ${gsm} gr (AC ${gsm})`, inlineDim };
  }
  if (/^hvs\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^hvs\s*(\d+)/i)![1];
    return { id: `hvs-${gsm}`, displayName: `HVS ${gsm} gr`, inlineDim };
  }
  if (/^bc\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^bc\s*(\d+)/i)![1];
    return { id: `bc-${gsm}`, displayName: `BC (Brief Card) ${gsm} gr`, inlineDim };
  }
  if (/^concorde\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^concorde\s*(\d+)/i)![1];
    return { id: `concorde-${gsm}`, displayName: `Concorde ${gsm} gsm`, inlineDim };
  }
  if (lower.includes('kertas nasi') && /\b40\b/.test(lower)) {
    return { id: 'kertas-nasi-40', displayName: 'Kertas Nasi 40 gr', inlineDim };
  }
  if (lower.includes('kertas nasi') && /\b50\b/.test(lower)) {
    return {
      id: 'kertas-nasi-50',
      displayName: inlineDim
        ? `Kertas Nasi 50 gr (${inlineDim.w}×${inlineDim.h})`
        : 'Kertas Nasi 50 gr',
      inlineDim,
    };
  }
  if (lower.includes('dorslag') && /30\s*gr|\b30\b/.test(lower)) {
    return { id: 'dorslag-30', displayName: 'Kertas Dorslag 30 gr', inlineDim };
  }
  if (lower.includes('karton 30') && lower.includes('hardcover')) {
    return {
      id: 'karton-30-hc',
      displayName: inlineDim
        ? `Karton 30 Hardcover (${inlineDim.w}×${inlineDim.h})`
        : 'Karton 30 Hardcover',
      inlineDim,
    };
  }
  if (lower.includes('karton 160')) {
    return { id: 'karton-160-nota', displayName: 'Karton 160 utk Nota', inlineDim };
  }
  if (lower.includes('bontak') && lower.includes('polka')) {
    return {
      id: 'bontak-kromo-polka',
      displayName: inlineDim
        ? `Bontak Kromo Polka (${inlineDim.w}×${inlineDim.h})`
        : 'Bontak Kromo Polka',
      inlineDim,
    };
  }

  // Generic clean slug for any new paper the user adds to the spreadsheet
  const baseName = inlineDim
    ? trimmed
        .replace(/plano|uk\.?|ukuran/gi, '')
        .replace(/\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?/gi, '')
        .replace(/\s+/g, ' ')
        .trim()
    : trimmed;

  const slug = (baseName || trimmed)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return {
    id: slug || `paper-${Date.now()}`,
    displayName: trimmed,
    inlineDim,
  };
}

/**
 * Parses a 2D sheet matrix matching the user's paper database spreadsheet format
 * (both standard plano columns like 61x86..90x120 and custom inline-dimension rows).
 */
export function parsePapersFromSheetRows(rows: string[][]): PaperGrade[] {
  if (!rows || rows.length === 0) return [];

  // 1. Locate header row containing plano dimension columns (e.g. 61x86, 65x100, 79x109, 90x120)
  let headerRowIdx = -1;
  let nameColIdx = 0;
  let planoCols: {
    colIdx: number;
    id: string;
    label: string;
    w: number;
    h: number;
    isStandardMatrix: boolean;
  }[] = [];

  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const row = rows[r] || [];
    const foundCols: typeof planoCols = [];
    let firstDimCol = -1;

    for (let c = 0; c < row.length; c++) {
      const dim = parseDimensionPair(row[c] || '');
      if (dim) {
        if (firstDimCol === -1) firstDimCol = c;
        const stdMatch = STANDARD_PLANO_COLUMNS.find(
          (sc) => Math.abs(sc.w - dim.w) < 0.01 && Math.abs(sc.h - dim.h) < 0.01
        );
        foundCols.push({
          colIdx: c,
          id: stdMatch ? stdMatch.id : `${dim.w}x${dim.h}`,
          label: stdMatch ? stdMatch.label : `${dim.w}×${dim.h}`,
          w: dim.w,
          h: dim.h,
          isStandardMatrix: Boolean(stdMatch),
        });
      }
    }

    if (foundCols.length >= 2) {
      headerRowIdx = r;
      planoCols = foundCols;
      // Name column is the first column before the first dimension column (typically col 0)
      nameColIdx = Math.max(0, firstDimCol - 1);
      // Look upwards/same row for "JENIS KERTAS" header to confirm nameColIdx
      for (let hr = Math.max(0, r - 2); hr <= r; hr++) {
        const idx = (rows[hr] || []).findIndex((cell) =>
          /jenis\s*kertas|nama\s*kertas|bahan/i.test(cell || '')
        );
        if (idx >= 0) {
          nameColIdx = idx;
          break;
        }
      }
      break;
    }
  }

  // Fallback if header wasn't found: assume standard columns starting at col 1
  if (headerRowIdx === -1) {
    headerRowIdx = 0;
    nameColIdx = 0;
    planoCols = STANDARD_PLANO_COLUMNS.map((sc, idx) => ({
      colIdx: idx + 1,
      id: sc.id,
      label: sc.label,
      w: sc.w,
      h: sc.h,
      isStandardMatrix: true,
    }));
  }

  const paperMap = new Map<string, PaperGrade>();
  const orderedIds: string[] = [];

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const rawName = (row[nameColIdx] || '').trim();
    if (!rawName) continue;
    // Skip accidental repeated headers
    if (/^jenis\s*kertas$/i.test(rawName) || /^uk\s*plano/i.test(rawName)) continue;

    const { id, displayName, inlineDim } = resolveCanonicalPaperKey(rawName);
    const group = detectPaperGroup(rawName);
    const gsm = detectGsm(rawName, group);
    const preLaminated = isPreLaminatedName(rawName);
    const suitableFor = detectSuitableFor(group, gsm);

    const rowVariants: PlanoVariant[] = [];

    if (inlineDim) {
      // Custom size embedded in paper name (e.g. "kertas nasi 40 gr plano 75,5 x 100")
      // Find first valid price in any cell after nameColIdx
      let price = 0;
      for (let c = nameColIdx + 1; c < row.length; c++) {
        const p = parseRupiahCell(row[c] || '');
        if (p > 0) {
          price = p;
          break;
        }
      }
      if (price > 0) {
        const stdMatch = STANDARD_PLANO_COLUMNS.find(
          (sc) => Math.abs(sc.w - inlineDim.w) < 0.01 && Math.abs(sc.h - inlineDim.h) < 0.01
        );
        rowVariants.push({
          id: stdMatch ? stdMatch.id : `${inlineDim.w}x${inlineDim.h}`,
          label: stdMatch ? stdMatch.label : `${inlineDim.w}×${inlineDim.h}`,
          planoW: inlineDim.w,
          planoH: inlineDim.h,
          pricePerPlano: price,
          isStandardMatrix: Boolean(stdMatch),
        });
      }
    } else {
      // Standard matrix row: read each plano column
      for (const col of planoCols) {
        const price = parseRupiahCell(row[col.colIdx] || '');
        if (price > 0) {
          rowVariants.push({
            id: col.id,
            label: col.label,
            planoW: col.w,
            planoH: col.h,
            pricePerPlano: price,
            isStandardMatrix: col.isStandardMatrix,
          });
        }
      }
    }

    if (rowVariants.length === 0) continue;

    const existing = paperMap.get(id);
    if (existing) {
      for (const nv of rowVariants) {
        const idx = existing.variants.findIndex((v) => v.id === nv.id);
        if (idx >= 0) {
          existing.variants[idx] = nv;
        } else {
          existing.variants.push(nv);
        }
      }
      if (preLaminated) existing.preLaminated = true;
    } else {
      const grade: PaperGrade = {
        id,
        name: displayName,
        group,
        gsm,
        suitableFor,
        ...(preLaminated ? { preLaminated: true } : {}),
        variants: rowVariants,
      };
      paperMap.set(id, grade);
      orderedIds.push(id);
    }
  }

  return orderedIds.map((id) => paperMap.get(id)!);
}
