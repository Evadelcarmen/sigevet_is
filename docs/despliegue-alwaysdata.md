# Despliegue en alwaysdata (plan gratuito)

Sustituye CUENTA por el nombre de la cuenta de alwaysdata. Ese nombre define el host
(`mysql-CUENTA.alwaysdata.net`), los usuarios y las bases (`CUENTA_prod`, `CUENTA_app`).

## 1. Base de datos
1. Panel de alwaysdata > Databases > MySQL: crear la base `CUENTA_prod`.
2. Crear el usuario `CUENTA_app` con contraseña propia y permisos sobre `CUENTA_prod` (all privileges, solo esa base).
3. Cargar el esquema desde tu computadora: copia `.env.example` a `.env`, llena DB_* y ejecuta `npm run bd:cargar`.
   Alternativa: importar `database/schema.sql` y luego `database/seed.sql` en phpMyAdmin.
   Debe reportar 17 tablas.

## 2. Repositorio
1. Crear en GitHub un repositorio privado `sigevet` (sin README).
2. `git init`, `git add .`, `git commit -m "Esqueleto inicial"`, `git branch -M main`,
   `git remote add origin <url>`, `git push -u origin main`.
3. Settings > Collaborators: agregar a los 4 compañeros. Settings > Branches: proteger `main` (pull request con 1 revisión).

## 3. Código en el servidor
1. Activar SSH en el panel (Remote access > SSH) y entrar: `ssh CUENTA@ssh-CUENTA.alwaysdata.net`.
2. `git clone <url> sigevet && cd sigevet && npm install --omit=dev`.
3. Crear `.env` en el servidor con los valores de produccion (NODE_ENV=production, SESSION_SECRET largo y aleatorio,
   DB_* reales). Este archivo nunca se sube a GitHub.

## 4. Sitio web
1. Panel > Web > Sites > Add a site, tipo Node.js.
2. Command: `node /home/CUENTA/sigevet/server.js`
3. La app debe escuchar en IP y PORT que entrega alwaysdata; `server.js` ya lo hace.
4. Environment > Node.js: elegir la versión LTS más reciente (el proyecto pide 22 o superior).
5. Probar `https://CUENTA.alwaysdata.net/salud`: debe responder `{"estado":"ok",...}`.
6. Con el sitio funcionando, poner `FORZAR_HTTPS=true` en el `.env` del servidor y reiniciar el sitio.

## 5. Respaldos
- Manual: `npm run bd:respaldo` crea `respaldos/sigevet_AAAAMMDD_HHMM.sql.gz` (permisos privados) y conserva los últimos 14.
- Restaurar: `node scripts/restaurar.js respaldos/<archivo>.sql.gz --si`.
- Descarga una copia a otra ubicación de vez en cuando: si se pierde la cuenta, se pierden también los respaldos del servidor.
