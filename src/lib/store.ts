import { Redis } from "@upstash/redis";
import type { Direction } from "@/data/schedule";
export type BusReport = { userId: string; direction: Direction; stopId: string; stopName: string; createdAt: number };
const TTL_SECONDS = 45 * 60;
const memory = new Map<string, BusReport>();
let redis: Redis | null = null;
function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL; const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  if (!redis) redis = new Redis({ url, token });
  return redis;
}
export async function saveReport(report: BusReport) {
  const store = getRedis();
  if (store) { await store.set(`bus-report:${report.userId}`, report, { ex: TTL_SECONDS }); await store.sadd("bus-reports", report.userId); await store.expire("bus-reports", TTL_SECONDS); }
  else memory.set(report.userId, report);
}
export async function getReports(): Promise<BusReport[]> {
  const store = getRedis();
  if (store) {
    const ids = await store.smembers<string[]>("bus-reports");
    if (!ids?.length) return [];
    const values = await store.mget<(BusReport | null)[]>(...ids.map(id => `bus-report:${id}`));
    const active = values.filter((v): v is BusReport => !!v && Date.now() - v.createdAt < TTL_SECONDS * 1000);
    if (active.length !== ids.length) await store.srem("bus-reports", ...ids.filter((_, i) => !values[i]));
    return active;
  }
  const now = Date.now();
  for (const [key, report] of memory) if (now - report.createdAt > TTL_SECONDS * 1000) memory.delete(key);
  return [...memory.values()];
}
export const usingRedis = () => Boolean(getRedis());
