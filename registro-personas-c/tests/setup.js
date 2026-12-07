'use strict';
// Variables de entorno para las pruebas: no se usa el .env real ni se toca la base de datos.
process.env.NODE_ENV = 'test';
process.env.DB_HOST = 'localhost';
process.env.DB_USER = 'prueba';
process.env.DB_PASSWORD = 'prueba';
process.env.DB_NAME = 'sigevet_prueba';
process.env.SESSION_SECRET = 'secreto-solo-para-pruebas-0123456789';
process.env.FORZAR_HTTPS = 'false';
process.env.APP_URL = 'http://localhost:3000';
process.env.SMTP_HOST = '';
