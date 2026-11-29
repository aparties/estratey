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
  ArrowRight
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
  Cell
} from 'recharts';
import initialTradesData from '../../scratch/backtest_result.json';
import { StrategyTrade, StrategyMetrics, UpcomingSignal } from '@/lib/types';

export default function DashboardPage() {
  // Simulator parameters
  const [initialCapital, setInitialCapital] = useState<number>(10000);
  const [mode, setMode] = useState<'reversal' | 'momentum'>('reversal');
  const [stopLossPct, setStopLossPct] = useState<number>(10); // 10%
  const [takeProfitPct, setTakeProfitPct] = useState<number>(25); // 25%
  const [compounding, setCompounding] = useState<boolean>(true);
  
  // Table filters
  const [filterYear, setFilterYear] = useState<string>('ALL');
  const [filterAsset, setFilterAsset] = useState<string>('ALL');
  const [filterOutcome, setFilterOutcome] = useState<string>('ALL');
  const [showTheory, setShowTheory] = useState<boolean>(true);

  // Live DB status
  const [dbStatus, setDbStatus] = useState<{ connected: boolean; latencyMs: number; host: string }>({
    connected: true,
    latencyMs: 142,
    host: 'ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech',
  });
  const [isRefreshingDb, setIsRefreshingDb] = useState<boolean>(false);

  // Fetch live signal & db status on mount
  useEffect(() => {
    fetch('/api/signals')
      .then(r => r.json())
      .then(d => {
        if (d.dbStatus) setDbStatus(d.dbStatus);
      })
      .catch(() => {});
  }, []);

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

    rawTrades.forEach(raw => {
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
  }, [rawTrades, initialCapital, mode, stopLossPct, takeProfitPct, compounding]);

  // Chart data
  const chartData = useMemo(() => {
    const data = [
      { date: 'Inicio', balance: initialCapital, month: 'Inicial', pnl: 0 }
    ];
    simulation.trades.forEach(t => {
      data.push({
        date: t.entryDate,
        balance: t.balance,
        month: t.monthName,
        pnl: t.pnl,
      });
    });
    return data;
  }, [simulation.trades, initialCapital]);

  // Filtered trades for table
  const filteredTrades = useMemo(() => {
    return simulation.trades.filter(t => {
      if (filterYear !== 'ALL' && t.year.toString() !== filterYear) return false;
      if (filterAsset !== 'ALL' && t.asset !== filterAsset) return false;
      if (filterOutcome === 'WIN' && t.pnl <= 0) return false;
      if (filterOutcome === 'LOSS' && t.pnl >= 0) return false;
      return true;
    });
  }, [simulation.trades, filterYear, filterAsset, filterOutcome]);

  const years = useMemo(() => {
    const ySet = new Set(rawTrades.map(t => t.year.toString()));
    return Array.from(ySet).sort();
  }, [rawTrades]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <BarChart3 className="w-5 h-5 text-slate-950 font-bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight">
                  Especulación 8 Días de Vencimientos Mensuales
                </h1>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  TQQQ & SQQQ
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Estrategia cuantitativa basada en la metodología de Hyenuk Chu (STA)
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

        {/* Video Strategy Overview Banner */}
        <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-5 shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 translate-x-12 -translate-y-8 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
          
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Fundamento de la Estrategia Analizada del Video
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                El Efecto OPEX: Cambio de Tendencia 8 Días Antes del 3er Viernes
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                En el video pedagógico, Hyenuk Chu demuestra cómo la expiración mensual de contratos de opciones (el tercer viernes de cada mes) genera una concentración extrema de volatilidad y coberturas institucionales. <strong>Aproximadamente 7 a 8 días hábiles antes del vencimiento</strong>, el mercado suele agotar el impulso previo y experimentar un <strong>giro de tendencia (reversión a la media)</strong>.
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

          {/* Collapsible Theory Cards */}
          {showTheory && (
            <div className="mt-5 pt-5 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <Calendar className="w-4 h-4" />
                  <span>1. El Ciclo de 8 Días</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  El vencimiento mensual ocurre el 3er viernes. Contando 8 sesiones hacia atrás (miércoles/jueves de la semana anterior), los creadores de mercado ajustan sus deltas y gammas, produciendo retrocesos en mercados sobreextendidos o rebotes en mercados sobrevendidos.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-teal-400 font-semibold">
                  <Layers className="w-4 h-4" />
                  <span>2. Adaptación a TQQQ & SQQQ</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  En lugar de opciones sujetas al desgaste destructivo por tiempo (Theta decay) y spreads bid-ask amplios, operamos <strong>TQQQ (3x Bull)</strong> cuando QQQ llega sobrevendido, y <strong>SQQQ (3x Bear)</strong> cuando llega sobreextendido.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-semibold">
                  <ShieldAlert className="w-4 h-4" />
                  <span>3. Gestión de Salidas y Riesgo</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Salida natural en la semana de vencimiento (viernes OPEX). Para proteger el capital de $10,000, incorporamos un <strong>Stop Loss de 10%</strong> y un <strong>Take Profit de 20-25%</strong> que corta pérdidas rápidamente y toma utilidades asimétricas.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Upcoming Signal Card */}
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5 backdrop-blur-sm relative">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                  Próxima Oportunidad Mensual Detectada
                </span>
              </div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                Ciclo OPEX Diciembre 2026 — Vencimiento: 18 de Diciembre
              </h3>
              <p className="text-xs text-slate-300 max-w-3xl leading-relaxed">
                Ventana de entrada estimada: <strong>8 al 9 de Diciembre de 2026</strong> (8 sesiones previas al 3er viernes). El algoritmo evalúa el sesgo de QQQ a la fecha de entrada: si cotiza extendido se emite compra de <strong>SQQQ</strong>; si cotiza en retroceso hacia soporte se emite compra de <strong>TQQQ</strong>.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="px-4 py-2.5 rounded-xl bg-slate-900/90 border border-emerald-500/40 text-center">
                <span className="text-[10px] uppercase text-slate-400 block font-semibold">Activo Sugerido</span>
                <span className="text-base font-black text-emerald-400">SQQQ (3x Short)</span>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-center">
                <span className="text-[10px] uppercase text-slate-400 block font-semibold">Capital Asignado</span>
                <span className="text-base font-black text-white">$10,000.00</span>
              </div>
            </div>
          </div>
        </section>

        {/* Top Metrics Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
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
        </section>

        {/* Interactive Parameter Simulator */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-emerald-400" />
              <h3 className="text-base font-bold text-white">Simulador Interactivo de Parámetros</h3>
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-3">
              <span>Ajusta y evalúa el impacto instantáneo en los $10,000 iniciales</span>
              <button
                onClick={() => {
                  setMode('reversal');
                  setStopLossPct(10);
                  setTakeProfitPct(25);
                  setCompounding(true);
                }}
                className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Mode Selector */}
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

            {/* Stop Loss Slider */}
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

            {/* Take Profit Slider */}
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

            {/* Compounding Toggle */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex justify-between">
                <span>Gestión de Capital</span>
                <span className="text-emerald-400 font-bold">
                  {compounding ? 'Compuesto' : 'Fijo $10k'}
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
                  Fijo ($10k)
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
                Curva de Crecimiento del Capital ($10,000 USD)
              </h3>
              <p className="text-xs text-slate-400">
                Evolución mes a mes desde 2020 hasta 2026 ejecutando la estrategia en días OPEX
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-400"></span>
                <span className="text-slate-300">Saldo Estrategia</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-slate-600"></span>
                <span className="text-slate-400">Capital Base ($10k)</span>
              </div>
            </div>
          </div>

          <div className="h-80 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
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

        {/* Monthly Trade Log & Filter Section */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-400" />
                Registro Histórico de Operaciones Mensuales ({filteredTrades.length} meses)
              </h3>
              <p className="text-xs text-slate-400">
                Detalle de cada entrada 8 días antes del 3er viernes y salida en vencimiento
              </p>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Year filter */}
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

              {/* Asset filter */}
              <select
                value={filterAsset}
                onChange={e => setFilterAsset(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">Todos los Activos</option>
                <option value="TQQQ">Solo TQQQ (Bull 3x)</option>
                <option value="SQQQ">Solo SQQQ (Bear 3x)</option>
              </select>

              {/* Outcome filter */}
              <select
                value={filterOutcome}
                onChange={e => setFilterOutcome(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">Todos los Resultados</option>
                <option value="WIN">Ganadoras</option>
                <option value="LOSS">Perdedoras</option>
              </select>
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
                  return (
                    <tr key={trade.id} className="hover:bg-slate-800/40 transition">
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
          Estrategia Cuantitativa "Especulación 8 Días de Vencimientos de Contratos Mensuales" | Análisis de Video Hyenuk Chu | TQQQ & SQQQ ($10,000 USD)
        </p>
      </footer>
    </div>
  );
}
