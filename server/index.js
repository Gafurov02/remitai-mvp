// RemitAI MVP — Node.js + Express backend
// AI Router: сравнивает маршруты и выбирает лучший

const express = require("express");
const cors = require("cors");
const app = express();
app.use(cors());
app.use(express.json());

// ─── Mock exchange rates (в реале — Binance API + Fixer.io) ──────────────────
const getRates = async () => ({
  "USD/RUB": 91.5 + (Math.random() - 0.5) * 2,
  "USD/UZS": 12800 + (Math.random() - 0.5) * 100,
  "USD/KRW": 1340 + (Math.random() - 0.5) * 10,
  "USDT/RUB": 91.8 + (Math.random() - 0.5) * 1.5,
});

// ─── Routing providers ───────────────────────────────────────────────────────
const PROVIDERS = [
  {
    id: "usdt_sbp",
    name: "USDT → СБП",
    feePercent: 0.8,
    fixedFee: 0,
    avgMinutes: 15,
    corridors: ["UZS_RUB", "USD_RUB"],
    rateKey: "USDT/RUB",
  },
  {
    id: "wise",
    name: "Wise",
    feePercent: 3.2,
    fixedFee: 0.5,
    avgMinutes: 1440,
    corridors: ["USD_RUB", "USD_KRW"],
    rateKey: "USD/RUB",
  },
  {
    id: "western_union",
    name: "Western Union",
    feePercent: 6.5,
    fixedFee: 5,
    avgMinutes: 60,
    corridors: ["USD_RUB", "UZS_RUB", "USD_KRW"],
    rateKey: "USD/RUB",
  },
];

// ─── AI Router: score = (1/fee) * (1/time) * rate_bonus ─────────────────────
function scoreProvider(provider, amountUSD, rates) {
  const fee = (amountUSD * provider.feePercent) / 100 + provider.fixedFee;
  const netAmount = amountUSD - fee;
  const rate = rates[provider.rateKey] || 1;
  const receivedLocal = netAmount * rate;

  // AI score: lower fee + faster = better
  const feeScore = 1 / (fee + 1);
  const speedScore = 1 / Math.log(provider.avgMinutes + 2);
  const score = feeScore * speedScore * 100;

  return {
    providerId: provider.id,
    providerName: provider.name,
    feeUSD: parseFloat(fee.toFixed(2)),
    feePercent: provider.feePercent,
    netUSD: parseFloat(netAmount.toFixed(2)),
    receivedLocal: Math.round(receivedLocal),
    rate: parseFloat(rate.toFixed(2)),
    avgMinutes: provider.avgMinutes,
    score: parseFloat(score.toFixed(3)),
  };
}

// ─── POST /api/quote ─────────────────────────────────────────────────────────
// Body: { amountUSD: number, corridor: "UZS_RUB" | "USD_RUB" | "USD_KRW" }
app.post("/api/quote", async (req, res) => {
  const { amountUSD, corridor } = req.body;

  if (!amountUSD || amountUSD < 10) {
    return res.status(400).json({ error: "Минимальная сумма $10" });
  }

  const rates = await getRates();
  const available = PROVIDERS.filter((p) => p.corridors.includes(corridor));

  if (!available.length) {
    return res.status(404).json({ error: "Коридор не поддерживается" });
  }

  const options = available
    .map((p) => scoreProvider(p, amountUSD, rates))
    .sort((a, b) => b.score - a.score);

  const best = options[0];
  const worstFee = options[options.length - 1].feeUSD;
  const savingsUSD = parseFloat((worstFee - best.feeUSD).toFixed(2));

  res.json({
    corridor,
    amountUSD,
    best,
    options,
    savingsVsWorst: savingsUSD,
    aiTip: generateTip(best, rates, corridor),
  });
});

// ─── AI Tip generator ────────────────────────────────────────────────────────
function generateTip(best, rates, corridor) {
  const rate = rates["USDT/RUB"] || rates["USD/RUB"] || 1;
  const tips = [
    `Курс ${corridor.split("_")[1]} сейчас выгодный — хороший момент для перевода.`,
    `${best.providerName} — лучший маршрут сейчас. Экономишь по сравнению с банком.`,
    `Перевод займёт около ${best.avgMinutes} минут через ${best.providerName}.`,
  ];
  return tips[Math.floor(Math.random() * tips.length)];
}

// ─── GET /api/corridors ───────────────────────────────────────────────────────
app.get("/api/corridors", (_, res) => {
  res.json([
    { id: "UZS_RUB", label: "Узбекистан → Россия", flag: "🇺🇿→🇷🇺" },
    { id: "USD_RUB", label: "USD → Россия", flag: "🇺🇸→🇷🇺" },
    { id: "USD_KRW", label: "USD → Корея", flag: "🇺🇸→🇰🇷" },
  ]);
});

// ─── POST /api/transfer (имитация отправки) ──────────────────────────────────
const { startBot, notifyAdmin } = require("./bot");
startBot();

app.post("/api/transfer", async (req, res) => {
  const { amountUSD, corridor, providerId, recipientPhone } = req.body;

  const rates = await getRates();
  const provider = PROVIDERS.find(p => p.id === providerId);
  if (!provider) return res.status(400).json({ error: "Провайдер не найден" });

  const fee = parseFloat(((amountUSD * provider.feePercent) / 100).toFixed(2));
  const txId = "TX" + Date.now();

  await notifyAdmin({
    txId,
    amountUSD,
    corridor,
    providerName: provider.name,
    feeUSD: fee,
    recipientPhone,
  });

  res.json({
    success: true,
    txId,
    status: "processing",
    estimatedArrival: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    message: "Заявка принята! Ожидайте уведомления в Telegram."
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`RemitAI API running on :${PORT}`));
