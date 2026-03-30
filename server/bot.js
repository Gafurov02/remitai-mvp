const { Telegraf } = require("telegraf");

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

if (!BOT_TOKEN) throw new Error("BOT_TOKEN не задан в .env");

const bot = new Telegraf(BOT_TOKEN);

async function notifyAdmin(transfer) {
    const { txId, amountUSD, corridor, providerName, feeUSD, recipientPhone } = transfer;

    const msg =
        `🔔 *Новая заявка на перевод*\n\n` +
        `🆔 TX: \`${txId}\`\n` +
        `💵 Сумма: *$${amountUSD}*\n` +
        `📍 Маршрут: ${corridor.replace("_", " → ")}\n` +
        `🚀 Провайдер: ${providerName}\n` +
        `💸 Комиссия: $${feeUSD}\n` +
        `📱 Получатель: ${recipientPhone || "не указан"}\n\n` +
        `Подтверди перевод: `;

    await bot.telegram.sendMessage(ADMIN_CHAT_ID, msg, {
        parse_mode: "Markdown",
        reply_markup: {
            inline_keyboard: [
                [
                    { text: "✅ Выполнен", callback_data: `done_${txId}` },
                    { text: "❌ Отменить", callback_data: `cancel_${txId}` },
                ],
            ],
        },
    });
}

async function notifyUser(userChatId, status, txId) {
    const messages = {
        completed: `✅ Перевод выполнен!\n\nID: \`${txId}\`\nДеньги отправлены получателю.`,
        cancelled: `❌ Перевод отменён.\n\nID: \`${txId}\`\nСвяжитесь с поддержкой.`,
    };

    await bot.telegram.sendMessage(userChatId, messages[status] || "Статус обновлён", {
        parse_mode: "Markdown",
    });
}

bot.start((ctx) => {
    ctx.reply(
        `👋🏼 Привет! Это бот RemitAI.\n\n` +
            `Здесь вы будете получать уведомления о статусе ваших переводов.\n\n` +
            `Ваш Telegram ID: \`${ctx.from.id}\``,
            { parse_mode: "Markdown" }
    );
});

bot.on("callback_query", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const [action, txId] = data.split("_");

    if (action === "done") {
        await ctx.editMessageText(
            ctx.callbackQuery.message.text + `\n\n✅ *Выполнен* администратором`,
            { parse_mode: "Markdown" }
        );
        await ctx.answerCbQuery("Отмечено как выполненный");
    }

    if (action === "cancel") {
        await ctx.editMessageText(
            ctx.callbackQuery.message.text + `\n\n❌ *Отменён* администратором`,
            { parse_mode: "Markdown" }
        );
        await ctx.answerCbQuery("Отменено");
    }
});

function startBot() {
    bot.launch();
    console.log("Telegram бот запущен");
    process.once("SIGINT", () => bot.stop("SIGINT"));
    process.on("SIGTERM", () => bot.stop("SIGTERM"));
}

module.exports = { startBot, notifyAdmin, notifyUser };