// remitai-mvp/app/KYCScreen.js
// Верификация пользователя через Sumsub SDK
// npm install @sumsub/react-native-mobilesdk-module

import React, { useState, useEffect } from "react";
import {
  View, Text, TouchableOpacity,
  ActivityIndicator, StyleSheet, Alert
} from "react-native";
import SNSMobileSDK from "@sumsub/react-native-mobilesdk-module";

const API_URL = "http://localhost:3001/api";

export default function KYCScreen({ userId, onVerified }) {
  const [status, setStatus] = useState("idle"); // idle | loading | pending | verified | rejected
  const [accessToken, setAccessToken] = useState(null);

  useEffect(() => {
    checkStatus();
  }, []);

  async function checkStatus() {
    try {
      const res = await fetch(`${API_URL}/kyc/status/${userId}`);
      const data = await res.json();
      if (data.verified) setStatus("verified");
      else if (data.status === "pending") setStatus("pending");
    } catch {}
  }

  async function startKYC() {
    setStatus("loading");
    try {
      // Получаем токен от нашего сервера
      const res = await fetch(`${API_URL}/kyc/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const { token } = await res.json();
      setAccessToken(token);

      // Запускаем Sumsub SDK
      const sdk = SNSMobileSDK.init(token, () => fetch(`${API_URL}/kyc/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      }).then(r => r.json()).then(d => d.token))
        .withLocale("ru")
        .withHandlers({
          onStatusChanged: (event) => {
            console.log("KYC status:", event.prevStatus, "→", event.newStatus);
          },
        })
        .build();

      const result = await sdk.launch();

      if (result.success) {
        setStatus("pending");
        Alert.alert("Документы отправлены ✅", "Проверка займёт 1–5 минут. Мы уведомим вас.");
      } else {
        setStatus("idle");
        Alert.alert("Отменено", "Верификация не завершена.");
      }
    } catch (err) {
      setStatus("idle");
      Alert.alert("Ошибка", err.message);
    }
  }

  const screens = {
    idle: (
      <View style={s.card}>
        <Text style={s.icon}>🔒</Text>
        <Text style={s.title}>Верификация личности</Text>
        <Text style={s.desc}>
          Для переводов свыше $100 требуется KYC.{"\n"}
          Занимает 2–3 минуты. Нужен только паспорт.
        </Text>
        <View style={s.steps}>
          {["Фото паспорта", "Селфи с паспортом", "Готово"].map((step, i) => (
            <View key={i} style={s.step}>
              <View style={s.stepNum}><Text style={s.stepNumText}>{i + 1}</Text></View>
              <Text style={s.stepText}>{step}</Text>
            </View>
          ))}
        </View>
        <TouchableOpacity style={s.btn} onPress={startKYC}>
          <Text style={s.btnText}>Начать верификацию →</Text>
        </TouchableOpacity>
      </View>
    ),

    loading: (
      <View style={s.centered}>
        <ActivityIndicator size="large" color="#02C39A" />
        <Text style={s.loadingText}>Подготовка верификации...</Text>
      </View>
    ),

    pending: (
      <View style={s.card}>
        <Text style={s.icon}>⏳</Text>
        <Text style={s.title}>Проверяем документы</Text>
        <Text style={s.desc}>Обычно занимает 1–5 минут. Мы пришлём уведомление.</Text>
        <TouchableOpacity style={s.btnOutline} onPress={checkStatus}>
          <Text style={s.btnOutlineText}>Проверить статус</Text>
        </TouchableOpacity>
      </View>
    ),

    verified: (
      <View style={s.card}>
        <Text style={s.icon}>✅</Text>
        <Text style={s.title}>Верификация пройдена</Text>
        <Text style={s.desc}>Вы можете отправлять переводы без ограничений.</Text>
        <TouchableOpacity style={s.btn} onPress={onVerified}>
          <Text style={s.btnText}>Продолжить</Text>
        </TouchableOpacity>
      </View>
    ),

    rejected: (
      <View style={s.card}>
        <Text style={s.icon}>❌</Text>
        <Text style={s.title}>Верификация не прошла</Text>
        <Text style={s.desc}>Попробуйте снова — убедитесь, что фото чёткое и документ не просрочен.</Text>
        <TouchableOpacity style={s.btn} onPress={() => setStatus("idle")}>
          <Text style={s.btnText}>Попробовать снова</Text>
        </TouchableOpacity>
      </View>
    ),
  };

  return (
    <View style={s.container}>
      {screens[status]}
    </View>
  );
}

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: "#08111F", justifyContent: "center", padding: 20 },
  centered:     { alignItems: "center", gap: 16 },
  card:         { backgroundColor: "#112845", borderRadius: 16, padding: 24, borderWidth: 1, borderColor: "#1E3A5F" },
  icon:         { fontSize: 40, textAlign: "center", marginBottom: 12 },
  title:        { fontSize: 22, fontWeight: "700", color: "#FFFFFF", textAlign: "center", marginBottom: 8 },
  desc:         { fontSize: 14, color: "#7BA3C8", textAlign: "center", lineHeight: 22, marginBottom: 24 },
  steps:        { gap: 12, marginBottom: 24 },
  step:         { flexDirection: "row", alignItems: "center", gap: 12 },
  stepNum:      { width: 28, height: 28, borderRadius: 14, backgroundColor: "#0D2540", borderWidth: 1, borderColor: "#02C39A", alignItems: "center", justifyContent: "center" },
  stepNumText:  { fontSize: 13, fontWeight: "700", color: "#02C39A" },
  stepText:     { fontSize: 14, color: "#FFFFFF" },
  btn:          { backgroundColor: "#02C39A", borderRadius: 12, padding: 16, alignItems: "center" },
  btnText:      { fontSize: 15, fontWeight: "700", color: "#08111F" },
  btnOutline:   { borderWidth: 1, borderColor: "#02C39A", borderRadius: 12, padding: 16, alignItems: "center" },
  btnOutlineText: { fontSize: 15, fontWeight: "700", color: "#02C39A" },
  loadingText:  { fontSize: 14, color: "#7BA3C8" },
});
