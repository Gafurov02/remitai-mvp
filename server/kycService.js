// remitai-mvp/server/kycService.js
// KYC через Sumsub — верификация пользователей
// Docs: https://docs.sumsub.com/reference/about

const crypto = require("crypto");

const SUMSUB_APP_TOKEN  = process.env.SUMSUB_APP_TOKEN;   // из .env
const SUMSUB_SECRET_KEY = process.env.SUMSUB_SECRET_KEY;
const SUMSUB_BASE_URL   = "https://api.sumsub.com";

// ─── Подпись запроса (HMAC-SHA256) ──────────────────────────────────────────
function sign(method, url, body = "") {
  const ts = Math.floor(Date.now() / 1000).toString();
  const bodyStr = typeof body === "string" ? body : JSON.stringify(body);
  const payload = ts + method.toUpperCase() + url + bodyStr;
  const signature = crypto
    .createHmac("sha256", SUMSUB_SECRET_KEY)
    .update(payload)
    .digest("hex");
  return { ts, signature };
}

async function sumsubRequest(method, path, body = null) {
  const { ts, signature } = sign(method, path, body || "");
  const headers = {
    "X-App-Token":    SUMSUB_APP_TOKEN,
    "X-App-Access-Ts": ts,
    "X-App-Access-Sig": signature,
    "Content-Type": "application/json",
  };
  const res = await fetch(SUMSUB_BASE_URL + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

// ─── 1. Создать applicant (при регистрации пользователя) ────────────────────
async function createApplicant(userId, phone, country = "UZB") {
  return sumsubRequest("POST", "/resources/applicants?levelName=basic-kyc-level", {
    externalUserId: userId,
    phone,
    fixedInfo: { country },
  });
}

// ─── 2. Получить токен для SDK (React Native) ────────────────────────────────
async function getAccessToken(applicantId) {
  return sumsubRequest(
    "POST",
    `/resources/accessTokens?userId=${applicantId}&levelName=basic-kyc-level`
  );
}

// ─── 3. Получить статус верификации ─────────────────────────────────────────
async function getVerificationStatus(applicantId) {
  const data = await sumsubRequest("GET", `/resources/applicants/${applicantId}/status`);
  // reviewStatus: "init" | "pending" | "prechecked" | "queued" | "completed" | "onHold"
  // reviewResult.reviewAnswer: "GREEN" | "RED"
  return {
    status:   data.reviewStatus,
    verified: data.reviewResult?.reviewAnswer === "GREEN",
    rejectReason: data.reviewResult?.rejectLabels || [],
  };
}

// ─── 4. Webhook handler (Sumsub → твой сервер) ──────────────────────────────
function handleWebhook(req, res) {
  // Sumsub шлёт POST на твой /webhook/sumsub
  const event = req.body;

  if (event.type === "applicantReviewed") {
    const { applicantId, reviewResult } = event;
    const approved = reviewResult?.reviewAnswer === "GREEN";

    console.log(`KYC ${approved ? "✅ APPROVED" : "❌ REJECTED"}: ${applicantId}`);

    // TODO: обновить статус пользователя в БД
    // await db.users.updateKycStatus(applicantId, approved ? "verified" : "rejected")
  }

  res.sendStatus(200);
}

module.exports = { createApplicant, getAccessToken, getVerificationStatus, handleWebhook };
