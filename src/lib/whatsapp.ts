// Normalización de números de WhatsApp. Un número mal escrito hace que el botón no abra el chat.
export const SOPORTE_WHATSAPP = "5493544542642";
export const SOPORTE_WHATSAPP_VISIBLE = "+54 9 3544 54-2642";

export interface WhatsappResultado {
  /** Solo dígitos, listo para https://wa.me/<digits> */
  digits: string;
  ok: boolean;
  /** Texto legible, por ejemplo "+54 9 3544 542642" */
  visible: string;
  /** Qué ajustamos o qué falta */
  nota: string;
}

function visibleArgentina(d: string) {
  return `+54 9 ${d.slice(3, d.length - 6)} ${d.slice(-6)}`;
}

export function normalizeWhatsapp(input: string): WhatsappResultado {
  const raw = input.trim();
  let d = raw.replace(/\D/g, "");
  if (!d) return { digits: "", ok: false, visible: "", nota: "" };
  if (d.startsWith("00")) d = d.slice(2);
  const plus = raw.startsWith("+");

  const sin15 = (n: string) => {
    // Quita el "15" de los celulares argentinos: área (2 a 4 dígitos) + 15 + número = 10 dígitos
    if (n.length !== 12) return n;
    for (const p of [2, 3, 4]) if (n.slice(p, p + 2) === "15") return n.slice(0, p) + n.slice(p + 2);
    return n;
  };

  // Argentina con código de país
  if (d.startsWith("54") && (plus || d.length >= 12)) {
    let rest = d.slice(2);
    if (rest.startsWith("9") && rest.length === 11) {
      const digits = `54${rest}`;
      return { digits, ok: true, visible: visibleArgentina(digits), nota: "" };
    }
    if (rest.startsWith("0")) rest = rest.slice(1);
    rest = sin15(rest);
    if (rest.length === 10) {
      const digits = `549${rest}`;
      return { digits, ok: true, visible: visibleArgentina(digits), nota: "Le agregamos el 9 que pide WhatsApp para Argentina." };
    }
    return { digits: d, ok: false, visible: `+${d}`, nota: "Para Argentina: 54 9 + código de área (sin 0) + número (sin 15)." };
  }

  // Número nacional argentino sin código de país
  if (!plus) {
    let n = d.startsWith("0") ? d.slice(1) : d;
    n = sin15(n);
    if (n.length === 10) {
      const digits = `549${n}`;
      return {
        digits,
        ok: true,
        visible: visibleArgentina(digits),
        nota: "Asumimos Argentina: agregamos el 54 9 adelante.",
      };
    }
    if (n.length === 11 && n.startsWith("9")) {
      const digits = `54${n}`;
      return { digits, ok: true, visible: visibleArgentina(digits), nota: "Le agregamos el 54 de Argentina." };
    }
  }

  // Otros países (con "+" o ya con código internacional)
  if (d.length >= 8 && d.length <= 15) {
    return {
      digits: d,
      ok: plus || d.length >= 11,
      visible: `+${d}`,
      nota: plus || d.length >= 11 ? "" : "Revisá que incluya el código de país.",
    };
  }
  return { digits: d, ok: false, visible: `+${d}`, nota: "El número debe tener entre 8 y 15 dígitos, con código de país." };
}

export function whatsappLink(digits: string, message = "") {
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export function soporteLink(message = "Hola, necesito ayuda con mi panel de Digital Business X.") {
  return whatsappLink(SOPORTE_WHATSAPP, message);
}

export function telLink(phone: string) {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return cleaned ? `tel:${cleaned}` : "";
}
