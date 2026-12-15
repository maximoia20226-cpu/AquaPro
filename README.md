# AquaPro – Sistema de ventas, recargas e inventario multi-local

## Interfaz
- Barra lateral con identidad AquaPro, módulos según el rol del usuario y estado del sistema.
- Barra superior con fecha, hora, administrador y selector de local (super administrador).
- Cuatro indicadores KPI comparados con el día anterior.
- Punto de venta del dashboard funcional: agregar productos, descuento, pausar/reanudar y cobrar.
- Acciones rápidas y paneles de clientes, inventario y ventas semanales.
- Pantalla de acceso con fondo AquaPro, "Recordarme" y recuperación de contraseña.
- Diseño adaptable a escritorio, tablet y móvil.

## Multi-local
- El sistema atiende varios negocios ("locales") desde un mismo despliegue.
- Cada local tiene sus propios productos, clientes, ventas, caja, personal y solicitudes QR.
- El **super administrador** crea y administra los locales desde el módulo **Negocios** y puede entrar a cualquiera con el selector de la barra superior.
- Un administrador de local solo ve y gestiona los datos de su local.
- Los QR públicos identifican el local con el parámetro `negocio`: `pedido.html?tipo=venta&negocio=CODIGO`.

## Roles
- `admin`: todos los módulos de su local (no administra otros locales).
- `operator`: inicio, ventas, recargas, clientes, productos, inventario, producción y QR.
- `cashier`: inicio, ventas, recargas, clientes, caja y QR.
- `is_super_admin`: todo, incluido el módulo Negocios y la gestión de personal de todos los locales.
- El menú y el acceso a cada módulo se validan por rol; los permisos finos por acción aún no existen.

## Funciones de operación
- **Caja:** apertura, cierre con arqueo real (dinero contado vs. esperado y diferencia).
- **Clientes:** saldos por crédito y registro de abonos (USD/VES) que descuentan el saldo y actualizan caja si es efectivo.
- **Respaldos:** descargar y restaurar el respaldo JSON del local.
- **Concurrencia:** bloqueo optimista al guardar; si otro usuario guardó antes, tu copia se conserva en un respaldo local (`aquapro_conflicto_*`) en lugar de perderse en silencio.
- **Auditoría:** registro de las operaciones principales (ventas, recargas, caja, abonos, productos, configuración, respaldo) con fecha, usuario y detalle; visible en Configuración.
- **Gestión**: edición y eliminación de clientes, productos y gastos; las solicitudes QR pendientes se pueden descartar.
- **Reportes:** filtros por rango de fechas, balance ingresos − gastos y exportación CSV del rango.
- **Personal:** el módulo Usuarios muestra el personal de Supabase; administradores y super administradores crean cuentas nuevas desde la app (Edge Function `admin-create-user`) y editan rol, local, estado y la marca de super administrador (según RLS).
- **Recuperar contraseña:** enlace real por correo con Supabase Auth y formulario para establecer la nueva contraseña.

## Archivos
- `index.html`: estructura de la aplicación.
- `styles.css`: diseño y estilos de los módulos.
- `app.js`: navegación, renderizado, operaciones locales y sincronización.
- `supabase-config.js`: URL del proyecto Supabase y clave pública.
- `supabase/schema.sql`: esquema completo para un proyecto nuevo.
- `supabase/migrations/20261215_multilocal.sql`: migración multi-local aplicada al proyecto actual.
- `supabase/migrations/20261215_normalizar_datos.sql`: migración a tablas normalizadas.
- `supabase/functions/admin-create-user/`: Edge Function para crear empleados desde la app.
- `assets/`: recursos gráficos AquaPro.

## Publicación
La aplicación es estática y se despliega en Vercel (`vercel.json`). Funciona en modo local con almacenamiento del navegador y, una vez configurado Supabase, sincroniza los datos entre dispositivos.

## Importante
No borres los datos locales del navegador al actualizar. Haz primero una copia de seguridad desde el módulo correspondiente si ya tienes registros reales.

## Autoservicio QR
- El módulo Autoservicio QR crea un QR para compras y otro para recargas, del local activo.
- Los clientes completan el formulario público en `pedido.html`; las solicitudes se guardan en Supabase (`qr_orders`) con el `business_id` del local.
- El personal inicia sesión desde el botón superior con Supabase Auth y debe tener una ficha activa en `staff` para consultar y procesar solicitudes.
- Cada solicitud permite avisar al cliente por WhatsApp o correo con enlaces rápidos; no se envían mensajes automáticos.
- Completa `supabase-config.js` con la URL del proyecto y la clave pública (`publishable` o `anon`).
- Publica la carpeta completa conservando `pedido.html`, `public-order.js`, `supabase-config.js` y la carpeta `assets`.
- Ejecuta `supabase/schema.sql` en el SQL Editor de Supabase (proyecto nuevo) o la migración correspondiente (proyecto existente).

### Puesta en marcha de Supabase
1. Crea el proyecto y copia URL + clave pública en `supabase-config.js`.
2. Ejecuta `supabase/schema.sql` en el SQL Editor.
3. Crea el usuario administrador en Authentication.
4. Copia su UID y crea su ficha en `staff` con `is_super_admin: true`, `role: "admin"` y `active: true`. Ejemplo:

```sql
insert into public.staff (id, name, email, role, active, is_super_admin)
values ('UID-DEL-USUARIO', 'Administrador', 'admin@tuempresa.com', 'admin', true, true)
on conflict (id) do update set is_super_admin = true, active = true;
```

5. Entra a AquaPro: el super administrador verá el módulo Negocios.
6. Crea cada local desde Negocios. Las cuentas de empleados se crean en Authentication y su ficha en `staff` (con `business_id`), desde el panel de Supabase o editando el personal ya existente en el módulo Usuarios.
7. Publica la carpeta completa en un hosting HTTPS. Los QR requieren una URL pública; no uses `localhost` para probar desde el teléfono.
8. Para la recuperación de contraseña, agrega la URL del sitio en Supabase > Authentication > URL Configuration (Redirect URLs).
9. En Autoservicio QR pulsa **Activar alertas**. La pestaña debe permanecer abierta para recibir notificaciones del navegador.

**Importante:** los QR registran solicitudes, no cobran automáticamente ni confirman existencias/precios. El empleado valida la solicitud y pulsa Registrar.

Consulta `INSTALACION-SUPABASE-AQUAPRO.md` para los detalles y los límites técnicos actuales.
