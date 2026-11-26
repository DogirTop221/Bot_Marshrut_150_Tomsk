import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Автобус №150 — Томск · Кисловка", description: "Расписание и трекер автобуса №150" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f4f7f5" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><head><script src="https://max.ru" async /></head><body>{children}</body></html>;
}
