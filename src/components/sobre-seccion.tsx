// Explicación desplegable de cada pestaña del panel del cliente.
import { ChevronDown, Info } from "lucide-react";

const TEXTOS: Record<string, { titulo: string; puntos: string[] }> = {
  resumen: { titulo: "Inicio", puntos: ["Es el tablero de tu local: visitas de hoy, turnos y turnos sin confirmar.", "La barra de avance muestra qué le falta a tu página. Cada dato se carga con «Agregar», o lo descartás con «Dejar así».", "Desde acá bajás el cartel con QR para imprimir, la imagen de tu novedad y compartís tu página por WhatsApp.", "Abajo ves las visitas de los últimos 30 días y los escaneos de tu placa. Si entrás con tu sesión iniciada, tu visita no se cuenta."] },
  diseno: { titulo: "Asistente IA", puntos: ["«Hablar con el asistente» abre un chat: pedí cambios, pedí ideas de promos o consultá cómo atender mejor.", "«Armá tu página con el asistente» te hace unas preguntas, analiza tu logo y propone la página completa.", "Podés mandarle fotos, PDF o texto con el clip. No subas caras, documentos ni datos de clientes.", "Los cambios se ven en la vista previa. Se publican recién al tocar «Guardar cambios»."] },
  datos: { titulo: "Mis datos", puntos: ["Acá están el nombre, la bienvenida y las formas de contacto: WhatsApp, teléfono, redes, web y ubicación.", "Lo que dejes vacío no se muestra en tu página.", "También elegís el nombre y el ícono de la pestaña del navegador, y hasta 5 botones extra con enlaces propios.", "Al terminar tocá «Guardar cambios»."] },
  contenido: { titulo: "Contenido", puntos: ["Es lo que mostrás además de tus datos: fotos, video de YouTube y carta o menú.", "«Tu semana» carga los horarios día por día, para mostrar si estás abierto.", "Sumá hasta 6 preguntas frecuentes para que no te consulten siempre lo mismo.", "Las novedades sirven para promos y avisos. Con fecha de vencimiento se apagan solas."] },
  ambientaciones: { titulo: "Ambientaciones", puntos: ["Decoran tu página en fechas especiales sin cambiar tu diseño.", "Elegí la fecha, el efecto de los emojis y cuánta cantidad querés.", "«Tocar la pantalla» lanza emojis donde toca el visitante. «Sorpresa» agrega un botón de regalo con tu mensaje.", "Con fechas cargadas se encienden y se apagan solas."] },
  equipo: { titulo: "Mi equipo", puntos: ["Sumá hasta 5 personas con su email para que te ayuden con la página.", "Pueden editar los datos, el contenido y el diseño.", "Podés quitarles el acceso cuando quieras."] },
  turnos: { titulo: "Turnos", puntos: ["Es opcional: permite que tus clientes pidan turno desde tu página.", "Elegí cómo recibirlos, el rubro, los días y horarios, los servicios y los días libres.", "Podés pedir datos extra y decidir si los turnos se confirman solos.", "Esta agenda no se cambia desde el chat: se configura acá."] },
  ayuda: { titulo: "Ayuda", puntos: ["Respuestas cortas a las dudas más comunes.", "Si no encontrás la tuya, escribinos con «Ayuda por WhatsApp». El soporte es 24/7 y gratis."] },
};

export function SobreSeccion({ tab }: { tab: string }) {
  const s = TEXTOS[tab];
  if (!s) return null;
  return (
    <details key={tab} className="group mb-4 rounded-lg border bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xs font-medium">
        <Info className="size-4" />¿Para qué sirve «{s.titulo}»?
        <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="ai-pop list-disc space-y-2 px-4 pb-4 pl-8 text-xs leading-relaxed text-muted-foreground">
        {s.puntos.map((p) => <li key={p}>{p}</li>)}
      </ul>
    </details>
  );
}
