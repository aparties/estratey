import { fetchYahooBars, getMergedChartBars, syncDailyMarketData, upsertMarketBars, YahooBar } from './sync';
import { ChecklistChoice, LiveEntryAnalysis } from './types';

function computeEMA(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return Number(ema.toFixed(2));
}

function computeRSI(values: number[], period = 14): number {
  if (values.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  const start = Math.max(1, values.length - period * 3);
  for (let i = start; i < start + period && i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = start + period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return Number((100 - 100 / (1 + rs)).toFixed(2));
}

function mergeBars(base: YahooBar[], incoming: YahooBar[]): YahooBar[] {
  const map = new Map<string, number>();
  for (const b of base) map.set(b.date, b.close);
  for (const b of incoming) map.set(b.date, b.close);
  return Array.from(map.entries())
    .map(([date, close]) => ({ date, close }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function getLiveEntryAnalysis(force = false): Promise<LiveEntryAnalysis> {
  const nyToday = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  try {
    await syncDailyMarketData(force);
  } catch (e) {
    console.warn('[Analysis Sync Warning]:', (e as Error).message);
  }

  let bars = await getMergedChartBars();
  let source: LiveEntryAnalysis['source'] = bars.length > 0 ? 'neon_db' : 'local_fallback';

  const lastStoredDate = bars.length > 0 ? bars[bars.length - 1].date : '';
  const needsLiveFetch = force || lastStoredDate < nyToday;

  const [liveQqq, liveSqqq, liveTqqq] = await Promise.all([
    needsLiveFetch ? fetchYahooBars('QQQ', '1mo').catch(() => []) : Promise.resolve([]),
    fetchYahooBars('SQQQ', '5d').catch(() => []),
    fetchYahooBars('TQQQ', '5d').catch(() => []),
  ]);

  if (liveQqq.length > 0) {
    bars = mergeBars(bars, liveQqq);
    source = 'yahoo_live';
    await upsertMarketBars('QQQ', liveQqq);
  }

  const recentBars = bars.slice(-60);
  const closes = recentBars.map((b) => b.close);
  const lastBar = recentBars[recentBars.length - 1] ?? { date: nyToday, close: 0 };
  const prevBar = recentBars[recentBars.length - 2] ?? lastBar;
  const lookback7 = recentBars[Math.max(0, recentBars.length - 8)] ?? recentBars[0] ?? lastBar;

  const qqqPrice = lastBar.close;
  const sqqqPrice = liveSqqq.length > 0 ? liveSqqq[liveSqqq.length - 1].close : 8.50;
  const tqqqPrice = liveTqqq.length > 0 ? liveTqqq[liveTqqq.length - 1].close : 48.85;

  const momentumPct = lookback7.close > 0
    ? Number((((qqqPrice - lookback7.close) / lookback7.close) * 100).toFixed(2))
    : 0;
  const dayChangePct = prevBar.close > 0
    ? Number((((qqqPrice - prevBar.close) / prevBar.close) * 100).toFixed(2))
    : 0;

  const ema8 = computeEMA(closes, 8);
  const ema21 = computeEMA(closes, 21);
  const rsi14 = computeRSI(closes, 14);

  const window20 = closes.slice(-20);
  const min20 = Math.min(...window20);
  const max20 = Math.max(...window20);
  const rangePct = max20 > min20
    ? Number((((qqqPrice - min20) / (max20 - min20)) * 100).toFixed(1))
    : 50;

  // Evaluate 5 criteria
  const momentum: ChecklistChoice =
    momentumPct >= 1.5 ? 'sqqq' : momentumPct <= -1.5 ? 'tqqq' : 'neutral';

  const distFromEma21 = ema21 > 0 ? (qqqPrice - ema21) / ema21 : 0;
  const ema: ChecklistChoice =
    qqqPrice > ema8 && distFromEma21 >= 0.008
      ? 'sqqq'
      : qqqPrice < ema8 && distFromEma21 <= -0.008
        ? 'tqqq'
        : 'neutral';

  const levels: ChecklistChoice =
    rangePct >= 75 ? 'sqqq' : rangePct <= 25 ? 'tqqq' : 'neutral';

  const rsi: ChecklistChoice =
    rsi14 >= 60 ? 'sqqq' : rsi14 <= 40 ? 'tqqq' : 'neutral';

  const candle: ChecklistChoice =
    (dayChangePct <= -0.2 && momentumPct > 0) || dayChangePct <= -0.5
      ? 'sqqq'
      : (dayChangePct >= 0.2 && momentumPct < 0) || dayChangePct >= 0.5
        ? 'tqqq'
        : 'neutral';

  const choices = [momentum, ema, levels, rsi, candle];
  const sqqqScore = choices.filter((c) => c === 'sqqq').length;
  const tqqqScore = choices.filter((c) => c === 'tqqq').length;

  let recommendedAsset: LiveEntryAnalysis['recommendedAsset'] = 'NEUTRAL';
  let confidence = 50;
  if (sqqqScore > tqqqScore) {
    recommendedAsset = 'SQQQ';
    confidence = Math.round((sqqqScore / 5) * 100);
  } else if (tqqqScore > sqqqScore) {
    recommendedAsset = 'TQQQ';
    confidence = Math.round((tqqqScore / 5) * 100);
  }

  return {
    analyzedDate: lastBar.date,
    isToday: lastBar.date === nyToday,
    nyToday,
    qqqPrice,
    sqqqPrice,
    tqqqPrice,
    indicators: {
      momentumPct,
      ema8,
      ema21,
      rsi14,
      dayChangePct,
      rangePct,
    },
    checklist: {
      momentum,
      ema,
      levels,
      rsi,
      candle,
    },
    recommendedAsset,
    sqqqScore,
    tqqqScore,
    confidence,
    source,
    syncedAt: new Date().toISOString(),
  };
}
