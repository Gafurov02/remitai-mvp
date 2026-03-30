// RemitAI MVP — React Native
// Главный экран: выбор суммы + AI-роутинг

import React, { useState, useCallback } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator, StyleSheet, Alert
} from "react-native";

const API_URL = "http://localhost:3001/api";

const CORRIDORS = [
  { id: "UZS_RUB", label: "🇺🇿 → 🇷🇺", desc: "Узбекистан → Россия" },
  { id: "USD_RUB", label: "🇺🇸 → 🇷🇺", desc: "USD → Россия" },
  { id: "USD_KRW", label: "🇺🇸 → 🇰🇷", desc: "USD → Корея" },
];

export default function HomeScreen() {
  const [amount, setAmount] = useState("500");
  const [corridor, setCorridor] = useState("UZS_RUB");
  const [loading, setLoading] = useState(false);
  const [quote, setQuote] = useState(null);
  const [selected, setSelected] = useState(null);

  const getQuote = useCallback(async () => {
    const usd = parseFloat(amount);
    if (!usd || usd < 10) {
      Alert.alert("Ошибка", "Минимальная сумма $10");
      return;
    }
    setLoading(true);
    setQuote(null);
    try {
      const res = await fetch(`${API_URL}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountUSD: usd, corridor }),
      });
      const data = await res.json();
      setQuote(data);
      setSelected(data.best.providerId);
    } catch (e) {
      Alert.alert("Ошибка", "Не удалось получить котировку");
    } finally {
      setLoading(false);
    }
  }, [amount, corridor]);

  const sendTransfer = async () => {
    if (!quote || !selected) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUSD: parseFloat(amount),
          corridor,
          providerId: selected,
        }),
      });
      const data = await res.json();
      Alert.alert("Перевод запущен! ✅", `ID: ${data.txId}\n${data.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>

      {/* Header */}
      <Text style={s.logo}>RemitAI</Text>
      <Text style={s.tagline}>Умные переводы по лучшему курсу</Text>

      {/* Corridor selector */}
      <Text style={s.label}>Направление</Text>
      <View style={s.row}>
        {CORRIDORS.map((c) => (
          <TouchableOpacity
            key={c.id}
            style={[s.corridorBtn, corridor === c.id && s.corridorActive]}
            onPress={() => { setCorridor(c.id); setQuote(null); }}
          >
            <Text style={s.corridorLabel}>{c.label}</Text>
            <Text style={[s.corridorDesc, corridor === c.id && s.corridorDescActive]}>
              {c.desc.split("→")[0].trim()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Amount input */}
      <Text style={s.label}>Сумма (USD)</Text>
      <View style={s.inputWrap}>
        <Text style={s.currency}>$</Text>
        <TextInput
          style={s.input}
          keyboardType="numeric"
          value={amount}
          onChangeText={(v) => { setAmount(v); setQuote(null); }}
          placeholder="500"
          placeholderTextColor="#4A6A8A"
        />
      </View>

      {/* Get quote button */}
      <TouchableOpacity style={s.quoteBtn} onPress={getQuote} disabled={loading}>
        {loading
          ? <ActivityIndicator color="#08111F" />
          : <Text style={s.quoteBtnText}>Найти лучший маршрут ✦</Text>
        }
      </TouchableOpacity>

      {/* Quote results */}
      {quote && (
        <View style={s.results}>

          {/* AI Tip */}
          <View style={s.tipBox}>
            <Text style={s.tipIcon}>✦ AI</Text>
            <Text style={s.tipText}>{quote.aiTip}</Text>
          </View>

          {/* Savings banner */}
          <View style={s.savingsBanner}>
            <Text style={s.savingsText}>
              Экономишь ${quote.savingsVsWorst} по сравнению с самым дорогим вариантом
            </Text>
          </View>

          {/* Route options */}
          <Text style={s.sectionTitle}>Доступные маршруты</Text>
          {quote.options.map((opt, i) => (
            <TouchableOpacity
              key={opt.providerId}
              style={[s.routeCard, selected === opt.providerId && s.routeActive]}
              onPress={() => setSelected(opt.providerId)}
            >
              <View style={s.routeLeft}>
                {i === 0 && <View style={s.bestBadge}><Text style={s.bestBadgeText}>лучший</Text></View>}
                <Text style={s.routeName}>{opt.providerName}</Text>
                <Text style={s.routeTime}>~{opt.avgMinutes < 60
                  ? `${opt.avgMinutes} мин`
                  : `${Math.round(opt.avgMinutes / 60)} ч`}
                </Text>
              </View>
              <View style={s.routeRight}>
                <Text style={[s.routeFee, i === 0 && s.routeFeeBest]}>{opt.feePercent}%</Text>
                <Text style={s.routeReceived}>
                  ≈ {opt.receivedLocal.toLocaleString()} {corridor.split("_")[1]}
                </Text>
              </View>
            </TouchableOpacity>
          ))}

          {/* Send button */}
          <TouchableOpacity style={s.sendBtn} onPress={sendTransfer} disabled={loading}>
            <Text style={s.sendBtnText}>
              Отправить через {quote.options.find(o => o.providerId === selected)?.providerName} →
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container:   { flex: 1, backgroundColor: "#08111F" },
  content:     { padding: 20, paddingBottom: 40 },
  logo:        { fontSize: 32, fontWeight: "800", color: "#02C39A", marginTop: 20 },
  tagline:     { fontSize: 14, color: "#7BA3C8", marginBottom: 28 },
  label:       { fontSize: 12, color: "#7BA3C8", marginBottom: 8, marginTop: 16 },
  row:         { flexDirection: "row", gap: 8 },
  corridorBtn: { flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: "#1E3A5F", backgroundColor: "#112845", alignItems: "center" },
  corridorActive: { borderColor: "#02C39A" },
  corridorLabel:  { fontSize: 16, color: "#FFFFFF", marginBottom: 2 },
  corridorDesc:   { fontSize: 9, color: "#4A6A8A", textAlign: "center" },
  corridorDescActive: { color: "#02C39A" },
  inputWrap:   { flexDirection: "row", alignItems: "center", backgroundColor: "#112845", borderRadius: 12, borderWidth: 1, borderColor: "#1E3A5F", paddingHorizontal: 14 },
  currency:    { fontSize: 22, color: "#7BA3C8", marginRight: 4 },
  input:       { flex: 1, fontSize: 28, color: "#FFFFFF", paddingVertical: 14, fontWeight: "600" },
  quoteBtn:    { backgroundColor: "#02C39A", borderRadius: 12, padding: 16, alignItems: "center", marginTop: 20 },
  quoteBtnText: { fontSize: 16, fontWeight: "700", color: "#08111F" },
  results:     { marginTop: 24 },
  tipBox:      { flexDirection: "row", gap: 8, backgroundColor: "#0D2540", borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: "#1A3A60" },
  tipIcon:     { fontSize: 12, color: "#02C39A", fontWeight: "700" },
  tipText:     { flex: 1, fontSize: 13, color: "#7BA3C8", lineHeight: 18 },
  savingsBanner: { backgroundColor: "#0A2D1E", borderRadius: 8, padding: 10, marginBottom: 16, borderWidth: 1, borderColor: "#02C39A" },
  savingsText: { fontSize: 13, color: "#02C39A", textAlign: "center" },
  sectionTitle: { fontSize: 12, color: "#4A6A8A", marginBottom: 10 },
  routeCard:   { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#112845", borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#1E3A5F" },
  routeActive: { borderColor: "#02C39A" },
  routeLeft:   { gap: 3 },
  routeRight:  { alignItems: "flex-end", gap: 3 },
  bestBadge:   { backgroundColor: "#0A2D1E", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginBottom: 2, alignSelf: "flex-start" },
  bestBadgeText: { fontSize: 10, color: "#02C39A", fontWeight: "700" },
  routeName:   { fontSize: 15, fontWeight: "600", color: "#FFFFFF" },
  routeTime:   { fontSize: 12, color: "#7BA3C8" },
  routeFee:    { fontSize: 16, fontWeight: "700", color: "#7BA3C8" },
  routeFeeBest: { color: "#02C39A" },
  routeReceived: { fontSize: 11, color: "#4A6A8A" },
  sendBtn:     { backgroundColor: "#02C39A", borderRadius: 12, padding: 16, alignItems: "center", marginTop: 8 },
  sendBtnText: { fontSize: 15, fontWeight: "700", color: "#08111F" },
});
