// remitai-mvp/server/rateService.js
// Реальные курсы через Binance API + кэш на 30 сек

const CACHE_TTL = 30_000;
const cache = new Map();

async function fetchBinancePrice(symbol) {
  const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
  if (!res.ok) throw new Error(`Binance error: ${symbol}`);
  const data = await res.json();
  return parseFloat(data.price);
}

// Получаем курсы через USDT как промежуточную валюту
async function getRates() {
  const now = Date.now();
  const cached = cache.get("rates");
  if (cached && now - cached.ts < CACHE_TTL) return cached.data;

  try {
    // Binance даёт пары к USDT
    const [usdtRub, usdtKzt, btcUsdt, ethUsdt] = await Promise.all([
      fetchBinancePrice("USDTRUB"),   // USDT → RUB (P2P avg)
      fetchBinancePrice("USDTKZT"),   // USDT → KZT
      fetchBinancePrice("BTCUSDT"),   // для справки
      fetchBinancePrice("ETHUSDT"),
    ]);

    // UZS/RUB не торгуется на Binance — берём из ЦБ УЗ (mock, в реале fetch ЦБ УЗ)
    const uzsToUsd = 1 / 12800;

    const rates = {
      "USDT/RUB": usdtRub,
      "USDT/KZT": usdtKzt,
      "USD/RUB":  usdtRub * 0.999,   // USDT ≈ USD с мин. спредом
      "USD/KRW":  1340,              // ЦБ Кореи (в реале — отдельный API)
      "UZS/USD":  uzsToUsd,
      "BTC/USD":  btcUsdt,
      "ETH/USD":  ethUsdt,
      fetchedAt:  new Date().toISOString(),
      source:     "binance",
    };

    cache.set("rates", { ts: now, data: rates });
    return rates;

  } catch (err) {
    console.warn("Binance unavailable, using fallback rates:", err.message);

    // Fallback: статичные резервные курсы
    return {
      "USDT/RUB": 91.5,
      "USDT/KZT": 470,
      "USD/RUB":  91.2,
      "USD/KRW":  1340,
      "UZS/USD":  1 / 12800,
      fetchedAt:  new Date().toISOString(),
      source:     "fallback",
    };
  }
}

// Конвертация с учётом маршрута
async function convert(amountUSD, toCurrency) {
  const rates = await getRates();
  const key = `USD/${toCurrency}`;
  const usdtKey = `USDT/${toCurrency}`;
  const rate = rates[key] || rates[usdtKey];
  if (!rate) throw new Error(`Курс USD/${toCurrency} недоступен`);
  return {
    rate,
    converted: parseFloat((amountUSD * rate).toFixed(2)),
    source: rates.source,
    fetchedAt: rates.fetchedAt,
  };
}

module.exports = { getRates, convert };
