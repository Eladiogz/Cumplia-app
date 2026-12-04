# Operación

## Desarrollo local
Requiere **Node 22** (versión en `.nvmrc`). Con fnm: `fnm install 22 && fnm use 22 && corepack enable pnpm` (corepack activa la versión de pnpm fijada en `package.json`).
```bash
corepack enable
pnpm install
pnpm build
docker compose up -d db mail files   # PostgreSQL (crea cumplia_api), Mailpit y SeaweedFS (S3)
cp .env.example .env
sed -i "s|^MFA_ENCRYPTION_KEY=.*|MFA_ENCRYPTION_KEY=$(openssl rand -base64 32)|" .env
set -a && . ./.env && set +a
pnpm --filter @cumplia/db db:migrate   # con MIGRATION_DATABASE_URL (dueño)
pnpm dev:api        # terminal 1: API en http://localhost:3000
pnpm dev:web        # terminal 2 (con el .env cargado): web en http://localhost:3001
```
- Tras cambiar `packages/db/src/schema.ts`: `pnpm --filter @cumplia/db db:generate` y revisar la migración generada (RLS, permisos).
- Bandeja de emails (Mailpit): http://localhost:8025.

### Probar desde el celular (misma red Wi-Fi)
El celular solo necesita llegar a la web (puerto 3001): la web reenvía `/api` a la API dentro de la PC.
1. **IP de la PC** en la red: `ipconfig` en Windows (adaptador Wi-Fi), p. ej. `192.168.1.7`.
2. **WSL en modo espejo** (con el modo NAT por defecto, Windows no reenvía al WSL lo que llega por la red). En `%UserProfile%\.wslconfig`:
   ```ini
   [wsl2]
   networkingMode=mirrored
   ```
   y después `wsl --shutdown` (corta los servidores y Docker; se vuelven a levantar).
3. **Firewall** (PowerShell como administrador), solo el puerto 3001 y solo en redes privadas:
   ```powershell
   New-NetFirewallHyperVRule -Name CumpliaWeb3001 -DisplayName "Cumplia web (WSL)" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 3001
   New-NetFirewallRule -DisplayName "Cumplia web 3001" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow -Profile Private
   ```
   La red Wi-Fi de tu casa tiene que estar como **privada** (Configuración → Red e Internet → Wi-Fi → la red → Tipo de perfil de red). Nunca abras el puerto en una red pública.
4. **`.env`**: agregá la IP (primera en `APP_ORIGIN`, así los links de los emails abren en el celular):
   ```bash
   APP_ORIGIN=http://192.168.1.7:3001,http://localhost:3001
   ALLOWED_DEV_ORIGINS=192.168.1.7
   ```
   Recargá el `.env` y reiniciá `pnpm dev:api` y `pnpm dev:web`.
5. En el celular: `http://192.168.1.7:3001`. Los códigos de los emails se leen en Mailpit desde la PC (http://localhost:8025).

Es HTTP sin cifrar: sirve para probar en tu red, con datos de prueba. Si la IP de la PC cambia (DHCP), actualizá el `.env`.

**Si ya tenías el volumen de Postgres creado** (el script de inicio solo corre con un volumen nuevo), creá el usuario de la API una vez:
```bash
docker compose exec db psql -U cumplia -d cumplia -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='cumplia_app') THEN CREATE ROLE cumplia_app NOLOGIN; END IF; END \$\$;" -c "CREATE ROLE cumplia_api LOGIN PASSWORD 'cumplia_api' IN ROLE cumplia_app;"
```

## Variables de entorno
### API
| Variable | Obligatoria | Descripción |
|---|---|---|
| `DATABASE_URL` | sí | Conexión con el usuario **sin privilegios** (rol `cumplia_app`). En producción la API no arranca si se saltearía RLS |
| `MIGRATION_DATABASE_URL` | para migrar | Conexión del **dueño** de las tablas |
| `MFA_ENCRYPTION_KEY` | sí | 32 bytes en base64 (`openssl rand -base64 32`). Cifra los secretos MFA y la cola de emails. Una por entorno, guardada fuera del servidor: sin ella, nadie con MFA puede ingresar |
| `APP_ORIGIN` | sí | Origen(es) de la web, separados por coma (protección CSRF) |
| `APP_URL` | no | Base de los links de los emails (por defecto, el primer `APP_ORIGIN`) |
| `PORT` | no | Por defecto 3000 |
| `TRUST_PROXY` | detrás de proxy | IPs/CIDR del proxy (la web). Solo de ellas se acepta `X-Forwarded-For` |
| `API_PUBLIC_PREFIX` | detrás de la web | `/api`: cómo ve el navegador la API (ruta de la cookie del segundo paso del login) |
| `SMTP_URL` · `MAIL_FROM` | en producción | Cualquier proveedor SMTP (`smtps://usuario:clave@host:465`) |
| `S3_BUCKET` · `S3_REGION` · `S3_ACCESS_KEY_ID` · `S3_SECRET_ACCESS_KEY` | en producción | Almacenamiento de evidencia |
| `S3_ENDPOINT` · `S3_FORCE_PATH_STYLE` | no S3 de AWS | Para R2, Backblaze, SeaweedFS… |
| `S3_SSE` | recomendada en AWS | `AES256`: cifrado del lado del servidor |
| `AUTH_RATE_LIMIT` · `API_RATE_LIMIT` | no | Peticiones por minuto y por IP (por defecto 10 en ingreso/registro/MFA y 100 en el resto) |
| `ALLOW_DEV_TENANT_HEADER` | no | Solo desarrollo; ignorado en producción |
| `NODE_ENV` | en producción | `production`: cookies `Secure`, controles de arranque estrictos |

### Web
| Variable | Descripción |
|---|---|
| `API_URL` | A dónde reenvía la web `/api/*`. Se lee **al compilar** (`next build`) y al arrancar |
| `ALLOWED_DEV_ORIGINS` | Solo `next dev`: hosts extra separados por coma (p. ej. la IP de la PC) para usar el servidor de desarrollo desde otro dispositivo |

## Producción
- **Proxy inverso obligatorio delante de la web** (nginx, Caddy o el balanceador de la nube) que termine HTTPS y **agregue o reemplace** `X-Forwarded-For` con la IP real del cliente. La web nunca se expone directamente a internet: el proxy `/api` de Next.js reenvía `X-Forwarded-For` tal como llega, así que sin un proxy delante cualquiera podría elegir qué IP ve la API (y saltear los límites de intentos), y sin la cabecera todos los clientes compartirían la misma IP. La API avisa en el log si recibe peticiones del proxy sin esa cabecera. Ejemplo con nginx: `proxy_set_header X-Forwarded-For $remote_addr;`.
- **HTTPS obligatorio**: las cookies son `Secure` (también si `APP_ORIGIN` es `https://`, aunque falte `NODE_ENV`). La web envía HSTS.
- **Base de datos**: creá el rol `cumplia_app` antes de migrar si el usuario de migraciones no tiene `CREATEROLE`, y un usuario de login para la API con `GRANT cumplia_app TO <usuario>`. La API **no arranca** si su conexión se saltearía RLS. Las migraciones que modifiquen datos de tablas con RLS deben fijar `app.organization_id` o correr como superusuario.
- **Obligatorios al arrancar con `NODE_ENV=production`**: `SMTP_URL`, `S3_BUCKET` (el bucket debe existir), `MFA_ENCRYPTION_KEY`, y una conexión que respete RLS.
- **Secretos** (`MFA_ENCRYPTION_KEY`, credenciales de base, SMTP y S3) en un gestor de secretos, nunca en el repositorio ni en la imagen.
- **Respaldos** de PostgreSQL y del bucket de evidencia, cifrados y probados (restaurar periódicamente). La clave `MFA_ENCRYPTION_KEY` se respalda aparte.
- **Base de datos** en red privada (sin acceso público) y con TLS en la conexión (`?sslmode=verify-full` en `DATABASE_URL`); disco cifrado.
- **Bucket** privado (sin acceso público, sin listados), con versionado y cifrado.
- **Email**: dominio remitente con SPF, DKIM y DMARC (si no, las invitaciones y los links de recuperación terminan en spam o se pueden suplantar).
- **Varias instancias de la API**: los límites de intentos se cuentan por instancia (en memoria). Con más de una, conviene un almacén compartido (Redis) para `@fastify/rate-limit`.
- **Monitoreo**: alertar ante muchos `auth.login_failed`, bloqueos de cuenta, errores 5xx y emails descartados de la cola.

## Emails
- Todo email (invitaciones, recuperación de contraseña, avisos de seguridad) se guarda primero en la tabla `email_outbox` y un proceso de la API lo envía. Si el SMTP falla, **no se pierde**: se reintenta con espera creciente (1, 2, 4… hasta 60 minutos; 8 intentos, unas 2 horas). La petición responde sin esperar al servidor de correo.
- El contenido va **cifrado** (clave derivada de `MFA_ENCRYPTION_KEY`, atada a cada fila). Al enviarse, la fila se borra; si se agotan los intentos, queda solo el error, sin contenido (se purga a los 30 días).
- Con varias instancias de la API cada email se envía **una sola vez** (`FOR UPDATE SKIP LOCKED`).
- Cambiar `MFA_ENCRYPTION_KEY` deja ilegibles los emails pendientes en ese momento (se descartan con error en el log).
- En desarrollo sin `SMTP_URL`, los emails (con sus links) se escriben en el log de la API.

## Almacenamiento de evidencia
- Compatible con S3: AWS S3, Cloudflare R2, Backblaze…; en desarrollo, SeaweedFS (`docker compose up -d files`, credenciales en `docker/seaweedfs/s3.json`).
- En desarrollo el bucket se crea solo; en producción tiene que existir.
- Sin `S3_BUCKET` (solo desarrollo), la carga de archivos responde 503 y el resto funciona.
