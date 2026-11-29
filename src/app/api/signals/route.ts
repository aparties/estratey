import { NextResponse } from 'next/server';
import { getSignal, getDbStatus } from '@/lib/db';

export async function GET() {
  const signal = await getSignal();
  const dbStatus = await getDbStatus();
  return NextResponse.json({ success: true, signal, dbStatus });
}
