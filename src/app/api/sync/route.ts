import { NextResponse } from 'next/server';
import { syncDailyMarketData } from '@/lib/sync';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === 'true';

  const result = await syncDailyMarketData(force);

  return NextResponse.json({
    success: true,
    result,
    timestamp: new Date().toISOString(),
  });
}
