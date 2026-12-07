USE asociacion_db;

ALTER TABLE usuarios
  ADD COLUMN debe_cambiar_clave BOOLEAN NOT NULL DEFAULT TRUE AFTER rol;