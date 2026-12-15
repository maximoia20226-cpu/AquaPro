# AquaPro – Sistema de ventas, recargas e inventario multi-local

## Interfaz
El dashboard principal fue reconstruido tomando como referencia visual la imagen suministrada:
- Barra lateral con identidad AquaPro y gota de agua.
- Barra superior con fecha, hora, administrador y selector de local.
- Cuatro indicadores KPI con colores azul, cian, dorado y violeta.
- Punto de venta en tres zonas: productos, botellón 3D con salpicadura y resumen de cobro.
- Acciones rápidas y paneles de clientes, inventario y ventas semanales.
- Diseño adaptable a escritorio, tablet y móvil.

## Multi-local
- El sistema atiende varios negocios ("locales") desde un mismo despliegue.
- Cada local tiene sus propios productos, clientes, ventas, caja, personal y solicitudes QR.
- El **super administrador** crea y administra los locales desde el módulo **Negocios** y puede entrar a cualquiera con el selector de la barra superior.
- Un administrador de local solo ve y gestiona los datos de su local.
- Los QR públicos identifican el local con el parámetro `negocio`: `pedido.html?tipo=venta&negocio=CODIGO`.

## Archivos
- `index.html`: estructura de la aplicación.
- `styles.css`: diseño y estilos de los módulos.
- `app.js`: navegación, renderizado, operaciones locales y sincronización.
- `supabase-config.js`: URL del proyecto Supabase y clave pública.
- `supabase/schema.sql`: esquema completo para un proyecto nuevo.
- `supabase/migrations/20261215_multilocal.sql`: migración aplicada al proyecto actual.
- `assets/`: recursos gráficos AquaPro.

## Publicación
La aplicación es estática y se despliega en Vercel (`vercel.json`). Funciona en modo local con almacenamiento del navegador y, una vez configurado Supabase, sincroniza los datos entre dispositivos.

## Importante
No borres los datos locales del navegador al actualizar. Haz primero una copia de seguridad desde el módulo correspondiente si ya tienes registros reales.

## Autoservicio QR
- El módulo Autoservicio QR crea un QR para compras y otro para recargas, del local activo.
- Los clientes completan el formulario público en `pedido.html`; las solicitudes se guardan en Supabase (`qr_orders`) con el `business_id` del local.
- El personal inicia sesión desde el botón superior con Supabase Auth y debe tener una ficha activa en `staff` para consultar y procesar solicitudes.
- Completa `supabase-config.js` con la URL del proyecto y la clave pública (`publishable` o `anon`).
- Publica la carpeta completa conservando `pedido.html`, `public-order.js`, `supabase-config.js` y la carpeta `assets`.
- Ejecuta `supabase/schema.sql` en el SQL Editor de Supabase (proyecto nuevo) o la migración correspondiente (proyecto existente).
- Al iniciar sesión el personal, AquaPro sincroniza la base del local activo (`app_data`, una fila por local) con Supabase. Los cambios guardados se replican en la nube; las solicitudes QR se guardan en `qr_orders`.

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

5. Entra a AquaPro con el botón **Iniciar sesión**: el super administrador verá el módulo Negocios.
6. Crea cada local desde Negocios y el personal desde Authentication + `staff` (con `business_id` del local).
7. Publica la carpeta completa en un hosting HTTPS. Los QR requieren una URL pública; no uses `localhost` para probar desde el teléfono.
8. En Autoservicio QR pulsa **Activar alertas**. La pestaña debe permanecer abierta para recibir notificaciones del navegador.

**Importante:** los QR registran solicitudes, no cobran automáticamente ni confirman existencias/precios. El empleado valida la solicitud y pulsa Registrar. Los avisos implementados son dentro del panel y notificaciones del navegador; no se envían correos ni WhatsApp automáticos.

Consulta `INSTALACION-SUPABASE-AQUAPRO.md` para los detalles, los roles y los límites de la sincronización actual.
