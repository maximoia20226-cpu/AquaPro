# AquaPro – activación de Supabase multi-local

Proyecto Supabase actual: `AquaPro` (`bnbknpudugrzcnodlwbe`, región us-east-2).

## 1. Configuración del cliente

En **Project Settings > API** copia la **Project URL** y la clave pública (`publishable` o `anon`) en `supabase-config.js`. La clave pública es segura para el navegador; la seguridad depende de RLS.

## 2. Crear las tablas y políticas

- Proyecto nuevo: ejecuta `supabase/schema.sql` completo en el SQL Editor.
- Proyecto que ya tenía la versión de un solo local: ejecuta `supabase/migrations/20261215_multilocal.sql`.

El esquema crea `businesses`, `staff`, `app_data` y `qr_orders`, activa RLS, las políticas por local, Realtime y los permisos.

## 3. Crear el super administrador

1. En **Authentication > Users** crea el usuario (correo y contraseña).
2. Copia su **UID**.
3. En el SQL Editor:

```sql
insert into public.staff (id, name, email, role, active, is_super_admin)
values ('PEGA-EL-UID', 'Administrador', 'admin@tuempresa.com', 'admin', true, true)
on conflict (id) do update set is_super_admin = true, active = true;
```

No guardes la contraseña en la tabla `staff`.

## 4. Locales y personal

- El super administrador crea los locales desde el módulo **Negocios** de la app (nombre y código para el QR).
- Para cada empleado: créalo en Authentication y añade su ficha en `staff` con `business_id` del local, `role` (`admin`, `operator` o `cashier`) y `active: true`.
- `is_super_admin: true` solo para cuentas que deban ver todos los locales.
- Los roles tienen acceso al menú según su rol (admin, operator, cashier) y el super administrador ve todo; los permisos finos por acción todavía no están implementados.

## 5. Publicar el sitio

Publica juntos `index.html`, `pedido.html`, `app.js`, `public-order.js`, `supabase-config.js`, `styles.css` y `assets/` en Vercel, Netlify u otro hosting HTTPS. No cambies las rutas relativas entre archivos.

## 6. Prueba de funcionamiento

1. Abre el sitio publicado y pulsa **Iniciar sesión**.
2. Entra con el usuario super administrador y confirma que aparece el módulo **Negocios**.
3. Crea un local de prueba y entra con el selector superior.
4. Registra una venta de prueba y revisa la fila del local en `app_data`.
5. Desde otro navegador, entra al mismo local y comprueba que los cambios remotos se reflejen.
6. Abre Autoservicio QR, escanea el QR del local desde un teléfono y envía una solicitud de prueba.
7. En el panel QR registra la solicitud solo después de verificar precio, cantidad y pago.

## Alcance técnico y límites actuales

- Los datos están normalizados por entidad (`products`, `customers`, `sales`, `refills`, `movements`, `expenses`, `production`, `payments`, `audit_log`, `paused_sales`, `settings`, `cash_state`, `cash_history`): cada registro es una fila y los guardados sincronizan solo lo que cambió.
- `app_data` se conserva únicamente como respaldo de la migración inicial; la app ya no escribe ahí.
- La sincronización en tiempo real escucha las tablas del local. Los conflictos de un mismo registro se resuelven con la última escritura (por registro, no por todo el negocio).
- Un proyecto nuevo requiere ejecutar `supabase/schema.sql` y las migraciones correspondientes en el SQL Editor.
- Los QR crean solicitudes, no cobran ni reservan inventario. El personal debe validar y registrar.
- La administración de cuentas de empleados se hace en el módulo Usuarios de la app o en el panel de Supabase. El módulo Usuarios usa la Edge Function `admin-create-user` (en `supabase/functions/`), que debe estar desplegada en Supabase para crear cuentas nuevas.
- Para la recuperación de contraseña, registra la URL del sitio en Supabase > Authentication > URL Configuration.
- `supabase/schema.sql` debe ejecutarse manualmente en el panel.
