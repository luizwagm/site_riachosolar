#!/bin/bash
# ==========================================================================
#  Cria o site no nginx e emite o certificado.
#  RODA COMO ROOT, uma vez, no servidor:
#      sudo bash nginx/criar_site.sh
#
#  Faz: bloco do nginx -> teste -> recarga -> certificado -> recarga.
#  Nesta ordem porque o certbot precisa do bloco no ar para validar o dominio.
# ==========================================================================
set -euo pipefail

DOMINIO="${1:-riachosolar.projetos.luizaugust.me}"
PORTA="${2:-5196}"
EMAIL="${3:-luizwagm@gmail.com}"
ALVO="/etc/nginx/sites-available/$DOMINIO"

[ "$(id -u)" = "0" ] || { echo "rode como root"; exit 1; }

echo "==> bloco do nginx para $DOMINIO -> 127.0.0.1:$PORTA"

# --------------------------------------------------------------- HTTP/2
# A diretiva `http2 on;` só existe a partir do nginx 1.25.1. Antes disso, o
# HTTP/2 é ligado como parâmetro do `listen`. Escrever a forma nova num nginx
# antigo dá "unknown directive http2" e REPROVA A CONFIGURAÇÃO INTEIRA — não só
# a deste site.
#
# Não dá para escolher uma das duas e viver com o aviso: a antiga é apenas
# depreciada na nova (funciona), mas a nova é ERRO FATAL na antiga. Então a
# versão é lida e a linha certa é escrita.
VERSAO_NGINX="$(nginx -v 2>&1 | sed -n 's|.*nginx/\([0-9.]*\).*|\1|p')"
if [ "$(printf '%s\n1.25.1\n' "$VERSAO_NGINX" | sort -V | head -1)" = "1.25.1" ]; then
  LINHA_HTTP2="    http2 on;"
  echo "    nginx $VERSAO_NGINX — usando 'http2 on;'"
else
  LINHA_HTTP2=""
  LISTEN_443="listen 443 ssl http2;"
  echo "    nginx $VERSAO_NGINX — usando 'listen 443 ssl http2;' (forma antiga)"
fi
: "${LISTEN_443:=listen 443 ssl;}"

# O mapa de limites vive FORA do server{} (precisa de contexto http). Se ja
# existir, nao duplica: `limit_req_zone` repetida faz o nginx recusar a config.
if [ ! -f /etc/nginx/conf.d/riachosolar-limites.conf ]; then
  cat > /etc/nginx/conf.d/riachosolar-limites.conf <<'LIM'
# Dois baldes com nomes proprios: um para o site (generoso) e um para os
# formularios e o login (apertado). Um balde so obrigaria a escolher entre
# deixar o site lento ou deixar o login exposto.
limit_req_zone $binary_remote_addr zone=rs_site:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=rs_form:10m rate=1r/s;
LIM
fi

cat > "$ALVO" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;
    # O certbot troca isto por um redirecionamento para HTTPS.
    location /.well-known/acme-challenge/ { root /var/www/html; }
    location / { return 301 https://\$host\$request_uri; }
}

server {
    $LISTEN_443
    listen [::]:443 ssl;
$LINHA_HTTP2
    server_name $DOMINIO;

    # Preenchidos pelo certbot.
    ssl_certificate     /etc/letsencrypt/live/$DOMINIO/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMINIO/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    # Este e um SUBDOMINIO DE TRABALHO. Sem HSTS de propósito: sob
    # *.projetos.luizaugust.me o navegador guarda a regra para o dominio pai e
    # passa a recusar http:// em TODOS os projetos irmaos. Ja me custou uma
    # tarde. O HSTS entra quando o site for para riachosolar.com.br.
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    client_max_body_size 4m;
    gzip on;
    gzip_vary on;
    gzip_min_length 512;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml application/xml;

    access_log /var/log/nginx/$DOMINIO.access.log;
    error_log  /var/log/nginx/$DOMINIO.error.log;

    # Formularios e login: um por segundo, com folga de 5.
    location ~ ^/(contato|simulador|checkout|carrinho|admin|restrito)/ {
        limit_req zone=rs_form burst=5 nodelay;
        proxy_pass http://127.0.0.1:$PORTA;
        include /etc/nginx/proxy_params;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location / {
        limit_req zone=rs_site burst=60 nodelay;
        proxy_pass http://127.0.0.1:$PORTA;
        include /etc/nginx/proxy_params;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
    }
}
NGINX

# LIGA O LINK E DESFAZ SE NAO PASSAR.
#
# A primeira versao criava o link e so entao rodava o `nginx -t`. Quando o teste
# reprovava, o `set -e` matava o script e o link QUEBRADO ficava la — dali em
# diante, QUALQUER `nginx -t` do servidor falhava, inclusive o do deploy dos
# outros sites. Um erro neste projeto travava a entrega de todos os vizinhos.
#
# Aconteceu de verdade na primeira instalacao, por causa do `http2 on;`.
ln -sf "$ALVO" "/etc/nginx/sites-enabled/$DOMINIO"
if ! nginx -t; then
  rm -f "/etc/nginx/sites-enabled/$DOMINIO"
  echo ""
  echo "A configuracao nao passou no teste. DESLIGUEI este site para nao deixar"
  echo "o nginx do servidor inteiro reprovando — os outros projetos continuam"
  echo "podendo recarregar. O arquivo com defeito ficou em:"
  echo "    $ALVO"
  exit 1
fi

# `nginx -t` valida a SINTAXE; `nginx -T` mostra a config que o nginx REALMENTE
# carregou. Ja tive bloco aprovado pelo -t que o nginx nem leu, porque o link
# em sites-enabled apontava para o lugar errado.
if ! nginx -T 2>/dev/null | grep -q "server_name $DOMINIO"; then
  echo "ATENCAO: o nginx passou no teste mas NAO carregou $DOMINIO."
  echo "Confira o link em /etc/nginx/sites-enabled/."
  exit 1
fi
systemctl reload nginx
echo "==> bloco no ar (HTTP)"

echo "==> certificado"
certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos -m "$EMAIL" --redirect
systemctl reload nginx

echo ""
echo "==> pronto: https://$DOMINIO"
echo "    Falta ainda, uma vez:"
echo "      sudo cp nginx/riachosolar.service /etc/systemd/system/"
echo "      sudo systemctl daemon-reload && sudo systemctl enable --now riachosolar"
echo "      sudo cp ci/sudoers-riachosolar /etc/sudoers.d/riachosolar && sudo chmod 440 /etc/sudoers.d/riachosolar"
