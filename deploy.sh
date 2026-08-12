#!/bin/sh
# ==========================================================================
#  Riacho Solar — entrega
#
#  Roda no servidor, como o usuário `deploy` (NÃO como root). É chamado à mão
#  ou pelo GitHub Actions, através de `ci/entregar.sh`.
#
#  A ORDEM IMPORTA e não é arbitrária:
#    1. guarda o banco ANTES de qualquer coisa;
#    2. traz o código;
#    3. instala dependências;
#    4. semeia o que faltar (nunca sobrescreve o que o cliente editou);
#    5. religa o serviço;
#    6. CONFERE se subiu — e volta atrás se não subiu.
#
#  O passo 6 é o que separa "deploy" de "torcida". Sem ele, um erro de sintaxe
#  derruba o site e ninguém fica sabendo até um cliente ligar.
# ==========================================================================
set -eu

PROJETO="/var/www/projetos/Riacho-Solar"
SERVICO="riachosolar"
PORTA="5196"
BACKUP_DIR="$PROJETO/backups"
GUARDAR=20

v() { printf '\033[32m%s\033[0m\n' "$*"; }
a() { printf '\033[33m%s\033[0m\n' "$*"; }
e() { printf '\033[31m%s\033[0m\n' "$*"; }
t() { printf '\033[36m%s\033[0m\n' "$*"; }

cd "$PROJETO"

# ---------------------------------------------------------------- 0. quem sou
# `systemctl` como root é direto; como `deploy` passa por uma regra estreita de
# sudoers que permite SÓ este serviço e SÓ estas ações.
if [ "$(id -u)" = "0" ]; then
  SC="systemctl"
else
  SC="sudo -n systemctl"
  # A sonda usa `is-active`, que ESTÁ na lista do sudoers — e mede pela SAÍDA,
  # não pelo código de retorno: `is-active` devolve 3 quando o serviço está
  # parado, e isso não é falta de permissão. Já reprovei um deploy bom por
  # confundir as duas coisas.
  if [ -z "$(sudo -n systemctl is-active "$SERVICO" 2>/dev/null)" ]; then
    e "PAREI: preciso de 'systemctl' sem senha para o serviço $SERVICO."
    e "Instale a regra: sudo cp ci/sudoers-$SERVICO /etc/sudoers.d/$SERVICO"
    e "                 sudo chmod 440 /etc/sudoers.d/$SERVICO"
    exit 1
  fi
fi

t "1/7  Cópia do banco antes de mexer"
# As DUAS pastas, e antes de tudo. Elas estão no .gitignore, então não vêm no
# clone — e sob `ProtectSystem=strict` o serviço não consegue criá-las sozinho:
# o disco inteiro está somente-leitura e só estes caminhos são exceção. Criar
# aqui, como `deploy` e fora da caixa de areia, é o que faz a exceção existir.
mkdir -p dados "$BACKUP_DIR"
if [ -f dados/site.db ]; then
  CARIMBO="$(date +%Y%m%d-%H%M%S)"
  # `.backup` do sqlite3 e não `cp`: com o WAL ligado, copiar o arquivo no meio
  # de uma escrita produz um banco que abre e está corrompido — o pior tipo de
  # backup, porque parece que existe.
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 dados/site.db ".backup '$BACKUP_DIR/site-$CARIMBO.db'"
  else
    cp dados/site.db "$BACKUP_DIR/site-$CARIMBO.db"
    a "     sqlite3 não instalado — usei cp (menos seguro com o site em uso)"
  fi
  v "     $BACKUP_DIR/site-$CARIMBO.db"
  # Mantém as últimas N e apaga o resto.
  ls -1t "$BACKUP_DIR"/site-*.db 2>/dev/null | tail -n +$((GUARDAR + 1)) | while read -r f; do rm -f "$f"; done
else
  a "     ainda não há banco — primeira subida"
fi

t "2/7  Trazendo o código"
git fetch --quiet origin main
ANTES="$(git rev-parse HEAD)"
git reset --hard --quiet origin/main
DEPOIS="$(git rev-parse HEAD)"
if [ "$ANTES" = "$DEPOIS" ]; then
  a "     já estava em $(git rev-parse --short HEAD) — nada novo"
else
  v "     $(git rev-parse --short "$ANTES") → $(git rev-parse --short "$DEPOIS")"
  git --no-pager log --oneline "$ANTES..$DEPOIS" | sed 's/^/       /'
fi

t "3/7  Dependências"
if [ -f package-lock.json ]; then
  npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || npm install --omit=dev --no-audit --no-fund >/dev/null 2>&1
else
  npm install --omit=dev --no-audit --no-fund >/dev/null 2>&1
fi
v "     ok"

t "4/7  Recorte do logotipo e semente"
# O recorte só roda se o logo mudou ou se a saída não existe: ele lê e escreve
# alguns megabytes e não precisa acontecer em toda entrega.
if [ ! -f assets/img/marca/simbolo.png ] || [ assets/img/logo.png -nt assets/img/marca/simbolo.png ]; then
  node ferramentas/recortar-logo.cjs >/dev/null && v "     logotipo recortado"
else
  a "     logotipo já recortado"
fi
node ferramentas/semear.cjs | sed 's/^/     /'

t "5/7  Religando $SERVICO"
$SC restart "$SERVICO"

t "6/7  Conferindo se subiu"
OK=0
i=0
while [ $i -lt 25 ]; do
  CODIGO="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$PORTA/saude" || true)"
  if [ "$CODIGO" = "200" ]; then OK=1; break; fi
  i=$((i + 1))
  sleep 1
done

if [ "$OK" != "1" ]; then
  e "     /saude não respondeu 200 em 25 segundos."
  e "     Últimas linhas do serviço:"
  $SC status "$SERVICO" --no-pager -n 20 2>&1 | sed 's/^/       /' || true
  e ""
  e "     VOLTANDO para $(git rev-parse --short "$ANTES")"
  git reset --hard --quiet "$ANTES"
  npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || true
  $SC restart "$SERVICO"
  sleep 3
  if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$PORTA/saude" || true)" = "200" ]; then
    a "     o site voltou na versão anterior. A entrega FALHOU, mas nada ficou fora do ar."
  else
    e "     o site NÃO voltou. Entre no servidor: journalctl -u $SERVICO -n 60"
  fi
  exit 1
fi
v "     /saude respondeu 200"

t "7/7  Conferindo as páginas principais"
FALHOU=0
for P in / /servicos/ /simulador/ /loja/ /feed/ /contato/ /sitemap.xml /robots.txt; do
  C="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$PORTA$P" || true)"
  # 503 é o esperado quando o site está marcado "em construção" pelo painel —
  # e isso é estado desejado, não falha.
  if [ "$C" = "200" ] || [ "$C" = "503" ]; then
    printf '     \033[32m%s\033[0m %s\n' "$C" "$P"
  else
    printf '     \033[31m%s\033[0m %s\n' "$C" "$P"
    FALHOU=1
  fi
done
[ "$FALHOU" = "0" ] || { e "Alguma página não respondeu. O serviço está no ar; confira o log."; exit 1; }

echo ""
v "Entregue: $(git rev-parse --short HEAD) — v$(node -p "require('./package.json').version")"
echo ""
