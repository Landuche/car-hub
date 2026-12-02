-- A chave gerada dos logins saiu do banco (agora fica num arquivo, fora dos dados e dos backups).
-- Apagar a tabela também apaga a chave que estava aqui; os logins abertos com ela caem uma vez.
DROP TABLE app_secret;
