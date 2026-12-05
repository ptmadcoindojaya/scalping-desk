import React, { useRef, useState } from 'react';
import { CheckCircle2, Database, FileSpreadsheet, Upload, X } from 'lucide-react';
import { ParseResult } from '../types/trading';

interface DataImportModalProps {
  symbol: string;
  isOpen: boolean;
  onClose: () => void;
  onParseText: (rawText: string, sourceLabel: string) => ParseResult;
  onLoadSample: () => void;
  lastParseResult: ParseResult | null;
}

export function DataImportModal({
  symbol,
  isOpen,
  onClose,
  onParseText,
  onLoadSample,
  lastParseResult,
}: DataImportModalProps) {
  const [pasteText, setPasteText] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const processRawContent = (content: string, label: string) => {
    setLocalError(null);
    const res = onParseText(content, label);
    if (res.error) {
      setLocalError(res.error);
    } else {
      setPasteText('');
      onClose();
    }
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      processRawContent(text, `File: ${file.name}`);
    };
    reader.onerror = () => {
      setLocalError('Gagal membaca file CSV. Pastikan file berformat teks/CSV standar.');
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) {
      setLocalError(`Tempel data tabel atau CSV ${symbol} terlebih dahulu.`);
      return;
    }
    processRawContent(pasteText, 'Teks / Copy-Paste');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#111826] border border-[#2A3950] rounded-xl overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#1E293B] flex items-center justify-between gap-4">
          <div>
            <h2
              id="import-modal-title"
              className="font-display text-base font-bold text-[#F8FAFC]"
            >
              Impor Data Historis Harian {symbol}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Unggah file CSV (misal {symbol.toLowerCase()}_ytd_2026.csv) atau copy-paste langsung dari tabel.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog impor"
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Drag & Drop File Uploader */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[#38BDF8] bg-[#38BDF8]/10'
                : 'border-[#334155] bg-[#0B0F17] hover:border-[#475569]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.tsv"
              onChange={handleFileChange}
              className="hidden"
            />
            <FileSpreadsheet className="w-7 h-7 text-[#38BDF8] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#F1F5F9]">
              Klik untuk pilih file CSV atau tarik file ke sini
            </p>
            <p className="text-xs text-[#94A3B8] mt-1 font-mono">
              Mendukung pemisah titik koma (;), koma (,), dan tab (\t)
            </p>
          </div>

          {/* Paste Raw Table Form */}
          <form onSubmit={handlePasteSubmit} className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="csv-paste-input"
                className="text-xs font-semibold text-[#CBD5E1]"
              >
                Atau Copy-Paste Teks / Tabel Data {symbol}
              </label>
              <button
                type="button"
                onClick={() => {
                  onLoadSample();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Load Sample Data {symbol}</span>
              </button>
            </div>

            <textarea
              id="csv-paste-input"
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`"Tanggal";"Terakhir";"Pembukaan";"Tertinggi";"Terendah";"Vol.";"Perubahan%"\n"30/11/2026";"9.150";"9.075";"9.225";"9.050";"148,64M";"0,83%"\n"27/11/2026";"9.075";"8.975";"9.125";"8.950";"112,30M";"1,11%"`}
              className="w-full p-3 text-xs font-mono text-[#E2E8F0] placeholder:text-[#475569] bg-[#0B0F17] border border-[#2A3950] rounded-lg focus:outline-none focus:border-[#38BDF8] resize-y"
            />

            {localError && (
              <div className="p-3 rounded-lg bg-[#2A1219] border border-[#F43F5E]/40 text-xs text-[#FDA4AF]">
                {localError}
              </div>
            )}

            {/* Cleaning Rules Info */}
            <div className="p-3.5 rounded-lg bg-[#0D131F] border border-[#1E293B] text-xs text-[#94A3B8] space-y-1">
              <div className="font-semibold text-[#CBD5E1] mb-1">
                Aturan Pembersihan Otomatis:
              </div>
              <p>
                · Mapping kolom: <span className="font-mono text-[#E2E8F0]">Terakhir</span> = Close,{' '}
                <span className="font-mono text-[#E2E8F0]">Pembukaan</span> = Open,{' '}
                <span className="font-mono text-[#E2E8F0]">Tertinggi</span> = High,{' '}
                <span className="font-mono text-[#E2E8F0]">Terendah</span> = Low.
              </p>
              <p>
                · Tanggal <span className="font-mono text-[#E2E8F0]">DD/MM/YYYY</span> dibalik otomatis menjadi urutan kronologis (terlama → terbaru).
              </p>
              <p>
                · Pemisah ribuan titik (<span className="font-mono text-[#E2E8F0]">5.950 → 5950</span>), tanda kutip ganda (<span className="font-mono text-[#E2E8F0]">&quot;</span>), dan satuan volume (<span className="font-mono text-[#E2E8F0]">398,42M → 398420000</span>, K/M/B) dibersihkan otomatis. Kolom <span className="font-mono text-[#E2E8F0]">Perubahan%</span> diabaikan saat hitung indikator.
              </p>
            </div>

            {lastParseResult && !lastParseResult.error && (
              <div className="flex items-center gap-2 text-xs text-[#10B981]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Dataset aktif: {lastParseResult.parsedRows} baris bersih (pemisah{' '}
                  <span className="font-mono">
                    {lastParseResult.delimiter === '\t' ? 'TAB' : lastParseResult.delimiter}
                  </span>
                  {lastParseResult.wasReversedToChronological ? ' · dibalik ke kronologis' : ''}
                  {lastParseResult.ignoredChangeColumn ? ' · Perubahan% diabaikan' : ''}).
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#1A2333] hover:bg-[#243045] rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0F17] bg-[#38BDF8] hover:bg-[#7DD3FC] rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Proses &amp; Analisis Data</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
