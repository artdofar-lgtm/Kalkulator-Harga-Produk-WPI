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

export type SyncSourceMode = 'oauth' | 'public';

export interface SheetsSyncSettings {
  spreadsheetUrl: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  sheetGid?: number | null;
  syncMode?: SyncSourceMode;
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
  sheetGid: null,
  syncMode: 'oauth',
  autoSyncEnabled: true,
  autoSyncIntervalMinutes: 5,
  lastSyncedAt: null,
  lastSyncedCount: 0,
};

export function isPublishedWebSheetUrl(input: string): boolean {
  return /\/spreadsheets\/d\/e\/[a-zA-Z0-9-_]+/i.test((input || '').trim());
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  // Published-to-web URLs (/spreadsheets/d/e/2PACX-...) do NOT contain a standard spreadsheetId
  if (isPublishedWebSheetUrl(trimmed)) return null;

  const sheetMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (sheetMatch && sheetMatch[1] && sheetMatch[1] !== 'e') return sheetMatch[1];

  const driveFileMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9-_]+)/);
  if (driveFileMatch && driveFileMatch[1]) return driveFileMatch[1];

  const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9-_]{20,})/);
  if (queryIdMatch && queryIdMatch[1]) return queryIdMatch[1];

  // Accept raw spreadsheet ID directly (usually 25-60 URL-safe chars)
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export function extractSheetGid(input: string): number | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/[?#&]gid=(\d+)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

async function parseGoogleApiError(res: Response): Promise<{
  status: string;
  message: string;
  reason: string;
}> {
  const raw = await res.text().catch(() => '');
  try {
    const json = JSON.parse(raw);
    const err = json?.error || {};
    const details = Array.isArray(err.details) ? err.details : [];
    const errorInfo = details.find((d: any) => d?.reason);
    return {
      status: String(err.status || ''),
      message: String(err.message || raw || `HTTP ${res.status}`),
      reason: String(errorInfo?.reason || ''),
    };
  } catch {
    return {
      status: '',
      message: raw || `HTTP ${res.status}`,
      reason: '',
    };
  }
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
    const info = await parseGoogleApiError(res);
    if (
      info.reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
      /insufficient|scope/i.test(info.message)
    ) {
      throw new Error('SCOPE_INSUFFICIENT');
    }
    throw new Error(
      'Akses ditolak oleh Google Sheets. Pastikan akun Google yang login memiliki izin lihat pada spreadsheet ini (atau ubah berbagi ke "Siapa saja yang memiliki link dapat melihat").'
    );
  }
  if (res.status === 404) {
    throw new Error(
      'Spreadsheet tidak ditemukan. Periksa kembali link atau ID Google Spreadsheet.'
    );
  }
  if (res.status === 400) {
    const info = await parseGoogleApiError(res);
    if (
      info.status === 'FAILED_PRECONDITION' ||
      /not supported for this document/i.test(info.message)
    ) {
      throw new Error(
        'File ini masih berformat Excel (.xlsx), bukan Google Spreadsheet asli. Di Google Sheets klik menu File → Simpan sebagai Google Spreadsheet, lalu tempel link file baru tersebut.'
      );
    }
    throw new Error(`Permintaan ke Google Sheets ditolak (${info.message}).`);
  }
  if (!res.ok) {
    const info = await parseGoogleApiError(res);
    throw new Error(`Gagal membaca metadata spreadsheet (${res.status}): ${info.message}`);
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
  // Use the sheet tab name directly (without hardcoded A1:Z300) so Google Sheets API
  // returns the exact used grid without throwing "Range exceeds grid limits" on trimmed sheets.
  const escapedTab = `'${sheetName.replace(/'/g, "''")}'`;
  const range = encodeURIComponent(escapedTab);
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
    const info = await parseGoogleApiError(res);
    if (
      info.reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
      /insufficient|scope/i.test(info.message)
    ) {
      throw new Error('SCOPE_INSUFFICIENT');
    }
    throw new Error(
      'Tidak memiliki izin membaca tab spreadsheet ini. Cek akses akun Google Anda.'
    );
  }
  if (!res.ok) {
    const info = await parseGoogleApiError(res);
    if (
      info.status === 'FAILED_PRECONDITION' ||
      /not supported for this document/i.test(info.message)
    ) {
      throw new Error(
        'File masih berformat Excel (.xlsx). Simpan sebagai Google Spreadsheet (File → Simpan sebagai Google Spreadsheet) lalu hubungkan kembali.'
      );
    }
    throw new Error(
      `Gagal mengambil data tab "${sheetName}" (${res.status}): ${info.message}`
    );
  }

  const data = await res.json();
  const rows: unknown[][] = Array.isArray(data.values) ? data.values : [];
  return rows.map((row) => row.map((cell) => String(cell ?? '')));
}

/**
 * Fetches rows from a publicly shared Google Spreadsheet ("Anyone with the link can view")
 * via Google Visualization Query API (CORS-enabled, no OAuth required).
 */
export async function fetchPublicSheetValues(
  spreadsheetId: string,
  options?: { gid?: number | null; sheetName?: string }
): Promise<string[][]> {
  const params = new URLSearchParams({
    tqx: 'out:json',
    headers: '0',
  });
  if (options?.sheetName) {
    params.set('sheet', options.sheetName);
  } else if (options?.gid !== undefined && options?.gid !== null) {
    params.set('gid', String(options.gid));
  }

  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?${params.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  } catch {
    throw new Error(
      'Spreadsheet tidak dapat diakses tanpa login (kemungkinan bersifat privat atau diblokir jaringan). Klik "Sign in with Google" atau ubah izin berbagi sheet ke "Siapa saja yang memiliki link dapat melihat".'
    );
  }

  if (!res.ok) {
    throw new Error(
      `Gagal mengakses spreadsheet publik (HTTP ${res.status}). Pastikan akses berbagi diatur ke "Siapa saja yang memiliki link dapat melihat", atau masuk dengan Google untuk sheet privat.`
    );
  }

  const text = await res.text();
  // Private sheets redirect to HTML sign-in page instead of JSONP payload
  if (!text.includes('google.visualization.Query.setResponse')) {
    throw new Error(
      'Spreadsheet ini bersifat privat. Klik "Sign in with Google" untuk membacanya, atau ubah setelan berbagi menjadi "Siapa saja yang memiliki link dapat melihat".'
    );
  }

  const startIdx = text.indexOf('(');
  const endIdx = text.lastIndexOf(')');
  if (startIdx === -1 || endIdx <= startIdx) {
    throw new Error('Respons dari Google Sheets tidak dapat dibaca.');
  }

  const payload = JSON.parse(text.slice(startIdx + 1, endIdx));
  if (payload?.status === 'error') {
    const errMsg =
      payload?.errors?.[0]?.detailed_message ||
      payload?.errors?.[0]?.message ||
      'Gagal memuat isi sheet.';
    throw new Error(errMsg);
  }

  const table = payload?.table;
  const cols: any[] = Array.isArray(table?.cols) ? table.cols : [];
  const rawRows: any[] = Array.isArray(table?.rows) ? table.rows : [];

  const matrix: string[][] = [];
  const colLabels = cols.map((c) => String(c?.label ?? '').trim());
  if (colLabels.some((lbl) => lbl.length > 0)) {
    matrix.push(colLabels);
  }

  for (const r of rawRows) {
    const cells: any[] = Array.isArray(r?.c) ? r.c : [];
    const rowStrings = cells.map((cell) => {
      if (!cell) return '';
      if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== '') {
        return String(cell.f);
      }
      if (cell.v !== undefined && cell.v !== null) {
        return String(cell.v);
      }
      return '';
    });
    if (rowStrings.some((s) => s.trim() !== '')) {
      matrix.push(rowStrings);
    }
  }

  return matrix;
}

/**
 * Fetches rows from a "Publish to the web" Google Sheets URL (/spreadsheets/d/e/2PACX-.../pubhtml).
 */
export async function fetchPublishedWebSheetValues(url: string): Promise<string[][]> {
  const trimmed = url.trim();
  const baseMatch = trimmed.match(
    /(https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[a-zA-Z0-9-_]+)/i
  );
  if (!baseMatch) {
    throw new Error('Format link publikasi Google Sheets tidak valid.');
  }
  const gid = extractSheetGid(trimmed);
  const csvUrl = `${baseMatch[1]}/pub?output=csv${gid !== null ? `&gid=${gid}&single=true` : ''}`;

  let res: Response;
  try {
    res = await fetch(csvUrl, { mode: 'cors', credentials: 'omit' });
  } catch {
    throw new Error(
      'Gagal mengunduh link publikasi sheet. Gunakan link Google Spreadsheet biasa (/spreadsheets/d/ID/edit) lalu klik Hubungkan.'
    );
  }

  if (!res.ok) {
    throw new Error(`Gagal membaca link publikasi Google Sheets (HTTP ${res.status}).`);
  }
  const csvText = await res.text();
  return parseCsvTextToRows(csvText);
}

/**
 * Parses CSV or TSV text (auto-detecting comma, semicolon, or tab delimiter) into a 2D matrix.
 */
export function parseCsvTextToRows(text: string): string[][] {
  const clean = (text || '').replace(/^\uFEFF/, '');
  if (!clean.trim()) return [];

  // Detect delimiter from first 5 non-empty lines
  const sampleLines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);
  const sample = sampleLines.join('\n');
  const tabCount = (sample.match(/\t/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const delimiter =
    tabCount >= semiCount && tabCount >= commaCount && tabCount > 0
      ? '\t'
      : semiCount > commaCount
        ? ';'
        : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c !== '')) rows.push(row);

  return rows;
}

export function pickPreferredSheetTab(
  sheets: SheetTabInfo[],
  preferred?: string,
  preferredGid?: number | null
): string {
  if (preferredGid !== undefined && preferredGid !== null) {
    const gidMatch = sheets.find((s) => s.sheetId === preferredGid);
    if (gidMatch) return gidMatch.title;
  }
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
 * Parse an Indonesian currency/number cell such as " Rp 2.783 ", "Rp 2.783,-", "Rp -", "3,850", "4297".
 */
export function parseRupiahCell(raw: string): number {
  const cleaned = (raw || '').trim();
  if (!cleaned) return 0;
  // Ignore dash placeholders or spreadsheet formula errors
  if (/^(rp\.?\s*|idr\s*)?-+\s*$/i.test(cleaned)) return 0;
  if (/^#(ref|value|n\/a|div\/0|name|num)!?$/i.test(cleaned)) return 0;

  // Strip currency prefix, Indonesian trailing ",-" / ".-", unit suffixes, & spaces
  let numStr = cleaned
    .replace(/^(rp\.?|idr)\s*/gi, '')
    .replace(/([.,])-\s*$/g, '')
    .replace(/\/\s*(lbr|lembar|plano|pcs|rim).*$/gi, '')
    .replace(/\s+/g, '');

  if (!numStr || !/\d/.test(numStr)) return 0;
  // Reject strings that are clearly dimensions like "65x100"
  if (/[x×*]/i.test(numStr)) return 0;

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
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i);
  if (!match) return null;
  const a = Number(match[1].replace(',', '.'));
  const b = Number(match[2].replace(',', '.'));
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 10 || b < 10) return null;
  return { w: Math.min(a, b), h: Math.max(a, b) };
}

function parsePositiveCm(raw: string): number {
  const cleaned = (raw || '').replace(/cm/gi, '').trim().replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 10 && num <= 250 ? num : 0;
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
  const withoutDims = name.replace(/\d+(?:[.,]\d+)?\s*[x×*]\s*\d+(?:[.,]\d+)?/gi, ' ');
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
  if (/^kraf?t?\s+\d+(?:[.,]\d+)?\s*[x×*]\s*\d+/i.test(trimmed) && inlineDim) {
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
  if (/^(?:ap|art\s*paper)\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^(?:ap|art\s*paper)\s*(\d+)/i)![1];
    return { id: `ap-${gsm}`, displayName: `Art Paper ${gsm} gr (AP ${gsm})`, inlineDim };
  }
  if (/^(?:ac|art\s*carton|art\s*karton)\s*(\d+)/i.test(trimmed)) {
    const gsm = trimmed.match(/^(?:ac|art\s*carton|art\s*karton)\s*(\d+)/i)![1];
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
        .replace(/\d+(?:[.,]\d+)?\s*[x×*]\s*\d+(?:[.,]\d+)?/gi, '')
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

function buildPlanoVariant(w: number, h: number, price: number): PlanoVariant {
  const shortSide = Math.min(w, h);
  const longSide = Math.max(w, h);
  const stdMatch = STANDARD_PLANO_COLUMNS.find(
    (sc) => Math.abs(sc.w - shortSide) < 0.01 && Math.abs(sc.h - longSide) < 0.01
  );
  return {
    id: stdMatch ? stdMatch.id : `${shortSide}x${longSide}`,
    label: stdMatch ? stdMatch.label : `${shortSide}×${longSide}`,
    planoW: shortSide,
    planoH: longSide,
    pricePerPlano: price,
    isStandardMatrix: Boolean(stdMatch),
  };
}

function upsertPaper(
  paperMap: Map<string, PaperGrade>,
  orderedIds: string[],
  rawName: string,
  rowVariants: PlanoVariant[],
  gsmOverride?: number
) {
  if (rowVariants.length === 0) return;
  const { id, displayName } = resolveCanonicalPaperKey(rawName);
  const group = detectPaperGroup(rawName);
  const gsm = gsmOverride && gsmOverride >= 25 ? gsmOverride : detectGsm(rawName, group);
  const preLaminated = isPreLaminatedName(rawName);
  const suitableFor = detectSuitableFor(group, gsm);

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

/**
 * Fallback parser for vertical list tables like:
 * [Nama Kertas | Ukuran Plano | Harga] or [Nama Kertas | Lebar | Panjang | Harga]
 */
function parseVerticalListTable(rows: string[][]): PaperGrade[] {
  let headerRowIdx = -1;
  let nameCol = -1;
  let sizeCol = -1;
  let widthCol = -1;
  let heightCol = -1;
  let priceCol = -1;
  let gsmCol = -1;

  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const row = rows[r] || [];
    let n = -1;
    let s = -1;
    let w = -1;
    let h = -1;
    let p = -1;
    let g = -1;

    for (let c = 0; c < row.length; c++) {
      const cell = (row[c] || '').trim().toLowerCase();
      if (!cell) continue;
      if (n === -1 && /jenis\s*kertas|nama\s*kertas|nama\s*bahan|jenis\s*bahan|^kertas$|^bahan$|^material$|^nama$/.test(cell)) {
        n = c;
      } else if (s === -1 && /ukuran|plano|size|dimensi/.test(cell) && !/harga|rp/.test(cell)) {
        s = c;
      } else if (w === -1 && /^lebar\b|^l\b|^width\b/.test(cell)) {
        w = c;
      } else if (h === -1 && /^panjang\b|^p\b|^height\b|^tinggi\b/.test(cell)) {
        h = c;
      } else if (g === -1 && /gramasi|gsm|gram/.test(cell)) {
        g = c;
      } else if (p === -1 && /harga|price|tarif|hpp|rp/.test(cell)) {
        p = c;
      }
    }

    if (n !== -1 && p !== -1 && (s !== -1 || (w !== -1 && h !== -1))) {
      headerRowIdx = r;
      nameCol = n;
      sizeCol = s;
      widthCol = w;
      heightCol = h;
      priceCol = p;
      gsmCol = g;
      break;
    }
  }

  if (headerRowIdx === -1) return [];

  const paperMap = new Map<string, PaperGrade>();
  const orderedIds: string[] = [];

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const rawName = (row[nameCol] || '').trim();
    if (!rawName || /^jenis\s*kertas$|^nama\s*bahan$/i.test(rawName)) continue;

    const price = parseRupiahCell(row[priceCol] || '');
    if (price <= 0) continue;

    let dim: { w: number; h: number } | null = null;
    if (sizeCol !== -1) {
      dim = parseDimensionPair(row[sizeCol] || '');
    }
    if (!dim && widthCol !== -1 && heightCol !== -1) {
      const wVal = parsePositiveCm(row[widthCol] || '');
      const hVal = parsePositiveCm(row[heightCol] || '');
      if (wVal > 0 && hVal > 0) dim = { w: Math.min(wVal, hVal), h: Math.max(wVal, hVal) };
    }
    if (!dim) {
      dim = parseDimensionPair(rawName);
    }
    if (!dim) continue;

    const gsmRaw = gsmCol !== -1 ? Number((row[gsmCol] || '').replace(/[^\d]/g, '')) : 0;
    const variant = buildPlanoVariant(dim.w, dim.h, price);
    upsertPaper(paperMap, orderedIds, rawName, [variant], gsmRaw || undefined);
  }

  return orderedIds.map((id) => paperMap.get(id)!);
}

/**
 * Parses a 2D sheet matrix matching the user's paper database spreadsheet format
 * (both standard horizontal plano matrix like 61x86..90x120, custom inline-dimension rows,
 * and vertical list tables like Nama | Ukuran Plano | Harga).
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

  for (let r = 0; r < Math.min(20, rows.length); r++) {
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
      // Default name column is column before first dimension column, skipping "NO" if possible
      nameColIdx = Math.max(0, firstDimCol - 1);
      // Look upwards/same row for "JENIS KERTAS" / "BAHAN" header to confirm nameColIdx
      for (let hr = Math.max(0, r - 2); hr <= r; hr++) {
        const headerRow = rows[hr] || [];
        const idx = headerRow.findIndex((cell, colI) => {
          if (colI >= firstDimCol) return false;
          const t = (cell || '').trim();
          return /jenis\s*kertas|nama\s*kertas|nama\s*bahan|jenis\s*bahan|^kertas$|^bahan$|^material$|^item$/i.test(
            t
          );
        });
        if (idx >= 0) {
          nameColIdx = idx;
          break;
        }
      }
      break;
    }
  }

  // If no horizontal matrix header found, try vertical list table format first
  if (headerRowIdx === -1) {
    const verticalParsed = parseVerticalListTable(rows);
    if (verticalParsed.length > 0) {
      return verticalParsed;
    }
    // Last fallback: assume standard matrix columns starting at col 1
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
    // Skip accidental repeated headers or pure row numbers
    if (
      /^jenis\s*kertas$/i.test(rawName) ||
      /^uk\.?\s*plano/i.test(rawName) ||
      /^\d+$/.test(rawName)
    ) {
      continue;
    }

    const { inlineDim } = resolveCanonicalPaperKey(rawName);
    const rowVariants: PlanoVariant[] = [];

    if (inlineDim) {
      // Custom size embedded in paper name (e.g. "kertas nasi 40 gr plano 75,5 x 100")
      let price = 0;
      for (let c = nameColIdx + 1; c < row.length; c++) {
        const p = parseRupiahCell(row[c] || '');
        if (p > 0) {
          price = p;
          break;
        }
      }
      if (price > 0) {
        rowVariants.push(buildPlanoVariant(inlineDim.w, inlineDim.h, price));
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

    upsertPaper(paperMap, orderedIds, rawName, rowVariants);
  }

  return orderedIds.map((id) => paperMap.get(id)!);
}
