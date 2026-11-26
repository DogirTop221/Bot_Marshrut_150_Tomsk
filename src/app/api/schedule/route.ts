import {NextResponse} from "next/server";
import {scheduleVersions,stops,tomskNow,tripsFor,upcomingTrips,type Direction,type ScheduleVersion,type DayType} from "@/data/schedule";
import {getReports} from "@/lib/store";
export const dynamic="force-dynamic";
export async function GET(request:Request){const q=new URL(request.url).searchParams;const direction=(q.get("direction")==="to_tomsk"?"to_tomsk":"to_kislovka") as Direction;const version=(q.get("version")==="2"?"2":"1") as ScheduleVersion;const now=tomskNow();const requested=q.get("day");const dayType=(requested&&["weekday","saturday","sunday"].includes(requested)?requested:now.dayType) as DayType;return NextResponse.json({now,dayType,direction,version,versionLabel:scheduleVersions[version].label,stops:stops[direction],trips:upcomingTrips(direction,dayType,now.minutes,5,version),schedule:scheduleVersions[version].days,reports:await getReports()});}
