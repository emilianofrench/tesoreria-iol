# Archivos para la demo

Empresa ficticia: **Distribuidora del Sur SRL**, una distribuidora mayorista de alimentos y bebidas que gasta
unos $24 M por mes y factura unos $26 M.

| Archivo | Qué es | Dónde se sube |
|---|---|---|
| `calendario-demo.xlsx` | 83 movimientos del 14/12/2026 al 12/03/2027: sueldos, cargas sociales, aguinaldo, 3 proveedores, IVA, IIBB, Ganancias, alquiler, servicios, leasing y cobranzas de 6 clientes más ventas de mostrador. Todos con recurrencia `unica`. | Chat → "Subir calendario" |
| `flujo-demo.xlsx` | 12 meses (dic-2025 a nov-2026) con ingresos y gastos por categoría, con aguinaldo en junio y diciembre, más ventas en las fiestas y suba de precios de ~1,2 % mensual. | Chat → "Subir flujo de caja" |

Totales del calendario: ingresos $88,3 M y egresos $80,9 M en 90 días. Diciembre tiene el aguinaldo y la compra
extra de las fiestas; marzo, solo hasta el 12.

Para regenerarlos: `node scripts/make-demo-excel.cjs`.
