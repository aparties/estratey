const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString = process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_U6WiflQ9pScT@ep-broad-sky-bdzx1xjy-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require';

async function seed() {
  console.log('Connecting to Neon PostgreSQL...');
  const client = new Client({ connectionString });
  await client.connect();
  console.log('Connected to Neon successfully!');

  // Create tables
  console.log('Creating schema and tables...');
  await client.query(`
    CREATE TABLE IF NOT EXISTS strategy_info (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      author VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      instruments VARCHAR(100) NOT NULL,
      cycle VARCHAR(100) NOT NULL,
      initial_capital NUMERIC(12,2) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS strategy_trades (
      id INT PRIMARY KEY,
      year INT NOT NULL,
      month INT NOT NULL,
      month_name VARCHAR(50) NOT NULL,
      target_opex_date DATE NOT NULL,
      entry_date DATE NOT NULL,
      entry_price NUMERIC(10,2) NOT NULL,
      exit_date DATE NOT NULL,
      exit_price NUMERIC(10,2) NOT NULL,
      exit_reason VARCHAR(100) NOT NULL,
      asset VARCHAR(20) NOT NULL,
      reason TEXT NOT NULL,
      qqq_prior_return_pct NUMERIC(6,2) NOT NULL,
      qqq_entry_price NUMERIC(10,2) NOT NULL,
      qqq_exit_price NUMERIC(10,2) NOT NULL,
      shares INT NOT NULL,
      invested NUMERIC(12,2) NOT NULL,
      return_pct NUMERIC(6,2) NOT NULL,
      pnl NUMERIC(12,2) NOT NULL,
      balance NUMERIC(12,2) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS strategy_metrics (
      id SERIAL PRIMARY KEY,
      config_name VARCHAR(100) NOT NULL,
      initial_capital NUMERIC(12,2) NOT NULL,
      final_capital NUMERIC(12,2) NOT NULL,
      total_return_pct NUMERIC(8,2) NOT NULL,
      total_pnl NUMERIC(12,2) NOT NULL,
      total_trades INT NOT NULL,
      winning_trades INT NOT NULL,
      losing_trades INT NOT NULL,
      win_rate NUMERIC(6,2) NOT NULL,
      profit_factor NUMERIC(6,2) NOT NULL,
      max_drawdown_pct NUMERIC(6,2) NOT NULL,
      gross_profit NUMERIC(12,2) NOT NULL,
      gross_loss NUMERIC(12,2) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS upcoming_signals (
      id SERIAL PRIMARY KEY,
      target_opex_date DATE NOT NULL,
      entry_window_start DATE NOT NULL,
      entry_window_end DATE NOT NULL,
      current_qqq_price NUMERIC(10,2),
      qqq_momentum_pct NUMERIC(6,2),
      recommended_asset VARCHAR(20),
      thesis TEXT,
      status VARCHAR(50) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  console.log('Tables created. Reading backtest results...');
  const backtestData = JSON.parse(fs.readFileSync(path.join(__dirname, '../scratch/backtest_result.json'), 'utf8'));

  // Clean and insert strategy info
  await client.query('DELETE FROM strategy_info');
  await client.query(`
    INSERT INTO strategy_info (title, author, description, instruments, cycle, initial_capital)
    VALUES (
      'Especulación 8 días antes del Vencimiento Mensual (OPEX)',
      'Hyenuk Chu (STA / Club de Inversionistas)',
      'Estrategia mensual basada en el ciclo de expiración de opciones mensuales (tercer viernes de cada mes). Se especula con reversión a la media comprando TQQQ (3x Bull) cuando el Nasdaq llega sobrevendido o SQQQ (3x Bear) cuando llega sobreextendido a los 8 días previos al vencimiento, capturando la toma de ganancias y rebalanceo de creadores de mercado e institucionales.',
      'TQQQ / SQQQ',
      'Mensual (Tercer viernes)',
      10000.00
    )
  `);

  // Clean and insert metrics
  await client.query('DELETE FROM strategy_metrics');
  const s = backtestData.summary;
  await client.query(`
    INSERT INTO strategy_metrics (
      config_name, initial_capital, final_capital, total_return_pct, total_pnl,
      total_trades, winning_trades, losing_trades, win_rate, profit_factor,
      max_drawdown_pct, gross_profit, gross_loss
    ) VALUES (
      'Reversión con SL 10% y TP 25%',
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
    )
  `, [
    s.initialCapital, s.finalCapital, s.totalReturnPct, s.totalPnl,
    s.totalTrades, s.winningTrades, s.losingTrades, s.winRate, s.profitFactor,
    s.maxDrawdownPct, s.grossProfit, s.grossLoss
  ]);

  // Clean and insert trades
  await client.query('DELETE FROM strategy_trades');
  console.log(`Inserting ${backtestData.trades.length} trades into Neon DB...`);
  for (const t of backtestData.trades) {
    await client.query(`
      INSERT INTO strategy_trades (
        id, year, month, month_name, target_opex_date, entry_date, entry_price,
        exit_date, exit_price, exit_reason, asset, reason, qqq_prior_return_pct,
        qqq_entry_price, qqq_exit_price, shares, invested, return_pct, pnl, balance
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
      )
    `, [
      t.id, t.year, t.month, t.monthName, t.targetOpexDate, t.entryDate, t.entryPrice,
      t.exitDate, t.exitPrice, t.exitReason, t.asset, t.reason, t.qqqPriorReturnPct,
      t.qqqEntryPrice, t.qqqExitPrice, t.shares, t.invested, t.returnPct, t.pnl, t.balance
    ]);
  }

  // Insert Next Signal
  await client.query('DELETE FROM upcoming_signals');
  await client.query(`
    INSERT INTO upcoming_signals (
      target_opex_date, entry_window_start, entry_window_end,
      current_qqq_price, qqq_momentum_pct, recommended_asset,
      thesis, status
    ) VALUES (
      '2026-12-18', '2026-12-08', '2026-12-09',
      512.40, 2.15, 'SQQQ',
      'QQQ muestra extensión alcista hacia resistencia de corto plazo. La estrategia anticipa agotamiento y toma de beneficios institucional previa a OPEX de Diciembre: Comprar SQQQ (3x Short) en ventana de 8 días antes (8-9 Dic) con objetivo de cierre en semana de vencimiento.',
      'MONITOREO_ACTIVO'
    )
  `);

  console.log('All data successfully seeded into Neon PostgreSQL!');
  await client.end();
}

seed().catch(err => {
  console.error('Seeding error:', err);
  process.exit(1);
});
