'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  CheckCircle2,
  XCircle,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Target,
  ShieldAlert,
  Clock,
  Trash2,
  RotateCcw,
  ArrowRight,
  Crosshair,
  Award,
  AlertTriangle,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { ChecklistChoice, LiveEntryAnalysis, PlanTrade } from '@/lib/types';
import { getNextOpexCycle, getUpcomingOpexCycles } from '@/lib/opex';

interface MonthlyPlanSectionProps {
  liveAnalysis: LiveEntryAnalysis | null;
  checklistEvaluation: {
    sqqqScore: number;
    tqqqScore: number;
    recommended: 'SQQQ' | 'TQQQ' | 'NEUTRAL';
    confidence: number;
  };
  checklistSnapshot: {
    momentum: ChecklistChoice;
    ema: ChecklistChoice;
    levels: ChecklistChoice;
    rsi: ChecklistChoice;
    candle: ChecklistChoice;
  };
  stopLossPct: number;
  takeProfitPct: number;
  onGoToChecklist: () => void;
}

const STORAGE_KEY_TRADES = 'opex8_plan_trades_v1';
const STORAGE_KEY_CAPITAL = 'opex8_plan_initial_capital_v1';

const CRITERIA_LABELS: { key: keyof MonthlyPlanSectionProps['checklistSnapshot']; label: string }[] = [
  { key: 'momentum', label: 'Ventana / Momentum' },
  { key: 'ema', label: 'EMAs / Extensión' },
  { key: 'levels', label: 'Niveles / Rango 20d' },
  { key: 'rsi', label: 'RSI (14)' },
  { key: 'candle', label: 'Vela de Giro' },
];

export default function MonthlyPlanSection({
  liveAnalysis,
  checklistEvaluation,
  checklistSnapshot,
  stopLossPct,
  takeProfitPct,
  onGoToChecklist,
}: MonthlyPlanSectionProps) {
  const [initialCapital, setInitialCapital] = useState<number>(10000);
  const [planStopLossPct, setPlanStopLossPct] = useState<number>(1);
  const [planTakeProfitPct, setPlanTakeProfitPct] = useState<number>(25);
  const [trades, setTrades] = useState<PlanTrade[]>([]);
  const [storageMode, setStorageMode] = useState<'neon_db' | 'local_only'>('local_only');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Entry form state
  const nyToday = liveAnalysis?.nyToday || new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const currentCycle = useMemo(() => getNextOpexCycle(nyToday), [nyToday]);
  const upcomingCycles = useMemo(() => getUpcomingOpexCycles(6, nyToday), [nyToday]);

  const [selectedAsset, setSelectedAsset] = useState<'SQQQ' | 'TQQQ'>(
    checklistEvaluation.recommended === 'TQQQ' ? 'TQQQ' : 'SQQQ'
  );
  const [entryPriceInput, setEntryPriceInput] = useState<string>('');
  const [entryDateInput, setEntryDateInput] = useState<string>(nyToday);
  const [entryNotes, setEntryNotes] = useState<string>('');

  // Close form state
  const [closeMode, setCloseMode] = useState<'TP' | 'SL' | 'OPEX'>('OPEX');
  const [exitPriceInput, setExitPriceInput] = useState<string>('');
  const [exitDateInput, setExitDateInput] = useState<string>(nyToday);

  // Capital edit state
  const [editingCapital, setEditingCapital] = useState<boolean>(false);
  const [capitalInput, setCapitalInput] = useState<string>('10000');

  // Sync recommended asset when checklist changes
  useEffect(() => {
    if (checklistEvaluation.recommended === 'SQQQ' || checklistEvaluation.recommended === 'TQQQ') {
      setSelectedAsset(checklistEvaluation.recommended);
    }
  }, [checklistEvaluation.recommended]);

  // Update default entry price when liveAnalysis or selectedAsset changes
  useEffect(() => {
    const livePrice =
      selectedAsset === 'SQQQ'
        ? liveAnalysis?.sqqqPrice || 8.5
        : liveAnalysis?.tqqqPrice || 48.85;
    setEntryPriceInput(livePrice.toFixed(2));
  }, [selectedAsset, liveAnalysis]);

  useEffect(() => {
    setEntryDateInput(nyToday);
    setExitDateInput(nyToday);
  }, [nyToday]);

  // Load plan data from API (with localStorage fallback/sync)
  useEffect(() => {
    let mounted = true;
    async function loadPlan() {
      try {
        const res = await fetch('/api/plan');
        const data = await res.json();
        if (!mounted) return;

        if (data.storage === 'neon_db') {
          setStorageMode('neon_db');
          setInitialCapital(data.initialCapital || 10000);
          setCapitalInput(String(data.initialCapital || 10000));
          setTrades(data.trades || []);
          localStorage.setItem(STORAGE_KEY_CAPITAL, String(data.initialCapital || 10000));
          localStorage.setItem(STORAGE_KEY_TRADES, JSON.stringify(data.trades || []));
        } else {
          setStorageMode('local_only');
          const savedCap = localStorage.getItem(STORAGE_KEY_CAPITAL);
          const savedTrades = localStorage.getItem(STORAGE_KEY_TRADES);
          if (savedCap) {
            setInitialCapital(Number(savedCap));
            setCapitalInput(savedCap);
          }
          if (savedTrades) {
            setTrades(JSON.parse(savedTrades));
          }
        }
      } catch {
        if (!mounted) return;
        const savedCap = localStorage.getItem(STORAGE_KEY_CAPITAL);
        const savedTrades = localStorage.getItem(STORAGE_KEY_TRADES);
        if (savedCap) {
          setInitialCapital(Number(savedCap));
          setCapitalInput(savedCap);
        }
        if (savedTrades) {
          setTrades(JSON.parse(savedTrades));
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    loadPlan();
    return () => {
      mounted = false;
    };
  }, []);

  // Derived plan metrics
  const openTrade = useMemo(() => trades.find((t) => t.status === 'OPEN') || null, [trades]);
  const closedTrades = useMemo(() => trades.filter((t) => t.status === 'CLOSED'), [trades]);

  const currentBalance = useMemo(() => {
    if (closedTrades.length === 0) return initialCapital;
    const last = closedTrades[closedTrades.length - 1];
    return last.balanceAfter ?? initialCapital;
  }, [closedTrades, initialCapital]);

  const totalPnl = currentBalance - initialCapital;
  const totalReturnPct = initialCapital > 0 ? (totalPnl / initialCapital) * 100 : 0;
  const winningCount = closedTrades.filter((t) => (t.pnl || 0) > 0).length;
  const winRate = closedTrades.length > 0 ? (winningCount / closedTrades.length) * 100 : 0;

  // Entry preview calculations
  const parsedEntryPrice = Math.max(0.01, Number(entryPriceInput) || 0);
  const estShares = Math.max(1, Math.floor(currentBalance / parsedEntryPrice));
  const estInvested = Number((estShares * parsedEntryPrice).toFixed(2));
  const estSlPrice = Number((parsedEntryPrice * (1 - planStopLossPct / 100)).toFixed(2));
  const estTpPrice = Number((parsedEntryPrice * (1 + planTakeProfitPct / 100)).toFixed(2));

  // Pre-fill exit price when openTrade or closeMode changes
  useEffect(() => {
    if (!openTrade) return;
    if (closeMode === 'TP') {
      setExitPriceInput(openTrade.tpPrice.toFixed(2));
    } else if (closeMode === 'SL') {
      setExitPriceInput(openTrade.slPrice.toFixed(2));
    } else {
      const livePrice =
        openTrade.asset === 'SQQQ'
          ? liveAnalysis?.sqqqPrice || openTrade.entryPrice
          : liveAnalysis?.tqqqPrice || openTrade.entryPrice;
      setExitPriceInput(livePrice.toFixed(2));
    }
  }, [openTrade, closeMode, liveAnalysis]);

  // Live unrealized PnL for open trade
  const openLiveInfo = useMemo(() => {
    if (!openTrade) return null;
    const livePrice =
      openTrade.asset === 'SQQQ'
        ? liveAnalysis?.sqqqPrice || openTrade.entryPrice
        : liveAnalysis?.tqqqPrice || openTrade.entryPrice;
    const unrealizedPnl = (livePrice - openTrade.entryPrice) * openTrade.shares;
    const unrealizedPct = ((livePrice - openTrade.entryPrice) / openTrade.entryPrice) * 100;
    return {
      livePrice,
      unrealizedPnl: Number(unrealizedPnl.toFixed(2)),
      unrealizedPct: Number(unrealizedPct.toFixed(2)),
    };
  }, [openTrade, liveAnalysis]);

  // Close preview
  const closePreview = useMemo(() => {
    if (!openTrade) return null;
    const exitPrice = Math.max(0.01, Number(exitPriceInput) || openTrade.entryPrice);
    const rawReturnPct = ((exitPrice - openTrade.entryPrice) / openTrade.entryPrice) * 100;
    const pnl = (exitPrice - openTrade.entryPrice) * openTrade.shares;
    const balanceAfter = openTrade.balanceBefore + pnl;
    return {
      exitPrice,
      returnPct: Number(rawReturnPct.toFixed(2)),
      pnl: Number(pnl.toFixed(2)),
      balanceAfter: Number(balanceAfter.toFixed(2)),
    };
  }, [openTrade, exitPriceInput]);

  // Equity curve data
  const equityCurve = useMemo(() => {
    const points = [{ label: 'Inicio', balance: initialCapital, pnl: 0 }];
    closedTrades.forEach((t) => {
      points.push({
        label: t.cycleLabel,
        balance: t.balanceAfter ?? initialCapital,
        pnl: t.pnl ?? 0,
      });
    });
    return points;
  }, [initialCapital, closedTrades]);

  const persistLocal = (nextTrades: PlanTrade[], nextCap = initialCapital) => {
    localStorage.setItem(STORAGE_KEY_TRADES, JSON.stringify(nextTrades));
    localStorage.setItem(STORAGE_KEY_CAPITAL, String(nextCap));
  };

  const handleOpenTrade = async () => {
    if (openTrade || parsedEntryPrice <= 0) return;
    setIsSaving(true);

    const newTrade: PlanTrade = {
      id: `plan-${Date.now()}`,
      cycleLabel: currentCycle.cycleLabel,
      targetOpexDate: currentCycle.targetOpexIso,
      entryDate: entryDateInput || nyToday,
      asset: selectedAsset,
      entryPrice: Number(parsedEntryPrice.toFixed(2)),
      shares: estShares,
      invested: estInvested,
      stopLossPct: planStopLossPct,
      takeProfitPct: planTakeProfitPct,
      slPrice: estSlPrice,
      tpPrice: estTpPrice,
      checklistVerdict: checklistEvaluation.recommended,
      checklistConfidence: checklistEvaluation.confidence,
      checklistSnapshot: { ...checklistSnapshot },
      notes: entryNotes.trim() || undefined,
      status: 'OPEN',
      balanceBefore: Number(currentBalance.toFixed(2)),
      createdAt: new Date().toISOString(),
    };

    const nextTrades = [...trades, newTrade];
    setTrades(nextTrades);
    persistLocal(nextTrades);
    setEntryNotes('');

    try {
      await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open', trade: newTrade }),
      });
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  // Núcleo de cierre reutilizable (manual y automático)
  const closeTradeWith = async (
    trade: PlanTrade,
    exitPriceRaw: number,
    exitDate: string,
    exitReason: string
  ) => {
    const exitPrice = Number(exitPriceRaw.toFixed(2));
    const returnPct = Number((((exitPrice - trade.entryPrice) / trade.entryPrice) * 100).toFixed(2));
    const pnl = Number(((exitPrice - trade.entryPrice) * trade.shares).toFixed(2));
    const balanceAfter = Number((trade.balanceBefore + pnl).toFixed(2));
    const closedAt = new Date().toISOString();

    setTrades((prev) => {
      const next = prev.map((t) =>
        t.id === trade.id
          ? { ...t, status: 'CLOSED' as const, exitDate, exitPrice, exitReason, returnPct, pnl, balanceAfter, closedAt }
          : t
      );
      persistLocal(next);
      return next;
    });

    try {
      await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'close',
          id: trade.id,
          exitDate,
          exitPrice,
          exitReason,
          returnPct,
          pnl,
          balanceAfter,
          closedAt,
        }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleCloseTrade = async () => {
    if (!openTrade || !closePreview) return;
    setIsSaving(true);
    const exitReason =
      closeMode === 'TP'
        ? `Take Profit (+${openTrade.takeProfitPct}%) — manual`
        : closeMode === 'SL'
          ? `Stop Loss (-${openTrade.stopLossPct}%) — manual`
          : 'Cierre manual';
    await closeTradeWith(openTrade, closePreview.exitPrice, exitDateInput || nyToday, exitReason);
    setIsSaving(false);
  };

  // ===== MOTOR DEL SIMULADOR: cierre automático al tocar SL / TP / OPEX =====
  const [autoCheck, setAutoCheck] = useState<{
    checkedAt: string;
    lastPrice?: number;
    lowSinceEntry?: number;
    highSinceEntry?: number;
    source?: string;
    error?: string;
  } | null>(null);
  const [autoCloseNotice, setAutoCloseNotice] = useState<string | null>(null);
  const autoClosingRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!openTrade || isLoading) return;
    let cancelled = false;

    const runCheck = async () => {
      if (autoClosingRef.current === openTrade.id) return;
      try {
        const res = await fetch('/api/plan/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            asset: openTrade.asset,
            entryDate: openTrade.entryDate,
            entryPrice: openTrade.entryPrice,
            slPrice: openTrade.slPrice,
            tpPrice: openTrade.tpPrice,
            targetOpexDate: openTrade.targetOpexDate,
          }),
        });
        const r = await res.json();
        if (cancelled) return;

        setAutoCheck({
          checkedAt: new Date().toLocaleTimeString('es-ES', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          lastPrice: r.lastPrice,
          lowSinceEntry: r.lowSinceEntry,
          highSinceEntry: r.highSinceEntry,
          source: r.source,
          error: r.error,
        });

        if (r.hit && typeof r.exitPrice === 'number' && autoClosingRef.current !== openTrade.id) {
          autoClosingRef.current = openTrade.id;
          const when = `${r.exitDate} ${r.exitTimeEt} ET`;
          const gapTxt = r.gap ? ' (gap: llenado a la apertura)' : '';
          const reason =
            r.hit === 'SL'
              ? `Stop Loss (-${openTrade.stopLossPct}%) — auto ${when}${gapTxt}`
              : r.hit === 'TP'
                ? `Take Profit (+${openTrade.takeProfitPct}%) — auto ${when}${gapTxt}`
                : `Cierre OPEX — auto ${when}`;
          await closeTradeWith(openTrade, r.exitPrice, r.exitDate, reason);
          setAutoCloseNotice(
            `${openTrade.asset} ${openTrade.cycleLabel} cerrada automáticamente: ${reason} @ $${r.exitPrice.toFixed(2)}`
          );
        }
      } catch (e) {
        if (!cancelled) {
          setAutoCheck({ checkedAt: new Date().toLocaleTimeString('es-ES'), error: (e as Error).message });
        }
      }
    };

    runCheck();
    const id = setInterval(runCheck, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTrade?.id, isLoading]);

  const handleDeleteTrade = async (id: string) => {
    const nextTrades = trades.filter((t) => t.id !== id);
    setTrades(nextTrades);
    persistLocal(nextTrades);
    try {
      await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveInitialCapital = async () => {
    const cap = Math.max(100, Number(capitalInput) || 10000);
    setInitialCapital(cap);
    setEditingCapital(false);
    persistLocal(trades, cap);
    try {
      await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_capital', initialCapital: cap }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleResetPlan = async () => {
    if (!window.confirm('¿Reiniciar todo el historial del plan mensual a $10,000?')) return;
    setTrades([]);
    setInitialCapital(10000);
    setCapitalInput('10000');
    persistLocal([], 10000);
    try {
      await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', initialCapital: 10000 }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const isEntryTuesdayToday = nyToday === currentCycle.entryStartIso;
  const isWithinEntryWindow = isEntryTuesdayToday;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Play className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                Ejecución Real del Plan Mensual — OPEX 8 Días
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono flex items-center gap-1">
                <Database className="w-3 h-3 text-emerald-400" />
                {storageMode === 'neon_db' ? 'Neon Postgres + Local' : 'Local Storage'}
              </span>
            </div>
            <h2 className="text-2xl font-black text-white">
              Bitácora de Ejecución Mensual (${initialCapital.toLocaleString()} Inicial)
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl">
              Regla oficial del plan: entrar los <strong className="text-white">martes previos al vencimiento de cada 3er viernes al cierre normal (4:00 PM EST)</strong> según el Checklist de Próxima Entrada, con <strong className="text-rose-300">Stop Loss -{planStopLossPct}%</strong>, <strong className="text-emerald-300">Take Profit +{planTakeProfitPct}%</strong> o cierre en OPEX.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editingCapital ? (
              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1">
                <span className="text-xs text-slate-400">$</span>
                <input
                  type="number"
                  value={capitalInput}
                  onChange={(e) => setCapitalInput(e.target.value)}
                  className="w-24 bg-transparent text-xs font-mono text-white focus:outline-none"
                />
                <button
                  onClick={handleSaveInitialCapital}
                  className="px-2 py-1 rounded bg-emerald-500 text-slate-950 text-[11px] font-bold"
                >
                  Guardar
                </button>
              </div>
            ) : (
              <button
                onClick={() => setEditingCapital(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
              >
                Capital Inicial: ${initialCapital.toLocaleString()}
              </button>
            )}

            <button
              onClick={handleResetPlan}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-xs font-semibold text-rose-300 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar Plan
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center justify-between">
              Capital Actual del Plan
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </span>
            <div className="text-2xl font-black font-mono text-white">
              ${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <span className="text-[11px] text-slate-400 block">
              Base compuesto para la siguiente entrada
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center justify-between">
              Rendimiento Acumulado
              {totalPnl >= 0 ? (
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-400" />
              )}
            </span>
            <div
              className={`text-2xl font-black font-mono ${
                totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {totalPnl >= 0 ? '+' : ''}${totalPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <span
              className={`text-[11px] font-mono block ${
                totalReturnPct >= 0 ? 'text-emerald-300/80' : 'text-rose-300/80'
              }`}
            >
              {totalReturnPct >= 0 ? '+' : ''}
              {totalReturnPct.toFixed(2)}% sobre ${initialCapital.toLocaleString()}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center justify-between">
              Meses Ejecutados & Win Rate
              <Award className="w-4 h-4 text-amber-400" />
            </span>
            <div className="text-2xl font-black font-mono text-white">
              {closedTrades.length}{' '}
              <span className="text-sm font-normal text-slate-400">
                ({winRate.toFixed(0)}% Win)
              </span>
            </div>
            <span className="text-[11px] text-slate-400 block">
              {winningCount} ganadoras / {closedTrades.length - winningCount} perdedoras
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center justify-between">
              Ciclo Actual ({currentCycle.cycleLabel})
              <Calendar className="w-4 h-4 text-blue-400" />
            </span>
            <div className="text-sm font-bold text-white pt-1">
              {openTrade ? (
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <Clock className="w-4 h-4" />
                  Posición {openTrade.asset} Abierta
                </span>
              ) : isWithinEntryWindow ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  HOY Martes — Cierre 4:00 PM EST
                </span>
              ) : (
                <span className="text-slate-200">{currentCycle.entryStartLabel} (4:00 PM)</span>
              )}
            </div>
            <span className="text-[11px] text-slate-400 block">
              OPEX: {currentCycle.targetOpexLabel}
            </span>
          </div>
        </div>
      </section>

      {/* AUTO-CLOSE NOTICE */}
      {autoCloseNotice && (
        <div className="p-4 rounded-2xl bg-blue-950/40 border border-blue-500/50 flex items-start justify-between gap-3 shadow-xl">
          <div className="flex items-start gap-3 text-sm text-blue-100">
            <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <span>{autoCloseNotice}</span>
          </div>
          <button onClick={() => setAutoCloseNotice(null)} className="text-blue-300 hover:text-white">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ACTIVE POSITION OR NEXT ENTRY EXECUTION */}
      {openTrade ? (
        <section className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-950/20 via-slate-900 to-slate-900 p-6 space-y-5 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  POSICIÓN ACTIVA — {openTrade.cycleLabel.toUpperCase()}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    openTrade.asset === 'SQQQ'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {openTrade.asset} ({openTrade.shares} acciones)
                </span>
              </div>
              <h3 className="text-xl font-bold text-white">
                Seguimiento y Cierre Automático Según el Plan
              </h3>
              <p className="text-xs text-slate-300">
                Entrada ejecutada el <strong className="text-white">{openTrade.entryDate}</strong> a{' '}
                <strong className="text-white">${openTrade.entryPrice.toFixed(2)}</strong> (Invertido:{' '}
                <strong className="text-white">${openTrade.invested.toLocaleString()}</strong>) • Vencimiento OPEX:{' '}
                <strong className="text-blue-300">{openTrade.targetOpexDate}</strong>
              </p>
              <p className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Monitor activo (barras 5m, cada 60s)
                {autoCheck && (
                  <>
                    {' '}• último chequeo {autoCheck.checkedAt} ET
                    {autoCheck.lowSinceEntry !== undefined && <> • mín ${autoCheck.lowSinceEntry.toFixed(2)}</>}
                    {autoCheck.highSinceEntry !== undefined && <> • máx ${autoCheck.highSinceEntry.toFixed(2)}</>}
                    {autoCheck.error && <span className="text-amber-400"> • {autoCheck.error}</span>}
                  </>
                )}
              </p>
            </div>

            {openLiveInfo && (
              <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 text-right">
                <span className="text-[10px] uppercase text-slate-400 block">
                  PnL Flotante (Precio actual ${openLiveInfo.livePrice.toFixed(2)})
                </span>
                <span
                  className={`text-xl font-black font-mono ${
                    openLiveInfo.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {openLiveInfo.unrealizedPnl >= 0 ? '+' : ''}$
                  {openLiveInfo.unrealizedPnl.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  ({openLiveInfo.unrealizedPct >= 0 ? '+' : ''}
                  {openLiveInfo.unrealizedPct}%)
                </span>
              </div>
            )}
          </div>

          {/* Plan Levels */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/30">
              <span className="text-xs font-bold text-rose-400 block">
                Stop Loss del Plan (-{openTrade.stopLossPct}%)
              </span>
              <span className="text-xl font-black font-mono text-white">
                ${openTrade.slPrice.toFixed(2)}
              </span>
              <span className="text-[11px] text-slate-400 block mt-1">
                Riesgo máx: -${((openTrade.entryPrice - openTrade.slPrice) * openTrade.shares).toFixed(2)}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/30">
              <span className="text-xs font-bold text-blue-400 block">
                Cierre Automático OPEX (3er viernes)
              </span>
              <span className="text-xl font-black font-mono text-white">
                {openTrade.targetOpexDate}
              </span>
              <span className="text-[11px] text-slate-400 block mt-1">
                Se cierra solo si no tocó SL ni TP
              </span>
            </div>

            <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
              <span className="text-xs font-bold text-emerald-400 block">
                Take Profit del Plan (+{openTrade.takeProfitPct}%)
              </span>
              <span className="text-xl font-black font-mono text-white">
                ${openTrade.tpPrice.toFixed(2)}
              </span>
              <span className="text-[11px] text-slate-400 block mt-1">
                Objetivo: +${((openTrade.tpPrice - openTrade.entryPrice) * openTrade.shares).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Close Controls */}
          <div className="p-5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-emerald-400" />
              Cierre Manual (solo si quieres salir antes del plan)
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <button
                onClick={() => setCloseMode('TP')}
                className={`p-3 rounded-xl border text-left transition ${
                  closeMode === 'TP'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>Take Profit (+{openTrade.takeProfitPct}%)</span>
                  <Target className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-mono block mt-1">
                  Precio objetivo: ${openTrade.tpPrice.toFixed(2)}
                </span>
              </button>

              <button
                onClick={() => setCloseMode('SL')}
                className={`p-3 rounded-xl border text-left transition ${
                  closeMode === 'SL'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>Stop Loss (-{openTrade.stopLossPct}%)</span>
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-mono block mt-1">
                  Precio stop: ${openTrade.slPrice.toFixed(2)}
                </span>
              </button>

              <button
                onClick={() => setCloseMode('OPEX')}
                className={`p-3 rounded-xl border text-left transition ${
                  closeMode === 'OPEX'
                    ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>Cierre OPEX (3er Viernes)</span>
                  <Calendar className="w-4 h-4" />
                </div>
                <span className="text-[11px] font-mono block mt-1">
                  Mercado: ${openLiveInfo?.livePrice.toFixed(2)}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Precio de Salida ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={exitPriceInput}
                  onChange={(e) => setExitPriceInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Fecha de Cierre</label>
                <input
                  type="date"
                  value={exitDateInput}
                  onChange={(e) => setExitDateInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                onClick={handleCloseTrade}
                disabled={isSaving}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition shadow-lg shadow-emerald-500/20 disabled:opacity-50"
              >
                {isSaving ? 'Cerrando...' : 'Cerrar Manualmente'}
              </button>
            </div>

            {closePreview && (
              <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <span className="text-slate-400">
                  Resultado estimado:{' '}
                  <strong
                    className={closePreview.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                  >
                    {closePreview.pnl >= 0 ? '+' : ''}${closePreview.pnl.toFixed(2)} (
                    {closePreview.returnPct >= 0 ? '+' : ''}
                    {closePreview.returnPct}%)
                  </strong>
                </span>
                <span className="text-slate-400">
                  Nuevo Capital del Plan:{' '}
                  <strong className="text-white">${closePreview.balanceAfter.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
                </span>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="space-y-1">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                Nueva Ejecución — {currentCycle.cycleLabel}
              </span>
              <h3 className="text-xl font-bold text-white">
                Ejecutar Entrada Según el Checklist de Próxima Entrada
              </h3>
              <p className="text-xs text-slate-300">
                Ventana operativa: <strong className="text-white">{currentCycle.entryWindowLabel}</strong> → Cierre OPEX:{' '}
                <strong className="text-blue-300">{currentCycle.targetOpexLabel}</strong>
              </p>
            </div>

            <button
              onClick={onGoToChecklist}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition self-start md:self-auto"
            >
              Revisar Checklist Completo
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Checklist Snapshot & Verdict */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Estado del Checklist (5 Criterios)</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    checklistEvaluation.recommended === 'SQQQ'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : checklistEvaluation.recommended === 'TQQQ'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  }`}
                >
                  {checklistEvaluation.recommended === 'NEUTRAL'
                    ? 'NEUTRAL (Sin señal clara)'
                    : `${checklistEvaluation.recommended} (${checklistEvaluation.confidence}%)`}
                </span>
              </div>

              <div className="space-y-2">
                {CRITERIA_LABELS.map((item) => {
                  const val = checklistSnapshot[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800/80 text-xs"
                    >
                      <span className="text-slate-300">{item.label}</span>
                      <span
                        className={`font-mono font-bold uppercase text-[11px] ${
                          val === 'sqqq'
                            ? 'text-rose-400'
                            : val === 'tqqq'
                              ? 'text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {val === 'sqqq' ? 'SQQQ (Short)' : val === 'tqqq' ? 'TQQQ (Long)' : 'Neutral'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {checklistEvaluation.recommended === 'NEUTRAL' && (
                <div className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    El checklist está neutral. Puedes esperar confirmación o ajustar los 5 criterios en &quot;Próxima Entrada&quot; antes de ejecutar.
                  </span>
                </div>
              )}
            </div>

            {/* Order Execution Form */}
            <div className="lg:col-span-7 p-5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">Parámetros de Ejecución (${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })})</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setSelectedAsset('SQQQ')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      selectedAsset === 'SQQQ'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    SQQQ (3x Short)
                  </button>
                  <button
                    onClick={() => setSelectedAsset('TQQQ')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      selectedAsset === 'TQQQ'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    TQQQ (3x Bull)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Precio Entrada ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={entryPriceInput}
                    onChange={(e) => setEntryPriceInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Fecha de Ejecución</label>
                  <input
                    type="date"
                    value={entryDateInput}
                    onChange={(e) => setEntryDateInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Acciones Calculadas</label>
                  <div className="px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800 text-sm font-mono font-bold text-white">
                    {estShares} acc. (${estInvested.toLocaleString()})
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-500/30 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-rose-300 block">Stop Loss (-{planStopLossPct}%)</span>
                    <strong className="text-sm text-white">${estSlPrice.toFixed(2)}</strong>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">SL%</span>
                    <input
                      type="number"
                      min="0.5"
                      max="50"
                      step="0.5"
                      value={planStopLossPct}
                      onChange={(e) => setPlanStopLossPct(Math.max(0.5, Number(e.target.value) || 1))}
                      className="w-14 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white text-right"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-emerald-300 block">Take Profit (+{planTakeProfitPct}%)</span>
                    <strong className="text-sm text-white">${estTpPrice.toFixed(2)}</strong>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">TP%</span>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      step="1"
                      value={planTakeProfitPct}
                      onChange={(e) => setPlanTakeProfitPct(Math.max(1, Number(e.target.value) || 25))}
                      className="w-14 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white text-right"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Nota opcional (ej. &quot;Entrada 4:00 PM EST según checklist&quot;)</label>
                <input
                  type="text"
                  placeholder="Anotación de la entrada..."
                  value={entryNotes}
                  onChange={(e) => setEntryNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                onClick={handleOpenTrade}
                disabled={isSaving || isLoading}
                className={`w-full py-3 px-4 rounded-xl font-bold text-sm transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 ${
                  selectedAsset === 'SQQQ'
                    ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-rose-500/20'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                }`}
              >
                <Play className="w-4 h-4" />
                {isSaving
                  ? 'Registrando...'
                  : `Ejecutar Entrada de ${currentCycle.cycleLabel}: ${estShares} ${selectedAsset} @ $${parsedEntryPrice.toFixed(2)}`}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* UPCOMING MONTHS ROADMAP & EQUITY CURVE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Roadmap: This week & upcoming months */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                Hoja de Ruta: Esta Semana y Próximos Meses
              </h3>
              <p className="text-xs text-slate-400">
                Martes previo al vencimiento de cada 3er viernes al cierre normal (4:00 PM EST)
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {upcomingCycles.map((cycle, idx) => {
              const matchingTrade = trades.find((t) => t.cycleLabel === cycle.cycleLabel);
              return (
                <div
                  key={cycle.targetOpexIso}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    idx === 0
                      ? 'bg-emerald-950/20 border-emerald-500/40'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{cycle.cycleLabel}</span>
                      {idx === 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                          ESTA SEMANA / ACTUAL
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Entrada: <strong className="text-slate-200">Martes {cycle.entryStartIso} (4:00 PM EST)</strong> • OPEX:{' '}
                      <strong className="text-blue-300">Viernes {cycle.targetOpexIso}</strong>
                    </p>
                  </div>

                  <div>
                    {matchingTrade ? (
                      matchingTrade.status === 'OPEN' ? (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[11px] font-bold border border-amber-500/30">
                          Abierta ({matchingTrade.asset})
                        </span>
                      ) : (
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono border ${
                            (matchingTrade.pnl || 0) >= 0
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          Cerrada {(matchingTrade.returnPct || 0) >= 0 ? '+' : ''}
                          {matchingTrade.returnPct}%
                        </span>
                      )
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-400 text-[11px] border border-slate-800">
                        Pendiente
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Plan Equity Curve */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4 shadow-xl">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Evolución del Capital (${initialCapital.toLocaleString()})
            </h3>
            <p className="text-xs text-slate-400">
              Crecimiento compuesto real mes a mes de tu plan ejecutado
            </p>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={equityCurve} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="planBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                  formatter={(value: any) => [`$${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 'Capital']}
                />
                <ReferenceLine y={initialCapital} stroke="#475569" strokeDasharray="3 3" />
                <Area
                  type="monotone"
                  dataKey="balance"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#planBalanceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* EXECUTION HISTORY TABLE */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">Historial de Ejecuciones del Plan</h3>
            <p className="text-xs text-slate-400">
              Registro completo de entradas ejecutadas según el checklist y cierres del plan
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">{trades.length} registros</span>
        </div>

        {trades.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400">
            Aún no has ejecutado ninguna operación en el plan mensual. Cuando ejecutes la entrada de{' '}
            <strong className="text-white">{currentCycle.cycleLabel}</strong> aparecerá aquí.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                  <th className="py-2.5 px-3">Ciclo</th>
                  <th className="py-2.5 px-3">Activo</th>
                  <th className="py-2.5 px-3">Checklist</th>
                  <th className="py-2.5 px-3">Entrada</th>
                  <th className="py-2.5 px-3">Salida</th>
                  <th className="py-2.5 px-3">Motivo Cierre</th>
                  <th className="py-2.5 px-3 text-right">PnL ($)</th>
                  <th className="py-2.5 px-3 text-right">Capital Final</th>
                  <th className="py-2.5 px-3 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {trades.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-3 font-semibold text-white">
                      {t.cycleLabel}
                      <span className="block text-[10px] font-normal text-slate-400">
                        {t.entryDate}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          t.asset === 'SQQQ'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {t.asset}
                      </span>
                      <span className="block text-[10px] text-slate-400 font-mono mt-0.5">
                        {t.shares} acc.
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300">
                      {t.checklistVerdict} ({t.checklistConfidence}%)
                    </td>
                    <td className="py-3 px-3 font-mono text-white">
                      ${t.entryPrice.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 font-mono text-white">
                      {t.status === 'CLOSED' && t.exitPrice !== undefined ? (
                        <>
                          ${t.exitPrice.toFixed(2)}
                          <span className="block text-[10px] text-slate-400">{t.exitDate}</span>
                        </>
                      ) : (
                        <span className="text-amber-400 font-sans">Abierta</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-300">
                      {t.exitReason || 'En curso (SL/TP/OPEX)'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold">
                      {t.status === 'CLOSED' && t.pnl !== undefined ? (
                        <span className={t.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)} ({t.returnPct}%)
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-white">
                      {t.status === 'CLOSED' && t.balanceAfter !== undefined
                        ? `$${t.balanceAfter.toLocaleString('en-US', { minimumFractionDigits: 2 })}`
                        : `$${t.balanceBefore.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() => handleDeleteTrade(t.id)}
                        title="Eliminar registro"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
