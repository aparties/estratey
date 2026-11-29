import { NextResponse } from 'next/server';
import { getTrades } from '@/lib/db';
import { syncDailyMarketData, getMergedChartBars } from '@/lib/sync';

export async function GET() {
  // Sincronización automática diaria: si hoy no se ha sincronizado, actualiza las velas en Neon
  try {
    await syncDailyMarketData(false);
  } catch (e) {
    console.warn('[Sync Chart Warning]:', (e as Error).message);
  }

  const [trades, bars] = await Promise.all([
    getTrades(),
    getMergedChartBars()
  ]);

  return NextResponse.json({
    success: true,
    bars,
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
