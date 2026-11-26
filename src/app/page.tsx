"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { scheduleVersions, stops, tomskNow, tripsFor, upcomingTrips, type DayType, type Direction, type ScheduleVersion } from "@/data/schedule";

type Report = { userId: string; direction: Direction; stopId: string; stopName: string; createdAt: number };
type WindowWithApp = Window & { WebApp?: { ready?: () => void; colorScheme?: string; initDataUnsafe?: { user?: { id?: number } } }; Telegram?: { WebApp?: { colorScheme?: string } } };
const scans = [
  { src: "/images/schedule-1-weekdays.jpg", title: "Расписание №1 · рабочие дни" },
  { src: "/images/schedule-1-weekend.jpg", title: "Расписание №1 · выходные" },
  { src: "/images/schedule-2-graphs.webp", title: "Расписание №2 · графики 1–6" },
];
const dayName: Record<DayType, string> = { weekday: "Будни", saturday: "Суббота", sunday: "Воскресенье и праздники" };
const dayParts = [{ title: "Утро", from: 0, to: 11 * 60 }, { title: "День", from: 11 * 60, to: 17 * 60 }, { title: "Вечер", from: 17 * 60, to: 24 * 60 }];

export default function Home() {
  const [direction, setDirection] = useState<Direction>("to_kislovka");
  const [stopId, setStopId] = useState("meat");
  const [tab, setTab] = useState<"track" | "schedule">("track");
  const [reports, setReports] = useState<Report[]>([]);
  const [day, setDay] = useState<DayType>(tomskNow().dayType);
  const [version, setVersion] = useState<ScheduleVersion>("1");
  const [now, setNow] = useState(Date.now());
  const [userId, setUserId] = useState("web-guest");
  const [search, setSearch] = useState("");
  const [showAllStops, setShowAllStops] = useState(false);
  const [trackingNotice, setTrackingNotice] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const [nearestPoint, setNearestPoint] = useState<"meat" | "lenin" | "kislovka">("meat");
  const [geoMessage, setGeoMessage] = useState("");

  useEffect(() => {
    const w = window as WindowWithApp;
    w.WebApp?.ready?.();
    const scheme = w.WebApp?.colorScheme || w.Telegram?.WebApp?.colorScheme || "dark";
    document.documentElement.dataset.theme = scheme;
    setUserId(String(w.WebApp?.initDataUnsafe?.user?.id || `web-${Math.random().toString(36).slice(2)}`));
    const load = () => fetch("/api/reports").then(r => r.json()).then(d => setReports(d.reports || [])).catch(() => {});
    load();
    const id = setInterval(() => { setNow(Date.now()); load(); }, 30000);
    return () => clearInterval(id);
  }, []);

  const dayNow = tomskNow(new Date(now));
  const routeStops = stops[direction];
  const selected = routeStops.find(s => s.id === stopId) || routeStops[0];
  const upcoming = useMemo(() => upcomingTrips(direction, dayNow.dayType, dayNow.minutes, 3, version, selected.id), [direction, dayNow.dayType, dayNow.minutes, version, selected.id, now]);
  const activeReports = reports.filter(r => r.direction === direction && now - r.createdAt < 45 * 60 * 1000);
  const quick = useMemo(() => {
    const origin = nearestPoint === "kislovka" ? "to_tomsk" : "to_kislovka";
    if (nearestPoint === "lenin" && version === "2") return [];
    return upcomingTrips(origin, dayNow.dayType, dayNow.minutes, 3, version, nearestPoint === "lenin" ? "lenin" : undefined);
  }, [nearestPoint, dayNow.dayType, dayNow.minutes, version, now]);
  const matchingStops = routeStops.filter(s => s.name.toLocaleLowerCase("ru").includes(search.trim().toLocaleLowerCase("ru")));
  const selectedIndex = routeStops.findIndex(s => s.id === selected.id);
  const visibleStops = showAllStops || search ? routeStops : routeStops.slice(Math.max(0, selectedIndex), Math.min(routeStops.length, selectedIndex + 5));

  async function reportAt() {
    try {
      await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, direction, stopId: selected.id }) });
      const r = await fetch("/api/reports"); setReports((await r.json()).reports || []);
    } catch { setGeoMessage("Не удалось отправить отметку. Попробуйте ещё раз."); }
  }
  function locateStop() {
    if (!navigator.geolocation) { setGeoMessage("Геолокация недоступна в этом браузере. Найдите остановку через поиск."); return; }
    setGeoMessage("Проверяем доступ к геолокации…");
    navigator.geolocation.getCurrentPosition(
      () => setGeoMessage("Геолокация доступна, но координаты остановок маршрута ещё не добавлены. Выберите остановку через поиск."),
      () => setGeoMessage("Не удалось получить геолокацию. Разрешите доступ или найдите остановку через поиск."),
      { timeout: 10000 }
    );
  }
  const waitLabel = (n: number) => n < 60 ? `Через ${n} мин` : `Через ${Math.floor(n / 60)} ч ${n % 60} мин`;
  const changeDirection = (value: Direction) => { setDirection(value); setStopId(value === "to_kislovka" ? "meat" : "kislovka"); setShowAllStops(false); };
  const groupedTrips = (d: Direction) => dayParts.map(part => ({ ...part, trips: tripsFor(d, day, version).filter(t => { const [h, m] = t.time.split(":").map(Number); const n = h * 60 + m; return n >= part.from && n < part.to; }) })).filter(part => part.trips.length);

  return <main className="shell">
    <header className="top"><div className="brand"><div className="logo" aria-hidden="true">150</div><div><small>ТОМСК · КИСЛОВКА</small><h1>Автобусный маршрут №150</h1></div></div><a href="tel:89521572827" className="phone">☎ 8-952-157-28-27</a></header>
    <details className="settings"><summary aria-label="Настройки расписания">⚙ Настройки</summary><div className="settings-body"><label htmlFor="version">Версия расписания</label><select id="version" value={version} onChange={e => setVersion(e.target.value as ScheduleVersion)}>{Object.entries(scheduleVersions).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}</select></div></details>
    <nav className="main-tabs" aria-label="Разделы"><button className={tab === "track" ? "active" : ""} onClick={() => setTab("track")}>🚌 Отслеживание</button><button className={tab === "schedule" ? "active" : ""} onClick={() => setTab("schedule")}>📅 Расписание</button></nav>
    <section className="direction" aria-label="Направление"><button aria-pressed={direction === "to_kislovka"} className={direction === "to_kislovka" ? "selected" : ""} onClick={() => changeDirection("to_kislovka")}>→ В Кисловку</button><button aria-pressed={direction === "to_tomsk"} className={direction === "to_tomsk" ? "selected" : ""} onClick={() => changeDirection("to_tomsk")}>← В Томск</button></section>
    <section className="stop-select"><h2>Моя остановка</h2><button className="geo-button" onClick={locateStop}>📍 Моя остановка</button><label className="sr-only" htmlFor="stop-search">Введите название остановки</label><input id="stop-search" className="stop-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Введите название остановки" list="route-stop-options"/><datalist id="route-stop-options">{matchingStops.map(s => <option key={s.id} value={s.name}/>)}</datalist>{search && <div className="search-results">{matchingStops.slice(0, 6).map(s => <button key={s.id} onClick={() => { setStopId(s.id); setSearch(""); setShowAllStops(false); }}>{s.name}</button>)}</div>}<p className="selected-stop">Выбрана: <strong>{selected.name}</strong></p>{geoMessage && <p className="geo-message" role="status">{geoMessage}</p>}</section>

    {tab === "track" ? <>
      <section className="arrival" aria-labelledby="arrival-title"><div className="eyebrow" id="arrival-title">БЛИЖАЙШИЙ АВТОБУС · {selected.name}</div>{upcoming.length ? <><div className="count-label">{waitLabel(upcoming[0].minutes)}</div><div className="count" aria-label={`Время прибытия ${upcoming[0].arrivalTime}`}>{upcoming[0].arrivalTime}</div>{activeReports.length > 0 && <div className="confirmed">✓ Пассажиры подтвердили автобус на линии</div>}</> : <div className="count-label">Рейсов сегодня больше нет</div>}
        <div className="quick-points"><div className="quick-buttons" role="group" aria-label="Точка отправления"><button className={nearestPoint === "meat" ? "chosen" : ""} onClick={() => setNearestPoint("meat")}>С МК</button><button className={nearestPoint === "lenin" ? "chosen" : ""} onClick={() => setNearestPoint("lenin")}>С пл. Ленина</button><button className={nearestPoint === "kislovka" ? "chosen" : ""} onClick={() => setNearestPoint("kislovka")}>С Кисловки</button></div><h3>{nearestPoint === "lenin" ? "Ближайшие рейсы · пл. Ленина" : nearestPoint === "meat" ? "Ближайшие рейсы · Мясокомбинат" : "Ближайшие рейсы · Кисловка"}</h3>{quick.length ? quick.map((t, i) => <p className="quick-row" key={`${t.time}-${i}`}><span aria-hidden="true">⏱</span><strong>{nearestPoint === "lenin" ? t.arrivalTime : t.time}</strong><span>{nearestPoint === "meat" ? `отпр. с конечной ${t.time} · пл. Ленина ${t.leninTime ?? "—"}` : nearestPoint === "lenin" ? `выезд с МК ${t.depart}` : "отправление с конечной"}</span><small>{waitLabel(t.minutes)}{t.note ? ` · ${t.note}` : ""}</small></p>) : <p>{nearestPoint === "lenin" && version === "2" ? "Для расписания №2 контрольные времена пл. Ленина не указаны." : "Рейсов не найдено."}</p>}</div>
      </section>
      <section className="timeline"><div className="section-heading"><h2>Остановки маршрута</h2><span>{selectedIndex + 1} из {routeStops.length}</span></div><div className="route">{visibleStops.map(s => { const i = routeStops.findIndex(x => x.id === s.id); const people = activeReports.filter(r => r.stopId === s.id); return <button className={`stop ${s.id === selected.id ? "current" : ""}`} key={s.id} onClick={() => setStopId(s.id)} aria-current={s.id === selected.id ? "location" : undefined}><span className="dot" aria-hidden="true">{people.length ? "🚌" : ""}</span><span className="stop-info"><b>{s.name}</b><span>{s.minutesFromTerminal === 0 ? "Конечная" : `~${s.minutesFromTerminal} мин от начала`}</span></span>{people.length > 0 && <span className="age">{Math.floor((now - people[0].createdAt) / 60000)} мин назад</span>}</button>; })}</div>{!showAllStops && !search && <button className="show-stops" onClick={() => setShowAllStops(true)}>Показать все остановки ({routeStops.length})</button>}{showAllStops && <button className="show-stops" onClick={() => setShowAllStops(false)}>Свернуть список</button>}</section>
      <button className="fab" onClick={reportAt}>📍 Я еду в этом автобусе</button><p className="privacy">Отметка пассажира действует 45 минут.</p>
    </> : <section className="schedule"><div className="schedule-heading"><div><h2>Полное расписание</h2><p>Сегодня · {dayName[dayNow.dayType]} · Томское время</p></div><details className="day-menu"><summary>Другой день</summary><div>{(["weekday", "saturday", "sunday"] as DayType[]).map(d => <button key={d} onClick={() => setDay(d)}>{dayName[d]}</button>)}</div></details></div><div className="schedule-day"><button className="today-button" onClick={() => setDay(dayNow.dayType)}>Показать расписание на сегодня · {dayName[dayNow.dayType]}</button></div>{(["to_kislovka", "to_tomsk"] as Direction[]).map(d => <section className="schedule-dir" key={d}><h3>{d === "to_kislovka" ? "➡️ Томск (Мясокомбинат) → Кисловка" : "⬅️ Кисловка → Томск (Мясокомбинат)"}</h3>{groupedTrips(d).map(group => <div className="time-group" key={group.title}><h4>{group.title}</h4><div className="times">{group.trips.map((t, i) => { const [h, m] = t.time.split(":").map(Number); const passed = d === direction && day === dayNow.dayType && h * 60 + m < dayNow.minutes; return <div className={`time-card ${passed ? "passed" : ""}`} key={`${t.time}-${i}`}><strong>{t.time}</strong>{d === "to_kislovka" && t.leninTime && <span>пл. Ленина {t.leninTime}</span>}{t.note && <small>{t.note}</small>}</div>; })}</div></div>)}</section>)}<details className="scan-details"><summary>📄 Официальное расписание (скан)</summary><div className="photo-grid">{scans.map(p => <button key={p.src} onClick={() => setZoom(p.src)}><Image src={p.src} alt={p.title} width={720} height={480} unoptimized/><span>{p.title} · увеличить</span></button>)}</div></details></section>}
    <footer>Время Томска · Asia/Tomsk (UTC+7) · <a href="tel:89521572827">Диспетчер: 8-952-157-28-27</a></footer>
    {trackingNotice && <div className="lightbox" role="dialog" aria-modal="true" aria-labelledby="tracking-notice" onClick={() => setTrackingNotice(false)}><div className="notice-card" onClick={e => e.stopPropagation()}><button aria-label="Закрыть" onClick={() => setTrackingNotice(false)}>×</button><h2 id="tracking-notice">Мы еще не получили одобрение на отслеживание автобуса</h2></div></div>}
    {zoom && <div className="lightbox" role="dialog" aria-modal="true" aria-label="Официальный скан расписания" onClick={() => setZoom(null)}><button aria-label="Закрыть">×</button><Image src={zoom} alt="Официальный лист расписания" width={1400} height={1000} unoptimized/></div>}
  </main>;
}
