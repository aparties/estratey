export interface StrategyTrade {
  id: number;
  year: number;
  month: number;
  monthName: string;
  targetOpexDate: string;
  entryDate: string;
  entryPrice: number;
  exitDate: string;
  exitPrice: number;
  exitReason: string;
  asset: 'TQQQ' | 'SQQQ';
  reason: string;
  qqqPriorReturnPct: number;
  qqqEntryPrice: number;
  qqqExitPrice: number;
  shares: number;
  invested: number;
  returnPct: number;
  pnl: number;
  balance: number;
}

export interface StrategyMetrics {
  initialCapital: number;
  finalCapital: number;
  totalReturnPct: number;
  totalPnl: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdownPct: number;
  grossProfit: number;
  grossLoss: number;
}

export interface UpcomingSignal {
  targetOpexDate: string;
  entryWindowStart: string;
  entryWindowEnd: string;
  currentQqqPrice: number;
  qqqMomentumPct: number;
  recommendedAsset: 'TQQQ' | 'SQQQ';
  thesis: string;
  status: string;
}
