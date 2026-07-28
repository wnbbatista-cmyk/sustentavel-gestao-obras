# Sustentável — Gestão de Obras | MVP v0.2

Protótipo navegável e publicável do módulo enxuto de coordenação e supervisão de obras industriais.

## O que esta versão já faz

- Painel visual com identidade da Sustentável;
- Seleção entre UFU, CIVAP, Extrema e PCN Suzano;
- Telas de planejamento, RDO, restrições, qualidade, punch list e documentos;
- Galeria específica para cada projeto;
- Upload real de fotografias no servidor;
- Compactação automática das imagens no navegador;
- Persistência de RDOs e registros simples em arquivos JSON;
- Dados preservados no diretório `data/`.

## Implantação no Ubuntu com Docker

Na pasta do projeto, execute:

```bash
docker compose up -d --build
```

Acesse no navegador:

```text
http://IP_DO_SERVIDOR:8088
```

Teste local no próprio servidor:

```bash
curl http://localhost:8088/api/health
```

Para acompanhar os logs:

```bash
docker compose logs -f
```

Para atualizar após substituir os arquivos:

```bash
docker compose up -d --build
```

Para parar:

```bash
docker compose down
```

## Porta do firewall

Caso o UFW esteja ativo:

```bash
sudo ufw allow 8088/tcp
```

## Dados e fotografias

- Fotografias: `data/uploads/`
- Índice das fotografias: `data/photos.json`
- RDOs e demais registros: `data/records.json`

Faça backup da pasta `data/`. O container pode ser reconstruído sem perder os registros, desde que essa pasta seja mantida.

## Limitação importante

Esta versão ainda não possui login, permissões, criptografia de documentos nem banco de dados profissional. Ela pode ser usada em rede interna para demonstração e validação. Não deve ser publicada diretamente na internet antes da implantação de autenticação e HTTPS.
