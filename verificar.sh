#!/bin/sh
# ==========================================================================
#  Diagnóstico rápido. Roda no servidor quando algo parece errado.
#      bash verificar.sh
#
#  Responde as cinco perguntas, na ordem em que elas importam:
#    o serviço está de pé? o site responde? o banco está lá? tem backup?
#    o certificado vence quando?
# ==========================================================================
set -u
PROJETO="/var/www/projetos/Riacho-Solar"
SERVICO="riachosolar"
PORTA="5196"
DOMINIO="${1:-riachosolar.projetos.luizaugust.me}"

v() { printf '  \033[32m✔\033[0m %s\n' "$*"; }
x() { printf '  \033[31m✖\033[0m %s\n' "$*"; }
a() { printf '  \033[33m•\033[0m %s\n' "$*"; }

cd "$PROJETO" 2>/dev/null || { x "não achei $PROJETO"; exit 1; }
echo ""
echo "  Riacho Solar — verificação de $(date '+%d/%m/%Y %H:%M')"
echo "  ------------------------------------------------------"

# 1. serviço
if systemctl is-active --quiet "$SERVICO"; then
  v "serviço no ar desde $(systemctl show -p ActiveEnterTimestamp --value "$SERVICO")"
else
  x "serviço PARADO — sudo systemctl start $SERVICO"
fi

# 2. o site responde de dentro
SAUDE="$(curl -s --max-time 4 "http://127.0.0.1:$PORTA/saude" || true)"
if echo "$SAUDE" | grep -q '"ok":true'; then
  v "responde local: $(echo "$SAUDE" | head -c 120)"
else
  x "não respondeu em 127.0.0.1:$PORTA — journalctl -u $SERVICO -n 40"
fi

# 3. o site responde de FORA
# Medir de fora é o que separa "o site caiu" de "o nginx caiu" de "meu IP foi
# banido". Já acusei firewall quando o problema era rota quebrada.
CODIGO="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 "https://$DOMINIO/" || true)"
case "$CODIGO" in
  200) v "responde de fora: https://$DOMINIO ($CODIGO)" ;;
  503) a "de fora responde 503 — o site está marcado 'em construção' no painel?" ;;
  000) x "não respondeu de fora. Teste o VIZINHO antes de acusar o firewall:
       curl -s -o /dev/null -w '%{http_code}' https://bordatudo.projetos.luizaugust.me/" ;;
  *)   x "de fora respondeu $CODIGO" ;;
esac

# 4. banco e backups
if [ -f dados/site.db ]; then
  v "banco: $(du -h dados/site.db | cut -f1)"
  if command -v sqlite3 >/dev/null 2>&1; then
    R="$(sqlite3 dados/site.db 'PRAGMA integrity_check;' 2>&1 | head -1)"
    [ "$R" = "ok" ] && v "integridade: ok" || x "integridade: $R"
    echo "     produtos: $(sqlite3 dados/site.db 'SELECT COUNT(*) FROM produtos;')  ·  pedidos: $(sqlite3 dados/site.db 'SELECT COUNT(*) FROM pedidos;')  ·  contatos: $(sqlite3 dados/site.db 'SELECT COUNT(*) FROM contatos;')"
  fi
else
  x "não há banco em dados/site.db"
fi

N="$(ls -1 backups/site-*.db 2>/dev/null | wc -l)"
if [ "$N" -gt 0 ]; then
  ULTIMO="$(ls -1t backups/site-*.db | head -1)"
  v "$N cópias · a mais recente é de $(date -r "$ULTIMO" '+%d/%m %H:%M')"
  a "as cópias estão NO MESMO DISCO do banco. Se o disco morrer, morrem juntas."
else
  x "nenhuma cópia em backups/ — rode: node ferramentas/backup.cjs"
fi

# 5. certificado
if [ -f "/etc/letsencrypt/live/$DOMINIO/fullchain.pem" ]; then
  FIM_="$(openssl x509 -enddate -noout -in "/etc/letsencrypt/live/$DOMINIO/fullchain.pem" | cut -d= -f2)"
  DIAS=$(( ($(date -d "$FIM_" +%s) - $(date +%s)) / 86400 ))
  if [ "$DIAS" -lt 15 ]; then x "certificado vence em $DIAS dias"; else v "certificado: $DIAS dias"; fi
fi

# 6. espaço
USO="$(df -h "$PROJETO" | awk 'NR==2{print $5}' | tr -d '%')"
[ "$USO" -gt 88 ] && x "disco em $USO% — o SQLite corrompe quando o disco enche" || v "disco em $USO%"

echo ""
