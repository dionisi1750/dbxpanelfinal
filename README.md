# Digital Business X · Generador de mini páginas NFC

Panel para crear mini páginas (reseña de Google, Instagram, WhatsApp, ubicación y más) y QR dinámicos para tarjetas NFC.
SPA estático (React + Vite + TanStack Router) con Supabase como base de datos, login y archivos.

## Subir a Netlify (lo más simple)
1. Subí esta carpeta a un repositorio de GitHub.
2. En Netlify: **Add new site → Import from Git** y elegí el repositorio. Ya toma `netlify.toml`
   (build `npm run build`, carpeta `dist`, redirección SPA y variables de Supabase).
3. En **Domain management** conectá tu dominio. Opcional: definí `VITE_PUBLIC_BASE_URL=https://tudominio.com`
   para que los QR y los links copiados usen siempre ese dominio.
4. En Supabase → Authentication → URL Configuration: poné tu dominio como **Site URL** y agregá
   `https://tudominio.com/**` en **Redirect URLs** (para invitaciones y recuperar contraseña).

## Trabajar en tu computadora
```sh
npm install
cp .env.example .env.local
npm run dev        # http://localhost:5173
npm run typecheck  # chequeo de tipos
npm test           # pruebas de reglas
npm run build      # genera dist/
```

## Panel para clientes (`/su-local/edit`)
- El cliente abre `https://tudominio.com/su-local/edit`, crea su acceso con email y contraseña y queda **pendiente**.
- Vos lo aprobás en **Clientes** (después de cobrar el pago único). Hasta entonces no puede editar nada.
- Una vez creado, esa página queda atada a ese email: solo se puede entrar con la cuenta creada.
- El cliente edita datos de contacto, fotos, carta, preguntas, novedades y ambientaciones. **No puede tocar el diseño ni el logo.**
- Puede sumar hasta 5 personas de su equipo y ve las estadísticas de su página y de sus QR.
- **Actividad** (solo admin) muestra qué cambió cada cliente y cuándo. La guía del panel avisa que se guarda este historial.
- Soporte por WhatsApp: +54 9 3544 54-2642 (`src/lib/whatsapp.ts`).
- Backend: funciones SQL `cliente_actualizar_local`, `edit_estado`, etc. y Edge Functions `client-signup` y `client-team`
  (ya aplicadas en tu Supabase; el código de las funciones está en `supabase/functions/`).

## Placas con QR sin asignar
- Las placas se imprimen con un QR `/q/placa-001`, `/q/placa-002`... cargado en la base como «sin asignar» (`estilo.sin_asignar`).
- Al venderla, escaneala **con tu sesión de admin abierta**: aparece la pantalla para activarla (mini página o link, por ejemplo el de reseñas de Google).
- Cualquier otra persona ve «Este QR todavía no está activado» con un botón de WhatsApp.
- Una vez activada, el destino se cambia desde **QR dinámicos** sin perder el QR impreso.

## Cómo funciona
- `/admin` panel (login con Supabase Auth). Roles: **admin** (todo + equipo) y **editor** (solo lo suyo).
- `/:slug` mini página pública (o redirección directa a Google Reseñas, módulo 1).
- `/q/:slug` QR dinámico: el chip NFC y el QR impreso apuntan siempre acá; el destino se cambia desde el panel.
- `/activar` y `/recuperar`: elegir o recuperar contraseña.
- Datos: `src/lib/api.ts` es la única capa que habla con Supabase. Reglas puras en `src/lib/defaults.ts`.
- Seguridad: las políticas RLS están en `supabase/sql/`. La función `team-admin` (invitar/quitar miembros) está en
  `supabase/functions/team-admin` y usa la service role key solo del lado del servidor.
- Las visitas de quien tiene sesión iniciada no suman escaneos (así tus pruebas no ensucian las estadísticas).

## Política de Google
El botón de reseña se muestra igual a todos. No se filtra por satisfacción ni se ofrecen premios por reseñar;
el editor valida el texto del botón y las novedades para evitarlo.
