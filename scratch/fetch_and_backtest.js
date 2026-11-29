const https = require('https');
const fs = require('fs');
const path = require('path');

function fetchYahoo(symbol, startDate = '2020-01-01', endDate = '2026-11-29') {
  return new Promise((resolve, reject) => {
    const period1 = Math.floor(new Date(startDate).getTime() / 1000);
    const period2 = Math.floor(new Date(endDate).getTime() / 1000);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?period1=${period1}&period2=${period2}&interval=1d&events=history`;

    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (!json.chart || !json.chart.result || json.chart.result.length === 0) {
            return reject(new Error(`No data for ${symbol}: ${data.slice(0, 200)}`));
          }
          const result = json.chart.result[0];
          const timestamps = result.timestamp || [];
          const quotes = result.indicators.quote[0];
          const adjClose = result.indicators.adjclose ? result.indicators.adjclose[0].adjclose : quotes.close;

          const rows = [];
          for (let i = 0; i < timestamps.length; i++) {
            if (quotes.close[i] !== null && quotes.open[i] !== null) {
              const d = new Date(timestamps[i] * 1000);
              const dateStr = d.toISOString().split('T')[0];
              rows.push({
                date: dateStr,
                open: quotes.open[i],
                high: quotes.high[i],
                low: quotes.low[i],
                close: quotes.close[i],
                volume: quotes.volume[i],
                adjClose: adjClose[i] || quotes.close[i]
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

// Find 3rd Friday of a given year and month (month 0-indexed: 0 = Jan, 11 = Dec)
function getThirdFriday(year, month) {
  // First day of month
  const firstDay = new Date(Date.UTC(year, month, 1));
  // Day of week (0 = Sun, 5 = Fri)
  const firstDow = firstDay.getUTCDay();
  // Days to first Friday
  let daysToFriday = (5 - firstDow + 7) % 7;
  // First Friday date
  let firstFridayDate = 1 + daysToFriday;
  // Third Friday date = first Friday + 14 days
  let thirdFridayDate = firstFridayDate + 14;

  const thirdFriday = new Date(Date.UTC(year, month, thirdFridayDate));
  return thirdFriday.toISOString().split('T')[0];
}

async function run() {
  console.log('Fetching QQQ, TQQQ, SQQQ data...');
  const [qqq, tqqq, sqqq] = await Promise.all([
    fetchYahoo('QQQ'),
    fetchYahoo('TQQQ'),
    fetchYahoo('SQQQ')
  ]);

  console.log(`Fetched QQQ: ${qqq.length} bars, TQQQ: ${tqqq.length} bars, SQQQ: ${sqqq.length} bars`);

  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  fs.writeFileSync(path.join(dataDir, 'qqq.json'), JSON.stringify(qqq, null, 2));
  fs.writeFileSync(path.join(dataDir, 'tqqq.json'), JSON.stringify(tqqq, null, 2));
  fs.writeFileSync(path.join(dataDir, 'sqqq.json'), JSON.stringify(sqqq, null, 2));

  console.log('Saved market data locally in scratch/data/');
}

run().catch(console.error);
