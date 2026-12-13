import { describe, it, expect } from "vitest";
import {
  emptyLocal,
  emptyQR,
  neutralReviewText,
  slugify,
  validateLocal,
  validateQR,
  builtinPlantillas,
} from "./defaults";

const valid = () => ({ ...emptyLocal(), nombre: "La Farina", slug: "la-farina" });

describe("Reglas de locales", () => {
  it("acepta un local mínimo válido", () => {
    expect(() => validateLocal(valid())).not.toThrow();
  });
  it("limita a cinco los botones extra", () => {
    const botones = Array.from({ length: 6 }, () => ({ texto: "Link", link: "https://example.com", icono: "link" }));
    expect(() => validateLocal({ ...valid(), botones_extra: botones })).toThrow("hasta 5");
  });
  it("rechaza slugs reservados", () => {
    for (const slug of ["admin", "login", "q", "activar"])
      expect(() => validateLocal({ ...valid(), slug })).toThrow("ya está en uso");
  });
  it("rechaza slugs con formato inválido", () => {
    expect(() => validateLocal({ ...valid(), slug: "Mi Local!" })).toThrow("solo admite");
  });
  it("el módulo 1 requiere un destino de reseña", () => {
    expect(() => validateLocal({ ...valid(), modulo: 1 })).toThrow("Google Reseñas");
  });
  it("exige enlaces con https://", () => {
    expect(() => validateLocal({ ...valid(), instagram: "instagram.com/x" })).toThrow("https://");
  });
});

describe("Política de reseñas de Google", () => {
  it("acepta textos neutros", () => {
    expect(neutralReviewText("Dejar una reseña en Google")).toBe(true);
  });
  it("rechaza premios, descuentos y pedidos de valoración positiva", () => {
    for (const t of ["Reseñá y llevate un regalo", "Dejanos 5 estrellas", "10% de descuento por reseñar", "¿Te gustó? Contanos"])
      expect(neutralReviewText(t)).toBe(false);
  });
  it("las novedades no pueden hablar de reseñas", () => {
    const local = valid();
    local.config_visual.promo = { activo: true, texto: "Dejá tu reseña y ganá", link: "", vence: "" };
    expect(() => validateLocal(local)).toThrow("novedades");
  });
});

describe("Reglas de QR dinámicos", () => {
  const qr = () => ({ ...emptyQR(), nombre: "Mesas", slug: "mesas", destino_url: "https://example.com" });
  it("acepta un QR a una URL", () => expect(() => validateQR(qr())).not.toThrow());
  it("rechaza destinos que no son http(s)", () => {
    expect(() => validateQR({ ...qr(), destino_url: "javascript:alert(1)" })).toThrow("URL http");
  });
  it("un QR a un local necesita elegir el local", () => {
    expect(() => validateQR({ ...qr(), tipo: "local" })).toThrow("local");
  });
  it("exige contraste entre el QR y el fondo", () => {
    const base = qr();
    expect(() => validateQR({ ...base, estilo: { ...base.estilo, fondo: base.estilo.color } })).toThrow("diferentes");
  });
});

describe("Utilidades", () => {
  it("genera slugs sin tildes ni símbolos", () => {
    expect(slugify("Café de la Esquina!")).toBe("cafe-de-la-esquina");
  });
  it("incluye las doce plantillas de sistema", () => {
    expect(builtinPlantillas).toHaveLength(12);
  });
});

import { normalizeWhatsapp, whatsappLink, telLink } from "./whatsapp";
import { ambientacionVisible, rangoSugerido } from "./ambientaciones";

describe("WhatsApp", () => {
  it("arma el formato correcto para Argentina", () => {
    for (const entrada of ["+54 9 3544 542642", "5493544542642", "3544542642", "03544 542642", "0 3544 15 542642", "543544542642"])
      expect(normalizeWhatsapp(entrada).digits).toBe("5493544542642");
  });
  it("reconoce números de otros países con +", () => {
    const r = normalizeWhatsapp("+1 415 555 2671");
    expect(r.ok).toBe(true);
    expect(r.digits).toBe("14155552671");
  });
  it("rechaza números incompletos", () => {
    expect(normalizeWhatsapp("12345").ok).toBe(false);
    expect(normalizeWhatsapp("").ok).toBe(false);
  });
  it("genera enlaces wa.me y tel:", () => {
    expect(whatsappLink("5493544542642", "Hola ¿qué tal?")).toBe("https://wa.me/5493544542642?text=Hola%20%C2%BFqu%C3%A9%20tal%3F");
    expect(telLink("+54 3544 54-2642")).toBe("tel:+543544542642");
  });
  it("el formulario rechaza un WhatsApp inválido", () => {
    expect(() => validateLocal({ ...valid(), whatsapp: "123" })).toThrow("WhatsApp");
  });
});

describe("Ambientaciones", () => {
  it("se muestra solo dentro del rango de fechas", () => {
    const cfg = { tipo: "navidad", activa: true, mensaje: "", desde: "2026-12-01", hasta: "2026-12-26" };
    expect(ambientacionVisible(cfg, new Date("2026-12-12T15:00:00Z"))).toBe(true);
    expect(ambientacionVisible(cfg, new Date("2027-01-10T15:00:00Z"))).toBe(false);
  });
  it("sin fechas queda activa mientras esté encendida", () => {
    expect(ambientacionVisible({ tipo: "pascuas", activa: true, mensaje: "", desde: "", hasta: "" })).toBe(true);
    expect(ambientacionVisible({ tipo: "pascuas", activa: false, mensaje: "", desde: "", hasta: "" })).toBe(false);
  });
  it("sugiere el próximo rango", () => {
    expect(rangoSugerido("navidad", new Date("2026-12-12T15:00:00Z"))).toEqual({ desde: "2026-12-01", hasta: "2026-12-26" });
    expect(rangoSugerido("navidad", new Date("2026-12-30T15:00:00Z")).desde).toBe("2027-12-01");
  });
});
