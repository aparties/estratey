'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  ShieldAlert,
  Database,
  ExternalLink,
  Info,
  CheckCircle2,
  Clock,
  Sliders,
  Play,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Percent,
  Layers,
  ArrowRight,
  Award,
  Zap,
  Activity,
  Compass,
  ArrowUpRight,
  ArrowDownRight,
  Bell,
  Target,
  Crosshair,
  Filter,
  X,
  Octagon,
  Eye,
  Crosshair as CrosshairIcon
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
  ComposedChart,
  Line,
  Legend,
  ReferenceLine,
  ReferenceArea
} from 'recharts';
import initialTradesData from '@/data/backtest_result.json';
import qqqBarsData from '@/data/qqq_bars.json';
import { StrategyTrade, StrategyMetrics, UpcomingSignal, LiveEntryAnalysis } from '@/lib/types';
import { getNextOpexCycle } from '@/lib/opex';
import MonthlyPlanSection from '@/components/MonthlyPlanSection';

export default function DashboardPage() {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'simulator' | 'signal' | 'plan' | 'chart' | 'gauss' | 'yearly' | 'seasonality' | 'regimes' | 'trades'>('chart');

  // Chart TradingView filters state
  const [chartYearFilter, setChartYearFilter] = useState<string>('2025-2026');
  const [chartOutcomeFilter, setChartOutcomeFilter] = useState<'all' | 'target' | 'stop' | 'opex'>('all');
  const [chartAssetFilter, setChartAssetFilter] = useState<'all' | 'TQQQ' | 'SQQQ'>('all');
  const [selectedChartTradeId, setSelectedChartTradeId] = useState<number | null>(null);

  // Simulator parameters
  const [initialCapital, setInitialCapital] = useState<number>(10000);
  const [startYear, setStartYear] = useState<number>(2020);
  const [mode, setMode] = useState<'reversal' | 'momentum'>('reversal');
  const [stopLossPct, setStopLossPct] = useState<number>(10); // 10%
  const [takeProfitPct, setTakeProfitPct] = useState<number>(25); // 25%
  const [compounding, setCompounding] = useState<boolean>(true);

  // Month filter selection: when selected, all top metrics and detail focus on this month
  const [selectedTradeId, setSelectedTradeId] = useState<number | null>(null);

  // Next entry trade override (for testing order parameters on SQQQ vs TQQQ)
  const [nextTradeAsset, setNextTradeAsset] = useState<'SQQQ' | 'TQQQ'>('SQQQ');

  // Decision checklist criteria state (TQQQ vs SQQQ)
  const [checkMomentum, setCheckMomentum] = useState<'sqqq' | 'tqqq' | 'neutral'>('sqqq');
  const [checkEMA, setCheckEMA] = useState<'sqqq' | 'tqqq' | 'neutral'>('sqqq');
  const [checkLevels, setCheckLevels] = useState<'sqqq' | 'tqqq' | 'neutral'>('sqqq');
  const [checkRSI, setCheckRSI] = useState<'sqqq' | 'tqqq' | 'neutral'>('sqqq');
  const [checkCandle, setCheckCandle] = useState<'sqqq' | 'tqqq' | 'neutral'>('sqqq');

  // Table filters
  const [filterYear, setFilterYear] = useState<string>('ALL');
  const [filterAsset, setFilterAsset] = useState<string>('ALL');
  const [filterOutcome, setFilterOutcome] = useState<string>('ALL');
  const [showTheory, setShowTheory] = useState<boolean>(true);

  // Live DB status & Entry Analysis
  const [dbStatus, setDbStatus] = useState<{ connected: boolean; latencyMs: number; host: string }>({
    connected: true,
    latencyMs: 142,
    host: 'ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech',
  });
  const [isRefreshingDb, setIsRefreshingDb] = useState<boolean>(false);
  const [liveAnalysis, setLiveAnalysis] = useState<LiveEntryAnalysis | null>(null);
  const [isRefreshingAnalysis, setIsRefreshingAnalysis] = useState<boolean>(false);

  const applyAnalysis = (analysis: LiveEntryAnalysis) => {
    setLiveAnalysis(analysis);
    setCheckMomentum(analysis.checklist.momentum);
    setCheckEMA(analysis.checklist.ema);
    setCheckLevels(analysis.checklist.levels);
    setCheckRSI(analysis.checklist.rsi);
    setCheckCandle(analysis.checklist.candle);
    if (analysis.recommendedAsset === 'SQQQ' || analysis.recommendedAsset === 'TQQQ') {
      setNextTradeAsset(analysis.recommendedAsset);
    }
  };

  // Fetch live signal, entry analysis & db status on mount
  useEffect(() => {
    fetch('/api/signals')
      .then(r => r.json())
      .then(d => {
        if (d.dbStatus) setDbStatus(d.dbStatus);
        if (d.analysis) applyAnalysis(d.analysis);
      })
      .catch(() => { });
  }, []);

  const refreshAnalysis = async () => {
    setIsRefreshingAnalysis(true);
    try {
      const res = await fetch('/api/signals?force=true');
      const data = await res.json();
      if (data.dbStatus) setDbStatus(data.dbStatus);
      if (data.analysis) applyAnalysis(data.analysis);
    } catch (e) {
      console.error(e);
    } finally {
      setIsRefreshingAnalysis(false);
    }
  };

  const refreshDb = async () => {
    setIsRefreshingDb(true);
    try {
      const res = await fetch('/api/signals');
      const data = await res.json();
      if (data.dbStatus) setDbStatus(data.dbStatus);
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => setIsRefreshingDb(false), 500);
    }
  };

  // Raw trades from backtest
  const rawTrades: StrategyTrade[] = (initialTradesData as any).trades || [];

  // Dynamic simulation calculation when sliders change
  const simulation = useMemo(() => {
    let currentBalance = initialCapital;
    const computedTrades: StrategyTrade[] = [];

    // Filter rawTrades to only simulate from selected startYear onwards
    const tradesToSimulate = rawTrades.filter(raw => raw.year >= startYear);

    tradesToSimulate.forEach(raw => {
      // Determine asset based on mode
      let asset = raw.asset;
      if (mode === 'momentum') {
        asset = raw.asset === 'SQQQ' ? 'TQQQ' : 'SQQQ';
      }

      // Check return based on SL and TP
      let finalReturnPct = raw.returnPct;
      let exitReason = raw.exitReason;

      // In momentum mode, invert base return direction
      if (mode === 'momentum') {
        finalReturnPct = -finalReturnPct;
      }

      // Apply Stop Loss
      if (stopLossPct > 0 && finalReturnPct <= -stopLossPct) {
        finalReturnPct = -stopLossPct;
        exitReason = `Stop Loss (-${stopLossPct}%)`;
      }

      // Apply Take Profit
      if (takeProfitPct > 0 && finalReturnPct >= takeProfitPct) {
        finalReturnPct = takeProfitPct;
        exitReason = `Take Profit (+${takeProfitPct}%)`;
      }

      const tradeCap = compounding ? currentBalance : initialCapital;
      const shares = Math.max(1, Math.floor(tradeCap / raw.entryPrice));
      const invested = shares * raw.entryPrice;
      const pnl = invested * (finalReturnPct / 100);

      const startBalanceOfTrade = currentBalance;
      currentBalance = compounding ? (currentBalance + pnl) : (currentBalance + pnl);

      computedTrades.push({
        ...raw,
        asset,
        returnPct: Number(finalReturnPct.toFixed(2)),
        exitReason,
        shares,
        invested: Number(invested.toFixed(2)),
        pnl: Number(pnl.toFixed(2)),
        balance: Number(currentBalance.toFixed(2)),
        // Additional field for pre-trade balance
        ...({ preBalance: Number(startBalanceOfTrade.toFixed(2)) } as any)
      });
    });

    const winning = computedTrades.filter(t => t.pnl > 0);
    const losing = computedTrades.filter(t => t.pnl < 0);
    const totalTrades = computedTrades.length;
    const winRate = totalTrades > 0 ? (winning.length / totalTrades) * 100 : 0;
    const totalPnl = currentBalance - initialCapital;
    const totalReturnPct = ((currentBalance - initialCapital) / initialCapital) * 100;

    const grossProfit = winning.reduce((acc, t) => acc + t.pnl, 0);
    const grossLoss = Math.abs(losing.reduce((acc, t) => acc + t.pnl, 0));
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? 999 : 0);

    let peak = initialCapital;
    let maxDrawdown = 0;
    let maxDrawdownPct = 0;
    computedTrades.forEach(t => {
      if (t.balance > peak) peak = t.balance;
      const dd = peak - t.balance;
      const ddPct = (dd / peak) * 100;
      if (dd > maxDrawdown) maxDrawdown = dd;
      if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
    });

    return {
      trades: computedTrades,
      metrics: {
        initialCapital,
        finalCapital: Number(currentBalance.toFixed(2)),
        totalReturnPct: Number(totalReturnPct.toFixed(2)),
        totalPnl: Number(totalPnl.toFixed(2)),
        totalTrades,
        winningTrades: winning.length,
        losingTrades: losing.length,
        winRate: Number(winRate.toFixed(2)),
        profitFactor: Number(profitFactor.toFixed(2)),
        maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
        grossProfit: Number(grossProfit.toFixed(2)),
        grossLoss: Number(grossLoss.toFixed(2)),
      }
    };
  }, [rawTrades, initialCapital, startYear, mode, stopLossPct, takeProfitPct, compounding]);

  // Selected trade for isolated monthly metrics
  const selectedTrade = useMemo(() => {
    if (selectedTradeId === null) return null;
    return simulation.trades.find(t => t.id === selectedTradeId) || null;
  }, [simulation.trades, selectedTradeId]);

  // Chart data for equity curve
  const chartData = useMemo(() => {
    const data = [
      { date: 'Inicio', balance: initialCapital, month: 'Inicial', pnl: 0, id: 0 }
    ];
    simulation.trades.forEach(t => {
      data.push({
        date: t.entryDate,
        balance: t.balance,
        month: t.monthName,
        pnl: t.pnl,
        id: t.id
      });
    });
    return data;
  }, [simulation.trades, initialCapital]);

  // 1. GAUSSIAN DISTRIBUTION (CAMPANA DE GAUSS) CALCULATION
  const gaussianData = useMemo(() => {
    const returns = simulation.trades.map(t => t.returnPct);
    if (returns.length === 0) {
      return { bins: [], mean: 0, std: 0, skewness: 0, var95: 0, totalTrades: 0 };
    }

    const n = returns.length;
    const mean = returns.reduce((a, b) => a + b, 0) / n;
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (n - 1);
    const std = Math.sqrt(variance);

    // Skewness
    const skewness = (returns.reduce((a, b) => a + Math.pow((b - mean) / std, 3), 0) * n) / ((n - 1) * (n - 2));

    // Value at Risk (VaR 95% Paramétrico)
    const var95 = mean - 1.645 * std;

    // Define explicit non-overlapping bins (step 2.5%) so negative and positive returns never mix at 0%
    const step = 2.5;
    const rawMin = Math.min(...returns, -10);
    const rawMax = Math.max(...returns, 25);
    const minBin = Math.floor(rawMin / step) * step;
    const maxBin = Math.floor(rawMax / step) * step;
    const bins = [];

    for (let binMin = minBin; binMin <= maxBin; binMin += step) {
      const binMax = binMin + step;
      const isLast = binMin + step > maxBin;
      const count = returns.filter(r => r >= binMin && (isLast ? r <= binMax : r < binMax)).length;

      // Theoretical Normal PDF value evaluated at bin midpoint, scaled to trade count
      const mid = (binMin + binMax) / 2;
      const z = std > 0 ? (mid - mean) / std : 0;
      const pdf = std > 0 ? (1 / (std * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * z * z) : 0;
      const theoreticalGauss = Number((pdf * step * n).toFixed(1));

      const fmt = (v: number) => `${v > 0 ? '+' : ''}${Number.isInteger(v) ? v : v.toFixed(1)}%`;

      bins.push({
        range: `${fmt(binMin)} a ${fmt(binMax)}`,
        shortRange: `${binMin > 0 ? '+' : ''}${Number.isInteger(binMin) ? binMin : binMin.toFixed(1)}%`,
        xValue: mid,
        isNegative: binMax <= 0,
        frecuenciaReal: count,
        campanaGauss: theoreticalGauss,
        pctTotal: Number(((count / n) * 100).toFixed(1))
      });
    }

    return {
      bins,
      mean: Number(mean.toFixed(2)),
      std: Number(std.toFixed(2)),
      skewness: Number(skewness.toFixed(2)),
      var95: Number(var95.toFixed(2)),
      totalTrades: n
    };
  }, [simulation.trades]);

  // 2. UPCOMING ORDER PARAMETERS CALCULATOR (PRÓXIMA ENTRADA)
  const nextOrderParams = useMemo(() => {
    const opexCycle = getNextOpexCycle(liveAnalysis?.nyToday);
    const targetOpex = opexCycle.targetOpexLabel;
    const entryWindow = opexCycle.entryWindowLabel;
    const exitDate = `${opexCycle.targetOpexLabel} (15:50 EST antes del cierre)`;

    // Live reference prices when available
    const estPrice = nextTradeAsset === 'SQQQ'
      ? (liveAnalysis?.sqqqPrice || 8.50)
      : (liveAnalysis?.tqqqPrice || 48.85);
    const shares = Math.max(1, Math.floor(initialCapital / estPrice));
    const totalInvested = shares * estPrice;

    // Stop Loss and Take Profit
    const slPrice = Number((estPrice * (1 - stopLossPct / 100)).toFixed(2));
    const tpPrice = Number((estPrice * (1 + takeProfitPct / 100)).toFixed(2));

    const maxLossDollars = Number((shares * (estPrice - slPrice)).toFixed(2));
    const targetProfitDollars = Number((shares * (tpPrice - estPrice)).toFixed(2));
    const riskRewardRatio = (targetProfitDollars / maxLossDollars).toFixed(2);

    return {
      asset: nextTradeAsset,
      cycleLabel: opexCycle.cycleLabel,
      entryStartLabel: opexCycle.entryStartLabel,
      opexShortLabel: opexCycle.opexShortLabel,
      targetOpex,
      entryWindow,
      exitDate,
      estPrice,
      shares,
      totalInvested: Number(totalInvested.toFixed(2)),
      slPrice,
      tpPrice,
      stopLossPct,
      takeProfitPct,
      maxLossDollars,
      targetProfitDollars,
      riskRewardRatio,
    };
  }, [nextTradeAsset, initialCapital, stopLossPct, takeProfitPct, liveAnalysis]);

  // Decision Checklist Evaluation Score
  const checklistEvaluation = useMemo(() => {
    let sqqqScore = 0;
    let tqqqScore = 0;

    if (checkMomentum === 'sqqq') sqqqScore++;
    else if (checkMomentum === 'tqqq') tqqqScore++;

    if (checkEMA === 'sqqq') sqqqScore++;
    else if (checkEMA === 'tqqq') tqqqScore++;

    if (checkLevels === 'sqqq') sqqqScore++;
    else if (checkLevels === 'tqqq') tqqqScore++;

    if (checkRSI === 'sqqq') sqqqScore++;
    else if (checkRSI === 'tqqq') tqqqScore++;

    if (checkCandle === 'sqqq') sqqqScore++;
    else if (checkCandle === 'tqqq') tqqqScore++;

    const total = 5;
    let recommended: 'SQQQ' | 'TQQQ' | 'NEUTRAL' = 'NEUTRAL';
    let confidence = 50;

    if (sqqqScore > tqqqScore) {
      recommended = 'SQQQ';
      confidence = Math.round((sqqqScore / total) * 100);
    } else if (tqqqScore > sqqqScore) {
      recommended = 'TQQQ';
      confidence = Math.round((tqqqScore / total) * 100);
    }

    return { sqqqScore, tqqqScore, recommended, confidence };
  }, [checkMomentum, checkEMA, checkLevels, checkRSI, checkCandle]);

  // TradingView Style Chart Data computation
  const { chartTimelineData, chartFilteredTrades, chartStats } = useMemo(() => {
    // 1. Filter trades based on outcome & asset & year
    const tradesInScope = simulation.trades.filter(t => {
      // Asset filter
      if (chartAssetFilter !== 'all' && t.asset !== chartAssetFilter) return false;

      // Outcome filter
      const isTarget = t.exitReason.toLowerCase().includes('take profit') || t.exitReason.toLowerCase().includes('target') || t.returnPct >= 20;
      const isStop = t.exitReason.toLowerCase().includes('stop');
      const isOpex = t.exitReason.toLowerCase().includes('vencimiento') || t.exitReason.toLowerCase().includes('opex');

      if (chartOutcomeFilter === 'target' && !isTarget) return false;
      if (chartOutcomeFilter === 'stop' && !isStop) return false;
      if (chartOutcomeFilter === 'opex' && !isOpex) return false;

      // Year filter
      if (chartYearFilter === '2025-2026') {
        if (t.year < 2025) return false;
      } else if (chartYearFilter !== 'all') {
        if (t.year.toString() !== chartYearFilter) return false;
      }

      return true;
    });

    // 2. Maps for quick lookup by date
    const entryMap = new Map<string, StrategyTrade>();
    const exitMap = new Map<string, StrategyTrade>();
    tradesInScope.forEach(t => {
      entryMap.set(t.entryDate, t);
      exitMap.set(t.exitDate, t);
    });

    // 3. Filter bars
    let bars = qqqBarsData;
    if (chartYearFilter === '2025-2026') {
      bars = bars.filter(b => b.date >= '2025-01-01');
    } else if (chartYearFilter !== 'all') {
      bars = bars.filter(b => b.date.startsWith(chartYearFilter));
    }

    // 4. Build timeline data
    const timeline = bars.map(b => {
      const entryTrade = entryMap.get(b.date);
      const exitTrade = exitMap.get(b.date);
      const isTarget = exitTrade ? (exitTrade.exitReason.toLowerCase().includes('take profit') || exitTrade.returnPct >= 20) : false;
      const isStop = exitTrade ? exitTrade.exitReason.toLowerCase().includes('stop') : false;
      const isOpex = exitTrade ? (!isTarget && !isStop) : false;
      const exitType = isTarget ? 'target' : isStop ? 'stop' : (isOpex ? 'opex' : undefined);

      return {
        date: b.date,
        close: b.close,
        entryTrade,
        entryPrice: entryTrade ? entryTrade.qqqEntryPrice : undefined,
        exitTrade,
        exitPrice: exitTrade ? exitTrade.qqqExitPrice : undefined,
        exitType,
        tradeReturn: exitTrade ? exitTrade.returnPct : undefined,
        tradePnl: exitTrade ? exitTrade.pnl : undefined,
      };
    });

    // 5. Calculate summary stats for the filtered period
    const totalTrades = tradesInScope.length;
    const targetCount = tradesInScope.filter(t => t.exitReason.toLowerCase().includes('take profit') || t.returnPct >= 20).length;
    const stopCount = tradesInScope.filter(t => t.exitReason.toLowerCase().includes('stop')).length;
    const opexCount = totalTrades - targetCount - stopCount;
    const wins = tradesInScope.filter(t => t.returnPct > 0).length;
    const totalPnl = tradesInScope.reduce((sum, t) => sum + t.pnl, 0);

    return {
      chartTimelineData: timeline,
      chartFilteredTrades: tradesInScope,
      chartStats: {
        totalTrades,
        targetCount,
        stopCount,
        opexCount,
        targetPct: totalTrades > 0 ? ((targetCount / totalTrades) * 100).toFixed(1) : '0',
        stopPct: totalTrades > 0 ? ((stopCount / totalTrades) * 100).toFixed(1) : '0',
        opexPct: totalTrades > 0 ? ((opexCount / totalTrades) * 100).toFixed(1) : '0',
        winRate: totalTrades > 0 ? ((wins / totalTrades) * 100).toFixed(1) : '0',
        totalPnl,
      }
    };
  }, [simulation.trades, chartYearFilter, chartOutcomeFilter, chartAssetFilter]);

  const selectedChartTrade = useMemo(() => {
    if (!selectedChartTradeId) return null;
    return simulation.trades.find(t => t.id === selectedChartTradeId) || null;
  }, [simulation.trades, selectedChartTradeId]);

  // 3. Yearly Performance Breakdown Calculation
  const yearlyStats = useMemo(() => {
    const map = new Map<number, {
      year: number;
      trades: StrategyTrade[];
      pnl: number;
      wins: number;
      losses: number;
      tqqqCount: number;
      sqqqCount: number;
      bestTradePnl: number;
      worstTradePnl: number;
      context: string;
      regime: 'Bajista' | 'Alcista' | 'Lateral';
    }>();

    const contexts: Record<number, { context: string; regime: 'Bajista' | 'Alcista' | 'Lateral' }> = {
      2020: { context: 'Crash Pandemia & Recuperación V', regime: 'Alcista' },
      2021: { context: 'Bull Market Tecnológico Exuberante', regime: 'Alcista' },
      2022: { context: 'Bear Market Inflación (-35% Nasdaq)', regime: 'Bajista' },
      2023: { context: 'Recuperación & Inicio Boom IA', regime: 'Alcista' },
      2024: { context: 'Máximos Históricos & Rotación Tech', regime: 'Alcista' },
      2025: { context: 'Rango y Consolidación Macro', regime: 'Lateral' },
      2026: { context: 'Transición & Madurez de Ciclo', regime: 'Lateral' },
    };

    simulation.trades.forEach(t => {
      if (!map.has(t.year)) {
        const info = contexts[t.year] || { context: 'Mercado General', regime: 'Lateral' };
        map.set(t.year, {
          year: t.year,
          trades: [],
          pnl: 0,
          wins: 0,
          losses: 0,
          tqqqCount: 0,
          sqqqCount: 0,
          bestTradePnl: -Infinity,
          worstTradePnl: Infinity,
          context: info.context,
          regime: info.regime,
        });
      }
      const entry = map.get(t.year)!;
      entry.trades.push(t);
      entry.pnl += t.pnl;
      if (t.pnl > 0) entry.wins++;
      if (t.pnl < 0) entry.losses++;
      if (t.asset === 'TQQQ') entry.tqqqCount++;
      else entry.sqqqCount++;
      if (t.pnl > entry.bestTradePnl) entry.bestTradePnl = t.pnl;
      if (t.pnl < entry.worstTradePnl) entry.worstTradePnl = t.pnl;
    });

    return Array.from(map.values()).sort((a, b) => a.year - b.year).map(y => {
      const total = y.trades.length;
      const winRate = total > 0 ? (y.wins / total) * 100 : 0;
      const returnPct = (y.pnl / initialCapital) * 100;
      return {
        ...y,
        total,
        winRate: Number(winRate.toFixed(1)),
        returnPct: Number(returnPct.toFixed(1)),
        pnl: Number(y.pnl.toFixed(2)),
      };
    });
  }, [simulation.trades, initialCapital]);

  // 4. Monthly Seasonality (Enero a Diciembre)
  const monthlySeasonality = useMemo(() => {
    const monthNames = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];

    const stats = monthNames.map((name, idx) => ({
      monthIndex: idx + 1,
      name,
      shortName: name.slice(0, 3),
      tradesCount: 0,
      wins: 0,
      losses: 0,
      totalPnl: 0,
      avgPnl: 0,
      totalReturnPct: 0,
      avgReturnPct: 0,
      winRate: 0,
    }));

    simulation.trades.forEach(t => {
      const item = stats[t.month - 1];
      item.tradesCount++;
      if (t.pnl > 0) item.wins++;
      if (t.pnl < 0) item.losses++;
      item.totalPnl += t.pnl;
      item.totalReturnPct += t.returnPct;
    });

    stats.forEach(s => {
      s.winRate = s.tradesCount > 0 ? Number(((s.wins / s.tradesCount) * 100).toFixed(1)) : 0;
      s.avgPnl = s.tradesCount > 0 ? Number((s.totalPnl / s.tradesCount).toFixed(2)) : 0;
      s.avgReturnPct = s.tradesCount > 0 ? Number((s.totalReturnPct / s.tradesCount).toFixed(2)) : 0;
      s.totalPnl = Number(s.totalPnl.toFixed(2));
    });

    return stats;
  }, [simulation.trades]);

  const rankedMonths = useMemo(() => {
    return [...monthlySeasonality].sort((a, b) => b.totalPnl - a.totalPnl);
  }, [monthlySeasonality]);

  // 5. Market Regime Analysis
  const regimeAnalysis = useMemo(() => {
    const regimes: Record<'Bajista' | 'Alcista' | 'Lateral', {
      name: string;
      label: string;
      icon: string;
      description: string;
      years: string;
      trades: StrategyTrade[];
      pnl: number;
      wins: number;
      losses: number;
      tqqqTrades: number;
      sqqqTrades: number;
      bestTrade: StrategyTrade | null;
      verdict: string;
    }> = {
      Bajista: {
        name: 'Mercado Bajista',
        label: 'Bear Market',
        icon: '🐻',
        description: 'Caídas prolongadas y correcciones severas del Nasdaq-100 (como el mercado bajista de 2022 con -35% en QQQ).',
        years: '2022',
        trades: [],
        pnl: 0,
        wins: 0,
        losses: 0,
        tqqqTrades: 0,
        sqqqTrades: 0,
        bestTrade: null,
        verdict: 'ALTAMENTE RENTABLE: Los rebotes hacia el día 8 fallan con rapidez, permitiendo que SQQQ capture desplomes masivos hacia el vencimiento, y los rebotes de sobreventa extrema en TQQQ generan ganancias rápidas del +25%.'
      },
      Alcista: {
        name: 'Mercado Alcista',
        label: 'Bull Market',
        icon: '🐂',
        description: 'Rallys sostenidos y expansión de múltiplos tecnológicos (como 2021, 2023 y 2024 en el boom de IA).',
        years: '2020, 2021, 2023, 2024',
        trades: [],
        pnl: 0,
        wins: 0,
        losses: 0,
        tqqqTrades: 0,
        sqqqTrades: 0,
        bestTrade: null,
        verdict: 'MUY RENTABLE CON VOLATILIDAD: Excelente rendimiento en años con retrocesos saludables (2024 acumuló +$6.7k). Sin embargo, en tramos alcistas parabólicos sin pausa, SQQQ puede activar el Stop Loss del 10%.'
      },
      Lateral: {
        name: 'Mercado Lateral / Rango',
        label: 'Sideways / Range',
        icon: '⚖️',
        description: 'Mercados sin tendencia clara, oscilaciones erráticas y compresión de volatilidad (como 2025 y 2026).',
        years: '2025, 2026',
        trades: [],
        pnl: 0,
        wins: 0,
        losses: 0,
        tqqqTrades: 0,
        sqqqTrades: 0,
        bestTrade: null,
        verdict: 'DESEMPEÑO MODERADO: En rangos estrechos, los movimientos no siempre alcanzan el Take Profit del 20-25%. Se recomienda ajustar el Take Profit a 12-15% para asegurar beneficios antes del vencimiento.'
      }
    };

    yearlyStats.forEach(y => {
      const reg = regimes[y.regime];
      y.trades.forEach(t => {
        reg.trades.push(t);
        reg.pnl += t.pnl;
        if (t.pnl > 0) reg.wins++;
        if (t.pnl < 0) reg.losses++;
        if (t.asset === 'TQQQ') reg.tqqqTrades++;
        else reg.sqqqTrades++;
        if (!reg.bestTrade || t.pnl > reg.bestTrade.pnl) {
          reg.bestTrade = t;
        }
      });
    });

    return Object.values(regimes).map(r => {
      const total = r.trades.length;
      const winRate = total > 0 ? (r.wins / total) * 100 : 0;
      return {
        ...r,
        total,
        winRate: Number(winRate.toFixed(1)),
        pnl: Number(r.pnl.toFixed(2)),
      };
    });
  }, [yearlyStats]);

  // Filtered trades for table
  const filteredTrades = useMemo(() => {
    return simulation.trades.filter(t => {
      if (selectedTradeId !== null && t.id !== selectedTradeId) return false;
      if (filterYear !== 'ALL' && t.year.toString() !== filterYear) return false;
      if (filterAsset !== 'ALL' && t.asset !== filterAsset) return false;
      if (filterOutcome === 'WIN' && t.pnl <= 0) return false;
      if (filterOutcome === 'LOSS' && t.pnl >= 0) return false;
      return true;
    });
  }, [simulation.trades, selectedTradeId, filterYear, filterAsset, filterOutcome]);

  const years = useMemo(() => {
    const ySet = new Set(rawTrades.map(t => t.year.toString()));
    return Array.from(ySet).sort();
  }, [rawTrades]);

  // Custom Dot renderer for TradingView style chart
  const renderCustomChartDot = (props: any) => {
    const { cx, cy, payload } = props;
    if (!cx || !cy || !payload) return null;

    // 1. Entry Marker (Blue / Rose Triangle like TradingView "Long +1")
    if (payload.entryTrade) {
      const isTqqq = payload.entryTrade.asset === 'TQQQ';
      const color = isTqqq ? '#38bdf8' : '#fb7185';
      const isSelected = selectedChartTradeId === payload.entryTrade.id;
      return (
        <g
          key={`entry-${payload.date}`}
          transform={`translate(${cx},${cy})`}
          className="cursor-pointer"
          onClick={() => setSelectedChartTradeId(payload.entryTrade.id)}
        >
          <circle r={isSelected ? 6 : 4} fill={color} stroke="#0f172a" strokeWidth="1.5" />
          <path d="M 0 -7 L -5 -16 L 5 -16 Z" fill={color} stroke="#0f172a" strokeWidth="1" />
          <text y="-20" textAnchor="middle" fill={color} fontSize="8" fontWeight="bold" fontFamily="monospace">
            {payload.entryTrade.asset}
          </text>
        </g>
      );
    }

    // 2. Exit Marker (Target, Stop, Opex)
    if (payload.exitTrade) {
      const isTarget = payload.exitType === 'target';
      const isStop = payload.exitType === 'stop';
      const color = isTarget ? '#10b981' : isStop ? '#f43f5e' : '#a855f7';
      const isSelected = selectedChartTradeId === payload.exitTrade.id;
      const textLabel = isTarget ? '🎯TP' : isStop ? '🛑SL' : '⏰OPEX';

      return (
        <g
          key={`exit-${payload.date}`}
          transform={`translate(${cx},${cy})`}
          className="cursor-pointer"
          onClick={() => setSelectedChartTradeId(payload.exitTrade.id)}
        >
          <circle r={isSelected ? 6 : 4} fill={color} stroke="#0f172a" strokeWidth="1.5" />
          <path d="M 0 7 L -5 16 L 5 16 Z" fill={color} stroke="#0f172a" strokeWidth="1" />
          <text y="26" textAnchor="middle" fill={color} fontSize="8" fontWeight="bold" fontFamily="monospace">
            {textLabel}
          </text>
        </g>
      );
    }

    return null;
  };

  // Custom Tooltip for TradingView chart
  const renderChartTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="rounded-xl border border-slate-700 bg-slate-900/95 p-3.5 shadow-2xl backdrop-blur-md text-xs space-y-2 min-w-[240px]">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-mono text-slate-400 font-bold">{data.date}</span>
            <span className="font-mono font-black text-white text-sm">${data.close?.toFixed(2)} QQQ</span>
          </div>

          {data.entryTrade && (
            <div className="p-2 rounded-lg bg-sky-950/60 border border-sky-500/40 text-[11px] space-y-1">
              <div className="flex items-center justify-between text-sky-400 font-bold">
                <span>🔵 ENTRADA: {data.entryTrade.asset}</span>
                <span>${data.entryTrade.qqqEntryPrice?.toFixed(2)}</span>
              </div>
              <p className="text-slate-300 text-[10px]">
                {data.entryTrade.monthName} — Precio ETF: ${data.entryTrade.entryPrice?.toFixed(2)}
              </p>
            </div>
          )}

          {data.exitTrade && (
            <div className={`p-2 rounded-lg border text-[11px] space-y-1 ${
              data.exitType === 'target' 
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' 
                : data.exitType === 'stop' 
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-300' 
                  : 'bg-purple-950/60 border-purple-500/40 text-purple-300'
            }`}>
              <div className="flex items-center justify-between font-bold">
                <span>
                  {data.exitType === 'target' && '🎯 SALIDA POR TARGET (+25%)'}
                  {data.exitType === 'stop' && '🛑 SALIDA POR STOP LOSS (-10%)'}
                  {data.exitType === 'opex' && '⏰ CIERRE POR OPEX (Vencimiento)'}
                </span>
                <span className="text-xs font-mono">{data.tradeReturn > 0 ? '+' : ''}{data.tradeReturn}%</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-300">
                <span>QQQ: ${data.exitTrade.qqqExitPrice?.toFixed(2)}</span>
                <span className="font-bold text-white">${data.tradePnl > 0 ? '+' : ''}${data.tradePnl?.toLocaleString()} USD</span>
              </div>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            {/* Minimalist Emblem Icon */}
            <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shadow-lg shadow-black/40 overflow-hidden shrink-0">
              <svg viewBox="0 0 64 64" className="w-8 h-8">
                <defs>
                  <linearGradient id="bullHGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#34d399"/>
                    <stop offset="100%" stopColor="#059669"/>
                  </linearGradient>
                  <linearGradient id="bearHGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fb7185"/>
                    <stop offset="100%" stopColor="#e11d48"/>
                  </linearGradient>
                </defs>
                <path d="M 18 28 L 32 14 L 46 28 L 40.5 28 L 32 19.5 L 23.5 28 Z" fill="url(#bullHGrad)"/>
                <circle cx="32" cy="32" r="2.5" fill="#f8fafc" opacity="0.9"/>
                <path d="M 18 36 L 32 50 L 46 36 L 40.5 36 L 32 44.5 L 23.5 36 Z" fill="url(#bearHGrad)"/>
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black text-white tracking-wider flex items-center gap-1 font-mono">
                  <span>OPEX</span>
                  <span className="text-emerald-400">·8</span>
                </h1>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 border border-slate-800 font-mono">
                  TQQQ &amp; SQQQ
                </span>
                <span className="hidden sm:inline-block text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Hyenuk Chu (STA)
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Estrategia Cuantitativa · 8 Días de Vencimientos Mensuales
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Neon DB Badge */}
            <div
              onClick={refreshDb}
              title="Click para testear conexión en vivo con Neon PostgreSQL"
              className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/80 hover:border-slate-600 transition cursor-pointer"
            >
              <Database className={`w-3.5 h-3.5 ${dbStatus.connected ? 'text-emerald-400' : 'text-rose-400'} ${isRefreshingDb ? 'animate-spin' : ''}`} />
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="text-slate-300 font-medium">Neon PostgreSQL</span>
                <span className="text-[10px] text-slate-500">({dbStatus.latencyMs}ms)</span>
              </div>
            </div>

            {/* Vercel Status Badge */}
            <div className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/80 text-slate-300">
              <span className="text-slate-400 font-mono text-[10px]">▲ Vercel Ready</span>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Sub-header Tabs (Text-only, no horizontal scrollbar) */}
      <div className="border-b border-slate-800 bg-slate-900/60 sticky top-[65px] z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => setActiveTab('simulator')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'simulator'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Simulador
          </button>

          <button
            onClick={() => setActiveTab('signal')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'signal'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Próxima Entrada
          </button>

          <button
            onClick={() => setActiveTab('plan')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'plan'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Plan Mensual ($10k)
          </button>

          <button
            onClick={() => setActiveTab('chart')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'chart'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Gráfico Entradas y Salidas
          </button>

          <button
            onClick={() => setActiveTab('gauss')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'gauss'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Campana de Gauss
          </button>

          <button
            onClick={() => setActiveTab('yearly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'yearly'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Rendimiento Anual
          </button>

          <button
            onClick={() => setActiveTab('seasonality')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'seasonality'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Estacionalidad
          </button>

          <button
            onClick={() => setActiveTab('regimes')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'regimes'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Régimen de Mercado
          </button>

          <button
            onClick={() => setActiveTab('trades')}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition ${activeTab === 'trades'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
          >
            Registro de Trades
          </button>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* Selected Month Filter Banner & Indicator */}
        {selectedTrade ? (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Estadísticas Filtradas por Mes Seleccionado:
                  </span>
                  <span className="px-2 py-0.5 rounded text-xs font-black bg-emerald-500 text-slate-950">
                    {selectedTrade.monthName} ({selectedTrade.year})
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Mostrando únicamente las métricas de este ciclo mensual en {selectedTrade.year} | Activo: <strong>{selectedTrade.asset}</strong> | Motivo de Salida: <em>{selectedTrade.exitReason}</em>
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedTradeId(null)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition self-start sm:self-center"
            >
              <X className="w-3.5 h-3.5 text-rose-400" />
              <span>Ver Todo el Histórico</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-900/40 border border-slate-800/80 text-xs">
            <div className="flex items-center gap-2 text-slate-400">
              <Filter className="w-3.5 h-3.5 text-emerald-400" />
              <span>Selecciona un mes específico para aislar y ver sus resultados en su respectivo año:</span>
            </div>
            <select
              value={selectedTradeId || ''}
              onChange={e => setSelectedTradeId(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:outline-none focus:border-emerald-500"
            >
              <option value="">-- Todo el Histórico Global (82 meses) --</option>
              {simulation.trades.map(t => (
                <option key={t.id} value={t.id}>
                  {t.monthName} ({t.asset}) — {t.returnPct >= 0 ? '+' : ''}{t.returnPct}% ({t.pnl >= 0 ? '+' : ''}${t.pnl.toLocaleString()})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Dynamic Metrics Ribbon (Adapts when a single month is selected or global) */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {selectedTrade ? (
            <>
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Activo Operado</span>
                <span className={`text-lg sm:text-xl font-bold mt-1 block ${selectedTrade.asset === 'TQQQ' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {selectedTrade.asset} (3x)
                </span>
                <span className="text-[10px] text-slate-500">Ciclo {selectedTrade.monthName}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Precio Entrada</span>
                <span className="text-lg sm:text-xl font-bold text-white mt-1 block">
                  ${selectedTrade.entryPrice.toFixed(2)}
                </span>
                <span className="text-[10px] text-slate-500">{selectedTrade.entryDate}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Precio Salida</span>
                <span className="text-lg sm:text-xl font-bold text-white mt-1 block">
                  ${selectedTrade.exitPrice.toFixed(2)}
                </span>
                <span className="text-[10px] text-slate-500">{selectedTrade.exitDate}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Retorno del Mes</span>
                <span className={`text-lg sm:text-xl font-bold mt-1 block ${selectedTrade.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {selectedTrade.returnPct >= 0 ? '+' : ''}{selectedTrade.returnPct}%
                </span>
                <span className="text-[10px] text-slate-400">{selectedTrade.shares} acciones</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">PnL en Dólares ($)</span>
                <span className={`text-lg sm:text-xl font-bold mt-1 block ${selectedTrade.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {selectedTrade.pnl >= 0 ? '+' : ''}${selectedTrade.pnl.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500">Ganancia neta</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Saldo al Cierre</span>
                <span className="text-lg sm:text-xl font-bold text-white mt-1 block">
                  ${selectedTrade.balance.toLocaleString()}
                </span>
                <span className="text-[10px] text-emerald-500 font-medium font-sans">
                  {selectedTrade.exitReason}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Capital Inicial</span>
                <span className="text-lg sm:text-xl font-bold text-white mt-1 block">
                  ${simulation.metrics.initialCapital.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500">Base simulación</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Capital Final</span>
                <span className={`text-lg sm:text-xl font-bold mt-1 block ${simulation.metrics.finalCapital >= simulation.metrics.initialCapital ? 'text-emerald-400' : 'text-rose-400'}`}>
                  ${simulation.metrics.finalCapital.toLocaleString()}
                </span>
                <span className="text-[10px] text-emerald-500 font-medium">
                  {simulation.metrics.totalReturnPct > 0 ? '+' : ''}{simulation.metrics.totalReturnPct}%
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">PnL Total</span>
                <span className={`text-lg sm:text-xl font-bold mt-1 block ${simulation.metrics.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {simulation.metrics.totalPnl > 0 ? '+' : ''}${simulation.metrics.totalPnl.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500">Ganancia acumulada</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Tasa de Acierto</span>
                <span className="text-lg sm:text-xl font-bold text-white mt-1 block">
                  {simulation.metrics.winRate}%
                </span>
                <span className="text-[10px] text-slate-400">
                  {simulation.metrics.winningTrades}W / {simulation.metrics.losingTrades}L
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Profit Factor</span>
                <span className="text-lg sm:text-xl font-bold text-white mt-1 block">
                  {simulation.metrics.profitFactor}x
                </span>
                <span className="text-[10px] text-emerald-500 font-medium">Asimetría positiva</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 font-medium block">Max Drawdown</span>
                <span className="text-lg sm:text-xl font-bold text-rose-400 mt-1 block">
                  -{simulation.metrics.maxDrawdownPct}%
                </span>
                <span className="text-[10px] text-slate-500">Caída máx. de pico</span>
              </div>
            </>
          )}
        </section>

        {/* TAB 1: SIMULATOR & EQUITY CURVE */}
        {activeTab === 'simulator' && (
          <div className="space-y-6">
            {/* Strategy Overview Banner */}
            <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-5 shadow-xl relative overflow-hidden">
              <div className="absolute right-0 top-0 translate-x-12 -translate-y-8 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Fundamento de la Estrategia Analizada del Video
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                    El Efecto OPEX: Giro de Tendencia 8 Días Antes del Vencimiento Mensual
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Hyenuk Chu demuestra cómo la expiración mensual de opciones (el tercer viernes de cada mes) concentra flujos de rebalanceo y desmonte de coberturas. <strong>Aproximadamente 7 a 8 días hábiles antes del vencimiento</strong>, el mercado suele agotar el impulso y experimentar un <strong>giro de tendencia (reversión a la media)</strong>.
                  </p>
                </div>

                <button
                  onClick={() => setShowTheory(!showTheory)}
                  className="self-start lg:self-center flex items-center gap-2 text-xs font-medium px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
                >
                  <Info className="w-4 h-4 text-emerald-400" />
                  <span>{showTheory ? 'Ocultar Análisis Detallado' : 'Ver Reglas y Tesis del Video'}</span>
                  {showTheory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {showTheory && (
                <div className="mt-5 pt-5 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                      <Calendar className="w-4 h-4" />
                      <span>1. El Ciclo de 8 Días</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      El vencimiento mensual ocurre el 3er viernes. Contando 8 sesiones hacia atrás, los creadores de mercado ajustan sus deltas y gammas, produciendo retrocesos en mercados sobreextendidos o rebotes en mercados sobrevendidos.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-teal-400 font-semibold">
                      <Layers className="w-4 h-4" />
                      <span>2. Adaptación a TQQQ & SQQQ</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      En lugar de opciones sujetas a pérdida por Theta decay, operamos <strong>TQQQ (3x Bull)</strong> cuando QQQ llega sobrevendido, y <strong>SQQQ (3x Bear)</strong> cuando llega sobreextendido.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2 text-amber-400 font-semibold">
                      <ShieldAlert className="w-4 h-4" />
                      <span>3. Gestión de Salidas y Riesgo</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Salida en vencimiento (viernes OPEX). Incorporamos un <strong>Stop Loss de 10%</strong> y un <strong>Take Profit de 20-25%</strong> que corta pérdidas y toma utilidades asimétricas.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Interactive Parameter Simulator */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-white">Simulador Interactivo de Parámetros</h3>
                </div>
                <div className="text-xs text-slate-400 flex items-center gap-3">
                  <span>Ajusta capital y parámetros para evaluar el impacto en tiempo real</span>
                  <button
                    onClick={() => {
                      setInitialCapital(10000);
                      setMode('reversal');
                      setStopLossPct(10);
                      setTakeProfitPct(25);
                      setCompounding(true);
                      setSelectedTradeId(null);
                    }}
                    className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restablecer</span>
                  </button>
                </div>
              </div>

              {/* Capital Inicial Config Bar */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Capital Inicial de la Cuenta</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Modifica el saldo inicial para proyectar los rendimientos de la simulación
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm font-bold">$</span>
                    <input
                      type="number"
                      min="1000"
                      max="1000000"
                      step="500"
                      value={initialCapital}
                      onChange={e => {
                        const val = Number(e.target.value);
                        if (val >= 0) setInitialCapital(val);
                      }}
                      className="w-36 pl-7 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono font-bold text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Preset quick buttons */}
                  <div className="flex items-center gap-1.5">
                    {[5000, 10000, 25000, 50000, 100000].map(amount => (
                      <button
                        key={amount}
                        onClick={() => setInitialCapital(amount)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition ${initialCapital === amount
                            ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                            : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                          }`}
                      >
                        ${amount >= 1000 ? `${amount / 1000}k` : amount}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Año de Inicio Selector */}
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Año de Inicio de la Simulación</span>
                    {startYear !== 2020 && (
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold">
                        Desde {startYear} ({simulation.trades.length} meses operados)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Selecciona en qué año comenzar la estrategia con los ${initialCapital.toLocaleString()} USD (recalcula métricas y curva)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { year: 2020, label: '2020 (Todo)' },
                    { year: 2021, label: '2021' },
                    { year: 2022, label: '2022 (Bajista)' },
                    { year: 2023, label: '2023' },
                    { year: 2024, label: '2024 (Reciente)' },
                    { year: 2025, label: '2025' },
                    { year: 2026, label: '2026' },
                  ].map(item => (
                    <button
                      key={item.year}
                      onClick={() => {
                        setStartYear(item.year);
                        setSelectedTradeId(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        startYear === item.year
                          ? 'bg-sky-500 text-slate-950 font-bold shadow-md shadow-sky-500/20'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-300 flex justify-between">
                    <span>Modo de Estrategia</span>
                    <span className="text-emerald-400 font-bold">
                      {mode === 'reversal' ? 'Reversión (Hyenuk)' : 'Momentum'}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <button
                      onClick={() => setMode('reversal')}
                      className={`py-2 rounded-lg font-medium transition ${mode === 'reversal' ? 'bg-emerald-500 text-slate-950 shadow-md font-bold' : 'text-slate-400 hover:text-white'}`}
                    >
                      Reversión (Video)
                    </button>
                    <button
                      onClick={() => setMode('momentum')}
                      className={`py-2 rounded-lg font-medium transition ${mode === 'momentum' ? 'bg-emerald-500 text-slate-950 shadow-md font-bold' : 'text-slate-400 hover:text-white'}`}
                    >
                      Momentum
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-slate-300">
                    <span>Protección Stop Loss</span>
                    <span className="text-rose-400 font-bold">{stopLossPct > 0 ? `-${stopLossPct}%` : 'Desactivado'}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="20"
                    step="1"
                    value={stopLossPct}
                    onChange={e => setStopLossPct(Number(e.target.value))}
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>0% (Sin SL)</span>
                    <span>8%</span>
                    <span>10% (Recomendado)</span>
                    <span>20%</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-slate-300">
                    <span>Objetivo Take Profit</span>
                    <span className="text-emerald-400 font-bold">{takeProfitPct > 0 ? `+${takeProfitPct}%` : 'Desactivado'}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="40"
                    step="5"
                    value={takeProfitPct}
                    onChange={e => setTakeProfitPct(Number(e.target.value))}
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>Sin TP</span>
                    <span>15%</span>
                    <span>25% (Recomendado)</span>
                    <span>40%</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-300 flex justify-between">
                    <span>Gestión de Capital</span>
                    <span className="text-emerald-400 font-bold">
                      {compounding ? 'Compuesto' : `Fijo $${(initialCapital / 1000).toFixed(0)}k`}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <button
                      onClick={() => setCompounding(true)}
                      className={`py-2 rounded-lg font-medium transition ${compounding ? 'bg-emerald-500 text-slate-950 shadow-md font-bold' : 'text-slate-400 hover:text-white'}`}
                    >
                      Compuesto
                    </button>
                    <button
                      onClick={() => setCompounding(false)}
                      className={`py-2 rounded-lg font-medium transition ${!compounding ? 'bg-emerald-500 text-slate-950 shadow-md font-bold' : 'text-slate-400 hover:text-white'}`}
                    >
                      Fijo (${(initialCapital / 1000).toFixed(0)}k)
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Equity Curve Chart */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-emerald-400" />
                    Curva de Crecimiento del Capital (${initialCapital.toLocaleString()} USD desde {startYear})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Haz clic en cualquier punto del gráfico para aislar ese mes específico y revisar sus estadísticas
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-400"></span>
                    <span className="text-slate-300">Saldo Estrategia</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-slate-600"></span>
                    <span className="text-slate-400">Capital Base (${initialCapital.toLocaleString()})</span>
                  </div>
                </div>
              </div>

              <div className="h-80 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                    onClick={(e) => {
                      if (e && e.activePayload && e.activePayload[0]) {
                        const id = e.activePayload[0].payload.id;
                        if (id > 0) setSelectedTradeId(id);
                      }
                    }}
                  >
                    <defs>
                      <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="month"
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      interval={7}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      domain={['auto', 'auto']}
                      tickFormatter={val => `$${(val / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs space-y-1">
                              <p className="font-bold text-white">{data.month} ({data.date})</p>
                              <p className="text-emerald-400 font-semibold text-sm">
                                Saldo: ${data.balance?.toLocaleString()}
                              </p>
                              {data.pnl !== 0 && (
                                <p className={data.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                  Resultado mes: {data.pnl > 0 ? '+' : ''}${data.pnl?.toLocaleString()}
                                </p>
                              )}
                              <p className="text-[10px] text-slate-400 font-sans pt-1">
                                Click para aislar este mes en el dashboard
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorBalance)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: PRÓXIMA ENTRADA & PARÁMETROS EXACTOS DE ORDEN */}
        {activeTab === 'signal' && (
          <div className="space-y-6">

            {/* Decision Checklist Section (TQQQ vs SQQQ) */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-6 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                      Checklist de Decisión de Entrada — Metodología Hyenuk Chu (STA)
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white">
                    ¿Comprar SQQQ (Bear 3x / Put) o TQQQ (Bull 3x / Call) a 8 Días del Vencimiento?
                  </h3>
                  <p className="text-xs text-slate-300">
                    Evalúa los 5 criterios técnicos expuestos en el video a 7-8 sesiones del tercer viernes mensual para validar el activo
                  </p>
                </div>

                {/* Score & Verdict Banner */}
                <div className={`p-4 rounded-xl border flex items-center gap-4 ${checklistEvaluation.recommended === 'SQQQ'
                    ? 'bg-rose-950/30 border-rose-500/40'
                    : checklistEvaluation.recommended === 'TQQQ'
                      ? 'bg-emerald-950/30 border-emerald-500/40'
                      : 'bg-slate-950 border-slate-800'
                  }`}>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Veredicto del Checklist:</span>
                    <span className={`text-lg font-black block ${checklistEvaluation.recommended === 'SQQQ'
                        ? 'text-rose-400'
                        : checklistEvaluation.recommended === 'TQQQ'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}>
                      {checklistEvaluation.recommended === 'SQQQ' && 'SEÑAL: COMPRAR SQQQ (3x Short)'}
                      {checklistEvaluation.recommended === 'TQQQ' && 'SEÑAL: COMPRAR TQQQ (3x Bull)'}
                      {checklistEvaluation.recommended === 'NEUTRAL' && 'SEÑAL NEUTRAL (Esperar confirmación)'}
                    </span>
                    <span className="text-[11px] text-slate-300 font-mono">
                      Confianza: {checklistEvaluation.confidence}% ({checklistEvaluation.recommended === 'SQQQ' ? checklistEvaluation.sqqqScore : checklistEvaluation.tqqqScore}/5 Criterios)
                    </span>
                  </div>

                  {checklistEvaluation.recommended !== 'NEUTRAL' && (
                    <button
                      onClick={() => setNextTradeAsset(checklistEvaluation.recommended as 'SQQQ' | 'TQQQ')}
                      className={`px-3 py-2 rounded-lg text-xs font-bold transition shadow-lg ${checklistEvaluation.recommended === 'SQQQ'
                          ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/20'
                          : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-emerald-500/20'
                        }`}
                    >
                      Cargar en Orden
                    </button>
                  )}
                </div>
              </div>

              {/* Informative alert box explaining connection with the video */}
              <div className="p-3.5 rounded-xl bg-blue-950/30 border border-blue-500/30 text-xs text-blue-200 flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold text-white block">Correspondencia exacta con el video &quot;Especulación 8 días de Vencimientos Mensuales&quot;:</span>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Hyenuk Chu explica que esta anomalía ocurre exactamente <strong>7 a 8 días hábiles antes del 3er viernes</strong> de cada mes (miércoles o jueves previo). En el video, él especula con contratos de opciones (comprando PUTs ante sobreextensión alcista o CALLs ante sobreventa). En este dashboard, aplicamos dicha anomalía a los ETFs apalancados <strong>SQQQ (equivalente al PUT)</strong> y <strong>TQQQ (equivalente al CALL)</strong>, utilizando las herramientas visuales que Hyenuk muestra: sobreextensión, figuras chartistas (banderines/ángulos de 90°), nubes de Ichimoku, promedios y velas de giro.
                  </p>
                </div>
              </div>

              {/* Live Analysis Date & Indicators Bar */}
              <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-400" />
                    <span className="text-slate-400">Última sesión analizada:</span>
                    <span className="font-mono font-bold text-white">
                      {liveAnalysis ? liveAnalysis.analyzedDate : 'Cargando...'}
                    </span>
                    {liveAnalysis && (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${liveAnalysis.isToday
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}>
                        {liveAnalysis.isToday ? 'Hoy' : 'Último cierre disponible'}
                      </span>
                    )}
                  </div>
                  {liveAnalysis && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300 border-l border-slate-800 pl-3">
                      <span>QQQ: <strong className="text-white">${liveAnalysis.qqqPrice.toFixed(2)}</strong></span>
                      <span>Mom 7d: <strong className={liveAnalysis.indicators.momentumPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{liveAnalysis.indicators.momentumPct >= 0 ? '+' : ''}{liveAnalysis.indicators.momentumPct}%</strong></span>
                      <span>EMA8/21: <strong className="text-white">${liveAnalysis.indicators.ema8.toFixed(1)} / ${liveAnalysis.indicators.ema21.toFixed(1)}</strong></span>
                      <span>RSI(14): <strong className="text-white">{liveAnalysis.indicators.rsi14}</strong></span>
                    </div>
                  )}
                </div>
                <button
                  onClick={refreshAnalysis}
                  disabled={isRefreshingAnalysis}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition disabled:opacity-50 self-start lg:self-auto"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isRefreshingAnalysis ? 'animate-spin' : ''}`} />
                  {isRefreshingAnalysis ? 'Actualizando...' : 'Actualizar Análisis'}
                </button>
              </div>

              {/* 5 Interactive Criteria Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {/* Check 1 */}
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white">1. Ventana Temporal</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">Día -8 OPEX</span>
                  </div>
                  <p className="text-[11px] text-slate-400">¿Cómo llegó el Nasdaq 7-8 días antes del 3er viernes?</p>
                  <div className="space-y-1.5 text-xs">
                    <button
                      onClick={() => setCheckMomentum('sqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkMomentum === 'sqqq'
                          ? 'bg-rose-500/20 border border-rose-500 text-rose-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▲ Muy subido (+1.5% a +5%) <span className="block text-[9px] text-rose-400">→ Giro a la baja (SQQQ)</span>
                    </button>
                    <button
                      onClick={() => setCheckMomentum('tqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkMomentum === 'tqqq'
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▼ Muy caído (-1.5% a -5%) <span className="block text-[9px] text-emerald-400">→ Giro al alza (TQQQ)</span>
                    </button>
                    <button
                      onClick={() => setCheckMomentum('neutral')}
                      className={`w-full text-left p-1.5 rounded-lg text-[10px] transition ${checkMomentum === 'neutral'
                          ? 'bg-slate-800 border border-slate-600 text-white font-bold'
                          : 'text-slate-500 hover:text-slate-300'
                        }`}
                    >
                      ═ Sin tendencia clara
                    </button>
                  </div>
                </div>

                {/* Check 2 */}
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white">2. Sobreextensión</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">Promedios EMA</span>
                  </div>
                  <p className="text-[11px] text-slate-400">&quot;No hay que ser mago para ver que está extendido&quot;</p>
                  <div className="space-y-1.5 text-xs">
                    <button
                      onClick={() => setCheckEMA('sqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkEMA === 'sqqq'
                          ? 'bg-rose-500/20 border border-rose-500 text-rose-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▲ Estirado sobre EMA 8/21 <span className="block text-[9px] text-rose-400">→ Retorno a media (SQQQ)</span>
                    </button>
                    <button
                      onClick={() => setCheckEMA('tqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkEMA === 'tqqq'
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▼ Estirado bajo EMA 8/21 <span className="block text-[9px] text-emerald-400">→ Rebote a media (TQQQ)</span>
                    </button>
                    <button
                      onClick={() => setCheckEMA('neutral')}
                      className={`w-full text-left p-1.5 rounded-lg text-[10px] transition ${checkEMA === 'neutral'
                          ? 'bg-slate-800 border border-slate-600 text-white font-bold'
                          : 'text-slate-500 hover:text-slate-300'
                        }`}
                    >
                      ═ Enredado entre medias
                    </button>
                  </div>
                </div>

                {/* Check 3 */}
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white">3. Patrón Chartista</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">S/R &amp; Banderín</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Banderín ascendente / retroceso 90° o soporte/resistencia</p>
                  <div className="space-y-1.5 text-xs">
                    <button
                      onClick={() => setCheckLevels('sqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkLevels === 'sqqq'
                          ? 'bg-rose-500/20 border border-rose-500 text-rose-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▲ Banderín alcista / En techo <span className="block text-[9px] text-rose-400">→ Caída 90° (SQQQ)</span>
                    </button>
                    <button
                      onClick={() => setCheckLevels('tqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkLevels === 'tqqq'
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▼ Cuña bajista / En suelo <span className="block text-[9px] text-emerald-400">→ Rebote a soporte (TQQQ)</span>
                    </button>
                    <button
                      onClick={() => setCheckLevels('neutral')}
                      className={`w-full text-left p-1.5 rounded-lg text-[10px] transition ${checkLevels === 'neutral'
                          ? 'bg-slate-800 border border-slate-600 text-white font-bold'
                          : 'text-slate-500 hover:text-slate-300'
                        }`}
                    >
                      ═ Sin nivel clave claro
                    </button>
                  </div>
                </div>

                {/* Check 4 */}
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white">4. Ichimoku &amp; Oscilador</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">Nube / RSI</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Cruce de nube Ichimoku y nivel de oscilador</p>
                  <div className="space-y-1.5 text-xs">
                    <button
                      onClick={() => setCheckRSI('sqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkRSI === 'sqqq'
                          ? 'bg-rose-500/20 border border-rose-500 text-rose-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▲ Rechazo en nube &amp; RSI &gt; 60 <span className="block text-[9px] text-rose-400">→ SQQQ</span>
                    </button>
                    <button
                      onClick={() => setCheckRSI('tqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkRSI === 'tqqq'
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▼ Rebote en nube &amp; RSI &lt; 40 <span className="block text-[9px] text-emerald-400">→ TQQQ</span>
                    </button>
                    <button
                      onClick={() => setCheckRSI('neutral')}
                      className={`w-full text-left p-1.5 rounded-lg text-[10px] transition ${checkRSI === 'neutral'
                          ? 'bg-slate-800 border border-slate-600 text-white font-bold'
                          : 'text-slate-500 hover:text-slate-300'
                        }`}
                    >
                      ═ Dentro de la nube / Neutro
                    </button>
                  </div>
                </div>

                {/* Check 5 */}
                <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white">5. Vela de Giro</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">Confirmación</span>
                  </div>
                  <p className="text-[11px] text-slate-400">&quot;Esperar la confirmación si está rebotando&quot;</p>
                  <div className="space-y-1.5 text-xs">
                    <button
                      onClick={() => setCheckCandle('sqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkCandle === 'sqqq'
                          ? 'bg-rose-500/20 border border-rose-500 text-rose-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▲ Vela roja de freno / Rechazo <span className="block text-[9px] text-rose-400">→ Confirmar SQQQ</span>
                    </button>
                    <button
                      onClick={() => setCheckCandle('tqqq')}
                      className={`w-full text-left p-2 rounded-lg text-[11px] transition ${checkCandle === 'tqqq'
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300 font-bold'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                    >
                      ▼ Vela verde martillo / Rebote <span className="block text-[9px] text-emerald-400">→ Confirmar TQQQ</span>
                    </button>
                    <button
                      onClick={() => setCheckCandle('neutral')}
                      className={`w-full text-left p-1.5 rounded-lg text-[10px] transition ${checkCandle === 'neutral'
                          ? 'bg-slate-800 border border-slate-600 text-white font-bold'
                          : 'text-slate-500 hover:text-slate-300'
                        }`}
                    >
                      ═ Sin confirmación clara
                    </button>
                  </div>
                </div>
              </div>

              {/* Side by side Cheat Sheet */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/30 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-rose-400 font-bold">
                    <ArrowDownRight className="w-4 h-4" />
                    <span>¿Cuándo se entra con SQQQ (Equivalente al PUT del video)?</span>
                  </div>
                  <ul className="text-slate-300 space-y-1 text-[11px] list-disc list-inside">
                    <li>Faltan 7 u 8 días hábiles para el tercer viernes (miércoles o jueves).</li>
                    <li>El mercado (QQQ / SPY) viene subiendo fuertemente en las últimas 5 a 8 sesiones.</li>
                    <li>Está &quot;muy sobreextendido&quot; por encima de sus promedios móviles diarios.</li>
                    <li>Llega a resistencia, techo de canal o figura de banderín ascendente buscando corrección a 90°.</li>
                    <li>Cruza o testea resistencia en nubes de Ichimoku y da señal de freno en velas intradía.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <ArrowUpRight className="w-4 h-4" />
                    <span>¿Cuándo se entra con TQQQ (Equivalente al CALL del video)?</span>
                  </div>
                  <ul className="text-slate-300 space-y-1 text-[11px] list-disc list-inside">
                    <li>Faltan 7 u 8 días hábiles para el tercer viernes del mes.</li>
                    <li>El mercado viene cayendo en retroceso o corrección bajista previa.</li>
                    <li>Cotiza sobreextendido por debajo de sus promedios móviles buscando soporte.</li>
                    <li>Llega a una zona de suelo clave o soporte mayor institucional.</li>
                    <li>Presenta soporte en nube de Ichimoku y vela martillo/rebote de confirmación.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* Order Parameters Section */}
            <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-slate-900/90 to-emerald-950/30 p-6 space-y-6 shadow-2xl relative overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping"></span>
                    <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                      Ficha de Orden Técnica — Próximo Ciclo OPEX
                    </span>
                  </div>
                  <h3 className="text-2xl font-black text-white">
                    Parámetros de Ejecución: {nextOrderParams.cycleLabel}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Cálculo matemático de la orden con un capital asignado de <strong>${initialCapital.toLocaleString()} USD</strong>
                  </p>
                </div>

                {/* Asset switcher toggle */}
                <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                  <span className="text-xs text-slate-400 font-medium px-2">Activo en la Orden:</span>
                  <button
                    onClick={() => setNextTradeAsset('SQQQ')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${nextTradeAsset === 'SQQQ'
                        ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20'
                        : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    SQQQ (Bear 3x)
                  </button>
                  <button
                    onClick={() => setNextTradeAsset('TQQQ')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${nextTradeAsset === 'TQQQ'
                        ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20'
                        : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    TQQQ (Bull 3x)
                  </button>
                </div>
              </div>

              {/* Order Parameters Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Entry Window & Price */}
                <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                    <span>1. Entrada (8 Días Antes)</span>
                    <Clock className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="font-mono">
                    <span className="text-xl font-bold text-white block">
                      ${nextOrderParams.estPrice.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-400 block mt-1">
                      {nextOrderParams.entryWindow}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                    Tipo de orden: <strong className="text-white">Limit / Market at Close</strong>
                  </div>
                </div>

                {/* 2. Position Size (Shares) */}
                <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                    <span>2. Tamaño de Posición</span>
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="font-mono">
                    <span className="text-xl font-bold text-white block">
                      {nextOrderParams.shares.toLocaleString()} Acciones
                    </span>
                    <span className="text-xs text-slate-400 block mt-1">
                      Inversión: ${nextOrderParams.totalInvested.toLocaleString()} USD
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                    Ticker broker: <strong className="text-emerald-400">{nextOrderParams.asset}</strong>
                  </div>
                </div>

                {/* 3. Stop Loss Exit */}
                <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/30 space-y-2">
                  <div className="flex items-center justify-between text-xs text-rose-300 font-medium">
                    <span>3. Stop Loss ({stopLossPct}%)</span>
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                  </div>
                  <div className="font-mono">
                    <span className="text-xl font-bold text-rose-400 block">
                      ${nextOrderParams.slPrice.toFixed(2)}
                    </span>
                    <span className="text-xs text-rose-300/80 block mt-1">
                      Riesgo Máx: -${nextOrderParams.maxLossDollars.toLocaleString()} USD
                    </span>
                  </div>
                  <div className="text-[11px] text-rose-300/70 pt-1 border-t border-rose-500/20">
                    Condición: <strong className="text-white">Cierre si toca SL intradía</strong>
                  </div>
                </div>

                {/* 4. Take Profit Exit */}
                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center justify-between text-xs text-emerald-300 font-medium">
                    <span>4. Take Profit (+{takeProfitPct}%)</span>
                    <Target className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="font-mono">
                    <span className="text-xl font-bold text-emerald-400 block">
                      ${nextOrderParams.tpPrice.toFixed(2)}
                    </span>
                    <span className="text-xs text-emerald-300/80 block mt-1">
                      Ganancia Obj: +${nextOrderParams.targetProfitDollars.toLocaleString()} USD
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-300/70 pt-1 border-t border-emerald-500/20">
                    Ratio R/B: <strong className="text-white">1 : {nextOrderParams.riskRewardRatio}</strong>
                  </div>
                </div>
              </div>

              {/* Execution Checklist Guide */}
              <div className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Crosshair className="w-4 h-4 text-emerald-400" />
                  Checklist Paso a Paso para Colocar la Orden en tu Broker
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300">
                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1">
                    <strong className="text-emerald-400 block">Paso 1: Apertura de Posición (Día -8)</strong>
                    <p className="text-slate-400 text-[11px]">
                      El <strong>{nextOrderParams.entryStartLabel}</strong> al cierre normal del mercado (<strong>4:00 PM EST</strong>), verifica si QQQ está sobreextendido al alza (comprar <strong>SQQQ</strong>) o sobrevendido a la baja (comprar <strong>TQQQ</strong>). Envía orden de compra por <strong>{nextOrderParams.shares} acciones</strong>.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1">
                    <strong className="text-amber-400 block">Paso 2: Orden Bracket OCO (Protección)</strong>
                    <p className="text-slate-400 text-[11px]">
                      Coloca una orden OCO (One-Cancels-Other): Stop Loss en <strong>${nextOrderParams.slPrice.toFixed(2)}</strong> (-{stopLossPct}%) y orden de venta límite Take Profit en <strong>${nextOrderParams.tpPrice.toFixed(2)}</strong> (+{takeProfitPct}%).
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-1">
                    <strong className="text-blue-400 block">Paso 3: Cierre en Vencimiento (OPEX)</strong>
                    <p className="text-slate-400 text-[11px]">
                      Si no ha tocado ni SL ni TP para el <strong>{nextOrderParams.opexShortLabel}</strong>, cancela la orden OCO y cierra la posición a mercado a las 15:50 EST antes del campanazo final de expiración.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB: PLAN MENSUAL ($10K) */}
        {activeTab === 'plan' && (
          <MonthlyPlanSection
            liveAnalysis={liveAnalysis}
            checklistEvaluation={checklistEvaluation}
            checklistSnapshot={{
              momentum: checkMomentum,
              ema: checkEMA,
              levels: checkLevels,
              rsi: checkRSI,
              candle: checkCandle,
            }}
            stopLossPct={stopLossPct}
            takeProfitPct={takeProfitPct}
            onGoToChecklist={() => setActiveTab('signal')}
          />
        )}

        {/* TAB 3: GAUSSIAN DISTRIBUTION (CAMPANA DE GAUSS) */}
        {activeTab === 'chart' && (
          <div className="space-y-6">

            {/* Header & Controls Panel */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-5 shadow-xl">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Activity className="w-5 h-5 text-sky-400" />
                    <span className="text-xs font-bold text-sky-400 uppercase tracking-wider">
                      Gráfico Técnico Estilo TradingView (Nasdaq QQQ)
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-white">
                    Histórico de Entradas, Salidas, Target (TP) y Stop Loss (SL)
                  </h3>
                  <p className="text-xs text-slate-300">
                    Visualiza las operaciones ejecutadas a 8 días del vencimiento mensual sobre la cotización diaria de QQQ, identificando si la salida fue por Target (+25%), Stop Loss (-10%) o Vencimiento OPEX.
                  </p>
                </div>

                {/* Legend badges */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-950/60 border border-sky-500/40 text-sky-300 font-bold">
                    <span>▲</span> Entrada TQQQ/SQQQ
                  </span>
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-bold">
                    <span>🎯</span> Target (+25%)
                  </span>
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-300 font-bold">
                    <span>🛑</span> Stop Loss (-10%)
                  </span>
                  <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-950/60 border border-purple-500/40 text-purple-300 font-bold">
                    <span>⏰</span> Cierre OPEX
                  </span>
                </div>
              </div>

              {/* Filters Toolbar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                {/* Year / Period Filter */}
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Rango de Años:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: '2025-2026', label: '2025-2026 (Reciente)' },
                      { id: 'all', label: 'Todo (2020-2026)' },
                      { id: '2024', label: '2024' },
                      { id: '2023', label: '2023' },
                      { id: '2022', label: '2022 (Bajista)' },
                      { id: '2021', label: '2021' },
                      { id: '2020', label: '2020' },
                    ].map(btn => (
                      <button
                        key={btn.id}
                        onClick={() => {
                          setChartYearFilter(btn.id);
                          setSelectedChartTradeId(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                          chartYearFilter === btn.id
                            ? 'bg-sky-500 text-slate-950 font-bold shadow-md shadow-sky-500/20'
                            : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Outcome Filter */}
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Tipo de Salida (Target / Stop):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: 'Todos' },
                      { id: 'target', label: '🎯 Target (+25%)' },
                      { id: 'stop', label: '🛑 Stop Loss (-10%)' },
                      { id: 'opex', label: '⏰ Cierre OPEX' },
                    ].map(btn => (
                      <button
                        key={btn.id}
                        onClick={() => {
                          setChartOutcomeFilter(btn.id as any);
                          setSelectedChartTradeId(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                          chartOutcomeFilter === btn.id
                            ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                            : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Asset Filter */}
                <div className="space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Activo Operado:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: 'Ambos (TQQQ & SQQQ)' },
                      { id: 'TQQQ', label: 'TQQQ (Alcista)' },
                      { id: 'SQQQ', label: 'SQQQ (Bajista)' },
                    ].map(btn => (
                      <button
                        key={btn.id}
                        onClick={() => {
                          setChartAssetFilter(btn.id as any);
                          setSelectedChartTradeId(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                          chartAssetFilter === btn.id
                            ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                            : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Stats Ribbon for the filtered chart range */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Trades en Gráfico</span>
                  <span className="text-xl font-black text-white">{chartStats.totalTrades}</span>
                  <span className="text-[10px] text-slate-400 block">Operaciones</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/30">
                  <span className="text-[10px] text-emerald-400 uppercase font-semibold block flex items-center gap-1">
                    <span>🎯</span> Targets (+25%)
                  </span>
                  <span className="text-xl font-black text-emerald-400">{chartStats.targetCount}</span>
                  <span className="text-[10px] text-slate-400 block">{chartStats.targetPct}% del período</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-rose-500/30">
                  <span className="text-[10px] text-rose-400 uppercase font-semibold block flex items-center gap-1">
                    <span>🛑</span> Stops (-10%)
                  </span>
                  <span className="text-xl font-black text-rose-400">{chartStats.stopCount}</span>
                  <span className="text-[10px] text-slate-400 block">{chartStats.stopPct}% del período</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-purple-500/30">
                  <span className="text-[10px] text-purple-400 uppercase font-semibold block flex items-center gap-1">
                    <span>⏰</span> Cierres OPEX
                  </span>
                  <span className="text-xl font-black text-purple-400">{chartStats.opexCount}</span>
                  <span className="text-[10px] text-slate-400 block">{chartStats.opexPct}% del período</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-sky-500/30">
                  <span className="text-[10px] text-sky-400 uppercase font-semibold block">PnL en Período</span>
                  <span className={`text-xl font-black ${chartStats.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {chartStats.totalPnl >= 0 ? '+' : ''}${chartStats.totalPnl.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-slate-400 block">Cap: ${initialCapital.toLocaleString()}</span>
                </div>
              </div>
            </section>

            {/* Selected Trade Focus Card (if a trade is clicked) */}
            {selectedChartTrade && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-950/70 via-slate-900 to-slate-900 border border-sky-500/50 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xl">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                    <CrosshairIcon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-base">Operación #{selectedChartTrade.id}: {selectedChartTrade.monthName}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        selectedChartTrade.asset === 'TQQQ' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {selectedChartTrade.asset}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        selectedChartTrade.exitReason.includes('Take Profit') || selectedChartTrade.returnPct >= 20
                          ? 'bg-emerald-500/20 border border-emerald-500 text-emerald-300'
                          : selectedChartTrade.exitReason.includes('Stop')
                            ? 'bg-rose-500/20 border border-rose-500 text-rose-300'
                            : 'bg-purple-500/20 border border-purple-500 text-purple-300'
                      }`}>
                        {selectedChartTrade.exitReason}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                      <span>🔵 Entrada: <strong>{selectedChartTrade.entryDate}</strong> a ${selectedChartTrade.qqqEntryPrice.toFixed(2)} QQQ</span>
                      <span>➜ Salida: <strong>{selectedChartTrade.exitDate}</strong> a ${selectedChartTrade.qqqExitPrice.toFixed(2)} QQQ</span>
                      <span className={`font-bold ${selectedChartTrade.returnPct > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        Retorno: {selectedChartTrade.returnPct > 0 ? '+' : ''}{selectedChartTrade.returnPct}% ({selectedChartTrade.pnl > 0 ? '+' : ''}${selectedChartTrade.pnl.toLocaleString()} USD)
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedChartTradeId(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold whitespace-nowrap"
                >
                  Deseleccionar / Ver Todo
                </button>
              </div>
            )}

            {/* TradingView Price Chart with Trade Annotations */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-sky-400" />
                    QQQ Price Action con Entradas (▲) y Salidas (🎯 Target / 🛑 Stop / ⏰ OPEX)
                  </h4>
                  <p className="text-xs text-slate-400">
                    Haz clic en cualquier flecha o marcador para aislar la operación en el gráfico
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {chartTimelineData.length} velas diarias graficadas
                </span>
              </div>

              <div className="h-[520px] w-full bg-slate-950/80 rounded-xl p-3 border border-slate-800/80">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartTimelineData} margin={{ top: 35, right: 25, left: 10, bottom: 25 }}>
                    <defs>
                      <linearGradient id="qqqAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>

                    <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />

                    <XAxis
                      dataKey="date"
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      minTickGap={45}
                      tickFormatter={(val) => {
                        const parts = val.split('-');
                        if (parts.length === 3) {
                          const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
                          return `${months[parseInt(parts[1], 10) - 1]} '${parts[0].slice(2)}`;
                        }
                        return val;
                      }}
                    />

                    <YAxis
                      domain={['auto', 'auto']}
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      orientation="right"
                      tickFormatter={(val) => `$${val}`}
                    />

                    <Tooltip content={renderChartTooltip} />

                    {/* Highlighted trade reference lines and area when a trade is selected */}
                    {selectedChartTrade && (
                      <>
                        <ReferenceLine
                          x={selectedChartTrade.entryDate}
                          stroke="#38bdf8"
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          label={{
                            value: `Entrada: ${selectedChartTrade.entryDate}`,
                            fill: '#38bdf8',
                            fontSize: 10,
                            position: 'top',
                            fontWeight: 'bold',
                          }}
                        />
                        <ReferenceLine
                          x={selectedChartTrade.exitDate}
                          stroke={selectedChartTrade.returnPct > 0 ? '#10b981' : '#f43f5e'}
                          strokeWidth={2}
                          strokeDasharray="4 4"
                          label={{
                            value: `Salida (${selectedChartTrade.exitReason.includes('Take') ? 'Target' : selectedChartTrade.exitReason.includes('Stop') ? 'Stop' : 'OPEX'}): ${selectedChartTrade.exitDate}`,
                            fill: selectedChartTrade.returnPct > 0 ? '#10b981' : '#f43f5e',
                            fontSize: 10,
                            position: 'top',
                            fontWeight: 'bold',
                          }}
                        />
                        <ReferenceArea
                          x1={selectedChartTrade.entryDate}
                          x2={selectedChartTrade.exitDate}
                          fill={selectedChartTrade.returnPct > 0 ? '#10b981' : '#f43f5e'}
                          fillOpacity={0.12}
                        />
                      </>
                    )}

                    <Area
                      type="monotone"
                      dataKey="close"
                      stroke="#0ea5e9"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#qqqAreaGrad)"
                      dot={renderCustomChartDot}
                      activeDot={{ r: 5, fill: '#38bdf8', stroke: '#fff', strokeWidth: 1.5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Trades List Table for this selected view */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-base font-bold text-white">
                    Detalle de Operaciones en el Período Seleccionado ({chartFilteredTrades.length} Trades)
                  </h4>
                </div>
                <span className="text-xs text-slate-400">
                  Haz clic en cualquier fila para enfocarla en el gráfico
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 font-mono">
                      <th className="py-2.5 px-3">Ciclo</th>
                      <th className="py-2.5 px-3">Activo</th>
                      <th className="py-2.5 px-3">Fecha Entrada</th>
                      <th className="py-2.5 px-3">QQQ Entrada</th>
                      <th className="py-2.5 px-3">Fecha Salida</th>
                      <th className="py-2.5 px-3">QQQ Salida</th>
                      <th className="py-2.5 px-3">Tipo Salida</th>
                      <th className="py-2.5 px-3 text-right">Retorno %</th>
                      <th className="py-2.5 px-3 text-right">PnL USD</th>
                      <th className="py-2.5 px-3 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                    {chartFilteredTrades.map(t => {
                      const isTarget = t.exitReason.toLowerCase().includes('take profit') || t.returnPct >= 20;
                      const isStop = t.exitReason.toLowerCase().includes('stop');
                      const isSelected = selectedChartTradeId === t.id;

                      return (
                        <tr
                          key={t.id}
                          onClick={() => setSelectedChartTradeId(isSelected ? null : t.id)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? 'bg-sky-950/40 border-l-2 border-sky-400'
                              : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-sans font-bold text-white">
                            {t.monthName}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded font-bold ${
                              t.asset === 'TQQQ' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                            }`}>
                              {t.asset}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">{t.entryDate}</td>
                          <td className="py-2.5 px-3 text-slate-300">${t.qqqEntryPrice.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-slate-300">{t.exitDate}</td>
                          <td className="py-2.5 px-3 text-slate-300">${t.qqqExitPrice.toFixed(2)}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              isTarget
                                ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                                : isStop
                                  ? 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
                                  : 'bg-purple-500/20 border border-purple-500/40 text-purple-300'
                            }`}>
                              {isTarget && '🎯 TARGET (+25%)'}
                              {isStop && '🛑 STOP LOSS (-10%)'}
                              {!isTarget && !isStop && '⏰ OPEX (Vencimiento)'}
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 text-right font-bold ${t.returnPct > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {t.returnPct > 0 ? '+' : ''}{t.returnPct}%
                          </td>
                          <td className={`py-2.5 px-3 text-right font-bold ${t.pnl > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {t.pnl > 0 ? '+' : ''}${t.pnl.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedChartTradeId(isSelected ? null : t.id);
                              }}
                              className={`px-2 py-1 rounded text-[10px] font-bold transition ${
                                isSelected
                                  ? 'bg-sky-500 text-slate-950'
                                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                              }`}
                            >
                              {isSelected ? 'Ocultar' : 'Ver en Gráfico'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

          </div>
        )}

        {/* TAB 4: GAUSSIAN DISTRIBUTION (CAMPANA DE GAUSS) */}
        {activeTab === 'gauss' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Bell className="w-5 h-5 text-emerald-400" />
                    Campana de Gauss: Distribución de Probabilidad de Rendimientos Mensuales
                  </h3>
                  <p className="text-xs text-slate-400">
                    Frecuencia real de retornos (%) comparada contra la curva teórica normal gaussiana
                  </p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
                  {gaussianData.totalTrades} Ciclos Analizados
                </span>
              </div>

              {/* Statistical Metrics Highlights */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Media Mensual (μ)</span>
                  <span className={`text-lg font-bold mt-0.5 block ${gaussianData.mean >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {gaussianData.mean >= 0 ? '+' : ''}{gaussianData.mean}%
                  </span>
                  <span className="text-[10px] text-slate-500">Esperanza matemática</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Volatilidad (σ)</span>
                  <span className="text-lg font-bold text-white mt-0.5 block">
                    {gaussianData.std}%
                  </span>
                  <span className="text-[10px] text-slate-500">Desviación estándar</span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Asimetría (Skewness)</span>
                  <span className={`text-lg font-bold mt-0.5 block ${gaussianData.skewness >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {gaussianData.skewness >= 0 ? '+' : ''}{gaussianData.skewness}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {gaussianData.skewness >= 0 ? 'Sesgo positivo (Hacia ganancias)' : 'Sesgo negativo'}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">VaR 95% Paramétrico</span>
                  <span className="text-lg font-bold text-rose-400 mt-0.5 block">
                    {gaussianData.var95}%
                  </span>
                  <span className="text-[10px] text-slate-500">Pérdida máx. esperada 95%</span>
                </div>
              </div>

              {/* Gaussian Composed Chart */}
              <div className="h-80 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={gaussianData.bins} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="shortRange" stroke="#64748b" fontSize={10} tickLine={false} interval={0} />
                    <YAxis stroke="#64748b" fontSize={11} tickLine={false} label={{ value: 'Nº Operaciones', angle: -90, position: 'insideLeft', fill: '#64748b', fontSize: 10 }} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs space-y-1">
                              <p className="font-bold text-white">Rango de Retorno: {d.range}</p>
                              <p className="text-emerald-400 font-semibold">
                                Operaciones reales: {d.frecuenciaReal} ({d.pctTotal}%)
                              </p>
                              <p className="text-teal-300">
                                Curva Gauss teórica: {d.campanaGauss} operaciones
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                    <Bar dataKey="frecuenciaReal" name="Frecuencia Real de Trades" fill="#10b981" radius={[4, 4, 0, 0]} opacity={0.85}>
                      {gaussianData.bins.map((entry, idx) => (
                        <Cell key={`gauss-cell-${idx}`} fill={entry.isNegative ? '#f43f5e' : '#10b981'} />
                      ))}
                    </Bar>
                    <Line type="basis" dataKey="campanaGauss" name="Campana de Gauss (Ajuste Normal)" stroke="#38bdf8" strokeWidth={3} dot={{ r: 4, fill: '#38bdf8' }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 leading-relaxed space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Interpretación Cuantitativa de la Campana</span>
                </div>
                <p>
                  La distribución evidencia una clara <strong>asimetría positiva (Right-Skewed)</strong>: las operaciones perdedoras están rígidamente acotadas por el Stop Loss del -10%, mientras que las operaciones ganadoras se extienden libremente hacia la derecha (+20% a +25%), creando la esperanza matemática positiva que permite crecer una cuenta de <strong>${initialCapital.toLocaleString()} USD</strong> en el tiempo.
                </p>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: YEARLY BREAKDOWN */}
        {activeTab === 'yearly' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-emerald-400" />
                    Comparativa de Rendimiento Año por Año (2020 – 2026)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Desempeño anual detallado, tasa de acierto y comportamiento en cada ciclo de mercado
                  </p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
                  Capital Base: ${initialCapital.toLocaleString()} USD
                </span>
              </div>

              {/* Annual Bar Chart */}
              <div className="h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearlyStats} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="year" stroke="#64748b" fontSize={12} tickLine={false} />
                    <YAxis
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={val => `$${val}`}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs space-y-1">
                              <p className="font-bold text-white text-sm">Año {data.year}</p>
                              <p className="text-slate-400">{data.context}</p>
                              <p className={`font-bold ${data.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                PnL Neto: {data.pnl >= 0 ? '+' : ''}${data.pnl.toLocaleString()} ({data.returnPct}%)
                              </p>
                              <p className="text-slate-300">Win Rate: {data.winRate}% ({data.wins}W / {data.losses}L)</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="pnl" radius={[6, 6, 0, 0]}>
                      {yearlyStats.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.pnl >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Yearly Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-semibold tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">Año</th>
                      <th className="py-3 px-3">Contexto de Mercado</th>
                      <th className="py-3 px-3">Régimen</th>
                      <th className="py-3 px-3 text-center">Trades</th>
                      <th className="py-3 px-3 text-center">Win Rate</th>
                      <th className="py-3 px-3 text-center">TQQQ / SQQQ</th>
                      <th className="py-3 px-3 text-right">Mejor Trade</th>
                      <th className="py-3 px-3 text-right">PnL Neto ($)</th>
                      <th className="py-3 px-3 text-right">Retorno %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {yearlyStats.map(y => {
                      const isWin = y.pnl >= 0;
                      return (
                        <tr key={y.year} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-3 font-bold text-white text-sm">
                            {y.year}
                          </td>
                          <td className="py-3 px-3 font-sans text-slate-300">
                            {y.context}
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${y.regime === 'Bajista'
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                : y.regime === 'Alcista'
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              }`}>
                              {y.regime}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {y.total}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-white">
                            {y.winRate}% <span className="text-[10px] text-slate-500 font-normal">({y.wins}W/{y.losses}L)</span>
                          </td>
                          <td className="py-3 px-3 text-center text-[11px]">
                            <span className="text-emerald-400 font-bold">{y.tqqqCount}</span> / <span className="text-rose-400 font-bold">{y.sqqqCount}</span>
                          </td>
                          <td className="py-3 px-3 text-right text-emerald-400 font-bold">
                            +${y.bestTradePnl.toLocaleString()}
                          </td>
                          <td className={`py-3 px-3 text-right font-bold text-sm ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {y.pnl >= 0 ? '+' : ''}${y.pnl.toLocaleString()}
                          </td>
                          <td className={`py-3 px-3 text-right font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {y.returnPct >= 0 ? '+' : ''}{y.returnPct}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 5: MONTHLY SEASONALITY & BEST MONTHS */}
        {activeTab === 'seasonality' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Award className="w-5 h-5 text-emerald-400" />
                    Estacionalidad Mensual: Los Mejores y Peores Meses de la Estrategia
                  </h3>
                  <p className="text-xs text-slate-400">
                    Acumulado histórico de cada mes del calendario (Enero a Diciembre a lo largo de 7 años)
                  </p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
                  82 Operaciones Consolidadas
                </span>
              </div>

              {/* Top 3 Best & Worst Highlights */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                    <ArrowUpRight className="w-4 h-4" />
                    <span>Top 3 Meses Más Rentables</span>
                  </div>
                  <div className="space-y-2">
                    {rankedMonths.slice(0, 3).map((m, idx) => (
                      <div key={m.name} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80">
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs flex items-center justify-center">
                            #{idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-white text-sm">{m.name}</span>
                            <span className="text-[10px] text-slate-400 block">Win Rate: {m.winRate}% ({m.wins}W / {m.losses}L)</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-emerald-400 font-bold text-sm block">
                            +${m.totalPnl.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-emerald-500 font-medium">
                            +{m.avgReturnPct}% prom/trade
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/30 space-y-3">
                  <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
                    <ArrowDownRight className="w-4 h-4" />
                    <span>Meses de Mayor Precaución / Menor Rendimiento</span>
                  </div>
                  <div className="space-y-2">
                    {rankedMonths.slice(-3).reverse().map((m, idx) => (
                      <div key={m.name} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80">
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-rose-500/20 text-rose-400 font-bold text-xs flex items-center justify-center">
                            #{idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-white text-sm">{m.name}</span>
                            <span className="text-[10px] text-slate-400 block">Win Rate: {m.winRate}% ({m.wins}W / {m.losses}L)</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-rose-400 font-bold text-sm block">
                            ${m.totalPnl.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-rose-500 font-medium">
                            {m.avgReturnPct}% prom/trade
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Monthly Seasonality Bar Chart */}
              <div className="h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlySeasonality} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="shortName" stroke="#64748b" fontSize={12} tickLine={false} />
                    <YAxis
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={val => `$${val}`}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs space-y-1">
                              <p className="font-bold text-white text-sm">{data.name}</p>
                              <p className={`font-bold ${data.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                PnL Acumulado: {data.totalPnl >= 0 ? '+' : ''}${data.totalPnl.toLocaleString()}
                              </p>
                              <p className="text-slate-300">Retorno promedio: {data.avgReturnPct}%</p>
                              <p className="text-slate-400">Tasa de Acierto: {data.winRate}% ({data.wins}W / {data.losses}L)</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="totalPnl" radius={[6, 6, 0, 0]}>
                      {monthlySeasonality.map((entry, index) => (
                        <Cell
                          key={`month-cell-${index}`}
                          fill={entry.totalPnl >= 0 ? '#10b981' : '#f43f5e'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Seasonality Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-semibold tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">Mes del Año</th>
                      <th className="py-3 px-3 text-center">Ciclos Operados</th>
                      <th className="py-3 px-3 text-center">Ganadas / Perdidas</th>
                      <th className="py-3 px-3 text-center">Tasa de Acierto</th>
                      <th className="py-3 px-3 text-right">Retorno Prom. por Trade</th>
                      <th className="py-3 px-3 text-right">PnL Acumulado ($)</th>
                      <th className="py-3 px-3 text-center">Calificación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {monthlySeasonality.map(m => {
                      const isPositive = m.totalPnl >= 0;
                      let badge = 'Estable';
                      let badgeClass = 'bg-blue-500/20 text-blue-400 border border-blue-500/30';
                      if (m.totalPnl > 2000) {
                        badge = 'Excelente ★★★';
                        badgeClass = 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold';
                      } else if (m.totalPnl > 500) {
                        badge = 'Muy Bueno ★★';
                        badgeClass = 'bg-teal-500/20 text-teal-400 border border-teal-500/30';
                      } else if (m.totalPnl < -2000) {
                        badge = 'Riesgo Alto ⚠️';
                        badgeClass = 'bg-rose-500/20 text-rose-400 border border-rose-500/30 font-bold';
                      } else if (m.totalPnl < 0) {
                        badge = 'Precaución';
                        badgeClass = 'bg-amber-500/20 text-amber-400 border border-amber-500/30';
                      }

                      return (
                        <tr key={m.name} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-3 font-bold text-white text-sm">
                            {m.name}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {m.tradesCount}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {m.wins}W / {m.losses}L
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-white">
                            {m.winRate}%
                          </td>
                          <td className={`py-3 px-3 text-right font-bold ${m.avgReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {m.avgReturnPct >= 0 ? '+' : ''}{m.avgReturnPct}%
                          </td>
                          <td className={`py-3 px-3 text-right font-bold text-sm ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {m.totalPnl >= 0 ? '+' : ''}${m.totalPnl.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-center font-sans">
                            <span className={`px-2 py-0.5 rounded text-[10px] ${badgeClass}`}>
                              {badge}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* TAB 6: MARKET REGIMES (BAJISTA / ALCISTA / LATERAL) */}
        {activeTab === 'regimes' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-6">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Compass className="w-5 h-5 text-emerald-400" />
                  ¿Cómo Funciona la Estrategia en Mercados Bajistas, Alcistas y Laterales?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Desglose del comportamiento del algoritmo según la condición macroeconómica y técnica del Nasdaq-100
                </p>
              </div>

              {/* 3 Regime Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {regimeAnalysis.map(reg => {
                  const isPositive = reg.pnl >= 0;
                  return (
                    <div
                      key={reg.name}
                      className={`p-5 rounded-2xl border space-y-4 flex flex-col justify-between ${reg.name === 'Mercado Bajista'
                          ? 'bg-amber-950/15 border-amber-500/30'
                          : reg.name === 'Mercado Alcista'
                            ? 'bg-emerald-950/15 border-emerald-500/30'
                            : 'bg-blue-950/15 border-blue-500/30'
                        }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-3xl">{reg.icon}</span>
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${reg.name === 'Mercado Bajista'
                              ? 'bg-amber-500/20 text-amber-400'
                              : reg.name === 'Mercado Alcista'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-blue-500/20 text-blue-400'
                            }`}>
                            {reg.label}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-lg font-bold text-white">{reg.name}</h4>
                          <span className="text-[11px] text-slate-400 font-mono">Años muestra: {reg.years}</span>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">
                          {reg.description}
                        </p>

                        {/* Metrics Grid */}
                        <div className="grid grid-cols-2 gap-2 pt-2 text-xs font-mono">
                          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                            <span className="text-[10px] text-slate-400 block font-sans">PnL Total</span>
                            <span className={`font-bold text-sm ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {reg.pnl >= 0 ? '+' : ''}${reg.pnl.toLocaleString()}
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                            <span className="text-[10px] text-slate-400 block font-sans">Tasa de Acierto</span>
                            <span className="font-bold text-sm text-white">
                              {reg.winRate}% ({reg.wins}W / {reg.losses}L)
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                            <span className="text-[10px] text-slate-400 block font-sans">Operaciones TQQQ</span>
                            <span className="font-bold text-sm text-emerald-400">
                              {reg.tqqqTrades} compras
                            </span>
                          </div>

                          <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                            <span className="text-[10px] text-slate-400 block font-sans">Operaciones SQQQ</span>
                            <span className="font-bold text-sm text-rose-400">
                              {reg.sqqqTrades} compras
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Verdict Box */}
                      <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] space-y-1 mt-3">
                        <span className="text-emerald-400 font-bold block uppercase tracking-wider text-[10px]">
                          Veredicto Operativo:
                        </span>
                        <p className="text-slate-300 leading-relaxed">
                          {reg.verdict}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Comparative Summary Insights */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Conclusión Clave: ¿Dónde Funciona Mejor la Estrategia?
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300 leading-relaxed">
                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/80">
                    <strong className="text-amber-400 block mb-1">1. Dominio en Mercado Bajista (2022)</strong>
                    A diferencia del Buy & Hold (que perdió -35% en el Nasdaq en 2022), esta estrategia generó <strong>+$2,934.85</strong>. Los falsos rebotes alcistas se agotan casi matemáticamente en la ventana de 8 días antes de OPEX.
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/80">
                    <strong className="text-emerald-400 block mb-1">2. Ganancias Récord en Años de Expansión (2024)</strong>
                    En 2024 acumuló <strong>+$6,772.77</strong> gracias a retrocesos saludables aprovechados con SQQQ y rebotes con TQQQ hacia máximos.
                  </div>
                  <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/80">
                    <strong className="text-blue-400 block mb-1">3. Regla de Oro en Mercado Lateral</strong>
                    En mercados de rango comprimido, el movimiento promedio es menor (+5% a +10%). Para maximizar el win rate, se recomienda fijar el Take Profit en 15% y no forzar objetivos del 30%.
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 7: TRADES LOG TABLE */}
        {activeTab === 'trades' && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-emerald-400" />
                  Registro Histórico de Operaciones Mensuales ({filteredTrades.length} meses)
                </h3>
                <p className="text-xs text-slate-400">
                  Haz clic en cualquier fila para aislar ese mes específico en todo el Dashboard
                </p>
              </div>

              {/* Filter controls */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={filterYear}
                  onChange={e => setFilterYear(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">Todos los Años</option>
                  {years.map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>

                <select
                  value={filterAsset}
                  onChange={e => setFilterAsset(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">Todos los Activos</option>
                  <option value="TQQQ">Solo TQQQ (Bull 3x)</option>
                  <option value="SQQQ">Solo SQQQ (Bear 3x)</option>
                </select>

                <select
                  value={filterOutcome}
                  onChange={e => setFilterOutcome(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="ALL">Todos los Resultados</option>
                  <option value="WIN">Ganadoras</option>
                  <option value="LOSS">Perdedoras</option>
                </select>

                {selectedTradeId !== null && (
                  <button
                    onClick={() => setSelectedTradeId(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/30 font-medium hover:bg-rose-500/30 transition flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Quitar Selección</span>
                  </button>
                )}
              </div>
            </div>

            {/* Trades Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-semibold tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-3">Mes / Ciclo</th>
                    <th className="py-3 px-3">Activo</th>
                    <th className="py-3 px-3">Entrada (8d Antes)</th>
                    <th className="py-3 px-3">Salida (OPEX)</th>
                    <th className="py-3 px-3">Motivo Salida</th>
                    <th className="py-3 px-3 text-right">Retorno %</th>
                    <th className="py-3 px-3 text-right">PnL ($)</th>
                    <th className="py-3 px-3 text-right">Saldo Cuenta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {filteredTrades.map(trade => {
                    const isWin = trade.pnl >= 0;
                    const isSelected = selectedTradeId === trade.id;
                    return (
                      <tr
                        key={trade.id}
                        onClick={() => setSelectedTradeId(isSelected ? null : trade.id)}
                        className={`cursor-pointer transition ${isSelected
                            ? 'bg-emerald-500/15 border-l-4 border-l-emerald-500'
                            : 'hover:bg-slate-800/40'
                          }`}
                      >
                        <td className="py-3 px-3 font-medium text-white">
                          <span className="font-sans font-semibold">{trade.monthName}</span>
                          <span className="text-[10px] text-slate-500 block font-mono">OPEX: {trade.targetOpexDate}</span>
                        </td>

                        <td className="py-3 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${trade.asset === 'TQQQ' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'}`}>
                            {trade.asset}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <span>{trade.entryDate}</span>
                          <span className="text-slate-400 block">${trade.entryPrice.toFixed(2)}</span>
                        </td>

                        <td className="py-3 px-3">
                          <span>{trade.exitDate}</span>
                          <span className="text-slate-400 block">${trade.exitPrice.toFixed(2)}</span>
                        </td>

                        <td className="py-3 px-3 font-sans text-[11px] text-slate-400">
                          {trade.exitReason}
                        </td>

                        <td className={`py-3 px-3 text-right font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {trade.returnPct > 0 ? '+' : ''}{trade.returnPct}%
                        </td>

                        <td className={`py-3 px-3 text-right font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {trade.pnl > 0 ? '+' : ''}${trade.pnl.toLocaleString()}
                        </td>

                        <td className="py-3 px-3 text-right text-white font-bold">
                          ${trade.balance.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Database & Vercel Deployment Panel */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-emerald-400" />
              <h3 className="text-base font-bold text-white">Infraestructura Neon PostgreSQL & Despliegue</h3>
            </div>
            <span className="text-xs text-slate-400">Configuración lista para Vercel Cloud</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Base de Datos: Neon Serverless Postgres</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-[10px]">Conectado</span>
              </div>
              <p className="text-slate-400 font-mono text-[11px] break-all">
                ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech
              </p>
              <div className="pt-2 text-slate-400 space-y-1">
                <p>• Tablas creadas: <code className="text-emerald-400">strategy_trades</code>, <code className="text-emerald-400">strategy_metrics</code>, <code className="text-emerald-400">upcoming_signals</code>, <code className="text-emerald-400">strategy_info</code></p>
                <p>• Registros poblados: <strong className="text-white">82 operaciones mensuales</strong></p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Despliegue Vercel</span>
                <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 font-mono text-[10px]">Listo para Deploy</span>
              </div>
              <p className="text-slate-400">
                La aplicación utiliza Next.js App Router con Serverless Functions y Connection Pooling de Neon, optimizada para cold-starts instantáneos y alta disponibilidad en Vercel.
              </p>
              <div className="pt-2 text-slate-400">
                <p>Variable de entorno requerida en Vercel: <code className="text-emerald-400">DATABASE_URL</code></p>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 py-6 text-center text-xs text-slate-500">
        <p>
          Estrategia Cuantitativa "Especulación 8 Días de Vencimientos de Contratos Mensuales" | Análisis de Video Hyenuk Chu | TQQQ & SQQQ (${initialCapital.toLocaleString()} USD)
        </p>
      </footer>
    </div>
  );
}
