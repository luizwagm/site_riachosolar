# Riacho Solar

Site institucional, loja com checkout e dois painéis. Energia solar em Riacho
das Almas/PE, atendendo o Brasil.

> **A loja saiu da vitrine na 1.1.0** — não do site. Ela deixou de aparecer no
> menu, no rodapé e na home, e continua funcionando em `/loja/`, `/carrinho/` e
> `/checkout/`: quem tem o endereço salvo, ou um link que a Riacho mandar,
> compra igual. Os produtos e os pedidos seguem em `/admin` e `/restrito`.
> Para trazê-la de volta, é reverter um commit.

- **Site:** `/` — home, serviços, simulador, feed, empresa, contato
- **Painel do site:** `/admin` — textos, produtos, feed, configuração
- **Atendimento:** `/restrito` — pedidos, contatos, estoque, relatório
- **Porta:** 5196 · **Serviço:** `riachosolar` · **Banco:** `dados/site.db` (SQLite)

A ideia que organiza o design está em **[IDENTIDADE.md](IDENTIDADE.md)**. Leia
antes de mexer no visual — cada escolha tem um motivo escrito, e desfazer sem
saber o motivo costuma custar mais que refazer.

---

## Rodar na máquina

```sh
npm install
npm run logo        # recorta o logotipo do cliente e gera favicons e OG
npm run imagens     # baixa as fotos de banco livre (Openverse)
npm run semear      # cria o banco, os textos, os 6 produtos e as 3 matérias
npm start           # http://127.0.0.1:5196
```

O `semear` imprime a senha do primeiro administrador **uma vez**. Ela é
sorteada, não fixa no código. Guarde-a e troque em `/admin/usuarios/`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm start` | sobe o servidor |
| `npm test` | 92 checagens do site + 48 dos painéis, contra banco descartável |
| `npm run semear` | acrescenta o que falta sem sobrescrever o que o cliente editou |
| `npm run imagens` | baixa as fotos que faltam (`-- --forcar` rebaixa tudo) |
| `npm run logo` | refaz símbolo, favicons e imagem de compartilhamento |
| `npm run backup` | cópia do banco em `backups/`, com o site em uso |

## Instalar no servidor (uma vez)

> **Crie `dados/` e `backups/` antes de ligar o serviço.** As duas estão no
> `.gitignore`, então não vêm no clone — e sob `ProtectSystem=strict` o serviço
> não consegue criá-las: o disco está somente-leitura e só elas são exceção.
> Sem elas o serviço morre com `226/NAMESPACE`, código que não diz nada sobre
> pasta faltando. O `deploy.sh` já cria as duas; é só a primeira instalação que
> precisa disso à mão.

```sh
sudo bash nginx/criar_site.sh riachosolar.projetos.luizaugust.me 5196
sudo cp nginx/riachosolar.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now riachosolar
sudo cp ci/sudoers-riachosolar /etc/sudoers.d/riachosolar
sudo chmod 440 /etc/sudoers.d/riachosolar && sudo visudo -c
```

## Entrega automática

`git push` na `main` → o GitHub Actions prova e entrega. O que ele faz está em
`.github/workflows/deploy.yml`; o que roda no servidor está em `deploy.sh`.

**Três segredos** no repositório do GitHub:

| Segredo | O que é |
|---|---|
| `SSH_CHAVE_ENTREGA` | a chave privada ed25519 **exclusiva deste projeto** |
| `SSH_HOST_CONHECIDO` | saída de `ssh-keyscan -t ed25519 <servidor>` |
| `SSH_DESTINO` | `deploy@<servidor>` |

No servidor, a chave pública entra em `~deploy/.ssh/authorized_keys` **presa ao
script**:

```
restrict,command="/bin/bash /var/www/projetos/Riacho-Solar/ci/entregar.sh" ssh-ed25519 AAAA... entrega-riachosolar
```

`restrict` tira shell, túnel, PTY e encaminhamento. Se a chave vazar, o máximo
que ela faz é reentregar este site.

> **`/bin/bash` na frente do caminho, e não o script sozinho.** Sem isso o SSH
> executa o arquivo direto e depende do bit de execução; quando ele falta — e
> falta toda vez que o repositório passa por uma máquina Windows — a resposta é
> `Permission denied` com código 126, que não diz nada sobre permissão de
> arquivo. Com o `bash` na frente, o modo do arquivo deixa de importar.

> **Antes de ligar a chave de verdade**, prenda-a a `command="/bin/echo teste"`
> e confirme que `ssh ... "cat /etc/shadow"` responde `teste`. Testar direto
> com o script real dispara um deploy — já aconteceu duas vezes num site com
> cliente em cima.

## Quando algo dá errado

```sh
bash verificar.sh
```

Responde, em ordem: o serviço está de pé, o site responde por dentro, responde
por fora, o banco está íntegro, há backup, o certificado vence quando, e o
disco está cheio.

Se o deploy falhar, ele **volta sozinho** para a versão anterior e religa. O
site não fica fora do ar por entrega ruim.

---

## O que ainda depende do cliente

1. **Fotos próprias.** As atuais são de banco livre (Openverse, licença
   comercial) e servem de lugar-guardado. Algumas são aproximadas — a do
   depósito e a do inversor, sobretudo. Foto de obra da Riacho vale mais que
   qualquer banco de imagem, e o crédito embaixo delas some quando forem trocadas.
2. **Telefone e WhatsApp de verdade** — hoje está `(81) 90000-0000` em
   `/admin/empresa/`.
3. **Preços.** Os seis produtos têm valores de referência de mercado, não
   cotação da Riacho. Ajuste em `/admin/produtos/`.
4. **Tarifa por kWh** em `/admin/calculo/` — ela alimenta o simulador e muda
   todo ano.
5. **Os quatro diferenciais** da home foram escritos por mim a partir do
   negócio. Confira se todos são verdade antes de publicar: eles são promessa,
   não texto de enfeite.

## O que não tem, e por quê

- **Envio de arquivo pelo painel.** Aceitar upload é a porta mais explorada em
  site pequeno. As imagens entram por `assets/img/banco/` no servidor. Se
  precisar, ligo com verificação de tipo real e pasta sem execução.
- **Pagamento online de verdade.** O checkout registra o pedido e a Riacho
  confirma por WhatsApp antes de qualquer cobrança. Ligar PIX automático ou
  cartão exige credencial de adquirente e muda a responsabilidade fiscal —
  decisão do cliente, não minha.
- **Backup fora do servidor.** As cópias ficam no mesmo disco. Se o disco
  morrer, morrem juntas. Baixe pelo painel de vez em quando, ou peça o envio
  automático para fora.
