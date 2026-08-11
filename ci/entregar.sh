#!/bin/sh
# ==========================================================================
#  O que a chave do GitHub executa no servidor. Ela esta presa a ESTE arquivo
#  por `command=` no authorized_keys, com `restrict`: sem shell, sem tunel,
#  sem PTY, sem encaminhamento. O que o Actions manda pela conexao e ignorado.
# ==========================================================================
set -eu
cd /var/www/projetos/Riacho-Solar

# ATUALIZA O PROPRIO deploy.sh ANTES de roda-lo.
# Sem isto existe um impasse: um defeito dentro do deploy.sh so se conserta
# depois que o deploy.sh roda o `git pull` — que esta dentro dele. Ja gastei
# dois pushes para descobrir que o conserto nunca chegava.
if git fetch --quiet origin main 2>/dev/null; then
  if ! git diff --quiet HEAD origin/main -- deploy.sh 2>/dev/null; then
    git checkout origin/main -- deploy.sh && echo "deploy.sh atualizado antes de rodar"
  fi
fi

# `bash ./deploy.sh` e nao `./deploy.sh`: o `git checkout` acima restaura o
# arquivo com a permissao do indice, e um modo 644 daria "Permission denied"
# com codigo 126 — erro que nao diz nada sobre a causa.
bash ./deploy.sh
