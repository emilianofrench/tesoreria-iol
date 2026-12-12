/** Genera data/samples/api/bonds.json y chat.json con el motor y el mock (npx tsx scripts/make-p2-samples.ts). */
import fs from "node:fs";
import * as XLSX from "xlsx";
import type { BondAlternative, BondsResponse, ChatResponse, MarketSnapshot, TreasuryPolicy } from "../lib/contracts";
import { expandRecurrences, parseCalendar } from "../lib/engine/calendar";
import { parseFlow } from "../lib/engine/flow";
import { analyze } from "../lib/engine/cashflow";
import { buildPlan } from "../lib/engine/plan";
import { bondCandidates } from "../lib/engine/bonds";
import { diffDays } from "../lib/engine/businessDays";
import { ars, fecha, pct } from "../lib/engine/format";
import { mockAdapter } from "../lib/iol/mock";

const sheet = (f: string) => {
  const wb = XLSX.read(fs.readFileSync(f));
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
};

async function main() {
  const feriados = JSON.parse(fs.readFileSync("data/feriados.json", "utf8")) as Record<string, { fecha: string }[]>;
  const H = new Set(Object.values(feriados).flat().map((f) => f.fecha));
  const asOf = "2026-12-12";
  const policy: TreasuryPolicy = {
    cushionDays: 45, allowedInstruments: ["efectivo", "caucion", "fci_mm", "bono"], maxCaucionDays: 30, maxPerOperation: 150_000,
    fciMoneyMarketAsset: "PRCPPEB", fciEstimatedTna: 0.28, scenarioMargin: 0.05,
  };
  const market: MarketSnapshot = {
    fetchedAt: "2026-12-12T13:00:00Z",
    caucion: await Promise.all([1, 7, 14, 30].map((d) => mockAdapter.getCaucionQuote(d))),
    fallbackTna: 0.25,
    fci: await mockAdapter.getFciFunds("plazo_fijo_pesos"),
  };
  const events = expandRecurrences(parseCalendar(sheet("data/samples/calendario.csv")).rows, asOf, 90, H);
  const analysis = analyze({ asOf, startingBalance: 120_003_500, events, flow: parseFlow(sheet("data/samples/flujo.xlsx")).rows, holidays: H });
  const plan = buildPlan({ analysis, policy, market, maxOperationArs: 150_000, holidays: H, now: "2026-12-12T13:00:00Z" });
  const curve = await mockAdapter.getYieldCurve("ars-fija-soberana");
  const alternatives: BondAlternative[] = [];
  for (const c of bondCandidates(plan, analysis, curve.points, H)) {
    const sug = plan.suggestions.find((s) => s.id === c.suggestionId)!;
    const simulation = await mockAdapter.simulateFixedIncome(c.bond.ticker, c.amount);
    const days = diffDays(simulation.settlementDate, simulation.maturityDate);
    const caucionGainSameDays = Math.round((simulation.amountInvested * (sug.tna ?? 0) * days) / 365);
    const extraGain = simulation.gain - caucionGainSameDays;
    alternatives.push({
      suggestionId: c.suggestionId, deadline: c.deadline, amount: c.amount, bond: c.bond, simulation, caucionGainSameDays, extraGain,
      reasonText: `${c.bond.ticker} vence el ${fecha(c.bond.maturityDate)} (TIR ${pct(c.bond.tir)}), antes del ${fecha(c.deadline)}. Ganancia estimada ${ars(simulation.gain)} vs ${ars(caucionGainSameDays)} renovando caución al ${pct(sug.tna ?? 0)}${extraGain > 0 ? ` (+${ars(extraGain)}).` : ". La caución rinde igual o más."} Ojo: si hay que vender antes del vencimiento, el precio puede variar.`,
    });
  }
  const bonds: BondsResponse = {
    asOf: curve.asOf ?? "", curveLabel: curve.label, allowedByPolicy: true,
    alternatives: alternatives.sort((a, b) => b.extraGain - a.extraGain), disclaimer: "estimación, no garantía",
    note: "Simulado con precios de IOL. La app no opera bonos: si te interesa, se compra desde IOL.",
  };
  fs.writeFileSync("data/samples/api/bonds.json", JSON.stringify(bonds, null, 2));
  const chat: ChatResponse = {
    reply: `**Tenés ${plan.coveredDays} días de gastos cubiertos.**\n\n- Liquidez: ${ars(plan.layers.liquidez)} (colchón en FCI).\n- Reserva: ${ars(plan.layers.reserva)} en cauciones que vencen antes de cada pago.\n- Excedente: ${ars(plan.layers.excedente)}.\n\nEs una estimación, no una garantía.`,
    toolCalls: [{ name: "ver_plan", input: {} }],
    model: "claude-sonnet-5-5",
  };
  fs.writeFileSync("data/samples/api/chat.json", JSON.stringify(chat, null, 2));
  console.log(`bonds: ${alternatives.length} alternativas; chat ok`);
}
main();
