import { NextResponse } from "next/server";
import {
  nearestFrom,
  scheduleVersions,
  stops,
  tomskNow,
  tripsFor,
  type Direction,
  type ScheduleVersion,
} from "@/data/schedule";
import { saveReport } from "@/lib/store";

export const dynamic = "force-dynamic";

const api = "https://platform-api.max.ru";
type Button = { type: string; text: string; payload?: string; url?: string };
type Any = Record<string, any>;

const app = () =>
  process.env.NEXT_PUBLIC_APP_URL || "https://novexproject.ru";

const menu: Button[] = [
  { type: "callback", text: "🚌 Ближайший рейс с МК", payload: "point:meat" },
  { type: "callback", text: "🕒 Ближайший с пл. Ленина", payload: "point:lenin" },
  { type: "callback", text: "🚌 Ближайший с Кисловки", payload: "point:kislovka" },
  { type: "callback", text: "📅 Всё расписание", payload: "today" },
  { type: "callback", text: "🖼 Фото расписания", payload: "photos" },
  { type: "callback", text: "📍 Я в автобусе", payload: "report" },
  { type: "link", text: "🗺 Открыть Mini App", url: app() },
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
            `${i + 1}) ${t.departure} с МК (Через: ${t.minutes} мин) — на пл. Ленина в ${t.leninTime ?? "—"}${t.note ? ` (${t.note})` : ""}`
        )
        .join("\n")
    );
  if (point === "lenin")
    return (
      "Ближайший рейс на пл. Ленина:\n" +
      trips
        .map(
          (t, i) =>
            `${i + 1}) ${t.time} (Через: ${t.minutes} мин) — выехал с МК в ${t.departure}`
        )
        .join("\n")
    );
  return (
    "Ближайший рейс выезжает:\n" +
    trips
      .map(
        (t, i) =>
          `${i + 1}) ${t.time} с Кисловки (Через: ${t.minutes} мин)${t.note ? ` (${t.note})` : ""}`
      )
      .join("\n")
  );
}

function scheduleText(version: ScheduleVersion) {
  const { dayType } = tomskNow();
  const dayName =
    dayType === "weekday"
      ? "будни"
      : dayType === "saturday"
      ? "суббота"
      : "воскресенье и праздники";
  const format = (dir: Direction) =>
    tripsFor(dir, dayType, version)
      .map(
        (t) =>
          `${t.time}${t.leninTime ? ` (пл. Ленина ${t.leninTime})` : ""}${t.note ? ` (${t.note})` : ""}`
      )
      .join(" · ");
  return `📅 ${scheduleVersions[version].label}\nРасписание на сегодня (${dayName})\n\nТомск → Кисловка:\n${format("to_kislovka")}\n\nКисловка → Томск:\n${format("to_tomsk")}\n\nДиспетчер: 8-952-157-28-27`;
}

const photoFiles = [
  "schedule-1-weekdays.jpg",
  "schedule-1-weekend.jpg",
  "schedule-2-graphs.webp",
];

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
    const ack = await fetch(`${api}/answers?callback_id=${encodeURIComponent(String(callbackId))}`, {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json" },
      body: JSON.stringify({ notification: "" }),
    });
    if (!ack.ok) {
      const detail = await ack.text().catch(() => "");
      console.error(`MAX callback acknowledgement failed (${ack.status}): ${detail.slice(0, 500)}`);
    }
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
    for (const file of photoFiles) {
      await send(
        target,
        `Официальное расписание: ${file}`,
        [],
        [{ type: "image", payload: { url: `${app()}/images/${file}` } }]
      );
    }
  } else if (choice === "report") {
    await send(target, "Выберите направление:", [
      { type: "callback", text: "→ В Кисловку", payload: "dir:to_kislovka" },
      { type: "callback", text: "← В Томск", payload: "dir:to_tomsk" },
    ]);
  } else if (choice.startsWith("dir:")) {
    const direction: Direction = choice.endsWith("to_tomsk")
      ? "to_tomsk"
      : "to_kislovka";
    await send(
      target,
      "Выберите текущую остановку:",
      stops[direction].map((s) => ({
        type: "callback",
        text: s.name,
        payload: `stop:${direction}:${s.id}`,
      }))
    );
  } else if (choice.startsWith("stop:")) {
    const [, dir, id] = choice.split(":");
    const direction: Direction =
      dir === "to_tomsk" ? "to_tomsk" : "to_kislovka";
    const stop = stops[direction].find((s) => s.id === id);
    if (stop && userId) {
      await saveReport({
        userId: String(userId),
        direction,
        stopId: stop.id,
        stopName: stop.name,
        createdAt: Date.now(),
      });
      await send(
        target,
        `✅ Отметка сохранена: ${stop.name}. Она видна 45 минут.`
      );
    } else {
      await send(target, "Не удалось сохранить отметку.");
    }
  } else {
    await send(target, startText);
  }

  return NextResponse.json({ ok: true });
}
