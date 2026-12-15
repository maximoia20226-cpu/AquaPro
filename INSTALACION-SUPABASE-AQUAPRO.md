# AquaPro – activación de Supabase

Proyecto Supabase: pendiente de conectar (`supabase-config.js`).

## 1. Crear el proyecto

1. Entra a https://supabase.com y crea un proyecto (guarda la contraseña de la base de datos).
2. En **Project Settings > API** copia:
   - **Project URL** → `url` en `supabase-config.js`.
   - **anon public key** → `anonKey` en `supabase-config.js`.

La clave `anon` es pública por diseño; la seguridad de los datos depende de las políticas RLS del esquema.

## 2. Crear las tablas y políticas

1. Abre **SQL Editor** en el panel de Supabase.
2. Pega y ejecuta todo el contenido de `supabase/schema.sql`.

El esquema crea `staff`, `app_data` y `qr_orders`, activa RLS, las políticas de acceso, Realtime y los permisos.

## 3. Crear el administrador

1. En **Authentication > Users** crea el usuario administrador (correo y contraseña).
2. Copia su **UID**.
3. En el SQL Editor ejecuta, sustituyendo los datos:

```sql
insert into public.staff (id, name, email, role, active)
values ('PEGA-EL-UID-DEL-USUARIO', 'Administrador', 'admin@tuempresa.com', 'admin', true)
on conflict (id) do update set role = 'admin', active = true;
```

No guardes la contraseña en la tabla `staff`.

## 4. Roles de personal

Crea cada empleado primero en Authentication y luego su ficha en `staff` usando el UID:

- `role`: `operator` para operador o `cashier` para caja.
- `name`: nombre que se mostrará en la ficha del empleado.
- `email`: correo de acceso.
- `active`: `true` para permitir el acceso; `false` para bloquearlo.

Los roles `admin`, `operator` y `cashier` tienen acceso a los datos operativos en esta versión. La separación de permisos por pantalla todavía no está implementada; no asignes cuentas a personas que no deban ver ventas, caja e inventario.

## 5. Publicar el sitio

Publica juntos `index.html`, `pedido.html`, `app.js`, `public-order.js`, `supabase-config.js`, `styles.css` y `assets/` en Vercel, Netlify u otro hosting HTTPS. No cambies las rutas relativas entre archivos.

## 6. Prueba de funcionamiento

1. Abre el sitio publicado y pulsa **Iniciar sesión**.
2. Entra con el usuario creado en Authentication y registrado en `staff`.
3. Confirma que el indicador cambie a **Supabase · conectado** y que los datos se carguen.
4. Registra una venta de prueba y revisa la fila `main` de la tabla `app_data`.
5. Desde otro navegador/dispositivo, inicia sesión y comprueba que los cambios remotos se reflejen.
6. Abre el módulo Autoservicio QR, escanea el QR desde un teléfono y envía una solicitud de prueba.
7. En el panel QR registra la solicitud solo después de verificar precio, cantidad y pago.

## Alcance técnico y límites actuales

- Ventas, recargas, clientes, productos, inventario, producción, caja, gastos y reportes se guardan en la estructura `app_data.data` (fila `main`) y se sincronizan al guardar con sesión activa.
- La sincronización en tiempo real escucha esa fila completa. Es una primera integración para un negocio pequeño; varios empleados editando simultáneamente pueden sobrescribir cambios. Para operación multiusuario intensiva conviene migrar a tablas independientes y escrituras transaccionales.
- Postgres no tiene el límite de 1 MiB por documento de Firestore, pero un único JSON gigante sigue siendo poco eficiente: si el historial crece, `app_data` debe dividirse en tablas.
- Los QR crean solicitudes, no cobran automáticamente ni reservan inventario. El personal debe validar y registrar.
- La ficha de `staff` autoriza acceso general; los permisos granulares por módulo y la administración de empleados desde la interfaz quedan para una siguiente etapa.
- `supabase/schema.sql` debe ejecutarse manualmente en el panel; no se ha conectado a tu proyecto desde aquí.
