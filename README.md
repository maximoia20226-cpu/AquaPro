# AquaPro – Sistema de ventas, recargas e inventario

## Interfaz
El dashboard principal fue reconstruido tomando como referencia visual la imagen suministrada:
- Barra lateral con identidad AquaPro y gota de agua.
- Barra superior con fecha, hora y administrador.
- Cuatro indicadores KPI con colores azul, cian, dorado y violeta.
- Punto de venta en tres zonas: productos, botellón 3D con salpicadura y resumen de cobro.
- Acciones rápidas y paneles de clientes, inventario y ventas semanales.
- Diseño adaptable a escritorio, tablet y móvil.

## Archivos
- `index.html`: estructura de la aplicación.
- `styles.css`: diseño y estilos de los módulos.
- `app.js`: navegación, renderizado y operaciones locales.
- `supabase/config.js` equivalent: `supabase-config.js` conecta la aplicación con Supabase.
- `supabase/schema.sql`: tablas, políticas RLS y Realtime de Supabase.
- `assets/`: recursos gráficos AquaPro.

## Publicación
La aplicación es estática y se despliega en Vercel (ver `vercel.json`). Funciona en modo local con almacenamiento del navegador y, una vez configurado Supabase, sincroniza los datos entre dispositivos.

## Importante
No borres los datos locales del navegador al actualizar. Haz primero una copia de seguridad desde el módulo correspondiente si ya tienes registros reales.

## Autoservicio QR
- El módulo Autoservicio QR crea un QR para compras y otro para recargas.
- Los clientes completan el formulario público en `pedido.html`; las solicitudes se guardan en Supabase (`qr_orders`).
- El personal inicia sesión desde el botón superior con Supabase Auth y debe tener una ficha activa en `staff` para consultar y procesar solicitudes.
- Completa `supabase-config.js` con la URL del proyecto y la clave `anon` pública.
- Publica la carpeta completa conservando `pedido.html`, `public-order.js`, `supabase-config.js` y la carpeta `assets`.
- Ejecuta `supabase/schema.sql` en el SQL Editor de Supabase.
- Al iniciar sesión el personal, AquaPro sincroniza la base principal (`app_data`, fila `main`) con Supabase. Los cambios guardados después del inicio de sesión se replican en la nube; las solicitudes QR se guardan en `qr_orders`.

### Puesta en marcha de Supabase para toda la aplicación
1. En Authentication crea el usuario administrador (correo y contraseña).
2. Copia el UID de ese usuario y crea en la tabla `staff` la ficha con `name`, `email`, `role: "admin"` y `active: true`. La guía `INSTALACION-SUPABASE-AQUAPRO.md` incluye el ejemplo.
3. Ejecuta `supabase/schema.sql` en el SQL Editor de Supabase.
4. Crea cada empleado en Authentication y su ficha `staff` con rol `operator` o `cashier` y `active: true`.
5. Publica la carpeta completa en un hosting HTTPS. Los QR requieren una URL pública; no uses `localhost` para probar desde el teléfono.
6. Entra a AquaPro desde el botón **Iniciar sesión** de la barra superior. La aplicación valida la ficha `staff`, carga `app_data/main` y mantiene una escucha de cambios en tiempo real.
7. En Autoservicio QR pulsa **Activar alertas**. La pestaña debe permanecer abierta para recibir notificaciones del navegador.

**Importante:** los QR registran solicitudes, no cobran automáticamente ni confirman existencias/precios. El empleado valida la solicitud y pulsa Registrar. Los avisos implementados son dentro del panel y notificaciones del navegador; no se envían correos ni WhatsApp automáticos.

Consulta `INSTALACION-SUPABASE-AQUAPRO.md` para crear la ficha del administrador, registrar empleados y desplegar el esquema de seguridad. La sincronización actual usa una fila compartida; sus límites de concurrencia están documentados allí.
