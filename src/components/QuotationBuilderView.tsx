import React, { useState } from 'react';
import { MasterPriceConfig, QuotationLineItem } from '../types/printing';
import { formatNumber, formatRupiah } from '../lib/calculator';
import { NumberInput } from './NumberInput';
import { Check, Copy, FileText, Printer, Trash2 } from 'lucide-react';

interface QuotationBuilderViewProps {
  items: QuotationLineItem[];
  config: MasterPriceConfig;
  onRemoveItem: (id: string) => void;
  onClearItems: () => void;
  onGoToCalculator: () => void;
}

export const QuotationBuilderView: React.FC<QuotationBuilderViewProps> = ({
  items,
  config,
  onRemoveItem,
  onClearItems,
  onGoToCalculator,
}) => {
  const [quoteNo, setQuoteNo] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const rand = String(Math.floor(100 + Math.random() * 900));
    return `SPH/${y}${m}/${rand}`;
  });
  const [clientName, setClientName] = useState('');
  const [clientPic, setClientPic] = useState('');
  const [validDays, setValidDays] = useState(14);
  const [includePpn, setIncludePpn] = useState(false);
  const [extraNotes, setExtraNotes] = useState(
    'Harga belum termasuk biaya pengiriman luar kota. Toleransi jumlah kirim ±5%.'
  );
  const [copied, setCopied] = useState(false);

  const subtotal = items.reduce((sum, item) => sum + item.totalPrice, 0);
  const totalHpp = items.reduce((sum, item) => sum + item.hppTotal, 0);
  const ppnAmount = includePpn ? Math.round(subtotal * 0.11) : 0;
  const grandTotal = subtotal + ppnAmount;
  const estProfit = subtotal - totalHpp;

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const handleCopyText = async () => {
    const lines = [
      `*SURAT PENAWARAN HARGA — ${config.companyName}*`,
      `No: ${quoteNo} | Tanggal: ${todayFormatted}`,
      clientName ? `Kepada: ${clientName}${clientPic ? ` (UP: ${clientPic})` : ''}` : null,
      `--------------------------------`,
      ...items.map(
        (it, i) =>
          `${i + 1}. *${it.title}* (${formatNumber(it.qty)} pcs)\n   ${it.specSummary}\n   Satuan: ${formatRupiah(it.unitPrice)} | Total: *${formatRupiah(it.totalPrice)}*`
      ),
      `--------------------------------`,
      `Subtotal: ${formatRupiah(subtotal)}`,
      includePpn ? `PPN 11%: ${formatRupiah(ppnAmount)}` : null,
      `*GRAND TOTAL: ${formatRupiah(grandTotal)}*`,
      ``,
      `Produksi: ${config.defaultLeadTime}`,
      `Pembayaran: ${config.defaultPaymentTerms}`,
      `Berlaku: ${validDays} hari kalender`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-[#f1f4ff]/95 border border-indigo-200/90 rounded-xl shadow-xs shadow-indigo-950/5 p-12 text-center max-w-xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-50 via-indigo-50 to-emerald-50 border border-sky-100 text-indigo-500 flex items-center justify-center mx-auto mb-3.5">
          <FileText className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">
          Belum Ada Item di Surat Penawaran
        </h2>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Hitung estimasi produk packaging atau cetak offset di halaman Kalkulator, lalu klik{' '}
          <strong>Masukkan ke Penawaran</strong> untuk menggabungkan beberapa item menjadi satu dokumen resmi siap cetak PDF.
        </p>
        <button
          type="button"
          onClick={onGoToCalculator}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors cursor-pointer"
        >
          Buka Kalkulator Harga
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Controls Bar (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#e3e7ff]/95 via-[#ddf0ff]/95 to-[#d8f6ea]/95 border border-indigo-200/90 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Pembuat Surat Penawaran</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            {items.length} item produk · Estimasi laba bersih internal:{' '}
            <span className="font-mono font-semibold text-emerald-700">
              {formatRupiah(estProfit)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyText}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-900 bg-teal-50/95 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Salin Teks WA
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / Simpan PDF
          </button>

          <button
            type="button"
            onClick={onClearItems}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-100/75 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kosongkan
          </button>
        </div>
      </div>

      {/* Quotation Metadata Inputs (hidden on print) */}
      <div className="no-print bg-[#f2f5ff]/95 border border-indigo-200/90 rounded-xl shadow-xs shadow-indigo-950/5 p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block font-medium text-slate-700 mb-1">No. Penawaran</label>
          <input
            type="text"
            value={quoteNo}
            onChange={(e) => setQuoteNo(e.target.value)}
            className="w-full h-9 px-2.5 font-mono border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Nama Klien / Perusahaan</label>
          <input
            type="text"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="PT Nusantara Foods"
            className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">UP / Nama PIC</label>
          <input
            type="text"
            value={clientPic}
            onChange={(e) => setClientPic(e.target.value)}
            placeholder="Ibu Rina (Purchasing)"
            className="w-full h-9 px-2.5 border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium text-slate-700 mb-1">Masa Berlaku (Hari)</label>
          <NumberInput
            min={1}
            minOnBlur={1}
            value={validDays}
            onValueChange={(val) => setValidDays(val)}
            placeholder="14"
            className="w-full h-9 px-2.5 font-mono border border-slate-300 rounded-md"
          />
        </div>
        <div className="flex items-end pb-1.5">
          <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includePpn}
              onChange={(e) => setIncludePpn(e.target.checked)}
              className="rounded border-slate-300 text-sky-700"
            />
            Kenakan PPN 11%
          </label>
        </div>
      </div>

      {/* Formal Printable Quotation Sheet */}
      <div className="print-sheet bg-white border border-indigo-100/90 rounded-xl shadow-sm shadow-indigo-950/5 overflow-hidden max-w-4xl mx-auto">
        <div
          className="no-print h-[3px] w-full bg-gradient-to-r from-sky-300 via-rose-300 via-60% via-amber-200 to-teal-300"
          aria-hidden="true"
        />
        <div className="p-8">
        {/* Letterhead */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2 border-slate-900">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {config.companyName}
            </h2>
            <p className="text-xs text-slate-600 mt-1">{config.companyAddress}</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Telp/WA: {config.companyPhone} · Email: {config.companyEmail}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-sm font-bold text-slate-900 tracking-wide">
              SURAT PENAWARAN HARGA
            </div>
            <div className="text-xs font-mono text-slate-600 mt-1">No: {quoteNo}</div>
            <div className="text-xs text-slate-600 mt-0.5">Tanggal: {todayFormatted}</div>
          </div>
        </div>

        {/* Recipient */}
        <div className="py-5 text-xs text-slate-700 space-y-1">
          <div>
            Kepada Yth.{' '}
            <strong className="text-slate-900">
              {clientName || 'Bapak / Ibu Pimpinan'}
            </strong>
          </div>
          {clientPic && <div>UP: {clientPic}</div>}
          <p className="pt-2 text-slate-600">
            Dengan hormat, bersama ini kami sampaikan penawaran harga produksi cetak &amp; packaging sesuai spesifikasi berikut:
          </p>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2.5 px-2 text-left font-semibold w-8">No</th>
                <th className="py-2.5 px-2 text-left font-semibold">Deskripsi &amp; Spesifikasi Produk</th>
                <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">Oplah</th>
                <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">Harga / pcs</th>
                <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">Total Harga</th>
                <th className="no-print py-2.5 px-2 text-center font-semibold w-10">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="py-3 px-2 align-top font-mono text-slate-500">{idx + 1}</td>
                  <td className="py-3 px-2 align-top">
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {item.specSummary}
                    </div>
                  </td>
                  <td className="py-3 px-2 align-top text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatNumber(item.qty)} pcs
                  </td>
                  <td className="py-3 px-2 align-top text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatRupiah(item.unitPrice)}
                  </td>
                  <td className="py-3 px-2 align-top text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {formatRupiah(item.totalPrice)}
                  </td>
                  <td className="no-print py-3 px-2 align-top text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Hapus item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="mt-4 flex justify-end">
          <div className="w-full sm:w-72 text-xs space-y-1.5">
            <div className="flex justify-between py-1 text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatRupiah(subtotal)}
              </span>
            </div>
            {includePpn && (
              <div className="flex justify-between py-1 text-slate-600">
                <span>PPN 11%</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {formatRupiah(ppnAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between py-2 border-t-2 border-slate-900 text-sm font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatRupiah(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Terms & Notes */}
        <div className="mt-8 pt-5 border-t border-slate-200 text-xs text-slate-600 space-y-1.5">
          <div className="font-semibold text-slate-900">Syarat &amp; Ketentuan:</div>
          <div>1. Estimasi waktu produksi: {config.defaultLeadTime}.</div>
          <div>2. Pembayaran: {config.defaultPaymentTerms}</div>
          <div>3. Penawaran ini berlaku selama {validDays} hari kalender sejak tanggal terbit.</div>
          <div className="no-print pt-2">
            <label className="block font-medium text-slate-700 mb-1">Catatan Tambahan:</label>
            <textarea
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              className="w-full p-2 text-xs border border-slate-300 rounded-md"
            />
          </div>
          {extraNotes && <div className="hidden print-only">4. {extraNotes}</div>}
        </div>

        {/* Signature */}
        <div className="mt-10 flex justify-end">
          <div className="text-center text-xs w-52">
            <div className="text-slate-600">Hormat kami,</div>
            <div className="h-16" />
            <div className="border-t border-slate-400 pt-1 font-semibold text-slate-900">
              {config.companyName}
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
