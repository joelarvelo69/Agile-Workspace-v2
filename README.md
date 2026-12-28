# Agile Workspace v0.2.0

Retrospectivas y Planning Poker en tiempo real. Aplicación autoalojada para un PC Windows, con la arquitectura de código solicitada para la migración de v0.1.0.

## Arquitectura

| Componente | Tecnología |
|---|---|
| Interfaz | React 19 + TypeScript, Vite |
| Estilos | Tailwind CSS 4 y estilos propios de Agile Workspace |
| API | NestJS 11 (controlador, servicio de dominio, persistencia) |
| Tiempo real | Socket.IO 4, gateway autenticado y estado individualizado por participante |
| Datos | SQLite (`node:sqlite`) — `data/workspace.sqlite` |
| Acceso remoto | Cloudflare Tunnel nombrado, por configurar |
| Repositorio | Git / GitHub |

SQLite almacena cada sala como un agregado JSON transaccional en una tabla indexada, con una tabla de metadatos. No requiere un servidor de base de datos. Una futura fase puede normalizar tarjetas, votos, usuarios e historias y migrar a PostgreSQL. No se incluye una instancia PostgreSQL en esta versión. El frontend no contiene claves administrativas ni cómputo de permisos confiado al cliente. Las mutaciones se realizan mediante API autenticada; Socket.IO difunde instantáneamente un estado redactado para cada navegador.

## Instalación en Windows

1. Detén v0.1.0 (`Ctrl+C`). Node.js 22.13 o posterior; recomendamos una versión LTS actual (verifica `node -v`).
2. Extrae este paquete en una nueva carpeta `Agile-Workspace-v2` junto a la anterior. Abre esa carpeta en Visual Studio Code (no la carpeta superior).
3. Si deseas migrar las sesiones anteriores, lee **Migración de datos** antes de iniciar el nuevo servidor por primera vez.
4. En la terminal integrada ejecuta:

```powershell
npm ci
npm start
```

`npm ci` necesita acceso al registro npm (primera vez y al actualizar las dependencias). `npm start` ejecuta la compilación React/TypeScript/Tailwind + NestJS y arranca el servidor. También puedes hacer doble clic en `Iniciar-local.bat`. Abre `http://localhost:3030` y utiliza la clave del facilitador mostrada en la consola. Mantén el proceso activo mientras participen tus compañeros. `Ctrl+C` lo detiene.

### Modo de desarrollo

```powershell
npm run dev
```

Frontend Vite: `http://127.0.0.1:5173`. Backend NestJS: `http://127.0.0.1:3030`. Vite reenvía `/api` y `/socket.io`. Cambios del frontend se reflejan mediante HMR; al reescribir el backend el servidor se reinicia y las sesiones administrativas deben volver a autenticarse. No ejecutes `npm start` y `npm run dev` simultáneamente. Para depurar con F5 se incluye `.vscode/launch.json`; primero instala dependencias. En producción utiliza `npm start`, no Vite expuesto.

### Migración de datos v0.1.0

La primera versión usaba `data/workspace.json`. El nuevo servidor importa ese archivo **una sola vez**, en una transacción, conservando IDs, notas, participantes, estimaciones, votos y compromisos. **No borra el JSON original.** Si no hay JSON, crea una base vacía.

1. Detén ambas versiones. Haz una copia de seguridad de la carpeta `data` anterior.
2. Antes del primer inicio de v0.2.0, desde la nueva carpeta en PowerShell, copia los datos así (sustituye la ruta si es distinta):

```powershell
$anterior = 'C:\Users\JOEL-PC\Desktop\DEVELOPER\PROYECTOS\Agile Workspace\Agile-Workspace'
if (Test-Path .\data) { throw 'La carpeta data ya existe; no sobrescribas datos. Usa una carpeta nueva o restaura el respaldo de forma controlada.' }
Copy-Item "$anterior\data" .\data -Recurse
npm start
```

Si elegiste conservar el `admin-key.txt`, se mantiene la clave del facilitador. Si esa clave se compartió o se expuso, con el servidor detenido elimina **solo** `data/admin-key.txt` y vuelve a iniciarlo para generar otra. No compartas claves ni archivos de datos. Si ya iniciaste v0.2 sin importar, usa un directorio DATA_DIR distinto y vacío, copia el respaldo allí y arranca con esa variable. No borres una base existente para forzar la migración. El importador no combina dos bases de datos y protege contra reimportaciones accidentales.

El estado se guarda en `data/workspace.sqlite` con WAL; copia la carpeta completa con el servidor apagado para respaldar. Las sesiones cerradas conservan sus columnas hasta que se reabran; las nuevas y existentes abiertas incluyen «Reconoce un Compañero». Los datos se almacenan sin cifrado de aplicación; protege el disco y las copias. No subas `data`, `node_modules` ni credenciales a Git.

## Funcionalidades

### Panel y administración
- Crear salas por Squad y Sprint, filtros por tipo y cerradas, indicadores básicos.
- Clave de facilitador generada localmente; enlaces privados por sala; participación sin cuenta, múltiples navegadores conectados, presencia en línea.
- Renovar invitación, cerrar/reabrir y eliminar sesiones confirmando, exportar CSV compatible con Excel. Modo claro y oscuro, responsive.
- La renovación del enlace invalida nuevas entradas con el código anterior, no las sesiones emitidas. Reiniciar el servidor invalida las sesiones administrativas en memoria. Los participantes pueden retomar una sesión desde la misma pestaña; si pierden la credencial de sesión, pueden volver a entrar como otra identidad.

### Retrospectivas
- Tradicional, Start/Stop/Continue, Mad/Sad/Glad y 4Ls, con «Reconoce un Compañero» incluida en cada una.
- Escribir, editar, eliminar, mover y votar tarjetas; nombres de columnas editables, límite individual de votos y anonimato configurable.
- Fases escritura, discusión, votación, compromisos; temporizador sincronizado.
- Comentarios ocultos de otros participantes durante escritura privada (el facilitador sí puede verlos). El anonimato en pantalla y CSV no significa anonimato frente al responsable de la base de datos.
- Compromisos con responsable, fecha y estado, exportación de resultados.

### Planning Poker
- Escalas Fibonacci configurables, cartas especiales, lista de historias con ID, descripción y valor consensuado.
- Votos ocultos para todos los demás, incluido el facilitador, antes de revelar. Promedio, mediana de votos numéricos, distribución, unanimidad, nueva ronda y registro de estimación.
- Cambiar de historia reinicia los votos actuales; se mantiene resultado acordado y votos de la ronda final revelada.

## Acceso remoto

De forma predeterminada escucha únicamente en `127.0.0.1`, no expone puertos. Para pruebas en red privada autorizada puedes ejecutar `Iniciar-LAN.bat`, consultar `ipconfig` y usar `http://IP-DE-TU-PC:3030`. No desactives el firewall, no publiques el puerto al internet, no uses datos sensibles mediante HTTP. Configura la URL base en el panel del facilitador para generar invitaciones correctas.

**Cloudflare Tunnel:** fase pendiente de configuración y aprobación. Consulta la guía oficial de [creación de túnel por dashboard](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/). En el dashboard de Cloudflare, crea un túnel administrado, instala el conector `cloudflared` de Windows siguiendo el comando oficial que te entrega tu cuenta, y asocia un subdominio propio al servicio HTTP `http://127.0.0.1:3030`. Mantén la app en modo local; no abras puertos entrantes. Verifica que las conexiones WebSocket y el fallback Socket.IO funcionen con la política de acceso elegida. Abre el panel desde esa URL HTTPS o regístrala en Configuración. NO incluyas la credencial de `cloudflared` en el repositorio. Antes de habilitar acceso, aplica control de acceso autorizado (por ejemplo, identidad o lista de usuarios corporativa si la organización lo permite), y prueba únicamente con datos ficticios. Puede requerirse un dominio propio y las condiciones del plan de Cloudflare varían. El código no exige ninguna suscripción de la aplicación.

Por tratarse de trabajo con instituciones financieras, confirma con TI/Seguridad si se permite alojar información en un PC personal, utilizar servicios externos y registrar datos identificables. El túnel no sustituye una autorización organizacional ni una auditoría de seguridad. No se ha publicado una URL ni se han modificado redes, firewall o cuentas.

## Git y migración del código

Este paquete es la implementación de la nueva arquitectura a partir del MVP conocido y los cambios de reconocimiento. No contiene `.git` ni datos. El repositorio privado `joelarvelo69/Agile-Workspace` debe conectarse y verificarse antes de publicar; no se ha empujado código remoto. Como la copia local del usuario podría contener cambios posteriores, primero valida v0.2 en una carpeta paralela, revisa el diff y reemplaza el código en una rama independiente (por ejemplo, `feature/migracion-stack-v2`), conservando el historial original. No copies `.git`, `data`, `dist` ni `node_modules` desde una carpeta a otra. No uses `git push --force`. Mantén una copia de seguridad de la versión anterior.

Cuando ya hayas validado la versión nueva, puedes ejecutar el asistente opcional de migración desde la carpeta v0.2 (en PowerShell), pasando la raíz exacta del repositorio:

```powershell
.\Actualizar-repositorio.ps1 -Repositorio 'C:\Users\JOEL-PC\Desktop\DEVELOPER\PROYECTOS\Agile Workspace\Agile-Workspace'
```

Requiere árbol Git limpio, confirma explícitamente la operación y crea `feature/migracion-stack-v2`. Retira los archivos obsoletos de v0.1 del código, copia los de v0.2 y deja sin cambios `.git` y `data`. Revisa los cambios (también tus configuraciones de VS Code), ejecuta las pruebas y confirma manualmente. El script **no** hace commit ni push, no migra la base por sí solo ni borra el historial. Si PowerShell bloquea scripts por política del equipo, no cambies la política de seguridad: realiza la copia manualmente.


## Pruebas y comandos

```powershell
npm run typecheck
npm run build
npm test
```

La suite arranca NestJS con una base SQLite de prueba, simula la migración v0.1, conecta clientes Socket.IO reales de manera independiente y prueba autorización, privacidad, cambios en vivo, reconocimiento, votación, exportación y reinicio persistente. Revisa `PRUEBAS.md` para la aceptación en el equipo de destino.

## Estructura

```text
backend/                   NestJS y SQLite (TypeScript)
  main.ts                  Inicio de servidor, estáticos y seguridad HTTP
  api.controller.ts        Rutas HTTP
  workspace.service.ts     Dominio y autorización
  room.gateway.ts          Socket.IO
  store.ts                 SQLite y migración desde JSON
  types.ts                 Tipos de dominio
frontend/                  Vite + React + TypeScript + Tailwind
  src/main.tsx             Entrada React
  src/App.tsx              Estado, navegación y conexión Socket.IO
  src/{Dashboard,RetroBoard,PokerBoard,Lobby,Dialog,Shell,Participants}.tsx  Pantallas
  src/ui.tsx               Componentes reutilizables
  src/api.ts               Cliente API
  src/style.css            Tailwind y estilos propios
  src/types.ts             Contratos frontend
  vite.config.ts           Proxy local / compilación
tests/                     Integración API, tiempo real y SQLite
.vscode/                   Depuración y tareas
package-lock.json          Dependencias bloqueadas
package.json
data/                      No versionada; se crea al iniciar
```

## Alcance y limitaciones

MVP para equipos pequeños, una instancia por directorio de datos. Capacidad configurada: 80 identidades invitadas por sala, 300 tarjetas, 150 compromisos y 200 historias (no se ha probado carga máxima). No incluye todavía SSO, Jira, PDF/XLSX nativo, historial de todas las rondas, auditoría empresarial ni PostgreSQL. No se verificó visualmente en un navegador debido a la falta de un binario disponible en el entorno de pruebas; sí se verificaron la compilación del frontend y las operaciones en el servidor. La instalación Windows y el túnel deben validarse en el equipo del usuario.
