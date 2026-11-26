import { NextResponse } from "next/server";
import { getReports, saveReport } from "@/lib/store";
import { stops, type Direction } from "@/data/schedule";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json({ reports: await getReports() }); }
export async function POST(request: Request) {
  const data = await request.json();
  const direction: Direction = data.direction === "to_tomsk" ? "to_tomsk" : "to_kislovka";
  const stop = stops[direction].find(s => s.id === data.stopId);
  const userId = String(data.userId ?? "").slice(0, 100);
  if (!userId || !stop) return NextResponse.json({ error: "Нужны userId и корректная остановка" }, { status: 400 });
  const report = { userId, direction, stopId: stop.id, stopName: stop.name, createdAt: Date.now() };
  await saveReport(report);
  return NextResponse.json({ ok: true, report }, { status: 201 });
}
