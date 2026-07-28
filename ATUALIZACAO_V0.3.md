# Atualização da versão 0.2 para 0.3

## Alterações principais

- Dashboard geral dos quatro projetos;
- Banco central de RDOs;
- Leitura, edição e exclusão de RDO;
- Upload de fotos mantido;
- Migração automática de RDOs antigos;
- Dados de produção removidos do versionamento Git.

## No computador com VS Code

Copie os arquivos desta versão sobre a pasta do projeto e execute:

```powershell
git rm --cached --ignore-unmatch data/photos.json data/records.json data/rdos.json
git add .
git commit -m "feat: adiciona dashboard geral e banco de RDOs"
git push
```

O comando `git rm --cached` remove os JSON apenas do controle do Git. Os arquivos locais não são apagados.

## Primeira atualização no servidor

Faça um backup antes do primeiro `git pull` desta versão:

```bash
cd /apps/sustentavel-gestao-obras
rm -rf /tmp/sustentavel-obras-data-backup
mkdir -p /tmp/sustentavel-obras-data-backup
cp -a data/. /tmp/sustentavel-obras-data-backup/
git reset --hard HEAD
git pull
mkdir -p data/uploads
cp -a /tmp/sustentavel-obras-data-backup/. data/
docker compose up -d --build
```

Depois confira:

```bash
docker compose ps
curl http://127.0.0.1:8088/api/health
```

A partir desta atualização, os próximos `git pull` não entram em conflito com RDOs ou fotos salvos no servidor.
