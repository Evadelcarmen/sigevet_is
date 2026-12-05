# SIGEVET
Sistema Web de Gestión Veterinaria de la clínica "Bienestar Animal".
Arquitectura en capas (Presentación, Lógica, Datos).

## Carpetas
- `database/`  esquema y datos iniciales (MariaDB)
- `src/presentacion/`  pantallas, controladores, rutas y la puerta de control (middleware)
- `src/logica/`  reglas de la clínica, estados de la cita, avisos y adaptador de correo
- `src/datos/`  repositorios y unidad de trabajo
- `tests/`  pruebas
- `docs/`  documentos de análisis y diseño

## Arranque local
1. Instalar Node.js 22 o superior.
2. `npm install`
3. Copiar `.env.example` a `.env` y llenar los datos.
4. Cargar la base: `npm run bd:cargar` (esquema + datos iniciales).
5. `npm run dev` y abrir http://localhost:3000/salud

## Scripts
- `npm run bd:cargar`     carga schema.sql y seed.sql (se puede repetir sin riesgo)
- `npm run bd:respaldo`   respaldo comprimido de la base en `respaldos/`
- `npm run bd:restaurar`  restaura un respaldo (ver docs/despliegue-alwaysdata.md)

Despliegue: ver `docs/despliegue-alwaysdata.md`.
Guía para el equipo (qué hace cada quien y reglas obligatorias): `docs/GUIA_EQUIPO.md`.

## Reglas del equipo
- Nunca subir `.env` ni contraseñas.
- Una rama por tarea: `feature/nombre-corto`; se une a `main` con pull request.
- No cambiar las tablas del diseño de base de datos.
