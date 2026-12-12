const { createRequire } = require("module");
const req = createRequire(__dirname + "/../package.json");
const XLSX = req("xlsx");
const OUT = __dirname + "/../docs/demo";
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const vary = (x, p = 0.06) => Math.round((x * (1 + (rnd() * 2 - 1) * p)) / 10000) * 10000;
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// ── Calendario: 14/12/2026 al 12/03/2027, todo explícito (recurrencia "unica")
const rows = [];
const add = (f, c, m, t) => rows.push({ fecha: f, concepto: c, monto: m, tipo: t, recurrencia: "unica" });
const START = "2026-12-14", END = "2027-03-12";
const months = [[2026, 12], [2027, 1], [2027, 2], [2027, 3]];
for (const [y, m] of months) {
  const inR = (d) => { const f = iso(y, m, d); return f >= START && f <= END ? f : null; };
  const dec = m === 12;
  const e = (d, c, base, p) => { const f = inR(d); if (f) add(f, c, vary(base, p), "egreso"); };
  const i = (d, c, base, p) => { const f = inR(d); if (f) add(f, c, vary(base, p), "ingreso"); };
  // Egresos
  e(1, "Sueldos (neto)", 9000000, 0.01);
  e(10, "Cargas sociales (F.931)", 2000000, 0.02);
  e(5, "Alquiler depósito Av. Mitre", 1200000, 0);
  e(8, "Proveedor Lácteos del Sur SA", 3200000, 0.08);
  e(14, "Proveedor Molinos Patagónicos SRL", 2400000, 0.08);
  e(22, "Proveedor Bebidas del Atlántico SA", 1600000, 0.1);
  e(18, "IVA (posición mensual)", 1600000, 0.08);
  e(16, "Ingresos Brutos", 600000, 0.06);
  e(12, "Tasa municipal (seguridad e higiene)", 280000, 0);
  e(20, "Fletes y logística", 550000, 0.12);
  e(11, "Luz y gas depósito", 250000, 0.1);
  e(9, "Internet y telefonía", 85000, 0);
  e(15, "Seguro flota y depósito", 220000, 0);
  e(7, "Honorarios estudio contable", 200000, 0);
  e(27, "Cuota leasing camión", 480000, 0);
  e(13, "Anticipo Impuesto a las Ganancias", 650000, 0);
  // Ingresos
  i(10, "Cobranza Mayorista El Puerto SA", 5000000, 0.08);
  i(15, "Cobranza Cadena Farmacias Norte", 4500000, 0.08);
  i(28, "Cobranza Supermercados Austral SA", 6000000, 0.06);
  i(5, "Cobranza Almacenes del Valle (1ª quincena)", 2500000, 0.1);
  i(20, "Cobranza Almacenes del Valle (2ª quincena)", 2500000, 0.1);
  i(23, "Cobranza Hotel Patagonia (eventos)", 1500000, 0.15);
  for (const d of [3, 10, 17, 24]) i(d, "Ventas mostrador (semana)", 900000, 0.15);
  if (dec) {
    e(18, "Aguinaldo (2ª cuota SAC)", 4500000, 0);
    e(21, "Compra extra fiestas · Bebidas del Atlántico", 3000000, 0);
    i(29, "Cobranza ventas de fiestas (canasta navideña)", 5500000, 0);
    i(30, "Ventas mostrador fiestas", 1800000, 0);
  }
  if (m === 1) e(20, "Vacaciones: horas extra y reemplazos", 900000, 0);
  if (m === 2) i(26, "Cobranza licitación Municipalidad", 3800000, 0);
}
rows.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.tipo.localeCompare(b.tipo));
const ws = XLSX.utils.json_to_sheet(rows, { header: ["fecha", "concepto", "monto", "tipo", "recurrencia"] });
ws["!cols"] = [{ wch: 12 }, { wch: 46 }, { wch: 14 }, { wch: 9 }, { wch: 12 }];
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "calendario");
XLSX.writeFile(wb, `${OUT}/calendario-demo.xlsx`);

// ── Flujo de caja: 12 meses (dic-2025 a nov-2026), coherente con el calendario
const flow = [];
const labels = ["2025-12","2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11"];
for (const mes of labels) {
  const mm = Number(mes.slice(5));
  const season = mm === 12 ? 1.18 : mm === 1 || mm === 2 ? 0.94 : 1;
  const sac = mm === 12 || mm === 6 ? 4300000 : 0;
  const inflation = 1 + (labels.indexOf(mes) * 0.012); // precios suben ~1,2 % por mes
  const k = inflation / (1 + 11 * 0.012);
  flow.push({
    mes,
    ingresos: vary(26500000 * season * k, 0.04),
    sueldos: vary(11000000 * k, 0.01) + sac,
    proveedores: vary(7200000 * season * k, 0.05),
    impuestos: vary(3130000 * season * k, 0.05),
    alquiler: Math.round(1200000 * (mes < "2026-07" ? 0.85 : 1)),
    otros: vary(1790000 * k, 0.08),
  });
}
const ws2 = XLSX.utils.json_to_sheet(flow, { header: ["mes", "ingresos", "sueldos", "proveedores", "impuestos", "alquiler", "otros"] });
ws2["!cols"] = [{ wch: 9 }, ...Array(6).fill({ wch: 13 })];
const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, ws2, "flujo");
XLSX.writeFile(wb2, `${OUT}/flujo-demo.xlsx`);

const sum = (t, mo) => rows.filter((r) => r.tipo === t && (!mo || r.fecha.startsWith(mo))).reduce((s, r) => s + r.monto, 0);
console.log("filas calendario:", rows.length, "ingresos", sum("ingreso"), "egresos", sum("egreso"));
for (const mo of ["2026-12", "2027-01", "2027-02", "2027-03"]) console.log(mo, "in", sum("ingreso", mo), "out", sum("egreso", mo));
for (const f of flow) console.log(f.mes, f.ingresos, f.sueldos + f.proveedores + f.impuestos + f.alquiler + f.otros);
