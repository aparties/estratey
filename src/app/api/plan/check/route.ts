import { NextResponse } from 'next/server';
import { checkOpenPlanTrade } from '@/lib/planEngine';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await checkOpenPlanTrade({
      asset: body.asset,
      entryDate: body.entryDate,
      entryPrice: Number(body.entryPrice),
      slPrice: Number(body.slPrice),
      tpPrice: Number(body.tpPrice),
      targetOpexDate: body.targetOpexDate,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ success: false, hit: null, error: err.message }, { status: 200 });
  }
}
