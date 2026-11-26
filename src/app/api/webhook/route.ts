import { NextResponse } from "next/server";
import {
  nearestFrom,
  scheduleVersions,
  tomskNow,
  tripsFor,
  type Direction,
  type ScheduleVersion,
} from "@/data/schedule";

export const dynamic = "force-dynamic";

const api = "https://platform-api.max.ru";
type Button = { type: string; text: string; payload?: string; url?: string };
type Any = Record<string, any>;

const app = () => {
  // MAX's image fetcher can reject an otherwise valid image URL if the host
  // responds with a redirect. Use the canonical, directly serving hostname.
  const host =
    process.env.MAX_PUBLIC_BASE_URL ||
    "https://www.novexproject.ru";
  return /^https?:\/\//i.test(host) ? host.replace(/\/$/, "") : `https://${host}`;
};

const menu: Button[] = [
  { type: "callback", text: "🚌 Ближайший рейс с МК", payload: "point:meat" },
  { type: "callback", text: "🕒 Ближайший с пл. Ленина", payload: "point:lenin" },
  { type: "callback", text: "🚌 Ближайший с Кисловки", payload: "point:kislovka" },
  { type: "callback", text: "📅 Всё расписание", payload: "today" },
  { type: "callback", text: "🖼 Фото расписания", payload: "photos" },
];

async function send(
  target: { chatId?: string | number; userId?: string | number },
  text: string,
  buttons: Button[] = menu,
  attachments?: Any[]
) {
  const token = process.env.MAX_BOT_TOKEN;
  if (!token) throw new Error("MAX_BOT_TOKEN is not configured");

  const all = [
    ...(attachments || []),
    ...(buttons.length
      ? [{ type: "inline_keyboard", payload: { buttons: buttons.map((b) => [b]) } }]
      : []),
  ];

  const query = target.chatId
    ? `chat_id=${encodeURIComponent(target.chatId)}`
    : `user_id=${encodeURIComponent(target.userId!)}`;

  const response = await fetch(`${api}/messages?${query}`, {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, attachments: all }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`MAX send failed (${response.status}): ${detail.slice(0, 500)}`);
  }
}

const startText =
  "Привет! Я помогу узнать расписание автобуса №150 Томск — Кисловка. Выберите нужное действие:";

function waitLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `Через: ${hours} ч ${rest} мин`;
  if (hours) return `Через: ${hours} ч`;
  return `Через: ${rest} мин`;
}

function pointText(
  point: "meat" | "lenin" | "kislovka",
  version: ScheduleVersion
) {
  if (point === "lenin" && version === "2")
    return "В расписании №2 нет отдельных времён контрольной точки пл. Ленина; доступны только времена отправления с конечных.";
  const trips = nearestFrom(point, 3, version);
  if (!trips.length) return "Сегодня больше нет рейсов по расписанию.";
  if (point === "meat")
    return (
      "Ближайший рейс выезжает:\n" +
      trips
        .map(
          (t, i) =>
            `${i + 1}) ${t.departure} с МК (${waitLabel(t.minutes)}) — на пл. Ленина в ${t.leninTime ?? "—"}${t.note ? ` (${t.note})` : ""}`
        )
        .join("\n")
    );
  if (point === "lenin")
    return (
      "Ближайший рейс на пл. Ленина:\n" +
      trips
        .map(
          (t, i) =>
            `${i + 1}) ${t.time} (${waitLabel(t.minutes)}) — выехал с МК в ${t.departure}`
        )
        .join("\n")
    );
  return (
    "Ближайший рейс выезжает:\n" +
    trips
      .map(
        (t, i) =>
          `${i + 1}) ${t.time} с Кисловки (${waitLabel(t.minutes)})${t.note ? ` (${t.note})` : ""}`
      )
      .join("\n")
  );
}

function scheduleText(version: ScheduleVersion) {
  const { dayType } = tomskNow();
  const dayName = dayType === "weekday" ? "Будний день" : dayType === "saturday" ? "Суббота" : "Воскресенье и праздничный день";
  const outbound = tripsFor("to_kislovka", dayType, version);
  const returning = tripsFor("to_tomsk", dayType, version);
  const list = (trips: typeof outbound, includeLenin = false) =>
    trips.length
      ? trips.map((t) => `🚌 ${includeLenin ? (t.leninTime ?? "—") : t.time}${t.note ? ` · ${t.note}` : ""}`).join("\n")
      : "Отдельное время в опубликованном расписании не указано";
  const sovietControlTimes = {
    weekday: "07:10, 08:50, 14:53, 19:57",
    saturday: "07:09, 09:28, 14:28, 19:39, 20:16",
    sunday: "07:39, 08:42, 14:54, 20:16",
  }[dayType];
  return `📅 ${scheduleVersions[version].label}\n━━━━━━━━━━━━━━━━━━\n🗓 ${dayName}\n\n➡️ ТОМСК → КИСЛОВКА (от Мясокомбината)\n${list(outbound)}\n\n➡️ ТОМСК (пл. Ленина) → КИСЛОВКА\n${list(outbound, true)}\n\n⬅️ КИСЛОВКА → ТОМСК\n${list(returning)}\n\n➡️ КИСЛОВКА (ул. Советская) → ТОМСК\nОтдельное время отправления с остановки «ул. Советская» в предоставленном расписании не указано.\nКонтрольные времена для д. Кисловка (ул. Советская): ${sovietControlTimes}\n\n☎️ Диспетчер: 8-952-157-28-27`;
}

const photoFiles = [
  "schedule-1-weekdays.jpg",
  "schedule-1-weekend.jpg",
  "schedule-2-graphs.webp",
];

// Send every schedule image as an attachment in ONE MAX message request.
async function sendSchedulePhotos(target: { chatId?: string | number; userId?: string | number }) {
  const attachments = photoFiles.map((file) => ({
    type: "image",
    payload: { url: `${app()}/images/${file}` },
  }));

  await send(
    target,
    "🖼 Официальные расписания маршрута №150 (29.12.2025 / графики от 27.12.2025)",
    [],
    attachments
  );
}

// MAX may redeliver the same callback when its webhook response is delayed.
// Keep a short-lived in-process guard to avoid duplicate replies in local/dev.
const processedCallbacks = new Map<string, number>();
const CALLBACK_DEDUPE_TTL_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  const token = process.env.MAX_BOT_TOKEN;
  if (!token) {
    console.error("MAX_BOT_TOKEN is not configured");
    return NextResponse.json(
      { error: "Bot is not configured: MAX_BOT_TOKEN is missing" },
      { status: 503 }
    );
  }

  let update: Any;
  try {
    update = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const callback = update.callback ?? update.message_callback ?? null;
  const message = update.message ?? update.message_created?.message ?? callback?.message ?? update;
  const callbackId = callback?.callback_id;
  const chatId =
    message?.recipient?.chat_id ??
    callback?.message?.recipient?.chat_id ??
    message?.chat_id;
  const userId =
    callback?.user?.user_id ??
    message?.sender?.user_id ??
    update?.user?.user_id ??
    message?.sender?.id;

  // Acknowledge callback so MAX closes the button's pending state.
  if (callbackId) {
    const callbackKey = String(callbackId);
    const now = Date.now();
    for (const [key, expiresAt] of processedCallbacks) {
      if (expiresAt <= now) processedCallbacks.delete(key);
    }
    const duplicateCallback = processedCallbacks.has(callbackKey);
    processedCallbacks.set(callbackKey, now + CALLBACK_DEDUPE_TTL_MS);
    if (processedCallbacks.size > 1000) {
      const oldestKey = processedCallbacks.keys().next().value;
      if (oldestKey) processedCallbacks.delete(oldestKey);
    }
    const ack = await fetch(`${api}/answers?callback_id=${encodeURIComponent(callbackKey)}`, {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json" },
      body: JSON.stringify({ notification: "" }),
    });
    if (!ack.ok) {
      const detail = await ack.text().catch(() => "");
      console.error(`MAX callback acknowledgement failed (${ack.status}): ${detail.slice(0, 500)}`);
    }
    if (duplicateCallback) return NextResponse.json({ ok: true, duplicate: true });
  }

  const text = String(message?.body?.text ?? message?.text ?? "").trim();
  const choice = String(callback?.payload ?? text).trim().toLowerCase();

  if (!chatId && !userId) return NextResponse.json({ ok: true });

  const target = { chatId, userId };

  if (choice === "/start" || choice === "начать" || !choice) {
    await send(target, startText);
  } else if (
    choice === "point:meat" ||
    choice.includes("ближайший рейс с мк")
  ) {
    await send(target, pointText("meat", "1"));
  } else if (
    choice === "point:lenin" ||
    choice.includes("пл. ленина")
  ) {
    await send(target, pointText("lenin", "1"));
  } else if (
    choice === "point:kislovka" ||
    choice.includes("с кисловки")
  ) {
    await send(target, pointText("kislovka", "1"));
  } else if (choice === "today") {
    await send(target, scheduleText("1"), [
      { type: "callback", text: "Расписание №1", payload: "version:1" },
      { type: "callback", text: "Расписание №2", payload: "version:2" },
    ]);
  } else if (choice === "version:1" || choice === "version:2") {
    await send(target, scheduleText(choice.endsWith("2") ? "2" : "1"));
  } else if (choice === "photos") {
    await sendSchedulePhotos(target);
  } else {
    await send(target, startText);
  }

  return NextResponse.json({ ok: true });
}

