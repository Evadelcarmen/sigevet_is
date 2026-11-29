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
4. Importar `database/schema.sql` y `database/seed.sql` en la base.
5. `npm run dev`

## Reglas del equipo
- Nunca subir `.env` ni contraseñas.
- Una rama por tarea: `feature/nombre-corto`; se une a `main` con pull request.
- No cambiar las tablas del diseño de base de datos.
