import { ACTIVE_TICKER } from '../config/tickers';
import { RealizationEntry, RealizationRowMetrics } from '../types/trading';
import { formatPrice } from './beiTick';

const REALIZATION_STORAGE_PREFIX = 'bbca_scalping_realizations_v1_';

function getKey(symbol = ACTIVE_TICKER.symbol): string {
  return `${REALIZATION_STORAGE_PREFIX}${symbol}`;
}

export function loadRealizations(
  symbol = ACTIVE_TICKER.symbol
): RealizationEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getKey(symbol));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RealizationEntry =>
        typeof item?.id === 'string' &&
        typeof item?.dateDisplay === 'string' &&
        typeof item?.dateIso === 'string' &&
        Number.isFinite(item?.buyPrice) &&
        item.buyPrice > 0 &&
        Number.isFinite(item?.lots) &&
        item.lots >= 1 &&
        (item?.status === 'OPEN' || item?.status === 'CLOSED')
    );
  } catch {
    return [];
  }
}

export function saveRealizations(
  entries: RealizationEntry[],
  symbol = ACTIVE_TICKER.symbol
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getKey(symbol), JSON.stringify(entries));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function clearRealizations(symbol = ACTIVE_TICKER.symbol): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getKey(symbol));
  } catch {
    // Ignore
  }
}

export function buildRealizationsCsv(
  rows: Array<{ entry: RealizationEntry; metrics: RealizationRowMetrics }>
): string {
  const header = [
    'Tanggal_Beli',
    'Status',
    'Harga_Beli',
    'Lot',
    'Lembar',
    'Modal_Beli_Net_Rp',
    'Tanggal_Jual',
    'Harga_Jual_Acuan',
    'Nilai_Jual_Bersih_Rp',
    'Untung_Rugi_Gross_Rp',
    'Untung_Rugi_Bersih_Rp',
    'Untung_Rugi_Bersih_Pct',
    'Cut_Loss_Acuan',
    'TP_Acuan',
    'Catatan',
  ].join(';');

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const lines = rows.map(({ entry, metrics }) =>
    [
      escapeCsv(entry.dateDisplay),
      escapeCsv(entry.status === 'OPEN' ? 'Aktif' : 'Tertutup'),
      escapeCsv(formatPrice(entry.buyPrice)),
      String(entry.lots),
      String(metrics.shares),
      String(Math.round(metrics.buyCapitalTotalRp)),
      escapeCsv(entry.sellDateDisplay ?? '-'),
      escapeCsv(formatPrice(metrics.effectiveSellPrice)),
      String(Math.round(metrics.netSellValueRp)),
      String(Math.round(metrics.grossPnlRp)),
      String(Math.round(metrics.netPnlRp)),
      escapeCsv(`${metrics.netPnlPct.toFixed(2).replace('.', ',')}%`),
      entry.refCutLoss ? escapeCsv(formatPrice(entry.refCutLoss)) : '"-"',
      entry.refTakeProfit ? escapeCsv(formatPrice(entry.refTakeProfit)) : '"-"',
      escapeCsv(entry.note || '-'),
    ].join(';')
  );

  return [header, ...lines].join('\n');
}

export function downloadRealizationsCsv(
  rows: Array<{ entry: RealizationEntry; metrics: RealizationRowMetrics }>,
  symbol = ACTIVE_TICKER.symbol
): void {
  if (rows.length === 0) return;
  const csv = buildRealizationsCsv(rows);
  const todayIso = new Date().toISOString().slice(0, 10);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${symbol.toLowerCase()}_realisasi_${todayIso}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
