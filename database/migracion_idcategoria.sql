-- SOLO si tu BD ya se creo con el schema.sql anterior (Servicio sin idCategoria).
-- En una BD nueva NO hace falta: schema.sql ya lo incluye.
INSERT IGNORE INTO Categoria_Servicio (NombreCategoria, Descripcion)
VALUES ('Consulta General', 'Evaluación física integral');
ALTER TABLE Servicio ADD COLUMN idCategoria INT(11) NOT NULL DEFAULT 1 AFTER idServicio;
UPDATE Servicio SET idCategoria = (SELECT idCategoria FROM Categoria_Servicio WHERE NombreCategoria='Consulta General');
ALTER TABLE Servicio ALTER COLUMN idCategoria DROP DEFAULT;
ALTER TABLE Servicio ADD KEY ix_servicio_categoria (idCategoria),
  ADD CONSTRAINT fk_servicio_categoria FOREIGN KEY (idCategoria) REFERENCES Categoria_Servicio (idCategoria);
