const https = require('https');
const fs = require('fs');
const path = require('path');

function fetchYahoo(symbol, startDate = '2020-01-01') {
  return new Promise((resolve, reject) => {
    const period1 = Math.floor(new Date(startDate).getTime() / 1000);
    const period2 = Math.floor(Date.now() / 1000);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?period1=${period1}&period2=${period2}&interval=1d&events=history`;

    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (!json.chart || !json.chart.result || json.chart.result.length === 0) {
            return reject(new Error(`No se recibieron datos para ${symbol}`));
          }
          const result = json.chart.result[0];
          const timestamps = result.timestamp || [];
          const quotes = result.indicators.quote[0];

          const rows = [];
          for (let i = 0; i < timestamps.length; i++) {
            if (quotes.close[i] !== null && quotes.close[i] !== undefined) {
              const d = new Date(timestamps[i] * 1000);
              const dateStr = d.toISOString().split('T')[0];
              rows.push({
                date: dateStr,
                close: Math.round(quotes.close[i] * 100) / 100
              });
            }
          }
          resolve(rows);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function update() {
  console.log('🔄 Conectando con Yahoo Finance para actualizar cotizaciones de QQQ...');
  try {
    const qqqBars = await fetchYahoo('QQQ');
    console.log(`✅ Obtenidas ${qqqBars.length} sesiones diarias desde ${qqqBars[0].date} hasta ${qqqBars[qqqBars.length - 1].date}`);

    const targetPath = path.join(__dirname, '../src/data/qqq_bars.json');
    fs.writeFileSync(targetPath, JSON.stringify(qqqBars));
    console.log(`💾 Archivo actualizado exitosamente en: src/data/qqq_bars.json`);
  } catch (error) {
    console.error('❌ Error al actualizar los datos:', error.message);
  }
}

update();
