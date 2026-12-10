import https from 'https';

export interface IntradayBar {
  ts: number; // epoch seconds (inicio de la barra)
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface PlanCheckInput {
  asset: 'SQQQ' | 'TQQQ';
  entryDate: string; // YYYY-MM-DD (entrada al cierre 16:00 ET)
  entryPrice: number;
  slPrice: number;
  tpPrice: number;
  targetOpexDate: string; // YYYY-MM-DD
}

export interface PlanCheckResult {
  hit: 'SL' | 'TP' | 'OPEX' | null;
  exitPrice?: number;
  exitDate?: string; // YYYY-MM-DD (NY)
  exitTimeEt?: string; // HH:MM (NY)
  gap?: boolean; // true si abrió más allá del nivel (fill al open)
  lastPrice?: number;
  lowSinceEntry?: number;
  highSinceEntry?: number;
  barsScanned: number;
  source: 'yahoo_5m' | 'yahoo_1d' | 'none';
  error?: string;
}

function nyOffsetHours(dateIso: string): number {
  // EST = -5, EDT = -4
  const probe = new Date(`${dateIso}T17:00:00Z`);
  const tz = probe
    .toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })
    .split(' ')
    .pop();
  return tz === 'EDT' ? -4 : -5;
}

/** Epoch (segundos) de una hora ET concreta en una fecha dada. */
function etEpoch(dateIso: string, hour: number, minute = 0): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  const off = nyOffsetHours(dateIso);
  return Math.floor(Date.UTC(y, m - 1, d, hour - off, minute) / 1000);
}

function nyDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function nyTime(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString('en-GB', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fetchBars(symbol: string, interval: '5m' | '1d', period1: number, period2: number): Promise<IntradayBar[]> {
  return new Promise((resolve, reject) => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=${interval}&period1=${period1}&period2=${period2}&includePrePost=false`;
    https
      .get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            const result = json?.chart?.result?.[0];
            if (!result) return reject(new Error(`Sin datos de Yahoo para ${symbol} (${interval})`));
            const ts: number[] = result.timestamp || [];
            const q = result.indicators?.quote?.[0] || {};
            const bars: IntradayBar[] = [];
            for (let i = 0; i < ts.length; i++) {
              const o = q.open?.[i];
              const h = q.high?.[i];
              const l = q.low?.[i];
              const c = q.close?.[i];
              if ([o, h, l, c].some((v) => v === null || v === undefined)) continue;
              bars.push({ ts: ts[i], open: o, high: h, low: l, close: c });
            }
            resolve(bars);
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Recorre las barras posteriores a la entrada (martes 16:00 ET) y detecta el
 * primer toque de Stop Loss o Take Profit. Si no hay toque y ya pasó el OPEX
 * (3er viernes 16:00 ET), cierra al precio de las 15:50 ET de ese viernes.
 *
 * Reglas de llenado del simulador:
 *  - Si la barra ABRE más allá del nivel (gap), se llena al precio de apertura.
 *  - Si en la misma barra se tocan SL y TP, se asume SL (conservador).
 */
export async function checkOpenPlanTrade(input: PlanCheckInput): Promise<PlanCheckResult> {
  const entryTs = etEpoch(input.entryDate, 16, 0);
  const opexCloseTs = etEpoch(input.targetOpexDate, 16, 0);
  const nowTs = Math.floor(Date.now() / 1000);
  const period2 = Math.min(nowTs, opexCloseTs + 60);

  if (period2 <= entryTs) {
    return { hit: null, barsScanned: 0, source: 'none' };
  }

  let bars: IntradayBar[] = [];
  let source: PlanCheckResult['source'] = 'yahoo_5m';
  try {
    bars = await fetchBars(input.asset, '5m', entryTs, period2);
  } catch {
    bars = [];
  }
  if (bars.length === 0) {
    // Respaldo diario (high/low) si no hay intradía disponible
    try {
      source = 'yahoo_1d';
      bars = await fetchBars(input.asset, '1d', entryTs, period2);
    } catch (e) {
      return { hit: null, barsScanned: 0, source: 'none', error: (e as Error).message };
    }
  }

  // Solo barras estrictamente posteriores a la entrada al cierre
  const after = bars.filter((b) => (source === 'yahoo_1d' ? nyDate(b.ts) > input.entryDate : b.ts >= entryTs));

  let low = Infinity;
  let high = -Infinity;

  for (const b of after) {
    if (b.ts >= opexCloseTs) break;
    low = Math.min(low, b.low);
    high = Math.max(high, b.high);

    const slTouched = b.low <= input.slPrice;
    const tpTouched = b.high >= input.tpPrice;

    if (slTouched) {
      const gap = b.open <= input.slPrice;
      return {
        hit: 'SL',
        exitPrice: r2(gap ? b.open : input.slPrice),
        exitDate: nyDate(b.ts),
        exitTimeEt: source === 'yahoo_1d' ? '09:30' : nyTime(b.ts),
        gap,
        lastPrice: r2(after[after.length - 1].close),
        lowSinceEntry: r2(low),
        highSinceEntry: r2(high),
        barsScanned: after.length,
        source,
      };
    }
    if (tpTouched) {
      const gap = b.open >= input.tpPrice;
      return {
        hit: 'TP',
        exitPrice: r2(gap ? b.open : input.tpPrice),
        exitDate: nyDate(b.ts),
        exitTimeEt: source === 'yahoo_1d' ? '09:30' : nyTime(b.ts),
        gap,
        lastPrice: r2(after[after.length - 1].close),
        lowSinceEntry: r2(low),
        highSinceEntry: r2(high),
        barsScanned: after.length,
        source,
      };
    }
  }

  const last = after[after.length - 1];

  // Sin toque: ¿ya venció el OPEX?
  if (nowTs >= opexCloseTs && last) {
    const opexBars = after.filter((b) => nyDate(b.ts) === input.targetOpexDate);
    const target1550 = etEpoch(input.targetOpexDate, 15, 50);
    const bar1550 =
      opexBars.find((b) => b.ts >= target1550) || opexBars[opexBars.length - 1] || last;
    return {
      hit: 'OPEX',
      exitPrice: r2(bar1550.close),
      exitDate: nyDate(bar1550.ts),
      exitTimeEt: source === 'yahoo_1d' ? '16:00' : nyTime(bar1550.ts),
      gap: false,
      lastPrice: r2(last.close),
      lowSinceEntry: Number.isFinite(low) ? r2(low) : undefined,
      highSinceEntry: Number.isFinite(high) ? r2(high) : undefined,
      barsScanned: after.length,
      source,
    };
  }

  return {
    hit: null,
    lastPrice: last ? r2(last.close) : undefined,
    lowSinceEntry: Number.isFinite(low) ? r2(low) : undefined,
    highSinceEntry: Number.isFinite(high) ? r2(high) : undefined,
    barsScanned: after.length,
    source,
  };
}
