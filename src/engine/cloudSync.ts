import { supabase } from '../lib/supabase';
import { TickerConfig } from '../types/trading';
import { loadRealizations } from './realizationStorage';
import { loadStoredDataset } from './storage';
import {
  parseAndValidateWorkspaceSnapshot,
  WorkspaceImportValidationResult,
  WorkspaceSnapshot,
} from './workspaceSnapshot';

export type CloudSyncStatus =
  | 'LOCAL'
  | 'CHECKING'
  | 'CONFLICT'
  | 'PENDING'
  | 'SYNCING'
  | 'SYNCED'
  | 'ERROR';

export interface CloudWorkspaceRow {
  user_id: string;
  payload: unknown;
  updated_at: string | null;
}

export interface CloudFetchResult {
  ok: boolean;
  row: CloudWorkspaceRow | null;
  validated: WorkspaceImportValidationResult | null;
  error?: string;
}

export interface CloudUpsertResult {
  ok: boolean;
  updatedAt?: string;
  error?: string;
}

const USER_WORKSPACES_TABLE = 'user_workspaces';

/**
 * Fetches the user's workspace row from Supabase `user_workspaces`
 * and validates its JSONB `payload` through the workspace snapshot validator.
 */
export async function fetchCloudWorkspace(
  userId: string
): Promise<CloudFetchResult> {
  if (!supabase) {
    return {
      ok: false,
      row: null,
      validated: null,
      error: 'Konfigurasi Supabase belum tersedia.',
    };
  }

  try {
    const { data, error } = await supabase
      .from(USER_WORKSPACES_TABLE)
      .select('user_id, payload, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        row: null,
        validated: null,
        error: error.message || 'Gagal mengambil data workspace dari Supabase.',
      };
    }

    if (!data || !data.payload) {
      return { ok: true, row: null, validated: null };
    }

    const row: CloudWorkspaceRow = {
      user_id: String(data.user_id),
      payload: data.payload,
      updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
    };

    const rawJson =
      typeof data.payload === 'string'
        ? data.payload
        : JSON.stringify(data.payload);
    const validated = parseAndValidateWorkspaceSnapshot(rawJson);

    if (!validated.ok) {
      return {
        ok: false,
        row,
        validated,
        error:
          validated.error ??
          'Data workspace di Supabase tidak valid atau rusak.',
      };
    }

    return { ok: true, row, validated };
  } catch (err) {
    return {
      ok: false,
      row: null,
      validated: null,
      error:
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan jaringan saat menghubungi Supabase.',
    };
  }
}

/**
 * Upserts the complete workspace JSON snapshot into `user_workspaces` keyed by `user_id`.
 */
export async function upsertCloudWorkspace(
  userId: string,
  snapshot: WorkspaceSnapshot
): Promise<CloudUpsertResult> {
  if (!supabase) {
    return {
      ok: false,
      error: 'Konfigurasi Supabase belum tersedia.',
    };
  }

  try {
    const updatedAt = new Date().toISOString();
    const { error } = await supabase.from(USER_WORKSPACES_TABLE).upsert(
      {
        user_id: userId,
        payload: snapshot,
        updated_at: updatedAt,
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || 'Gagal menyinkronkan workspace ke Supabase.',
      };
    }

    return { ok: true, updatedAt };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan jaringan saat menyinkronkan ke Supabase.',
    };
  }
}

/**
 * Detects whether this browser already holds meaningful user-created local data
 * (beyond the untouched out-of-the-box default BBCA sample state).
 */
export function hasMeaningfulLocalData(params: {
  tickers: TickerConfig[];
  activeHasLocalCache: boolean;
  activeRealizationsCount: number;
}): boolean {
  const { tickers, activeHasLocalCache, activeRealizationsCount } = params;

  if (activeHasLocalCache || activeRealizationsCount > 0) {
    return true;
  }

  if (tickers.length > 1) {
    return true;
  }

  if (tickers.length === 1 && tickers[0].symbol !== 'BBCA') {
    return true;
  }

  for (const t of tickers) {
    if (loadStoredDataset(t.symbol) !== null) return true;
    if (loadRealizations(t.symbol).length > 0) return true;
  }

  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem('idx_scalping_portfolio_settings_v1')) {
        return true;
      }
      for (const t of tickers) {
        if (
          window.localStorage.getItem(
            `idx_scalping_prefs_v1_${t.symbol.toUpperCase()}`
          )
        ) {
          return true;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  return false;
}

/**
 * Creates a deterministic structural fingerprint of a workspace snapshot
 * (excluding volatile `exportedAt` / `lastSavedAtIso` timestamps) to detect
 * whether local and cloud states already match identically.
 */
export function buildSnapshotFingerprint(snapshot: WorkspaceSnapshot): string {
  return JSON.stringify({
    settings: snapshot.settings,
    activeSymbol: snapshot.activeSymbol,
    tickerOrder: snapshot.tickerOrder,
    defaultTickerOrder: snapshot.defaultTickerOrder,
    tickers: snapshot.tickers.map((t) => ({
      order: t.order,
      symbol: t.symbol,
      name: t.name ?? '',
      dataSourceLabel: t.dataSourceLabel,
      candles: t.candles,
      timeRange: t.timeRange,
      indicators: t.indicators,
      fibonacci: t.fibonacci,
      realizations: t.realizations,
    })),
  });
}

/**
 * Builds the same structural fingerprint from a validated cloud import result
 * so we can compare it directly against `buildSnapshotFingerprint(localSnapshot)`.
 */
export function buildValidatedFingerprint(
  validated: WorkspaceImportValidationResult
): string {
  if (!validated.ok || !validated.tickers || !validated.settings || !validated.activeSymbol) {
    return '';
  }

  const tickerOrder = validated.tickers.map((t) => t.config.symbol);
  const defaultTickerOrder =
    validated.defaultTickerOrder && validated.defaultTickerOrder.length > 0
      ? validated.defaultTickerOrder
      : tickerOrder;

  return JSON.stringify({
    settings: {
      capital: Math.max(0, Math.round(validated.settings.capital)),
      riskPercent: Number(validated.settings.riskPercent.toFixed(2)),
      buyFeePercent: Number(validated.settings.buyFeePercent.toFixed(4)),
      sellFeePercent: Number(validated.settings.sellFeePercent.toFixed(4)),
    },
    activeSymbol: validated.activeSymbol,
    tickerOrder,
    defaultTickerOrder,
    tickers: validated.tickers.map((t, idx) => ({
      order: idx + 1,
      symbol: t.config.symbol,
      name: t.config.name ?? '',
      dataSourceLabel: t.dataSourceLabel,
      candles: [...t.candles]
        .sort((a, b) => a.timestamp - b.timestamp)
        .map((c) => ({
          date: c.dateDisplay,
          dateIso: c.dateIso,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          volume: Math.round(c.volume),
        })),
      timeRange: t.timeRange,
      indicators: {
        ...t.toggles,
        emaPeriods: [...t.toggles.emaPeriods],
        maPeriods: [...t.toggles.maPeriods],
      },
      fibonacci: { ...t.fiboConfig },
      realizations: t.realizations.map((r) => ({ ...r })),
    })),
  });
}
