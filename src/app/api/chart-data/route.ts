import { NextResponse } from 'next/server';
import qqqBars from '@/data/qqq_bars.json';
import { getTrades } from '@/lib/db';

export async function GET() {
  const trades = await getTrades();
  return NextResponse.json({
    success: true,
    bars: qqqBars,
    trades: trades.map(t => ({
      id: t.id,
      year: t.year,
      month: t.month,
      monthName: t.monthName,
      asset: t.asset,
      entryDate: t.entryDate,
      entryPrice: t.entryPrice,
      qqqEntryPrice: t.qqqEntryPrice,
      exitDate: t.exitDate,
      exitPrice: t.exitPrice,
      qqqExitPrice: t.qqqExitPrice,
      exitReason: t.exitReason,
      isTarget: t.exitReason.toLowerCase().includes('take profit') || t.exitReason.toLowerCase().includes('target') || t.returnPct >= 20,
      isStop: t.exitReason.toLowerCase().includes('stop'),
      isOpex: t.exitReason.toLowerCase().includes('vencimiento') || t.exitReason.toLowerCase().includes('opex'),
      returnPct: t.returnPct,
      pnl: t.pnl,
    }))
  });
}
