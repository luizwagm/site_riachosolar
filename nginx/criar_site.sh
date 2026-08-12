#!/bin/bash
# ==========================================================================
#  Cria o site no nginx e emite o certificado.
#  RODA COMO ROOT, uma vez, no servidor:
#      sudo bash nginx/criar_site.sh
#
#  A ORDEM É O ASSUNTO DESTE ARQUIVO.
#
#  A primeira versão escrevia o bloco HTTPS completo — com `ssl_certificate`
#  apontando para arquivos que ainda não existiam — e só depois chamava o
#  certbot. O nginx recusava a configuração antes disso:
#
#      cannot load certificate ".../fullchain.pem": No such file or directory
#
#  E o certbot, que criaria o arquivo, estava DEPOIS do teste que falhava. Um
#  impasse: o certificado precisa do bloco no ar, e o bloco não sobe sem o
#  certificado.
#
#  O jeito certo é o inverso: sobe SÓ a porta 80, com o proxy e o desafio ACME
#  já funcionando; deixa o certbot emitir o certificado E escrever o bloco 443
#  sozinho (é o que o plugin --nginx faz); e só então liga o HTTP/2 por cima,
#  com teste e volta atrás.
# ==========================================================================
set -euo pipefail

DOMINIO="${1:-riachosolar.projetos.luizaugust.me}"
PORTA="${2:-5196}"
EMAIL="${3:-luizwagm@gmail.com}"
ALVO="/etc/nginx/sites-available/$DOMINIO"
LINK="/etc/nginx/sites-enabled/$DOMINIO"

[ "$(id -u)" = "0" ] || { echo "rode como root"; exit 1; }

# Testa a configuração e, se reprovar, DESLIGA este site.
# Sem isto, um bloco com defeito fica em sites-enabled e faz qualquer `nginx -t`
# do servidor falhar — inclusive o do deploy dos outros projetos. Um erro aqui
# travava a entrega de todos os vizinhos.
testar_ou_desligar() {
  if ! nginx -t; then
    rm -f "$LINK"
    echo ""
    echo "A configuracao nao passou. DESLIGUEI este site para nao deixar o nginx"
    echo "do servidor inteiro reprovando. O arquivo ficou em: $ALVO"
    exit 1
  fi
}

echo "==> 1/4  bloco HTTP (porta 80) para $DOMINIO -> 127.0.0.1:$PORTA"

# Os baldes de limite moram FORA do server{} (precisam de contexto http). Se já
# existirem, não duplica: `limit_req_zone` repetida faz o nginx recusar tudo.
if [ ! -f /etc/nginx/conf.d/riachosolar-limites.conf ]; then
  cat > /etc/nginx/conf.d/riachosolar-limites.conf <<'LIM'
# Dois baldes com nomes proprios: um para o site (generoso) e um para os
# formularios e o login (apertado). Um balde so obrigaria a escolher entre
# deixar o site lento ou deixar o login exposto.
limit_req_zone $binary_remote_addr zone=rs_site:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=rs_form:10m rate=1r/s;
LIM
fi

# SÓ A PORTA 80 por enquanto. O certbot acrescenta o 443 depois.
cat > "$ALVO" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;

    # O desafio do Let's Encrypt precisa ser servido em arquivo, nao pelo proxy.
    location /.well-known/acme-challenge/ { root /var/www/html; }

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

mkdir -p /var/www/html
ln -sf "$ALVO" "$LINK"
testar_ou_desligar
systemctl reload nginx
echo "    no ar em http://$DOMINIO"

echo "==> 2/4  conferindo se o dominio chega aqui"
# Sem isto, o certbot falha com uma mensagem sobre "challenge" que nao diz que o
# problema e o DNS. Perguntar antes economiza a caçada.
IP_LOCAL="$(curl -s --max-time 6 https://api.ipify.org || true)"
IP_DOMINIO="$(getent hosts "$DOMINIO" | awk '{print $1}' | head -1 || true)"
if [ -n "$IP_LOCAL" ] && [ -n "$IP_DOMINIO" ] && [ "$IP_LOCAL" != "$IP_DOMINIO" ]; then
  echo "    ATENCAO: $DOMINIO aponta para $IP_DOMINIO e este servidor e $IP_LOCAL."
  echo "    O certbot vai falhar. Corrija o DNS e rode de novo."
  exit 1
fi
echo "    ok"

echo "==> 3/4  certificado"
# O plugin --nginx faz duas coisas: emite o certificado E reescreve este arquivo
# acrescentando o server{} da 443 com as linhas de certificado e o redirecionamento
# do 80 para o 443. Por isso o bloco 443 nao e escrito a mao aqui.
certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos -m "$EMAIL" --redirect
testar_ou_desligar
systemctl reload nginx
echo "    https no ar"

echo "==> 4/4  HTTP/2"
# Feito por ultimo e com volta atras: HTTP/2 e ganho de desempenho, nao
# requisito. Se a versao do nginx nao aceitar a forma escrita, o site continua
# no ar em HTTP/1.1 em vez de sair do ar por um detalhe de sintaxe.
VERSAO_NGINX="$(nginx -v 2>&1 | sed -n 's|.*nginx/\([0-9.]*\).*|\1|p')"
cp "$ALVO" "$ALVO.antes-http2"
if [ "$(printf '%s\n1.25.1\n' "$VERSAO_NGINX" | sort -V | head -1)" = "1.25.1" ]; then
  # 1.25.1+: diretiva propria, uma vez por server{} que escuta 443.
  sed -i '/listen 443 ssl;/a\    http2 on;' "$ALVO"
  echo "    nginx $VERSAO_NGINX — 'http2 on;'"
else
  # Antes disso: parametro do listen. `http2 on;` aqui e erro fatal.
  sed -i 's/listen 443 ssl;/listen 443 ssl http2;/' "$ALVO"
  sed -i 's/listen \[::\]:443 ssl;/listen [::]:443 ssl http2;/' "$ALVO"
  echo "    nginx $VERSAO_NGINX — 'listen 443 ssl http2;'"
fi
if nginx -t 2>/dev/null; then
  systemctl reload nginx
  rm -f "$ALVO.antes-http2"
  echo "    ligado"
else
  mv "$ALVO.antes-http2" "$ALVO"
  nginx -t >/dev/null 2>&1 && systemctl reload nginx
  echo "    NAO deu para ligar o HTTP/2 nesta versao — desfiz. O site segue no ar."
fi

# `nginx -t` valida a SINTAXE; `nginx -T` mostra o que o nginx REALMENTE
# carregou. Ja tive bloco aprovado pelo -t que o nginx nem leu, porque o link
# apontava para o lugar errado.
if ! nginx -T 2>/dev/null | grep -q "server_name $DOMINIO"; then
  echo "ATENCAO: passou no teste mas o nginx NAO carregou $DOMINIO."
  exit 1
fi

echo ""
echo "==> pronto: https://$DOMINIO"
echo "    Falta ainda, uma vez:"
echo "      sudo cp nginx/riachosolar.service /etc/systemd/system/"
echo "      sudo systemctl daemon-reload && sudo systemctl enable --now riachosolar"
echo "      sudo cp ci/sudoers-riachosolar /etc/sudoers.d/riachosolar && sudo chmod 440 /etc/sudoers.d/riachosolar"
