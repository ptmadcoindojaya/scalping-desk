import { TickerConfig } from '../types/trading';

export const MAX_TICKERS = 5;

export const KNOWN_IDX_TICKER_NAMES: Record<string, string> = {
  BBCA: 'Bank Central Asia Tbk',
  BMRI: 'Bank Mandiri (Persero) Tbk',
  BBRI: 'Bank Rakyat Indonesia Tbk',
  BBNI: 'Bank Negara Indonesia Tbk',
  ANTM: 'Aneka Tambang Tbk',
  BRMS: 'Bumi Resources Minerals Tbk',
  TLKM: 'Telkom Indonesia Tbk',
  ASII: 'Astra International Tbk',
  ADRO: 'Alamtri Resources Indonesia Tbk',
  AMMN: 'Amman Mineral Internasional Tbk',
  GOTO: 'GoTo Gojek Tokopedia Tbk',
  ICBP: 'Indofood CBP Sukses Makmur Tbk',
  INDF: 'Indofood Sukses Makmur Tbk',
  MDKA: 'Merdeka Copper Gold Tbk',
  PGAS: 'Perusahaan Gas Negara Tbk',
};

export function createTickerConfig(symbol: string, customName?: string): TickerConfig {
  const cleanSymbol = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const trimmedName = customName?.trim();
  return {
    symbol: cleanSymbol,
    name: trimmedName || KNOWN_IDX_TICKER_NAMES[cleanSymbol] || undefined,
    exchange: 'BEI / IDX',
    lotSize: 100,
    currency: 'IDR',
    defaultCapital: 50_000_000,
    defaultRiskPercent: 1.5,
    defaultBuyFeePercent: 0.17,
    defaultSellFeePercent: 0.27,
  };
}

export const DEFAULT_BBCA_TICKER: TickerConfig = createTickerConfig('BBCA');

/**
 * Legacy compatibility exports referencing initial BBCA ticker.
 */
export const TICKER_REGISTRY: Record<string, TickerConfig> = {
  BBCA: DEFAULT_BBCA_TICKER,
};

export const ACTIVE_TICKER_SYMBOL = 'BBCA' as const;
export const ACTIVE_TICKER: TickerConfig = DEFAULT_BBCA_TICKER;
