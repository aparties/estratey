import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { PlanTrade } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function ensurePlanTables() {
  const pool = getPool();
  if (!pool) return null;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS plan_settings (
      id INTEGER PRIMARY KEY DEFAULT 1,
      initial_capital NUMERIC NOT NULL DEFAULT 10000,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `);

  await pool.query(`
    INSERT INTO plan_settings (id, initial_capital)
    VALUES (1, 10000)
    ON CONFLICT (id) DO NOTHING;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS plan_trades (
      id TEXT PRIMARY KEY,
      cycle_label TEXT NOT NULL,
      target_opex_date TEXT NOT NULL,
      entry_date TEXT NOT NULL,
      asset TEXT NOT NULL,
      entry_price NUMERIC NOT NULL,
      shares INTEGER NOT NULL,
      invested NUMERIC NOT NULL,
      stop_loss_pct NUMERIC NOT NULL,
      take_profit_pct NUMERIC NOT NULL,
      sl_price NUMERIC NOT NULL,
      tp_price NUMERIC NOT NULL,
      checklist_verdict TEXT NOT NULL,
      checklist_confidence INTEGER NOT NULL,
      checklist_snapshot JSONB NOT NULL,
      notes TEXT,
      status TEXT NOT NULL,
      exit_date TEXT,
      exit_price NUMERIC,
      exit_reason TEXT,
      return_pct NUMERIC,
      pnl NUMERIC,
      balance_before NUMERIC NOT NULL,
      balance_after NUMERIC,
      created_at TEXT NOT NULL,
      closed_at TEXT
    );
  `);

  return pool;
}

function mapRowToTrade(r: any): PlanTrade {
  return {
    id: r.id,
    cycleLabel: r.cycle_label,
    targetOpexDate: r.target_opex_date,
    entryDate: r.entry_date,
    asset: r.asset,
    entryPrice: Number(r.entry_price),
    shares: Number(r.shares),
    invested: Number(r.invested),
    stopLossPct: Number(r.stop_loss_pct),
    takeProfitPct: Number(r.take_profit_pct),
    slPrice: Number(r.sl_price),
    tpPrice: Number(r.tp_price),
    checklistVerdict: r.checklist_verdict,
    checklistConfidence: Number(r.checklist_confidence),
    checklistSnapshot: r.checklist_snapshot,
    notes: r.notes || undefined,
    status: r.status,
    exitDate: r.exit_date || undefined,
    exitPrice: r.exit_price !== null && r.exit_price !== undefined ? Number(r.exit_price) : undefined,
    exitReason: r.exit_reason || undefined,
    returnPct: r.return_pct !== null && r.return_pct !== undefined ? Number(r.return_pct) : undefined,
    pnl: r.pnl !== null && r.pnl !== undefined ? Number(r.pnl) : undefined,
    balanceBefore: Number(r.balance_before),
    balanceAfter: r.balance_after !== null && r.balance_after !== undefined ? Number(r.balance_after) : undefined,
    createdAt: r.created_at,
    closedAt: r.closed_at || undefined,
  };
}

export async function GET() {
  try {
    const pool = await ensurePlanTables();
    if (!pool) {
      return NextResponse.json({
        success: true,
        storage: 'local_only',
        initialCapital: 10000,
        trades: [],
      });
    }

    const [settingsRes, tradesRes] = await Promise.all([
      pool.query('SELECT initial_capital FROM plan_settings WHERE id = 1'),
      pool.query('SELECT * FROM plan_trades ORDER BY created_at ASC'),
    ]);

    const initialCapital =
      settingsRes.rows.length > 0 ? Number(settingsRes.rows[0].initial_capital) : 10000;
    const trades = tradesRes.rows.map(mapRowToTrade);

    return NextResponse.json({
      success: true,
      storage: 'neon_db',
      initialCapital,
      trades,
    });
  } catch (err: any) {
    console.warn('[Plan API GET warning]:', err.message);
    return NextResponse.json({
      success: true,
      storage: 'local_only',
      initialCapital: 10000,
      trades: [],
      warning: err.message,
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const pool = await ensurePlanTables();

    if (!pool) {
      return NextResponse.json({
        success: true,
        storage: 'local_only',
      });
    }

    const { action } = body;

    if (action === 'open') {
      const t: PlanTrade = body.trade;
      await pool.query(
        `INSERT INTO plan_trades (
          id, cycle_label, target_opex_date, entry_date, asset, entry_price, shares, invested,
          stop_loss_pct, take_profit_pct, sl_price, tp_price, checklist_verdict, checklist_confidence,
          checklist_snapshot, notes, status, balance_before, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
        ON CONFLICT (id) DO NOTHING`,
        [
          t.id,
          t.cycleLabel,
          t.targetOpexDate,
          t.entryDate,
          t.asset,
          t.entryPrice,
          t.shares,
          t.invested,
          t.stopLossPct,
          t.takeProfitPct,
          t.slPrice,
          t.tpPrice,
          t.checklistVerdict,
          t.checklistConfidence,
          JSON.stringify(t.checklistSnapshot),
          t.notes || null,
          'OPEN',
          t.balanceBefore,
          t.createdAt,
        ]
      );
    } else if (action === 'close') {
      const { id, exitDate, exitPrice, exitReason, returnPct, pnl, balanceAfter, closedAt } = body;
      await pool.query(
        `UPDATE plan_trades
         SET status = 'CLOSED',
             exit_date = $2,
             exit_price = $3,
             exit_reason = $4,
             return_pct = $5,
             pnl = $6,
             balance_after = $7,
             closed_at = $8
         WHERE id = $1`,
        [id, exitDate, exitPrice, exitReason, returnPct, pnl, balanceAfter, closedAt]
      );
    } else if (action === 'delete') {
      await pool.query('DELETE FROM plan_trades WHERE id = $1', [body.id]);
    } else if (action === 'set_capital') {
      const cap = Number(body.initialCapital) || 10000;
      await pool.query(
        'UPDATE plan_settings SET initial_capital = $1, updated_at = NOW() WHERE id = 1',
        [cap]
      );
    } else if (action === 'reset') {
      const cap = Number(body.initialCapital) || 10000;
      await pool.query('DELETE FROM plan_trades');
      await pool.query(
        'UPDATE plan_settings SET initial_capital = $1, updated_at = NOW() WHERE id = 1',
        [cap]
      );
    }

    return NextResponse.json({ success: true, storage: 'neon_db' });
  } catch (err: any) {
    console.warn('[Plan API POST warning]:', err.message);
    return NextResponse.json({
      success: true,
      storage: 'local_only',
      warning: err.message,
    });
  }
}
