// Entiende pedidos escritos "a lo humano" (con errores, sin tildes, a medias) y los convierte en cambios de diseño.
import { legible, mix, toHex, type RGB } from "./palette";
import { PERFIL_AMBIENTE } from "./asistente";
import type { ConfigVisual } from "./types";

export type Ajuste =
  | { t: "tema"; v: "claro" | "oscuro" } | { t: "acento"; v: string } | { t: "fuente"; v: string } | { t: "botones"; v: string }
  | { t: "radio"; v: number } | { t: "radioDelta"; v: number } | { t: "sep"; v: number } | { t: "sepDelta"; v: number }
  | { t: "anim"; v: "nada" | "sutil" | "equilibrado" | "dinamico" } | { t: "fondo"; v: "color" | "degradado" } | { t: "orbita"; v: boolean }
  | { t: "alineacion"; v: "centrado" | "izquierda" } | { t: "disposicion"; v: "lista" | "grilla" }
  | { t: "primero" | "ultimo" | "ocultar" | "mostrar"; v: string } | { t: "ambiente"; v: string }
  | { t: "logoForma"; v: "circulo" | "redondeado" | "libre" } | { t: "logoDelta"; v: number } | { t: "compartir"; v: boolean }
  | { t: "letraDelta"; n: number } | { t: "campo"; k: string; v: string }
  | { t: "variante" } | { t: "reset" };

export interface Interpretacion { ajustes: Ajuste[]; entendi: string[]; noEntendi: string[]; aclaracion?: string }

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¿?¡!"'«»]/g, " ").replace(/\s+/g, " ").trim();
function lev(a: string, b: string) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) m[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    m[i]![j] = Math.min(m[i - 1]![j]! + 1, m[i]![j - 1]! + 1, m[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length]![b.length]!;
}
/** ¿La palabra se parece a la raíz? Tolera plurales, género y un error de tipeo. */
const parecida = (tok: string, raiz: string) => tok.startsWith(raiz) || (raiz.length >= 5 && tok.length >= raiz.length - 1 && lev(tok.slice(0, raiz.length), raiz) <= 1);

const COLORES: [string, RGB][] = [
  ["roj", [220, 38, 38]], ["azul", [37, 99, 235]], ["verd", [22, 163, 74]], ["amarill", [234, 179, 8]], ["naranj", [249, 115, 22]],
  ["violet", [124, 58, 237]], ["morad", [124, 58, 237]], ["lila", [168, 130, 240]], ["rosa", [236, 72, 153]], ["fucsia", [219, 39, 119]],
  ["celest", [56, 189, 248]], ["turques", [20, 184, 166]], ["dorad", [191, 155, 48]], ["platead", [148, 163, 184]], ["gris", [113, 113, 122]],
  ["marron", [120, 72, 48]], ["cafe", [120, 72, 48]], ["bordo", [136, 19, 55]], ["vino", [136, 19, 55]], ["beige", [214, 196, 160]], ["coral", [248, 113, 113]],
];
const SECCIONES: [string, string[], string][] = [
  ["video", ["carta", "menu", "catalogo", "lista de precios"], "la carta"], ["whatsapp", ["whatsapp", "wasap", "wsp", "guasap", "wats"], "WhatsApp"],
  ["turnos", ["turno", "reserva", "agenda", "cita"], "los turnos"], ["resena", ["resena", "opinion", "review", "calificacion", "estrellas"], "las reseñas"],
  ["redes", ["redes", "instagram", "insta", "tiktok", "facebook"], "las redes"], ["ubicacion", ["ubicacion", "mapa", "direccion", "como llegar", "llegar"], "la ubicación"],
  ["horarios", ["horario"], "los horarios"], ["galeria", ["foto", "galeria", "imagenes", "imagen"], "las fotos"],
  ["faq", ["pregunta", "faq", "frecuente"], "las preguntas frecuentes"], ["extras", ["botones extra", "enlaces extra", "extras"], "los botones extra"],
];
const NOMBRE_COLOR = (raiz: string) => ({ roj: "rojo", verd: "verde", amarill: "amarillo", naranj: "naranja", violet: "violeta", morad: "violeta", celest: "celeste", turques: "turquesa", dorad: "dorado", platead: "plateado", marron: "marrón", cafe: "marrón", bordo: "bordó", vino: "bordó" } as Record<string, string>)[raiz] ?? raiz;
const AMBIENTES_PALABRAS: [string, string[]][] = [
  ["elegante", ["elegant", "formal", "serio", "sobrio", "profesional", "refinad", "clasic"]], ["moderno", ["modern", "limpi", "minimalist", "actual", "simple"]],
  ["calido", ["calid", "cercan", "hogaren", "acogedor", "amigable"]], ["divertido", ["divertid", "alegre", "colorid", "fresc", "simpatic"]],
  ["premium", ["premium", "lujo", "exclusiv", "sofisticad"]], ["juvenil", ["juvenil", "joven", "urban", "canchero", "canchera"]],
  ["natural", ["natural", "relajad", "tranquil", "organic", "zen"]], ["audaz", ["audaz", "impactant", "atrevid", "llamativ", "potente"]],
];
const FUENTES: [string, string[]][] = [
  ["elegant", ["elegant", "clasic", "serif", "fina", "delicad"]], ["modern", ["modern", "limpi", "simple", "prolij"]], ["friendly", ["redond", "amigable", "simpatic", "divertid", "suave"]],
  ["heritage", ["grues", "fuerte", "potent", "negrita", "pesad"]], ["mono", ["tecnic", "codigo", "mono", "maquina", "tecno"]], ["fashion", ["fashion", "lujo", "moda", "chic"]],
  ["editorial", ["editorial", "revista", "periodic"]], ["space", ["actual", "space", "geometric"]],
];
const BOTONES: [string, string[]][] = [
  ["pill", ["redond", "pill", "capsula", "ovalad"]], ["cuadrados", ["cuadrad", "rectos", "recto", "rectang", "angular"]], ["contorno", ["contorno", "borde", "linea", "delgad", "hueco"]],
  ["sombra", ["sombra"]], ["vidrio", ["vidrio", "cristal", "glass", "translucid"]], ["neon", ["neon"]], ["3d", ["3d", "relieve", "volumen"]], ["solido", ["solid", "relleno", "lleno", "plano", "macizo"]],
];

export function interpretar(textoOriginal: string): Interpretacion {
  const out: Interpretacion = { ajustes: [], entendi: [], noEntendi: [] };
  const todo = norm(textoOriginal);
  if (!todo) return { ...out, aclaracion: "Escribime qué te gustaría cambiar y lo hago." };
  if (/\b(deshac|volve|como estaba|reinici|resetea|empeza de nuevo)/.test(todo)) return { ...out, ajustes: [{ t: "reset" }], entendi: ["Volví al diseño original que te propuse."] };
  // Pedidos de texto ("que el local se llame X"): las palabras de adentro NO son colores ni estilos.
  const sinTildes = textoOriginal.replace(/[«»"“”]/g, "").trim();
  const nombre = /\bse llame\b.*\bdiga\s+(.+)$/i.exec(sinTildes)?.[1] ?? /\bse llame\s+(.+)$/i.exec(sinTildes)?.[1]
    ?? /\bnombre\b(?:\s+del?\s+(?:local|negocio))?\s+(?:a|por|sea|ponele|pon[eé])\s+(.+)$/i.exec(sinTildes)?.[1];
  if (nombre && !/\bbot[oó]n/i.test(sinTildes)) {
    const v = nombre.replace(/[.!]+$/, "").trim();
    return { ...out, ajustes: [{ t: "campo", k: "nombre", v }], entendi: [`Cambiar el nombre del local a «${v}».`] };
  }
  if (/\b(que diga|que ponga|se llame|en vez de|el texto|cambia(r)? el nombre)\b/.test(todo))
    return { ...out, noEntendi: [todo], aclaracion: "Para cambiar un texto exacto necesito la IA, que ahora no está disponible. Probá en un rato o cambialo a mano." };
  const clausulas = todo.split(/[.;\n,]| y | pero | ademas | tambien | e /).map((c) => c.trim()).filter(Boolean);
  const add = (a: Ajuste, frase: string) => { out.ajustes.push(a); if (!out.entendi.includes(frase)) out.entendi.push(frase); };

  let ultimo = "";
  for (const c of clausulas) {
    const tok = c.split(" ");
    const tiene = (...raices: string[]) => raices.some((r) => (r.includes(" ") ? c.includes(r) : tok.some((t) => parecida(t, r))));
    const antes = out.ajustes.length;
    const mas = tiene("mas", "muy", "bastante", "super"), menos = tiene("menos", "poco", "pocas");
    const num = /(\d{1,3})\s*(px|pixeles)?/.exec(c)?.[1];
    const color = COLORES.find(([r]) => tok.some((t) => parecida(t, r)) && ((r !== "cafe" && r !== "vino") || /\b(color|tono|en|a)\s+(cafe|vino)\b/.test(c)));
    const hex = /#([0-9a-f]{6}|[0-9a-f]{3})\b/i.exec(textoOriginal.toLowerCase());
    const fondo = tiene("fondo", "pantalla");

    // ----- colores y tema -----
    if (hex && !fondo) {
      const h = hex[1]!.length === 3 ? hex[1]!.split("").map((x) => x + x).join("") : hex[1]!;
      add({ t: "acento", v: `#${h}` }, `Usé el color #${h} como color principal.`);
    } else if (color && !fondo && !tiene("letra", "texto", "logo") ) {
      add({ t: "acento", v: toHex(color[1]) }, `Cambié el color principal a ${NOMBRE_COLOR(color[0])}.`);
    }
    if (tiene("oscur", "negr", "dark", "noche") && (fondo || tiene("tema", "modo", "pagina", "todo", "diseno")) && !color?.[0]?.startsWith("gris")) add({ t: "tema", v: "oscuro" }, "Pasé la página a tema oscuro.");
    else if (tiene("clar", "blanc", "luminos") && (fondo || tiene("tema", "modo", "pagina", "todo", "diseno"))) add({ t: "tema", v: "claro" }, "Pasé la página a tema claro.");
    else if (fondo && color && !tiene("degradad")) add({ t: "acento", v: toHex(color[1]) }, `Tomé el ${NOMBRE_COLOR(color[0])} para teñir el fondo y el color principal.`);
    else if (!color && !hex && tiene("oscur", "negr") && out.ajustes.length === antes && !tiene("logo", "letra", "boton")) add({ t: "tema", v: "oscuro" }, "Pasé la página a tema oscuro.");
    else if (!color && !hex && tiene("clar", "luminos") && out.ajustes.length === antes && !tiene("logo", "letra", "boton")) add({ t: "tema", v: "claro" }, "Pasé la página a tema claro.");

    // ----- letras -----
    if (tiene("letra", "tipograf", "fuente", "texto", "escritura")) {
      const agrandar = tiene("grande", "agrand"), achicar = tiene("chica", "chico", "chiquit", "pequen", "achic");
      if (agrandar || achicar) add({ t: "letraDelta", n: agrandar ? 0.1 : -0.1 }, agrandar ? "Agrandé las letras." : "Achiqué las letras.");
      const f = FUENTES.find(([, p]) => tiene(...p));
      if (f) add({ t: "fuente", v: f[0] }, `Cambié la tipografía a una más ${({ elegant: "elegante", modern: "moderna", friendly: "amigable", heritage: "fuerte", mono: "técnica", fashion: "de moda", editorial: "editorial", space: "geométrica" } as Record<string, string>)[f[0]]}.`);
    }

    // ----- botones y formas -----
    if (tiene("boton") || (BOTONES.some(([, p]) => tiene(...p)) && !tiene("letra", "tipograf", "esquina", "fondo") && ultimo !== "logo")) {
      const b = BOTONES.find(([, p]) => tiene(...p));
      if (b && (tiene("boton") || b[0] === "sombra" || b[0] === "neon" || b[0] === "vidrio" || b[0] === "3d")) add({ t: "botones", v: b[0] }, `Cambié los botones a estilo ${({ pill: "redondeado (píldora)", cuadrados: "rectos", contorno: "con contorno", sombra: "con sombra", vidrio: "de vidrio", neon: "neón", "3d": "3D", solido: "sólido" } as Record<string, string>)[b[0]]}.`);
    }
    if (tiene("esquina", "bordes", "redondeado", "redondez") && !tiene("boton")) {
      if (num) add({ t: "radio", v: Math.min(40, Number(num)) }, `Puse las esquinas en ${Math.min(40, Number(num))}px.`);
      else if (menos || tiene("recto", "cuadrad", "sin esquina", "filos")) add({ t: "radio", v: 0 }, "Dejé las esquinas rectas.");
      else if (mas) add({ t: "radioDelta", v: 8 }, "Hice las esquinas más redondeadas.");
    }
    if (tiene("espacio", "aire", "separad", "separacion", "juntas", "pegadas", "apretad", "amontonad", "respir", "compact", "distancia")) {
      if (num && tiene("espacio", "separacion", "distancia")) add({ t: "sep", v: Math.min(40, Number(num)) }, `Dejé ${Math.min(40, Number(num))}px entre tarjetas.`);
      else if (tiene("juntas", "pegadas", "compact") || (menos && tiene("espacio", "aire", "separacion"))) add({ t: "sepDelta", v: -5 }, "Acerqué las tarjetas entre sí.");
      else add({ t: "sepDelta", v: 6 }, "Les di más aire a las tarjetas.");
    }

    // ----- animaciones y fondo -----
    if (tiene("animacion", "movimiento", "efecto", "animad", "estatic")) {
      if (tiene("sin", "nada", "estatic", "ningun", "fija", "apag") && !mas) add({ t: "anim", v: "nada" }, "Quité todas las animaciones.");
      else if (menos || tiene("sutil", "suave", "poca")) add({ t: "anim", v: "sutil" }, "Dejé solo animaciones muy suaves.");
      else if (mas || tiene("dinamic", "vida", "vibr")) add({ t: "anim", v: "dinamico" }, "Sumé más movimiento y vida a las animaciones.");
      else if (tiene("normal", "equilibr", "media")) add({ t: "anim", v: "equilibrado" }, "Dejé las animaciones en un nivel equilibrado.");
    }
    if (tiene("degradad", "gradiente", "difumin")) add({ t: "fondo", v: tiene("sin") ? "color" : "degradado" }, tiene("sin") ? "Puse un fondo de un solo color." : "Puse un fondo en degradado.");
    else if (tiene("liso", "plano") || c.includes("un solo color")) add({ t: "fondo", v: "color" }, "Puse un fondo de un solo color.");
    if (tiene("orbita", "aurora", "ondas", "luces", "brillos")) add({ t: "orbita", v: !tiene("sin", "quit", "saca") }, tiene("sin", "quit", "saca") ? "Quité el efecto de luces del fondo." : "Activé el efecto de luces animadas del fondo.");

    // ----- orden, alineación, disposición -----
    if (tiene("izquierda")) add({ t: "alineacion", v: "izquierda" }, "Alineé el contenido a la izquierda.");
    else if (tiene("centrad", "centro")) add({ t: "alineacion", v: "centrado" }, "Centré el contenido.");
    if (tiene("grilla", "cuadricula", "columnas", "mosaico")) add({ t: "disposicion", v: "grilla" }, "Puse las tarjetas en grilla (dos columnas).");
    else if (tiene("lista", "una columna", "una abajo")) add({ t: "disposicion", v: "lista" }, "Puse las tarjetas en lista (una debajo de otra).");

    const sec = SECCIONES.find(([, palabras]) => tiene(...palabras));
    if (sec && !tiene("logo", "letra", "color")) {
      const [id, , nombre] = sec;
      if (tiene("sac", "quit", "elimin", "borr", "oculta", "sin ", "no quiero", "no pongas", "no muestres", "fuera")) add({ t: "ocultar", v: id }, `Saqué ${nombre} de tu página.`);
      else if (tiene("ultim", "final", "abajo", "ultimo", "despues")) add({ t: "ultimo", v: id }, `Puse ${nombre} al final.`);
      else if (tiene("primer", "arriba", "principio", "antes", "importante", "destac", "inicio")) add({ t: "primero", v: id }, `Puse ${nombre} arriba de todo.`);
      else if (tiene("agreg", "mostr", "pone", "pon", "suma", "quiero", "volve")) add({ t: "mostrar", v: id }, `Mostré ${nombre} en tu página.`);
    }
    if (tiene("compartir") && tiene("sac", "quit", "sin", "oculta")) add({ t: "compartir", v: false }, "Saqué el botón de compartir.");

    // ----- logo -----
    const formaLogo = ultimo === "logo" && tiene("circul", "redondo", "redondeado", "cuadrado", "libre", "completo", "grande", "chic", "pequen");
    if (tiene("logo", "marca", "imagen del local") || formaLogo) {
      ultimo = "logo";
      if (tiene("grande", "agrand", "gigante", "resalt") || (mas && !menos)) add({ t: "logoDelta", v: 16 }, "Agrandé el logo.");
      else if (tiene("chic", "pequen", "achic", "discret") || menos) add({ t: "logoDelta", v: -14 }, "Achiqué el logo.");
      if (tiene("circul", "redondo", "circular")) add({ t: "logoForma", v: "circulo" }, "Puse el logo en un círculo.");
      else if (tiene("redondeado", "cuadrado")) add({ t: "logoForma", v: "redondeado" }, "Puse el logo en un recuadro redondeado.");
      else if (tiene("libre", "completo", "recort", "marco", "borde", "forma")) add({ t: "logoForma", v: "libre" }, "Dejé el logo sin recorte ni marco, completo.");
    }

    // ----- ambiente general -----
    const amb = AMBIENTES_PALABRAS.find(([, p]) => tiene(...p));
    if (amb && out.ajustes.length === antes) add({ t: "ambiente", v: amb[0] }, `Lo llevé hacia un estilo más ${amb[0]}: tipografía, botones, esquinas y espacios.`);

    if (tiene("no me gusta", "feo", "horrible", "no convence", "otro diseno", "cambia todo", "cambialo todo", "distinto", "diferente") && out.ajustes.length === antes) add({ t: "variante" }, "Te busco una propuesta completamente distinta.");
    if (out.ajustes.length === antes && c.length > 2) out.noEntendi.push(c);
    if (!tiene("logo")) ultimo = out.ajustes.length > antes ? "" : ultimo;
  }
  out.noEntendi = out.noEntendi.filter((x, i, a) => a.indexOf(x) === i);
  if (!out.ajustes.length) out.aclaracion = "No terminé de entender qué cambiar. ¿Es algo de los colores, las letras, los botones, el orden de las tarjetas o las animaciones? Probá con algo como «poné el fondo más oscuro y los botones redondos» o «la carta arriba de todo».";
  return out;
}

const fondoRGB = (v: ConfigVisual): RGB => {
  const h = /^#([0-9a-f]{6})$/i.exec(v.fondo.valor || "")?.[1];
  if (!h) return v.tema === "oscuro" ? [12, 12, 16] : [250, 250, 250];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const tinte = (c: RGB, oscuro: boolean) => mix(c, oscuro ? [10, 10, 14] : [255, 255, 255], oscuro ? 0.86 : 0.93);
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** Aplica los cambios pedidos sobre un diseño. Devuelve el diseño nuevo y avisos para el cliente. */
export function aplicarAjustes(base: ConfigVisual, ajustes: Ajuste[]): { visual: ConfigVisual; notas: string[] } {
  let v: ConfigVisual = { ...base, efectos: { ...base.efectos }, fondo: { ...base.fondo, colores: [...base.fondo.colores] }, logo: { ...base.logo }, secciones_ocultas: [...base.secciones_ocultas], orden_secciones: [...base.orden_secciones], textos: { ...(base.textos ?? {}) } };
  const notas: string[] = [];
  const recolorar = (acento: RGB) => {
    const osc = v.tema === "oscuro";
    const f = tinte(acento, osc);
    v.acento = toHex(legible(acento, f));
    if (v.fondo.tipo === "color" || v.fondo.tipo === "degradado") {
      v.fondo.valor = toHex(f);
      v.fondo.colores = [toHex(f), toHex(tinte(mix(acento, osc ? [0, 0, 0] : [255, 255, 255], 0.35), osc))];
    }
  };
  for (const a of ajustes) {
    switch (a.t) {
      case "reset": v = { ...base, efectos: { ...base.efectos }, fondo: { ...base.fondo }, logo: { ...base.logo }, secciones_ocultas: [...base.secciones_ocultas], orden_secciones: [...base.orden_secciones], textos: { ...(base.textos ?? {}) } }; break;
      case "tema": {
        v.tema = a.v;
        const f = tinte(rgb(v.acento), a.v === "oscuro");
        if (v.fondo.tipo === "color" || v.fondo.tipo === "degradado") { v.fondo.valor = toHex(f); v.fondo.colores = [toHex(f), toHex(mix(f, a.v === "oscuro" ? [0, 0, 0] : [255, 255, 255], 0.5))]; }
        v.acento = toHex(legible(rgb(v.acento), f)); break;
      }
      case "acento": recolorar(rgb(a.v)); break;
      case "fuente": v.fuente = a.v; break;
      case "botones": v.estilo_botones = a.v; break;
      case "radio": v.radio = clamp(a.v, 0, 40); break;
      case "radioDelta": v.radio = clamp(v.radio + a.v, 0, 40); break;
      case "sep": v.separacion = clamp(a.v, 4, 40); break;
      case "sepDelta": v.separacion = clamp((v.separacion ?? 12) + a.v, 4, 40); break;
      case "anim": v.efectos = { ...v.efectos, entrada: a.v !== "nada", microinteracciones: a.v === "equilibrado" || a.v === "dinamico", haptica: a.v === "dinamico", orbita: a.v === "dinamico" ? v.efectos.orbita : false }; break;
      case "fondo": if (a.v === "color") v.fondo = { ...v.fondo, tipo: "color" }; else v.fondo = { ...v.fondo, tipo: "degradado", valor: v.fondo.valor || toHex(fondoRGB(v)) }; break;
      case "orbita": v.efectos = { ...v.efectos, orbita: a.v }; break;
      case "alineacion": v.alineacion = a.v; break;
      case "disposicion": v.disposicion = a.v; break;
      case "primero": v.orden_secciones = [a.v, ...v.orden_secciones.filter((x) => x !== a.v)]; v.secciones_ocultas = v.secciones_ocultas.filter((x) => x !== a.v); break;
      case "ultimo": v.orden_secciones = [...v.orden_secciones.filter((x) => x !== a.v), a.v]; break;
      case "ocultar":
        if (a.v === "resena") notas.push("El botón de reseñas se muestra siempre: es una regla de Google para que todas las personas puedan opinar.");
        else if (a.v === "video" && v.carta_url) notas.push("La carta comparte tarjeta con el video, así que la dejé visible. Si no querés la carta, sacala desde Contenido.");
        else if (!v.secciones_ocultas.includes(a.v)) v.secciones_ocultas.push(a.v);
        break;
      case "mostrar": v.secciones_ocultas = v.secciones_ocultas.filter((x) => x !== a.v); notas.push("Si esa tarjeta no tiene datos cargados todavía (por ejemplo, el enlace o las fotos), no se va a ver hasta que los cargues."); break;
      case "ambiente": {
        const p = PERFIL_AMBIENTE[a.v];
        if (p) { v.fuente = p.fuente; v.estilo_botones = p.botones; v.radio = p.radio; v.separacion = p.sep; }
        break;
      }
      case "logoForma": v.logo = { ...v.logo, forma: a.v, borde: a.v === "libre" ? false : v.logo.borde }; break;
      case "logoDelta": v.logo = { ...v.logo, tam: clamp(v.logo.tam + a.v, 40, 180) }; break;
      case "compartir": v.efectos = { ...v.efectos, compartir: a.v }; break;
      default: break;
    }
  }
  return { visual: v, notas: [...new Set(notas)] };
}
