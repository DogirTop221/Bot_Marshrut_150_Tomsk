export type Direction = "to_kislovka" | "to_tomsk";
export type DayType = "weekday" | "saturday" | "sunday";
export type ScheduleVersion = "1" | "2";
export type Stop = { id: string; name: string; minutesFromTerminal: number };
export type Trip = { time: string; note?: string; group?: number; leninTime?: string };
export const timezone = "Asia/Tomsk";
const parse = (s: string): Trip[] => s.split(", ").map(time => ({ time }));
const linked = (out: string, checks: string, soviet: string[] = []): Trip[] => {
 const a = parse(out), b = checks.split(", "); if (a.length !== b.length) throw new Error("Расписание: число рейсов МК и пл. Ленина не совпадает");
 return a.map((t,i)=>({...t,leninTime:b[i],...(soviet.includes(t.time)?{note:"через ул. Советскую"}:{})}));
};
const makeV2 = (groups: [string,string][], shortOnly = false): Record<Direction,Trip[]> => ({
 to_kislovka: groups.flatMap(([out])=>parse(out)).sort((a,b)=>a.time.localeCompare(b.time)),
 to_tomsk: groups.flatMap(([,back])=>parse(back).map(t=>({...t,...(!shortOnly&&t.time==="22:45"?{note:"до ост. Лагерный сад"}:{})}))).sort((a,b)=>a.time.localeCompare(b.time))
});
const v1 = {
 weekday: {
  to_kislovka: linked("05:40, 05:55, 06:10, 06:30, 06:55, 07:15, 07:40, 07:55, 08:25, 08:45, 09:10, 09:35, 10:05, 10:35, 11:05, 11:35, 12:05, 12:35, 13:05, 13:30, 13:55, 14:25, 14:55, 15:25, 15:55, 16:15, 16:35, 16:55, 17:15, 17:35, 17:55, 18:15, 18:35, 18:55, 19:25, 19:55, 20:25, 20:55, 21:55", "06:00, 06:15, 06:30, 06:50, 07:15, 07:35, 08:05, 08:15, 08:40, 09:05, 09:30, 09:50, 10:25, 10:55, 11:25, 11:55, 12:25, 12:55, 13:25, 13:50, 14:20, 14:45, 15:15, 15:45, 16:20, 16:35, 16:55, 17:15, 17:35, 17:55, 18:10, 18:35, 18:55, 19:15, 19:45, 20:15, 20:45, 21:15, 22:15", ["06:10","08:25","13:55","18:55"]),
  to_tomsk: parse("06:30, 06:50, 07:17, 07:35, 07:50, 08:15, 08:40, 09:05, 09:20, 09:40, 10:10, 10:30, 11:00, 11:30, 12:00, 12:30, 13:00, 13:30, 14:00, 14:30, 15:02, 15:20, 15:50, 16:20, 16:50, 17:10, 17:30, 17:50, 18:10, 18:30, 18:50, 19:10, 19:30, 20:05, 20:20, 20:50, 21:20, 21:50, 22:45").map(t=>({...t,...(t.time==="22:45"?{note:"до ост. Лагерный сад"}:{})}))
 },
 saturday: {
  to_kislovka: linked("06:00, 06:20, 06:50, 07:20, 07:50, 08:35, 09:05, 09:35, 10:05, 10:35, 11:05, 11:35, 12:05, 12:35, 13:05, 13:35, 14:05, 14:35, 15:05, 15:35, 16:05, 16:35, 17:05, 17:35, 18:05, 18:45, 19:25, 20:05, 20:40, 22:05", "06:15, 06:35, 07:05, 07:35, 08:05, 08:51, 09:21, 09:51, 10:21, 10:51, 11:21, 11:51, 12:21, 12:51, 13:21, 13:51, 14:21, 14:51, 15:21, 15:51, 16:21, 16:51, 17:21, 17:51, 18:21, 19:01, 19:41, 20:21, 20:54, 22:20", ["06:20","09:35","14:05","19:25","20:05"]),
  to_tomsk: parse("06:45, 07:15, 07:40, 08:15, 08:40, 09:34, 09:55, 10:25, 10:55, 11:25, 11:55, 12:25, 12:55, 13:25, 13:55, 14:34, 14:55, 15:25, 15:55, 16:25, 16:55, 17:25, 17:55, 18:25, 18:55, 19:45, 20:20, 20:55, 21:30, 22:45")
 },
 sunday: {
  to_kislovka: linked("06:00, 06:50, 07:50, 08:35, 09:15, 09:55, 10:40, 11:30, 12:20, 13:10, 14:00, 14:50, 15:30, 16:15, 17:20, 18:05, 19:25, 20:40, 22:05", "06:15, 07:05, 08:05, 08:51, 09:31, 10:10, 10:55, 11:45, 12:35, 13:26, 14:16, 15:06, 15:46, 16:31, 17:36, 18:21, 19:41, 20:54, 22:20", ["06:50","08:35","14:00","19:25"]),
  to_tomsk: parse("06:45, 07:45, 08:47, 09:30, 10:10, 10:50, 11:35, 12:25, 13:15, 14:05, 15:00, 15:45, 16:25, 17:10, 18:15, 19:00, 20:20, 21:35, 22:45")
 }
} satisfies Record<DayType,Record<Direction,Trip[]>>;
const v2 = {
 weekday: makeV2([["05:40, 07:40, 10:05, 13:05, 15:55, 17:55","06:30, 08:40, 11:00, 14:00, 16:50, 18:50"],["05:55, 07:55, 10:35, 13:30, 16:15, 18:15","06:50, 09:05, 11:30, 14:30, 17:10, 19:10"],["06:10, 08:25, 11:05, 13:55, 16:35, 18:35, 20:25","07:17, 09:20, 12:00, 15:02, 17:30, 19:30, 21:20"],["06:30, 08:45, 11:35, 14:25, 16:55, 18:55, 20:55","07:35, 09:40, 12:30, 15:20, 17:50, 20:05, 21:50"],["06:55, 09:10, 12:05, 14:55, 17:15, 19:25","07:50, 10:10, 13:00, 15:50, 18:10, 20:20"],["07:15, 09:35, 12:35, 15:25, 17:35, 19:55, 21:55","08:15, 10:30, 13:30, 16:20, 18:30, 20:50, 22:45"]]),
 saturday: makeV2([["06:00, 07:50, 12:05, 14:05, 16:35, 19:25","06:45, 08:40, 12:55, 14:55, 17:25, 20:15"],["06:20, 08:35, 10:35, 13:05, 15:35, 17:35","07:10, 09:25, 11:25, 13:55, 16:25, 18:25"],["07:20, 10:05, 12:35, 15:05, 18:45, 20:40","08:10, 10:55, 13:25, 15:55, 19:35, 21:30"],["06:50, 09:05, 11:05, 13:35, 16:05, 18:05","07:40, 09:55, 11:55, 14:25, 16:55, 18:55"],["09:35, 11:35, 14:35, 17:05, 20:05, 22:05","10:25, 12:25, 15:25, 17:55, 20:55, 22:45"]],true),
 sunday: makeV2([["06:00, 07:50, 09:55, 12:20, 14:50, 17:20","06:45, 08:45, 10:50, 13:15, 15:45, 18:15"],["06:50, 08:35, 10:40, 13:10, 15:30, 18:05, 20:40","07:45, 09:30, 11:35, 14:05, 16:25, 19:00, 21:35"],["09:15, 11:30, 14:00, 16:15, 19:25, 22:05","10:10, 12:25, 14:55, 17:10, 20:20, 22:45"]],true)
} satisfies Record<DayType,Record<Direction,Trip[]>>;
export const scheduleVersions = {"1":{label:"Расписание №1 (основное, с 29.12.2025)",days:v1},"2":{label:"Расписание №2 (по графикам, от 27.12.2025)",days:v2}} as const;
export const schedule = v1;
const forwardStops: Stop[] = [
 ["meat","Мясокомбинат",0],["lower-lug","Нижне-Луговая",3],["temple","Храм",5],["radonezh","Радонежский",7],["school28","Школа №28",9],["line","Линия",11],["berd","Бердская",13],["yeast","Дрожжевой завод",15],["far-key","Дальне-Ключевская",17],["market","Центральный рынок",19],["river","Речной вокзал",20],["tsum","ЦУМ",21],["lenin","пл. Ленина",20],["tyuz","ТЮЗ",22],["post","Главпочтамт",24],["new-cathedral","пл. Ново-Соборная",26],["tgu","ТГУ",28],["tgu-library","Библиотека ТГУ",30],["temz","ТЭМЗ",32],["uchebnaya","Учебная",34],["camp","Лагерный Сад",35],["goar","Гоар",42],["settlement-black","пос. Черная речка",48],["black-river","д. Чёрная речка",52],["polygon","Полигон (д. Кисловка)",58],["barrack","Барак (д. Кисловка)",63],["berezka","Магазин Берёзка (д. Кисловка)",66],["settlement-kislovka","пос. Кисловка",68],["kislovka","д. Кисловка",70]
].map(([id,name,minutesFromTerminal])=>({id:String(id),name:String(name),minutesFromTerminal:Number(minutesFromTerminal)}));
export const stops: Record<Direction,Stop[]> = {to_kislovka:forwardStops,to_tomsk:[...forwardStops].reverse().map(s=>({...s,minutesFromTerminal:70-s.minutesFromTerminal}))};
export function tomskNow(date=new Date()) {const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",weekday:"short",hourCycle:"h23"}).formatToParts(date).map(x=>[x.type,x.value]));const dayType=(p.weekday==="Sat"?"saturday":p.weekday==="Sun"?"sunday":"weekday") as DayType;return {date:`${p.year}-${p.month}-${p.day}`,minutes:Number(p.hour)*60+Number(p.minute),dayType,label:`${p.hour}:${p.minute}`};}
export function tripsFor(direction:Direction,dayType=tomskNow().dayType,version:ScheduleVersion="1"):Trip[]{return scheduleVersions[version].days[dayType][direction];}
export function upcomingTrips(direction:Direction,dayType=tomskNow().dayType,now=tomskNow().minutes,count=3,version:ScheduleVersion="1",stopId?:string){const stop=stops[direction].find(s=>s.id===stopId)??stops[direction][0];return tripsFor(direction,dayType,version).map(trip=>{const[h,m]=trip.time.split(":").map(Number),departure=h*60+m;let arrival=departure+stop.minutesFromTerminal;if(direction==="to_kislovka"&&stop.id==="lenin"&&trip.leninTime){const[lh,lm]=trip.leninTime.split(":").map(Number);arrival=lh*60+lm;}let minutes=arrival-now;if(minutes<0)minutes+=1440;return{...trip,depart:departure,arrival,minutes,arrivalTime:`${String(Math.floor(arrival%1440/60)).padStart(2,"0")}:${String(arrival%60).padStart(2,"0")}`};}).filter(t=>t.minutes<1440).sort((a,b)=>a.minutes-b.minutes).slice(0,count);}
export function tripArrival(direction:Direction,tripTime:string,stopId:string,dayType=tomskNow().dayType,version:ScheduleVersion="1"){const trip=tripsFor(direction,dayType,version).find(t=>t.time===tripTime),stop=stops[direction].find(s=>s.id===stopId);if(!trip||!stop)return tripTime;if(direction==="to_kislovka"&&stopId==="lenin"&&trip.leninTime)return trip.leninTime;const[h,m]=trip.time.split(":").map(Number),total=(h*60+m+stop.minutesFromTerminal)%1440;return`${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;}
export function nearestFrom(point:"meat"|"lenin"|"kislovka",count=3,version:ScheduleVersion="1"){const{dayType,minutes:now}=tomskNow(),direction=point==="kislovka"?"to_tomsk":"to_kislovka",trips=tripsFor(direction,dayType,version);return trips.filter(t=>point!=="lenin"||Boolean(t.leninTime)).map(t=>{const time=point==="lenin"?t.leninTime!:t.time,[h,m]=time.split(":").map(Number);let delta=h*60+m-now;if(delta<0)delta+=1440;return{...t,time,minutes:delta,departure:t.time};}).sort((a,b)=>a.minutes-b.minutes).slice(0,count);}
