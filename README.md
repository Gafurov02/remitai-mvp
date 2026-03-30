# RemitAI MVP 🚀

AI-powered денежные переводы. Дешевле, быстрее, умнее.

## Структура

```
remitai-mvp/
├── server/
│   └── index.js        # Node.js API + AI Router
└── app/
    └── HomeScreen.js   # React Native главный экран
```

## Быстрый старт

### Backend (Node.js)
```bash
cd server
npm init -y
npm install express cors
node index.js
# API запущен на http://localhost:3001
```

### Frontend (React Native)
```bash
npx create-expo-app RemitAI
# Скопировать HomeScreen.js -> app/(tabs)/index.tsx
npx expo start
```

## API эндпоинты

| Метод | URL | Описание |
|-------|-----|----------|
| GET  | /api/corridors      | Список доступных коридоров |
| POST | /api/quote          | AI-котировка для перевода |
| POST | /api/transfer       | Запустить перевод |

### POST /api/quote
```json
// Request
{ "amountUSD": 500, "corridor": "UZS_RUB" }

// Response
{
  "best": { "providerName": "USDT → СБП", "feePercent": 0.8, "avgMinutes": 15 },
  "options": [...],
  "savingsVsWorst": 28.5,
  "aiTip": "Курс сейчас выгодный — хороший момент для перевода."
}
```

## Следующие шаги

1. **Реальные курсы** → подключить Binance API + Fixer.io
2. **KYC** → интегрировать Sumsub или Veriff
3. **USDT-рельс** → партнёрство с криптообменником (UzCrypto, GarantEx)
4. **Push-уведомления** → Firebase Cloud Messaging
5. **Аналитика** → Mixpanel / Amplitude для трекинга конверсий

## Монетизация

- 0.5–1% комиссия с каждой транзакции
- Безубыточность при 500 активных пользователях / мес
