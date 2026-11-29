import https from "node:https";
import { NextResponse } from "next/server";
import {
  nearestFrom,
  scheduleVersions,
  tomskNow,
  tripsFor,
  type ScheduleVersion,
} from "@/data/schedule";

export const dynamic = "force-dynamic";

const api = "https://platform-api2.max.ru";
const insecureAgent = new https.Agent({ rejectUnauthorized: false });

type Button = { type: string; text: string; payload?: string; url?: string };
type Any = Record<string, any>;

function maxRequest(
  targetUrl: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string | Buffer;
  } = {}
): Promise<{ ok: boolean; status: number; text: () => Promise<string> }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const bodyBuffer =
      options.body !== undefined
        ? Buffer.isBuffer(options.body)
          ? options.body
          : Buffer.from(options.body, "utf8")
        : undefined;

    const headers: Record<string, string> = { ...(options.headers || {}) };
    if (bodyBuffer !== undefined && !headers["Content-Length"]) {
      headers["Content-Length"] = String(bodyBuffer.byteLength);
    }

    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: options.method || "GET",
        headers,
        agent: parsed.protocol === "https:" ? insecureAgent : undefined,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode ?? 500;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            text: async () => raw,
          });
        });
      }
    );

    req.on("error", reject);
    if (bodyBuffer !== undefined) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

const app = () => {
  // MAX's image fetcher can reject an otherwise valid image URL if the host
  // responds with a redirect. Use the canonical, directly serving hostname.
  const host =
    process.env.MAX_PUBLIC_BASE_URL || "https://www.novexproject.ru";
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

  const response = await maxRequest(`${api}/messages?${query}`, {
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
  return `📅 ${scheduleVersions[version].label}\n━━━━━━━━━━━━━━━━━━\n🗓 ${dayName}\n\n➡️ ТОМСК → КИСЛОВКА (от Мясокомбината)\n${list(outbound)}\n\n➡️ ТОМСК (пл. Ленина) → КИСЛОВКА\n${list(outbound, true)}\n\n⬅️ КИСЛОВКА → ТОМСК\n${list(returning)}\n\n➡️ КИСЛОВКА (ул. Советская) → ТОМСК\nОтправления с остановки д. Кисловка (ул. Советская): ${sovietControlTimes}\n\n☎️ Диспетчер: 8-952-157-28-27`;
}

const photoFiles = [
  "schedule-1-weekdays.jpg",
  "schedule-1-weekend.jpg",
  "schedule-2-graphs.jpg",
] as const;

// MAX recommends uploading images and sending their tokens, rather than
// asking MAX to fetch image URLs from our deployment. Cache tokens per instance.
const uploadedImageTokens = new Map<string, string>();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function findUploadToken(value: Any): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  if (typeof value.token === "string" && value.token) return value.token;
  for (const child of Object.values(value)) {
    const token = findUploadToken(child);
    if (token) return token;
  }
  return undefined;
}

async function uploadImage(file: (typeof photoFiles)[number], botToken: string) {
  const cached = uploadedImageTokens.get(file);
  if (cached) return cached;

  const imageResponse = await fetch(`${app()}/images/${file}`, { cache: "force-cache" });
  if (!imageResponse.ok) {
    throw new Error(`Cannot read image ${file} from public URL (${imageResponse.status})`);
  }
  const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
  const mime = "image/jpeg";

  const initResponse = await maxRequest(`${api}/uploads?type=image`, {
    method: "POST",
    headers: { Authorization: botToken, Accept: "application/json" },
  });
  const initText = await initResponse.text();
  if (!initResponse.ok) {
    throw new Error(`MAX image upload init failed (${initResponse.status}): ${initText.slice(0, 500)}`);
  }
  const init = JSON.parse(initText) as Any;
  if (typeof init.url !== "string") {
    throw new Error(`MAX image upload did not return url: ${initText.slice(0, 300)}`);
  }

  const boundary = `----MaxUploadBoundary${Date.now()}${Math.random().toString(16).slice(2)}`;
  const headerPart = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="data"; filename="${file}"\r\nContent-Type: ${mime}\r\n\r\n`,
    "utf8"
  );
  const footerPart = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  const multipartBody = Buffer.concat([headerPart, imageBuffer, footerPart]);

  const uploadResponse = await maxRequest(init.url, {
    method: "POST",
    headers: {
      Authorization: botToken,
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
    },
    body: multipartBody,
  });
  const uploadText = await uploadResponse.text();
  if (!uploadResponse.ok) {
    throw new Error(`MAX image upload failed (${uploadResponse.status}): ${uploadText.slice(0, 500)}`);
  }

  let result: Any;
  try {
    result = JSON.parse(uploadText);
  } catch {
    throw new Error(`MAX image upload returned invalid JSON: ${uploadText.slice(0, 300)}`);
  }
  const token = findUploadToken(result) ?? (typeof init.token === "string" ? init.token : undefined);
  if (!token) throw new Error(`MAX image upload response has no token: ${uploadText.slice(0, 500)}`);

  uploadedImageTokens.set(file, token);
  return token;
}

// Upload 3 images, then attach them together in exactly ONE message request.
async function sendSchedulePhotos(target: { chatId?: string | number; userId?: string | number }) {
  const botToken = process.env.MAX_BOT_TOKEN;
  if (!botToken) throw new Error("MAX_BOT_TOKEN is not configured");

  const attachments: Any[] = [];
  for (const file of photoFiles) {
    const token = await uploadImage(file, botToken);
    attachments.push({ type: "image", payload: { token } });
  }

  // MAX notes image processing may continue briefly after upload completes.
  await sleep(1200);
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

    // Исправлено: добавлены обратные кавычки (template literal)
    const ack = await maxRequest(`${api}/answers?callback_id=${encodeURIComponent(callbackKey)}`, {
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
