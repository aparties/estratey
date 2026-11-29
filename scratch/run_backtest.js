const fs = require('fs');
const path = require('path');

const qqqData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/qqq.json'), 'utf8'));
const tqqqData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/tqqq.json'), 'utf8'));
const sqqqData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/sqqq.json'), 'utf8'));

// Build lookup maps by date string
const qqqMap = new Map(qqqData.map((d, i) => [d.date, { ...d, index: i }]));
const tqqqMap = new Map(tqqqData.map(d => [d.date, d]));
const sqqqMap = new Map(sqqqData.map(d => [d.date, d]));

function getThirdFriday(year, month) {
  const firstDay = new Date(Date.UTC(year, month, 1));
  const firstDow = firstDay.getUTCDay();
  let daysToFriday = (5 - firstDow + 7) % 7;
  let firstFridayDate = 1 + daysToFriday;
  let thirdFridayDate = firstFridayDate + 14;
  const d = new Date(Date.UTC(year, month, thirdFridayDate));
  return d.toISOString().split('T')[0];
}

// Calculate EMA
function calcEMA(data, period) {
  const k = 2 / (period + 1);
  const ema = new Array(data.length);
  ema[0] = data[0].close;
  for (let i = 1; i < data.length; i++) {
    ema[i] = data[i].close * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

const ema8 = calcEMA(qqqData, 8);
const ema21 = calcEMA(qqqData, 21);
qqqData.forEach((d, i) => {
  d.ema8 = ema8[i];
  d.ema21 = ema21[i];
});

function runSimulation(options = {}) {
  const {
    initialCapital = 10000,
    daysBeforeOpex = 8, // 7 or 8 trading days
    lookbackDays = 5,   // lookback to measure prior momentum
    mode = 'reversal',  // 'reversal' (Hyenuk's thesis: overextended -> reverse) or 'momentum'
    stopLossPct = null, // e.g. 0.10 (10%)
    takeProfitPct = null,// e.g. 0.20 (20%)
    exitAt = 'opex_close', // 'opex_close' or 'opex_open' or 'day_before_opex'
    compounding = true  // reinvest full balance or fixed $10k per trade
  } = options;

  let capital = initialCapital;
  const trades = [];

  // Generate monthly cycles from 2020 to 2026
  for (let year = 2020; year <= 2026; year++) {
    for (let month = 0; month < 12; month++) {
      // Don't go beyond available data
      const targetOpexDate = getThirdFriday(year, month);
      
      // Find closest trading day <= targetOpexDate
      let opexIndex = -1;
      for (let i = qqqData.length - 1; i >= 0; i--) {
        if (qqqData[i].date <= targetOpexDate) {
          opexIndex = i;
          break;
        }
      }
      if (opexIndex < 0) continue;

      const opexBar = qqqData[opexIndex];
      // Check if opexBar is actually around 3rd Friday (within 4 days)
      const diffDays = (new Date(targetOpexDate) - new Date(opexBar.date)) / (1000 * 60 * 60 * 24);
      if (diffDays > 4) continue; // Future month not yet reached

      const entryIndex = opexIndex - daysBeforeOpex;
      if (entryIndex < lookbackDays || entryIndex < 0) continue;

      const entryBar = qqqData[entryIndex];
      const priorBar = qqqData[entryIndex - lookbackDays];

      // Measure prior trend in QQQ
      const qqqPriorReturn = (entryBar.close - priorBar.close) / priorBar.close;
      const isPriorBullish = qqqPriorReturn > 0;

      // Asset selection
      let assetToBuy;
      let reason;
      if (mode === 'reversal') {
        // Hyenuk's thesis: market overbought -> expect drop -> buy SQQQ (bear)
        // market oversold -> expect bounce -> buy TQQQ (bull)
        if (isPriorBullish) {
          assetToBuy = 'SQQQ';
          reason = `QQQ +${(qqqPriorReturn * 100).toFixed(1)}% en ${lookbackDays}d (Sobrecomprado/Resistencia) -> Especulación Bajista (SQQQ)`;
        } else {
          assetToBuy = 'TQQQ';
          reason = `QQQ ${(qqqPriorReturn * 100).toFixed(1)}% en ${lookbackDays}d (Sobrevendido/Soporte) -> Especulación Alcista (TQQQ)`;
        }
      } else {
        // Momentum
        if (isPriorBullish) {
          assetToBuy = 'TQQQ';
          reason = `QQQ +${(qqqPriorReturn * 100).toFixed(1)}% en ${lookbackDays}d -> Continuación Alcista (TQQQ)`;
        } else {
          assetToBuy = 'SQQQ';
          reason = `QQQ ${(qqqPriorReturn * 100).toFixed(1)}% en ${lookbackDays}d -> Continuación Bajista (SQQQ)`;
        }
      }

      // Check asset data availability
      const assetMap = assetToBuy === 'TQQQ' ? tqqqMap : sqqqMap;
      const assetEntry = assetMap.get(entryBar.date);
      if (!assetEntry) continue;

      const entryPrice = assetEntry.close; // or open next day, let's use close of day -8

      // Determine exit
      let exitIndex = opexIndex;
      if (exitAt === 'day_before_opex') exitIndex = opexIndex - 1;
      
      let exitDate = qqqData[exitIndex].date;
      let assetExit = assetMap.get(exitDate);
      if (!assetExit) continue;

      let exitPrice = assetExit.close;
      let exitReason = 'Vencimiento Mensual (OPEX)';

      // Check intraday/daily SL / TP between entry and exit
      if (stopLossPct !== null || takeProfitPct !== null) {
        for (let k = entryIndex + 1; k <= exitIndex; k++) {
          const dateK = qqqData[k].date;
          const barK = assetMap.get(dateK);
          if (!barK) continue;

          // Check low for SL
          if (stopLossPct !== null) {
            const lowPct = (barK.low - entryPrice) / entryPrice;
            if (lowPct <= -stopLossPct) {
              exitPrice = entryPrice * (1 - stopLossPct);
              exitDate = dateK;
              exitReason = `Stop Loss (-${(stopLossPct * 100).toFixed(0)}%)`;
              break;
            }
          }

          // Check high for TP
          if (takeProfitPct !== null) {
            const highPct = (barK.high - entryPrice) / entryPrice;
            if (highPct >= takeProfitPct) {
              exitPrice = entryPrice * (1 + takeProfitPct);
              exitDate = dateK;
              exitReason = `Take Profit (+${(takeProfitPct * 100).toFixed(0)}%)`;
              break;
            }
          }
        }
      }

      const returnPct = (exitPrice - entryPrice) / entryPrice;
      const tradeCapital = compounding ? capital : initialCapital;
      const shares = Math.floor(tradeCapital / entryPrice);
      const invested = shares * entryPrice;
      const profitLoss = shares * (exitPrice - entryPrice);

      capital = compounding ? (capital + profitLoss) : (capital + profitLoss);

      trades.push({
        id: trades.length + 1,
        year,
        month: month + 1,
        monthName: new Date(year, month, 1).toLocaleString('es-ES', { month: 'short', year: 'numeric' }),
        targetOpexDate,
        entryDate: entryBar.date,
        entryPrice: Number(entryPrice.toFixed(2)),
        exitDate,
        exitPrice: Number(exitPrice.toFixed(2)),
        exitReason,
        asset: assetToBuy,
        reason,
        qqqPriorReturnPct: Number((qqqPriorReturn * 100).toFixed(2)),
        qqqEntryPrice: Number(entryBar.close.toFixed(2)),
        qqqExitPrice: Number(qqqData[exitIndex].close.toFixed(2)),
        shares,
        invested: Number(invested.toFixed(2)),
        returnPct: Number((returnPct * 100).toFixed(2)),
        pnl: Number(profitLoss.toFixed(2)),
        balance: Number(capital.toFixed(2))
      });
    }
  }

  // Summary Metrics
  const totalTrades = trades.length;
  const winningTrades = trades.filter(t => t.pnl > 0);
  const losingTrades = trades.filter(t => t.pnl < 0);
  const winRate = totalTrades > 0 ? (winningTrades.length / totalTrades) * 100 : 0;
  
  const totalPnl = capital - initialCapital;
  const totalReturnPct = ((capital - initialCapital) / initialCapital) * 100;

  const grossProfit = winningTrades.reduce((acc, t) => acc + t.pnl, 0);
  const grossLoss = Math.abs(losingTrades.reduce((acc, t) => acc + t.pnl, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? 999 : 0);

  // Max Drawdown calculation
  let peak = initialCapital;
  let maxDrawdown = 0;
  let maxDrawdownPct = 0;
  trades.forEach(t => {
    if (t.balance > peak) peak = t.balance;
    const dd = peak - t.balance;
    const ddPct = (dd / peak) * 100;
    if (dd > maxDrawdown) maxDrawdown = dd;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
  });

  return {
    config: options,
    summary: {
      initialCapital,
      finalCapital: Number(capital.toFixed(2)),
      totalReturnPct: Number(totalReturnPct.toFixed(2)),
      totalPnl: Number(totalPnl.toFixed(2)),
      totalTrades,
      winningTrades: winningTrades.length,
      losingTrades: losingTrades.length,
      winRate: Number(winRate.toFixed(2)),
      profitFactor: Number(profitFactor.toFixed(2)),
      maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
      grossProfit: Number(grossProfit.toFixed(2)),
      grossLoss: Number(grossLoss.toFixed(2))
    },
    trades
  };
}

// Compare multiple parameter configurations
console.log('=== COMPARATIVA DE ESTRATEGIAS (2020 - 2026) ===\n');

const configs = [
  { name: 'Reversión Pura (8d antes, Hold hasta OPEX)', mode: 'reversal', daysBeforeOpex: 8, lookbackDays: 5, compounding: false },
  { name: 'Reversión Compuesta (8d antes, Hold hasta OPEX)', mode: 'reversal', daysBeforeOpex: 8, lookbackDays: 5, compounding: true },
  { name: 'Reversión con SL 10% y TP 20% (Compuesto)', mode: 'reversal', daysBeforeOpex: 8, lookbackDays: 5, stopLossPct: 0.10, takeProfitPct: 0.20, compounding: true },
  { name: 'Reversión con SL 8% y TP 15% (Compuesto)', mode: 'reversal', daysBeforeOpex: 8, lookbackDays: 5, stopLossPct: 0.08, takeProfitPct: 0.15, compounding: true },
  { name: 'Reversión con SL 10% (Sin TP)', mode: 'reversal', daysBeforeOpex: 8, lookbackDays: 5, stopLossPct: 0.10, compounding: true },
  { name: 'Reversión (7d antes - Jueves previo)', mode: 'reversal', daysBeforeOpex: 7, lookbackDays: 5, stopLossPct: 0.10, takeProfitPct: 0.20, compounding: true },
  { name: 'Momentum (Continuación de Tendencia)', mode: 'momentum', daysBeforeOpex: 8, lookbackDays: 5, compounding: true }
];

configs.forEach(cfg => {
  const res = runSimulation(cfg);
  console.log(`--- ${cfg.name} ---`);
  console.log(`Capital Final: $${res.summary.finalCapital.toLocaleString()} (${res.summary.totalReturnPct > 0 ? '+' : ''}${res.summary.totalReturnPct}%)`);
  console.log(`Trades: ${res.summary.totalTrades} | Win Rate: ${res.summary.winRate}% (${res.summary.winningTrades}W / ${res.summary.losingTrades}L)`);
  console.log(`Profit Factor: ${res.summary.profitFactor} | Max Drawdown: ${res.summary.maxDrawdownPct}%`);
  console.log('');
});

// Save detailed backtest results for the primary configuration
const baseResult = runSimulation({
  name: 'Estrategia Hyenuk Chu (8 Días OPEX - TQQQ / SQQQ)',
  initialCapital: 10000,
  daysBeforeOpex: 8,
  lookbackDays: 5,
  mode: 'reversal',
  stopLossPct: 0.10,
  takeProfitPct: 0.25,
  compounding: true
});

fs.writeFileSync(path.join(__dirname, 'backtest_result.json'), JSON.stringify(baseResult, null, 2));
console.log(`Resultados detallados guardados en scratch/backtest_result.json con ${baseResult.trades.length} operaciones.`);
