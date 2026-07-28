# Sustentável — Gestão de Obras | MVP v0.3

Protótipo operacional do módulo enxuto de coordenação e supervisão de obras industriais.

## O que esta versão faz

- Dashboard geral com o status dos quatro projetos;
- Ambiente específico para UFU, CIVAP, Extrema e PCN Suzano;
- Cadastro real de RDO por projeto e data;
- Banco central de RDOs com consulta, leitura, edição e exclusão;
- Migração automática dos RDOs salvos na versão 0.2;
- Galeria específica por projeto;
- Upload real de fotografias para o servidor;
- Compactação automática das imagens no navegador;
- Registros simples de restrições, inspeções e punch list;
- Persistência dos dados no diretório `data/`.

## Armazenamento do RDO

Os RDOs não são criados como um arquivo separado para cada dia. Todos são armazenados em:

```text
data/rdos.json
```

Cada RDO é um registro independente com:

- número sequencial por projeto;
- projeto;
- data;
- responsável;
- efetivo e horas;
- equipamentos;
- atividades e quantidades;
- segurança e qualidade;
- ocorrências;
- programação do próximo dia.

No sistema, acesse **RDO → Banco de RDOs** para ler, filtrar, editar ou excluir os relatórios.

## Outros dados

```text
data/photos.json      Índice das fotografias
data/records.json     Restrições, inspeções, punch e registros gerais
data/uploads/         Arquivos de imagem enviados
```

Esses arquivos são criados automaticamente e não são versionados pelo Git.

## Implantação no Ubuntu com Docker

Na pasta do projeto:

```bash
docker compose up -d --build
```

Acesso local:

```text
http://IP_DO_SERVIDOR:8088
```

Teste:

```bash
curl http://localhost:8088/api/health
```

Logs:

```bash
docker compose logs -f
```

## Backup

Faça backup de toda a pasta:

```text
data/
```

O container pode ser reconstruído sem perder registros, desde que essa pasta seja preservada.

## Limitação atual

O MVP ainda não possui login e banco SQL. Para testes controlados, o armazenamento JSON é suficiente. A próxima evolução estrutural será autenticação e migração para PostgreSQL.
