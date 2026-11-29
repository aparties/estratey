import { Pool } from 'pg';
import fallbackData from '@/data/backtest_result.json';
import { StrategyMetrics, StrategyTrade, UpcomingSignal } from './types';

const connectionString = process.env.DATABASE_URL;

let pool: Pool | null = null;

export function getPool(): Pool | null {
  if (!connectionString) {
    return null;
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

export async function getDbStatus(): Promise<{ connected: boolean; latencyMs: number; host: string; error?: string }> {
  const start = Date.now();
  const p = getPool();
  if (!p) {
    return {
      connected: false,
      latencyMs: 0,
      host: 'Neon Postgres (DATABASE_URL no configurado)',
      error: 'DATABASE_URL no definida',
    };
  }
  try {
    const client = await p.connect();
    const res = await client.query('SELECT NOW()');
    client.release();
    return {
      connected: true,
      latencyMs: Date.now() - start,
      host: 'ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech',
    };
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      host: 'ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech',
      error: err.message || 'Error de conexión',
    };
  }
}

export async function getTrades(): Promise<StrategyTrade[]> {
  try {
    const p = getPool();
    if (p) {
      const res = await p.query('SELECT * FROM strategy_trades ORDER BY id ASC');
      if (res.rows.length > 0) {
        return res.rows.map(r => ({
          id: r.id,
          year: r.year,
          month: r.month,
          monthName: r.month_name,
          targetOpexDate: r.target_opex_date ? r.target_opex_date.toISOString().split('T')[0] : '',
          entryDate: r.entry_date ? r.entry_date.toISOString().split('T')[0] : '',
          entryPrice: Number(r.entry_price),
          exitDate: r.exit_date ? r.exit_date.toISOString().split('T')[0] : '',
          exitPrice: Number(r.exit_price),
          exitReason: r.exit_reason,
          asset: r.asset,
          reason: r.reason,
          qqqPriorReturnPct: Number(r.qqq_prior_return_pct),
          qqqEntryPrice: Number(r.qqq_entry_price),
          qqqExitPrice: Number(r.qqq_exit_price),
          shares: r.shares,
          invested: Number(r.invested),
          returnPct: Number(r.return_pct),
          pnl: Number(r.pnl),
          balance: Number(r.balance),
        }));
      }
    }
  } catch (e) {
    console.warn('Using local fallback trades:', (e as Error).message);
  }
  return (fallbackData as any).trades || [];
}

export async function getMetrics(): Promise<StrategyMetrics> {
  try {
    const p = getPool();
    if (p) {
      const res = await p.query('SELECT * FROM strategy_metrics ORDER BY id DESC LIMIT 1');
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          initialCapital: Number(r.initial_capital),
          finalCapital: Number(r.final_capital),
          totalReturnPct: Number(r.total_return_pct),
          totalPnl: Number(r.total_pnl),
          totalTrades: r.total_trades,
          winningTrades: r.winning_trades,
          losingTrades: r.losing_trades,
          winRate: Number(r.win_rate),
          profitFactor: Number(r.profit_factor),
          maxDrawdownPct: Number(r.max_drawdown_pct),
          grossProfit: Number(r.gross_profit),
          grossLoss: Number(r.gross_loss),
        };
      }
    }
  } catch (e) {
    console.warn('Using local fallback metrics:', (e as Error).message);
  }
  return (fallbackData as any).summary || {
    initialCapital: 10000,
    finalCapital: 15294.74,
    totalReturnPct: 52.95,
    totalPnl: 5294.74,
    totalTrades: 82,
    winningTrades: 36,
    losingTrades: 46,
    winRate: 43.9,
    profitFactor: 1.15,
    maxDrawdownPct: 30.96,
    grossProfit: 17294.74,
    grossLoss: 12000.00,
  };
}

export async function getSignal(): Promise<UpcomingSignal> {
  try {
    const p = getPool();
    if (p) {
      const res = await p.query('SELECT * FROM upcoming_signals ORDER BY id DESC LIMIT 1');
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          targetOpexDate: r.target_opex_date ? r.target_opex_date.toISOString().split('T')[0] : '2026-12-18',
          entryWindowStart: r.entry_window_start ? r.entry_window_start.toISOString().split('T')[0] : '2026-12-08',
          entryWindowEnd: r.entry_window_end ? r.entry_window_end.toISOString().split('T')[0] : '2026-12-09',
          currentQqqPrice: Number(r.current_qqq_price) || 512.40,
          qqqMomentumPct: Number(r.qqq_momentum_pct) || 2.15,
          recommendedAsset: r.recommended_asset || 'SQQQ',
          thesis: r.thesis || 'Extensión alcista hacia resistencia previo a OPEX.',
          status: r.status || 'MONITOREO_ACTIVO',
        };
      }
    }
  } catch (e) {
    console.warn('Using local fallback signal:', (e as Error).message);
  }
  return {
    targetOpexDate: '2026-12-18',
    entryWindowStart: '2026-12-08',
    entryWindowEnd: '2026-12-09',
    currentQqqPrice: 512.40,
    qqqMomentumPct: 2.15,
    recommendedAsset: 'SQQQ',
    thesis: 'QQQ muestra extensión alcista hacia resistencia de corto plazo. La estrategia anticipa agotamiento y toma de beneficios institucional previa a OPEX de Diciembre: Comprar SQQQ (3x Short) en ventana de 8 días antes (8-9 Dic) con objetivo de cierre en semana de vencimiento.',
    status: 'MONITOREO_ACTIVO',
  };
}
