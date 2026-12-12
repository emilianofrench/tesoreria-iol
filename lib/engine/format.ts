const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
export const ars = (n: number): string => `$ ${nf.format(Math.round(n))}`;
export const pct = (tna: number): string => `${(tna * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`;
export const fecha = (d: string): string => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
