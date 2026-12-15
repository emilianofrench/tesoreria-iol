/**
 * Lo que corre en el <head>, antes de pintar. No puede vivir en un módulo "use client":
 * desde el layout (servidor) sus constantes llegan como referencias y no como texto.
 */
export const THEME_KEY = "tesoreria-tema";

/** Aplica el modo guardado para que no haya un destello claro. */
const THEME = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

/** Si el idioma es inglés, espera a que esté listo para que no se vea el español (máximo 3 s). */
const LANG = `try{if(location.pathname==="/en"||/[?&]lang=en/.test(location.search)||(!/[?&]lang=es/.test(location.search)&&/(^|; )lang=en/.test(document.cookie))){var h=document.documentElement;h.classList.add("lang-wait");h.lang="en";setTimeout(function(){h.classList.remove("lang-wait")},3000)}}catch(e){}`;

export const BOOT_SCRIPT = THEME + ";" + LANG;
