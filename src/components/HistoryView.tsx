import React, { useMemo, useState } from 'react';
import { SavedEstimate } from '../types/printing';
import { formatNumber, formatRupiah } from '../lib/calculator';
import { ArrowUpRight, Clock, FilePlus2, Search, Trash2 } from 'lucide-react';

interface HistoryViewProps {
  history: SavedEstimate[];
  onLoadEstimate: (estimate: SavedEstimate) => void;
  onAddHistoryToQuote: (estimate: SavedEstimate) => void;
  onDeleteEstimate: (id: string) => void;
  onGoToCalculator: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onLoadEstimate,
  onAddHistoryToQuote,
  onDeleteEstimate,
  onGoToCalculator,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'packaging' | 'offset'>('all');

  const filtered = useMemo(() => {
    return history.filter((item) => {
      const matchCat = categoryFilter === 'all' || item.summary.category === categoryFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.input.jobName.toLowerCase().includes(q) ||
        item.input.customerName.toLowerCase().includes(q) ||
        item.summary.paperName.toLowerCase().includes(q) ||
        item.summary.productLabel.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [history, search, categoryFilter]);

  if (history.length === 0) {
    return (
      <div className="bg-[#f1f4ff]/95 border border-indigo-200/90 rounded-xl shadow-xs shadow-indigo-950/5 p-12 text-center max-w-xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-50 via-violet-50 to-sky-50 border border-indigo-100 text-indigo-500 flex items-center justify-center mx-auto mb-3.5">
          <Clock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">
          Riwayat Perhitungan Masih Kosong
        </h2>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Klik tombol <strong>Simpan</strong> pada ringkasan harga di kalkulator untuk mencatat estimasi pelanggan agar mudah dibuka kembali kapan saja.
        </p>
        <button
          type="button"
          onClick={onGoToCalculator}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors cursor-pointer"
        >
          Mulai Hitung Harga
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#dff0ff]/95 via-[#ece3ff]/95 to-[#ffe4eb]/95 border border-indigo-200/90 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">Riwayat Estimasi Tersimpan</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            {history.length} estimasi tersimpan di perangkat ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-56">
            <Search className="w-4 h-4 text-indigo-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk / klien..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-white/95 border border-indigo-200/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-indigo-100/85 rounded-lg">
            {(
              [
                ['all', 'Semua'],
                ['packaging', 'Packaging'],
                ['offset', 'Offset'],
              ] as ['all' | 'packaging' | 'offset', string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCategoryFilter(val)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === val
                    ? 'bg-white text-indigo-900 shadow-xs'
                    : 'text-indigo-700/80 hover:text-indigo-950'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-[#f4f6ff]/95 border border-indigo-200/90 rounded-xl shadow-xs shadow-indigo-950/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50/60 via-sky-50/50 to-violet-50/50 text-indigo-900/80">
                <th className="py-2.5 px-4 text-left font-semibold">Pekerjaan &amp; Klien</th>
                <th className="py-2.5 px-3 text-left font-semibold">Bahan &amp; Plano</th>
                <th className="py-2.5 px-3 text-right font-semibold">Oplah</th>
                <th className="py-2.5 px-3 text-right font-semibold">Harga / pcs</th>
                <th className="py-2.5 px-3 text-right font-semibold">Total Penawaran</th>
                <th className="py-2.5 px-4 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-50">
              {filtered.map((item) => {
                const dateStr = new Intl.DateTimeFormat('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(item.createdAt));

                return (
                  <tr key={item.id} className="hover:bg-sky-50/45 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {item.input.jobName || item.summary.productLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {item.summary.productLabel}
                        {item.input.customerName ? ` · ${item.input.customerName}` : ''} · {dateStr}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800">{item.summary.paperName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Plano {item.summary.planoLabel} · {item.summary.machineName} · {item.summary.flatSizeLabel}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatNumber(item.summary.qty)} pcs
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-indigo-700 whitespace-nowrap">
                      {formatRupiah(item.summary.unitPrice)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatRupiah(item.summary.grandTotal)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadEstimate(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Buka
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddHistoryToQuote(item)}
                          title="Tambahkan ke Surat Penawaran"
                          className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEstimate(item.id)}
                          title="Hapus"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
