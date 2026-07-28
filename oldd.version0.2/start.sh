#!/usr/bin/env sh
set -eu
docker compose up -d --build
echo "Sistema iniciado. Acesse: http://IP_DO_SERVIDOR:8088"
