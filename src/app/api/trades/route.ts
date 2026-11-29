import { NextResponse } from 'next/server';
import { getTrades } from '@/lib/db';

export async function GET() {
  const trades = await getTrades();
  return NextResponse.json({ success: true, count: trades.length, trades });
}
