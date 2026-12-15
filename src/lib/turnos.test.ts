import { describe, expect, it } from "vitest";
import { defaultTurnosConfig, fechasDisponibles, horariosLibres, mergeTurnosConfig, problemasConfig, sumarDias, diaSemana } from "./turnos";

const ahora = { fecha: "2026-12-14", minutos: 10 * 60 }; // lunes 10:00

describe("agenda de turnos", () => {
  it("peluquería: ofrece horarios del día y respeta la anticipación", () => {
    const c = defaultTurnosConfig("peluqueria", "agenda");
    const martes = sumarDias(ahora.fecha, 1);
    expect(diaSemana(martes)).toBe(2);
    const h = horariosLibres(c, martes, 30, [], ahora);
    expect(h[0]).toBe("09:00");
    expect(h).toContain("16:00");
    expect(h).not.toContain("13:00");
    // el lunes no se atiende
    expect(horariosLibres(c, ahora.fecha, 30, [], ahora)).toEqual([]);
  });
  it("cupo y solapamientos: un turno ocupado bloquea los horarios que se pisan", () => {
    const c = defaultTurnosConfig("peluqueria", "agenda");
    const martes = sumarDias(ahora.fecha, 1);
    const h = horariosLibres(c, martes, 60, [{ fecha: martes, hora: "10:00:00", duracion_min: 30 }], ahora);
    expect(h).not.toContain("09:30");
    expect(h).not.toContain("10:00");
    expect(h).toContain("10:30");
  });
  it("restaurante: con cupo de mesas se sigue ofreciendo hasta llenar", () => {
    const c = defaultTurnosConfig("restaurante", "agenda");
    const mie = sumarDias(ahora.fecha, 2);
    const llenos = Array.from({ length: c.cupo }, () => ({ fecha: mie, hora: "21:00:00", duracion_min: c.duracion_min }));
    expect(horariosLibres(c, mie, c.duracion_min, llenos.slice(0, c.cupo - 1), ahora)).toContain("21:00");
    expect(horariosLibres(c, mie, c.duracion_min, llenos, ahora)).not.toContain("21:00");
  });
  it("repostería: agenda por día, cupo diario y anticipación", () => {
    const c = defaultTurnosConfig("reposteria", "agenda");
    const f = fechasDisponibles(c, 30, [], ahora);
    expect(f[0]).toBe("2026-12-17"); // 72 h después del lunes 14 (miércoles es 16 → jueves 17 ya cumple desde las 10:00)
    const lleno = Array.from({ length: c.cupo }, () => ({ fecha: "2026-12-17", hora: null, duracion_min: 30 }));
    expect(fechasDisponibles(c, 30, lleno, ahora)).not.toContain("2026-12-17");
  });
  it("días libres se excluyen y la config se sanea", () => {
    const c = { ...defaultTurnosConfig("peluqueria", "agenda"), bloqueos: ["2026-12-15"] };
    expect(fechasDisponibles(c, 30, [], ahora)).not.toContain("2026-12-15");
    const m = mergeTurnosConfig({ modo: "agenda", tipo: "inventado", cupo: -5, max_dias: 9999, bloqueos: ["x", "2026-12-25"] });
    expect(m.tipo).toBe("general");
    expect(m.cupo).toBe(1);
    expect(m.max_dias).toBe(120);
    expect(m.bloqueos).toEqual(["2026-12-25"]);
    expect(problemasConfig({ ...c, semana: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } }).length).toBeGreaterThan(0);
  });
});
