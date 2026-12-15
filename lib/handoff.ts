/** Pasa el saldo de /calculadora al chat por sessionStorage: queda en la pestaña, no viaja en la URL. */
const KEY = "tesoreria-caja";

export function saveCashForChat(balance: number): void {
  try {
    window.sessionStorage.setItem(KEY, String(balance));
  } catch {
    /* sin sessionStorage, el chat arranca sin el saldo */
  }
}

/** Lo lee una sola vez. */
export function takeCashForChat(): number | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    const n = Number(raw);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}
