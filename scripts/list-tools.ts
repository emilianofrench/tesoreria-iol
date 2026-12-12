/**
 * Descubre el MCP de IOL: lista herramientas con su inputSchema y lo guarda en
 * docs/iol-tools.generated.md. Con --probe además llama herramientas de SOLO LECTURA
 * y guarda las respuestas en data/fixtures/ (nunca llama herramientas operativas).
 *
 *   npm run list-tools            # solo listTools
 *   npm run list-tools -- --probe # + respuestas de lectura
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
import fs from "node:fs";
import path from "node:path";
import { connectIol, extractPayload } from "../lib/iol/client";

const READ_ONLY_PROBES: [string, Record<string, unknown>][] = [
  ["get_access_mode", {}],
  ["get_balance", {}],
  ["get_portfolio", {}],
  ["get_activities", {}],
  ["get_caucion_rates", {}],
  ["get_caucion_rate", { days: 7 }],
  ["get_caucion_rate", { days: 30 }],
  ["get_fci_funds", { fci_type: "plazo_fijo_pesos" }],
  ["get_fci_funds", { fci_type: "renta_fija_pesos" }],
];

async function main() {
  const client = await connectIol();
  const { tools } = await client.listTools();
  const md = [
    "# Herramientas del MCP de IOL (generado)",
    "",
    `Generado por \`scripts/list-tools.ts\` el ${new Date().toISOString()}. No editar a mano.`,
    "",
    ...tools.flatMap((t) => [
      `## \`${t.name}\``,
      "",
      (t.description ?? "").trim(),
      "",
      "```json",
      JSON.stringify(t.inputSchema, null, 2),
      "```",
      "",
    ]),
  ].join("\n");
  fs.writeFileSync(path.join("docs", "iol-tools.generated.md"), md);
  console.log(`${tools.length} herramientas → docs/iol-tools.generated.md`);
  console.log(tools.map((t) => t.name).join(", "));

  if (process.argv.includes("--probe")) {
    fs.mkdirSync(path.join("data", "fixtures"), { recursive: true });
    for (const [name, args] of READ_ONLY_PROBES) {
      const file = `${name}${args.days ? `_${String(args.days)}` : ""}${args.fci_type ? `_${String(args.fci_type)}` : ""}.json`;
      try {
        const res = await client.callTool({ name, arguments: args });
        fs.writeFileSync(path.join("data", "fixtures", file), JSON.stringify(extractPayload(res), null, 2));
        console.log(`✓ ${file}`);
      } catch (e) {
        console.log(`✗ ${name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    console.log("Ojo: get_balance/get_portfolio/get_activities tienen datos de la cuenta; revisá antes de copiar a docs/fixtures-iol/.");
  }
  await client.close();
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
