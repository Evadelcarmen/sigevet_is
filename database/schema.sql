-- =====================================================================
-- SIGEVET - Esquema de base de datos (MariaDB 11.8 / MySQL compatible)
-- Fuente: documento "Fase - Diseño de Bases de Datos" (diseño físico).
-- No se agregan tablas ni campos al diseño. Solo se usaron nombres sin
-- acentos (contrasena, telefono, Descripcion, DuracionEstimada,
-- Diagnostico, Justificacion) porque los acentos en identificadores
-- dan problemas entre servidores.
-- Los valores del ENUM de Cita.Estado son los 7 estados formales
-- de la Fase 1 (RF-14/RF-15).
-- Uso:  USE sigevet_prod;  SOURCE schema.sql;   (o importar con phpMyAdmin)
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS Rol (
  idRol        INT(11)      NOT NULL AUTO_INCREMENT,
  nombre       VARCHAR(50)  NOT NULL,
  descripcion  VARCHAR(200) NULL,
  PRIMARY KEY (idRol),
  UNIQUE KEY uq_rol_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Usuario (
  idUsuario      INT(11)      NOT NULL AUTO_INCREMENT,
  idRol          INT(11)      NOT NULL,
  correo         VARCHAR(100) NOT NULL,
  nombrecompleto VARCHAR(150) NOT NULL,
  contrasena     VARCHAR(255) NOT NULL,   -- hash bcrypt, nunca texto plano
  Estado         BOOLEAN      NOT NULL DEFAULT TRUE,  -- 1 = activo (baja logica)
  PRIMARY KEY (idUsuario),
  UNIQUE KEY uq_usuario_correo (correo),
  KEY ix_usuario_nombre (nombrecompleto),
  CONSTRAINT fk_usuario_rol FOREIGN KEY (idRol) REFERENCES Rol (idRol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Veterinario (
  idVeterinario INT(11)     NOT NULL AUTO_INCREMENT,
  idUsuario     INT(11)     NOT NULL,
  cedula        VARCHAR(30) NOT NULL,
  telefono      VARCHAR(20) NULL,
  PRIMARY KEY (idVeterinario),
  UNIQUE KEY uq_vet_usuario (idUsuario),
  UNIQUE KEY uq_vet_cedula (cedula),
  CONSTRAINT fk_vet_usuario FOREIGN KEY (idUsuario) REFERENCES Usuario (idUsuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Propietario (
  idPropietario INT(11)      NOT NULL AUTO_INCREMENT,
  idUsuario     INT(11)      NOT NULL,
  telefono      VARCHAR(20)  NOT NULL,
  Domicilio     VARCHAR(200) NOT NULL,
  PRIMARY KEY (idPropietario),
  UNIQUE KEY uq_prop_usuario (idUsuario),
  KEY ix_prop_telefono (telefono),
  CONSTRAINT fk_prop_usuario FOREIGN KEY (idUsuario) REFERENCES Usuario (idUsuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Paciente (
  idPaciente      INT(11)       NOT NULL AUTO_INCREMENT,
  idPropietario   INT(11)       NOT NULL,
  Nombre          VARCHAR(50)   NOT NULL,
  Especie         VARCHAR(50)   NOT NULL,
  Raza            VARCHAR(50)   NULL,
  Sexo            VARCHAR(15)   NULL,
  FechaNacimiento DATE          NULL,
  Peso            DECIMAL(5,2)  NULL,
  PRIMARY KEY (idPaciente),
  KEY ix_paciente_propietario (idPropietario),
  KEY ix_paciente_nombre (Nombre),
  CONSTRAINT fk_paciente_prop FOREIGN KEY (idPropietario) REFERENCES Propietario (idPropietario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Expediente_Clinico (
  idExpediente        INT(11)  NOT NULL AUTO_INCREMENT,
  idPaciente          INT(11)  NOT NULL,
  FechaApertura       DATETIME NOT NULL,
  Alergias            TEXT     NULL,
  TratamientosVigentes TEXT    NULL,
  PRIMARY KEY (idExpediente),
  UNIQUE KEY uq_exp_paciente (idPaciente),
  CONSTRAINT fk_exp_paciente FOREIGN KEY (idPaciente) REFERENCES Paciente (idPaciente)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Turno_del_Veterinario (
  idTurno       INT(11)     NOT NULL AUTO_INCREMENT,
  idVeterinario INT(11)     NOT NULL,
  DiaSemana     VARCHAR(15) NOT NULL,
  HoraInicio    TIME        NOT NULL,
  HoraFin       TIME        NOT NULL,
  EstadoAusencia BOOLEAN    NOT NULL DEFAULT FALSE,
  PRIMARY KEY (idTurno),
  KEY ix_turno_vet (idVeterinario, DiaSemana),
  CONSTRAINT fk_turno_vet FOREIGN KEY (idVeterinario) REFERENCES Veterinario (idVeterinario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Categoria_Servicio (
  idCategoria     INT(11)      NOT NULL AUTO_INCREMENT,
  NombreCategoria VARCHAR(50)  NOT NULL,
  Descripcion     VARCHAR(200) NULL,
  PRIMARY KEY (idCategoria),
  UNIQUE KEY uq_categoria_nombre (NombreCategoria)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Servicio (
  idServicio       INT(11)      NOT NULL AUTO_INCREMENT,
  idCategoria      INT(11)      NOT NULL,
  Nombre           VARCHAR(100) NOT NULL,
  Descripcion      TEXT         NULL,
  DuracionEstimada INT(11)      NOT NULL,   -- minutos, debe ser > 0 (se valida en la aplicacion)
  Activo           BOOLEAN      NOT NULL DEFAULT TRUE,
  PRIMARY KEY (idServicio),
  KEY ix_servicio_categoria (idCategoria),
  CONSTRAINT fk_servicio_categoria FOREIGN KEY (idCategoria) REFERENCES Categoria_Servicio (idCategoria)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Cita (
  idCita        INT(11)      NOT NULL AUTO_INCREMENT,
  idPaciente    INT(11)      NOT NULL,
  idPropietario INT(11)      NOT NULL,
  idVeterinario INT(11)      NOT NULL,
  idServicio    INT(11)      NOT NULL,
  Fecha         DATE         NOT NULL,
  Hora          TIME         NOT NULL,
  Motivo        VARCHAR(255) NOT NULL,
  Estado        ENUM('Solicitada','Confirmada','En espera','En atención',
                     'Finalizada','Cancelada','No presentada') NOT NULL,
  PRIMARY KEY (idCita),
  KEY ix_cita_vet_fecha (idVeterinario, Fecha, Hora),
  KEY ix_cita_fecha (Fecha),
  KEY ix_cita_paciente (idPaciente),
  KEY ix_cita_estado (Estado),
  CONSTRAINT fk_cita_paciente FOREIGN KEY (idPaciente)    REFERENCES Paciente (idPaciente),
  CONSTRAINT fk_cita_prop     FOREIGN KEY (idPropietario) REFERENCES Propietario (idPropietario),
  CONSTRAINT fk_cita_vet      FOREIGN KEY (idVeterinario) REFERENCES Veterinario (idVeterinario),
  CONSTRAINT fk_cita_servicio FOREIGN KEY (idServicio)    REFERENCES Servicio (idServicio)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Consulta (
  idConsulta           INT(11)      NOT NULL AUTO_INCREMENT,
  idCita               INT(11)      NULL,
  idExpediente         INT(11)      NOT NULL,
  idVeterinario        INT(11)      NOT NULL,
  FechaHora            DATETIME     NOT NULL,
  Peso                 DECIMAL(5,2) NULL,
  Signos               TEXT         NULL,
  Diagnostico          TEXT         NULL,
  Tratamiento          TEXT         NULL,
  Recomendaciones      TEXT         NULL,
  Observaciones        TEXT         NULL,	
  FechaSugeridaRevision DATE        NULL,
  PRIMARY KEY (idConsulta),
  KEY ix_consulta_exp (idExpediente, FechaHora),
  KEY ix_consulta_revision (FechaSugeridaRevision),
  CONSTRAINT fk_consulta_cita FOREIGN KEY (idCita)         REFERENCES Cita (idCita),
  CONSTRAINT fk_consulta_exp  FOREIGN KEY (idExpediente)   REFERENCES Expediente_Clinico (idExpediente),
  CONSTRAINT fk_consulta_vet  FOREIGN KEY (idVeterinario)  REFERENCES Veterinario (idVeterinario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Servicio_Realizado (
  idConsulta INT(11) NOT NULL,
  idServicio INT(11) NOT NULL,
  PRIMARY KEY (idConsulta, idServicio),
  CONSTRAINT fk_sr_consulta FOREIGN KEY (idConsulta) REFERENCES Consulta (idConsulta),
  CONSTRAINT fk_sr_servicio FOREIGN KEY (idServicio) REFERENCES Servicio (idServicio)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Vacuna (
  idVacuna              INT(11)      NOT NULL AUTO_INCREMENT,
  Nombre                VARCHAR(100) NOT NULL,
  EspecieDestinada      VARCHAR(50)  NOT NULL,
  PeriodoRefuerzoSugerido VARCHAR(50) NULL,
  DosisSugerida         VARCHAR(50)  NULL,
  ViaAdministracion     VARCHAR(50)  NULL,
  PRIMARY KEY (idVacuna),
  UNIQUE KEY uq_vacuna_nombre (Nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Cartilla_de_Vacunacion (
  idPaciente       INT(11)     NOT NULL,
  idVacuna         INT(11)     NOT NULL,
  FechaAplicacion  DATE        NOT NULL,
  idVeterinario    INT(11)     NOT NULL,
  DosisAplicada    VARCHAR(30) NOT NULL,
  ProximaAplicacion DATE       NULL,
  PRIMARY KEY (idPaciente, idVacuna, FechaAplicacion),
  KEY ix_cartilla_proxima (ProximaAplicacion),
  CONSTRAINT fk_cart_paciente FOREIGN KEY (idPaciente)    REFERENCES Paciente (idPaciente),
  CONSTRAINT fk_cart_vacuna   FOREIGN KEY (idVacuna)      REFERENCES Vacuna (idVacuna),
  CONSTRAINT fk_cart_vet      FOREIGN KEY (idVeterinario) REFERENCES Veterinario (idVeterinario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Notificacion (
  idNotificacion   INT(11)     NOT NULL AUTO_INCREMENT,
  idPropietario    INT(11)     NOT NULL,
  idCita           INT(11)     NULL,
  idConsulta       INT(11)     NULL,
  Tipo             VARCHAR(50) NOT NULL,
  FechaHoraEmision DATETIME    NOT NULL,
  EstadoEnvio      VARCHAR(30) NOT NULL,
  PRIMARY KEY (idNotificacion),
  KEY ix_notif_envio (EstadoEnvio, FechaHoraEmision),
  CONSTRAINT fk_notif_prop     FOREIGN KEY (idPropietario) REFERENCES Propietario (idPropietario),
  CONSTRAINT fk_notif_cita     FOREIGN KEY (idCita)        REFERENCES Cita (idCita),
  CONSTRAINT fk_notif_consulta FOREIGN KEY (idConsulta)    REFERENCES Consulta (idConsulta)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Enmienda_Clinica (
  idEnmienda     INT(11)     NOT NULL AUTO_INCREMENT,
  idConsulta     INT(11)     NOT NULL,
  idVeterinario  INT(11)     NOT NULL,
  idUsuario      INT(11)     NULL,        -- quien aprueba (Direccion)
  FechaHora      DATETIME    NOT NULL,
  CampoCorregido VARCHAR(50) NOT NULL,
  DatoOriginal   TEXT        NOT NULL,
  Justificacion  TEXT        NOT NULL,
  Estado         VARCHAR(30) NOT NULL,
  PRIMARY KEY (idEnmienda),
  KEY ix_enm_consulta (idConsulta),
  KEY ix_enm_estado (Estado),
  CONSTRAINT fk_enm_consulta FOREIGN KEY (idConsulta)   REFERENCES Consulta (idConsulta),
  CONSTRAINT fk_enm_vet      FOREIGN KEY (idVeterinario) REFERENCES Veterinario (idVeterinario),
  CONSTRAINT fk_enm_usuario  FOREIGN KEY (idUsuario)     REFERENCES Usuario (idUsuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS Bitacora_de_Auditoria (
  idEvento        INT(11)     NOT NULL AUTO_INCREMENT,
  idUsuario       INT(11)     NOT NULL,
  FechaHora       DATETIME    NOT NULL,
  TipoEvento      VARCHAR(50) NOT NULL,
  EntidadAfectada VARCHAR(50) NOT NULL,
  Descripcion     TEXT        NOT NULL,
  PRIMARY KEY (idEvento),
  KEY ix_bit_fecha (FechaHora),
  KEY ix_bit_usuario (idUsuario, FechaHora),
  CONSTRAINT fk_bit_usuario FOREIGN KEY (idUsuario) REFERENCES Usuario (idUsuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;
