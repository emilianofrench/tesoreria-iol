import type { IsoDate, Plan } from "@/lib/contracts";
import { addDays } from "./businessDays";
import { ars, fecha, pct } from "./format";

/** Archivo iCalendar (RFC 5545) con los pagos y los vencimientos de las cauciones del plan. */

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Las líneas no pueden pasar de 75 bytes: se cortan y siguen con un espacio adelante. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > 75) {
      out.push(cur);
      cur = " ";
      bytes = 1;
    }
    cur += ch;
    bytes += n;
  }
  return [...out, cur].join("\r\n");
}

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const day = (d: IsoDate) => d.replaceAll("-", "");

interface Entry {
  uid: string;
  date: IsoDate;
  title: string;
  detail: string;
}

export function planEntries(plan: Pick<Plan, "payments" | "ladder">, say: (s: string) => string = (s) => s): Entry[] {
  const payments = plan.payments.map((p) => ({
    uid: `pago-${slug(p.concept)}-${day(p.date)}`,
    date: p.businessDate,
    title: `Pagar ${p.concept}: ${ars(p.amount)}`,
    detail: p.businessDate === p.date ? "" : `Vence el ${fecha(p.date)}, que no es hábil: conviene pagarlo este día.`,
  }));
  const maturities = plan.ladder.flatMap((s) =>
    s.endDate
      ? [{
          uid: `caucion-${day(s.startDate)}-${day(s.endDate)}`,
          date: s.endDate,
          title: `Vence caución (plan): ${ars(s.amount)}`,
          detail: `${s.reasonText}${s.tna === null ? "" : ` TNA de referencia: ${pct(s.tna)}.`} Es una propuesta del plan: solo vence si la colocaste en IOL.`,
        }]
      : [],
  );
  // El UID es estable para que reimportar actualice; si se repite, se numera.
  const seen = new Map<string, number>();
  return [...payments, ...maturities]
    .sort((a, b) => a.date.localeCompare(b.date) || a.uid.localeCompare(b.uid))
    .map((e) => {
      const n = (seen.get(e.uid) ?? 0) + 1;
      seen.set(e.uid, n);
      return { ...e, title: say(e.title), detail: say(e.detail), uid: n > 1 ? `${e.uid}-${n}` : e.uid };
    });
}

export function buildIcs(plan: Pick<Plan, "payments" | "ladder" | "createdAt">, say?: (s: string) => string): string {
  const stamp = new Date(plan.createdAt).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TesorerIA//Plan de tesoreria//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Vencimientos · TesorerIA",
    ...planEntries(plan, say).flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}@tesoreria-iol`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(e.date)}`,
      `DTEND;VALUE=DATE:${day(addDays(e.date, 1))}`,
      `SUMMARY:${escape(e.title)}`,
      ...(e.detail ? [`DESCRIPTION:${escape(e.detail)}`] : []),
      "TRANSP:TRANSPARENT",
      // Aviso a las 9 de la mañana del día anterior.
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(e.title)}`,
      "TRIGGER:-PT15H",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
