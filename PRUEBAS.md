# Validación v0.2.0

## Pruebas ejecutadas

- Instalación npm exitosa con lockfile.
- `npm run build`: verificación de tipos, compilación de NestJS y Vite + React + Tailwind.
- `npm run dev`: inicio de ambos procesos, frontend Vite y proxy de API `/api/health` verificados.
- `npm test`: 4 pruebas de integración pasaron, empleando SQLite y clientes Socket.IO reales.
  1. Migración JSON v0.1 a SQLite, identidad de invitado y preservación de datos/cierre.
  2. Retrospectiva: reconocimiento, privacidad de escritura, permisos, votos, streaming de estado por Socket.IO, compromisos, renovación de acceso y CSV.
  3. Poker: voto privado incluso al facilitador, votantes independientes, revelar, consenso, temporizador, reinicio y persistencia.
  4. Cuatro plantillas con columna y compilación/servicio de frontend.

## Aceptación manual Windows

- [ ] `npm ci` y `npm start`, abrir http://localhost:3030 e iniciar sesión.
- [ ] Crear retro ficticia, validar 4 columnas tradicionales incluyendo reconocimiento; 4Ls tiene 5.
- [ ] Entrar con enlace privado desde otra ventana o incógnito, añadir tarjetas y validar escritura privada.
- [ ] Cambiar a discusión y votación; votar, crear compromiso, cerrar/reabrir y exportar.
- [ ] Crear Planning Poker, agregar historia, votar desde ambos navegadores y verificar que los votos no son visibles hasta revelar; registrar consenso.
- [ ] Reiniciar, autenticar y comprobar datos. Si migraste JSON, verificar algunas salas antiguas y conservación del archivo original.
- [ ] Probar modo claro/oscuro, móvil, temporizador y F5 de VS Code.
- [ ] Si TI lo autoriza, probar desde otro equipo con HTTPS y conexión Socket.IO.

Limitaciones pendientes: no se realizó prueba visual completa en navegador ni en Windows; la descarga del binario de navegador de pruebas no estuvo disponible. No se ha conectado ni publicado Cloudflare Tunnel. No se ha sincronizado con un repositorio remoto privado por falta de acceso autenticado.
