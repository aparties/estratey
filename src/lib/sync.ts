import https from 'https';
import { getPool } from './db';
import baselineBars from '@/data/qqq_bars.json';

export interface YahooBar {
  date: string;
  close: number;
}

// Fetch latest daily bars for QQQ (or SQQQ/TQQQ) from Yahoo Finance API
export function fetchYahooBars(symbol = 'QQQ', range = '1mo'): Promise<YahooBar[]> {
  return new Promise((resolve, reject) => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=${range}`;

    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (!json.chart || !json.chart.result || json.chart.result.length === 0) {
            return reject(new Error(`Respuesta vacía de Yahoo Finance para ${symbol}`));
          }
          const result = json.chart.result[0];
          const timestamps: number[] = result.timestamp || [];
          const quotes = result.indicators.quote[0];

          const rows: YahooBar[] = [];
          for (let i = 0; i < timestamps.length; i++) {
            if (quotes.close[i] !== null && quotes.close[i] !== undefined) {
              const d = new Date(timestamps[i] * 1000);
              const dateStr = d.toISOString().split('T')[0];
              rows.push({
                date: dateStr,
                close: Math.round(quotes.close[i] * 100) / 100
              });
            }
          }
          resolve(rows);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

/**
 * Sincroniza las cotizaciones más recientes de QQQ en Neon PostgreSQL.
 * Se ejecuta una sola vez al día (en la mañana o al cargar la página por primera vez en el día).
 */
export async function syncDailyMarketData(force = false): Promise<{
  synced: boolean;
  count: number;
  message: string;
  lastSyncDate?: string;
}> {
  const pool = getPool();
  if (!pool) {
    return {
      synced: false,
      count: 0,
      message: 'Base de datos no configurada (DATABASE_URL ausente)',
    };
  }

  try {
    // 1. Verificar si ya se sincronizó hoy
    if (!force) {
      const logRes = await pool.query(
        'SELECT sync_date, synced_at FROM sync_logs WHERE sync_date = CURRENT_DATE ORDER BY id DESC LIMIT 1'
      );
      if (logRes.rows.length > 0) {
        return {
          synced: false,
          count: 0,
          message: 'Sincronización al día. Ya se actualizó hoy.',
          lastSyncDate: logRes.rows[0].synced_at.toISOString(),
        };
      }
    }

    // 2. Descargar las velas más recientes de Yahoo Finance (último mes)
    const latestBars = await fetchYahooBars('QQQ', '1mo');
    if (latestBars.length === 0) {
      return {
        synced: false,
        count: 0,
        message: 'No se encontraron velas nuevas en Yahoo Finance.',
      };
    }

    // 3. Guardar las velas en Neon PostgreSQL (Upsert)
    let inserted = 0;
    for (const b of latestBars) {
      await pool.query(
        `INSERT INTO market_bars (symbol, bar_date, close_price)
         VALUES ('QQQ', $1, $2)
         ON CONFLICT (symbol, bar_date) 
         DO UPDATE SET close_price = EXCLUDED.close_price`,
        [b.date, b.close]
      );
      inserted++;
    }

    // 4. Registrar en la bitácora de sincronización
    await pool.query(
      `INSERT INTO sync_logs (sync_date, bars_synced, source)
       VALUES (CURRENT_DATE, $1, 'yahoo_finance')`,
      [inserted]
    );

    console.log(`[AutoSync] Sincronización exitosa: ${inserted} velas actualizadas en Neon PostgreSQL.`);

    return {
      synced: true,
      count: inserted,
      message: `Sincronización exitosa: ${inserted} velas guardadas en Neon PostgreSQL.`,
      lastSyncDate: new Date().toISOString(),
    };
  } catch (error: any) {
    console.error('[AutoSync Error]:', error.message);
    return {
      synced: false,
      count: 0,
      message: `Error durante la sincronización: ${error.message}`,
    };
  }
}

/**
 * Obtiene la serie completa de velas de QQQ combinando la base histórica
 * con cualquier vela nueva guardada en la base de datos Neon.
 */
export async function getMergedChartBars(): Promise<{ date: string; close: number }[]> {
  const pool = getPool();
  if (!pool) {
    return baselineBars;
  }

  try {
    const res = await pool.query(
      "SELECT bar_date, close_price FROM market_bars WHERE symbol = 'QQQ' ORDER BY bar_date ASC"
    );

    if (res.rows.length === 0) {
      return baselineBars;
    }

    // Mapa por fecha para fusionar sin duplicados
    const barMap = new Map<string, number>();
    baselineBars.forEach((b: { date: string; close: number }) => {
      barMap.set(b.date, b.close);
    });

    res.rows.forEach((r: { bar_date: Date; close_price: string }) => {
      const dateStr = r.bar_date.toISOString().split('T')[0];
      barMap.set(dateStr, Number(r.close_price));
    });

    const merged = Array.from(barMap.entries()).map(([date, close]) => ({
      date,
      close,
    }));

    // Ordenar cronológicamente
    merged.sort((a, b) => a.date.localeCompare(b.date));
    return merged;
  } catch (error) {
    console.warn('[GetBars Warning] Usando datos base locales:', (error as Error).message);
    return baselineBars;
  }
}

export async function upsertMarketBars(symbol: string, bars: YahooBar[]): Promise<void> {
  const pool = getPool();
  if (!pool || bars.length === 0) return;
  try {
    for (const b of bars) {
      await pool.query(
        `INSERT INTO market_bars (symbol, bar_date, close_price)
         VALUES ($1, $2, $3)
         ON CONFLICT (symbol, bar_date)
         DO UPDATE SET close_price = EXCLUDED.close_price`,
        [symbol, b.date, b.close]
      );
    }
  } catch (e: any) {
    console.warn(`[UpsertBars Warning] ${symbol}:`, e.message);
  }
}
