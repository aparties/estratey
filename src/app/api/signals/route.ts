import { NextResponse } from 'next/server';
import { getSignal, getDbStatus } from '@/lib/db';
import { getLiveEntryAnalysis } from '@/lib/analysis';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === 'true';

  const [signal, dbStatus, analysis] = await Promise.all([
    getSignal(),
    getDbStatus(),
    getLiveEntryAnalysis(force),
  ]);

  return NextResponse.json({ success: true, signal, dbStatus, analysis });
}
