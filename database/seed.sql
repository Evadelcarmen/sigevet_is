-- Datos iniciales obligatorios: los 6 roles de SIGEVET.
-- El primer administrador se crea con:  node database/crear_admin.js
INSERT IGNORE INTO Rol (nombre, descripcion) VALUES
 ('Director de la clínica',   'Reportes, bitácora, aprobación de correcciones y catálogo de vacunas'),
 ('Médico veterinario',       'Agenda, consulta clínica, historial y vacunación'),
 ('Recepcionista',            'Propietarios, pacientes, agenda y citas'),
 ('Asistente veterinario',    'Consulta de la agenda diaria'),
 ('Administrador del sistema','Cuentas, turnos, catálogos y bitácora'),
 ('Propietario',              'Portal: sus mascotas y sus citas');

-- Categorias iniciales de servicio (Servicio.idCategoria es obligatorio).
INSERT IGNORE INTO Categoria_Servicio (NombreCategoria, Descripcion) VALUES
 ('Consulta General', 'Evaluación física integral'),
 ('Vacunación',       'Aplicación de vacunas y refuerzos'),
 ('Cirugía',          'Procedimientos quirúrgicos'),
 ('Estudios',         'Laboratorio e imagenología'),
 ('Estética',         'Baño y cuidados de higiene');
