-- Código público para validar o certificado em /validar/<codigo>.
-- 12 caracteres hexadecimais aleatórios (48 bits): não dá para adivinhar nem enumerar.
-- Default volátil: cada linha que já existe ganha o seu próprio código.
alter table track_certificates
  add column code text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
alter table track_certificates add constraint track_certificates_code_key unique (code);
