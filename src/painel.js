"use strict";
/* ==========================================================================
   A BASE DOS DOIS PAINÉIS

   `/admin` (dono do site) e `/restrito` (loja e atendimento) compartilham
   sessão, login e casca. São dois painéis e não um porque as perguntas são
   diferentes: no /admin se muda o SITE, no /restrito se toca o DIA — pedido
   que chegou, cliente para responder. Juntá-los faria quem atende passar o dia
   dentro da tela onde um clique errado despublica a home.

   SESSÃO EM MEMÓRIA, não em banco. O painel é usado por duas ou três pessoas;
   uma tabela de sessões traria limpeza de expiradas, índice e migração para
   resolver um problema que reiniciar o serviço já resolve. O efeito colateral
   — deploy derruba quem está logado — é aceitável num site desse porte e está
   escrito aqui para não virar surpresa.
   ========================================================================== */
const crypto = require("node:crypto");
const { Q, ajuste } = require("./db");
const { esc } = require("./layout");
const VERSAO = require("../package.json").version;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };
const SESSOES = new Map();
const DURACAO = 8 * 60 * 60 * 1000;     /* 8 horas: um dia de trabalho */

function gerarHash(senha) {
  const sal = crypto.randomBytes(16);
  const dk = crypto.scryptSync(String(senha), sal, SCRYPT.keylen, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${sal.toString("hex")}$${dk.toString("hex")}`;
}
function conferirSenha(senha, guardado) {
  if (!guardado || !String(guardado).startsWith("scrypt$")) return false;
  const [, N, r, p, salHex, dkHex] = String(guardado).split("$");
  const dk = crypto.scryptSync(String(senha), Buffer.from(salHex, "hex"), dkHex.length / 2,
    { N: Number(N), r: Number(r), p: Number(p) });
  const esperado = Buffer.from(dkHex, "hex");
  /* Comparação de tempo constante: `===` em hash vaza, pelo tempo de resposta,
     quantos bytes iniciais estavam certos. */
  return dk.length === esperado.length && crypto.timingSafeEqual(dk, esperado);
}

/* ------------------------------------------------- trava de força bruta

   TRÊS BALDES, e o do meio é o que quase saiu errado.

     · por IP (10)            — um atacante de um lugar só para em 10 chutes.
     · por CONTA + IP (5)     — a mesma pessoa errando a mesma conta.
     · por CONTA global (30)  — último recurso contra ataque distribuído.

   A primeira versão tinha um balde por CONTA com teto 5, sem o IP junto. A
   suíte encontrou o problema da pior forma possível: ela errou a senha do dono
   nove vezes para provar a trava, e DEPOIS não conseguiu mais entrar — a conta
   estava trancada por quinze minutos.

   O que a suíte encontrou não é chateação de teste: é uma NEGAÇÃO DE SERVIÇO.
   Quem soubesse o login do dono — e ele está escrito na tela de usuários —
   podia deixá-lo fora do próprio painel de propósito, de qualquer lugar do
   mundo, com cinco requisições.

   Amarrar a conta ao IP resolve: o atacante só tranca a si mesmo. O balde
   global continua existindo com teto alto, porque um botnet com trinta IPs
   diferentes é ataque de verdade e aí trancar é o certo. */
const tentativas = new Map();
function chaveOk(chave, teto) {
  const agora = Date.now();
  const b = tentativas.get(chave) || { n: 0, quando: agora };
  /* Meia-vida de 15 minutos: as tentativas antigas somem sozinhas. */
  b.n = b.n * Math.pow(0.5, (agora - b.quando) / (15 * 60000));
  b.quando = agora;
  tentativas.set(chave, b);
  if (tentativas.size > 3000) tentativas.clear();
  return b.n < teto;
}
function marcarErro(chave) {
  const b = tentativas.get(chave) || { n: 0, quando: Date.now() };
  b.n += 1; b.quando = Date.now();
  tentativas.set(chave, b);
}

function entrar(usuario, senha, ip) {
  const chaves = [
    ["ip:" + ip, 10],
    ["conta+ip:" + usuario + "|" + ip, 5],
    ["conta:" + usuario, 30],
  ];
  if (chaves.some(([k, teto]) => !chaveOk(k, teto))) {
    return { erro: "Muitas tentativas. Espere alguns minutos." };
  }
  const u = Q.um("SELECT * FROM usuarios WHERE usuario = ? AND ativo = 1", String(usuario || "").trim());
  /* Roda o scrypt MESMO SEM USUÁRIO, com um hash descartável: sem isso, o
     login inexistente responde na hora e o existente demora — e a diferença
     de tempo entrega quais logins existem. */
  const hash = u ? u.senha_hash : gerarHash("nao-existe-" + Math.random());
  const ok = conferirSenha(senha, hash);
  if (!u || !ok) {
    for (const [k] of chaves) marcarErro(k);
    return { erro: "Usuário ou senha inválidos." };
  }
  /* ACERTOU: limpa os baldes. Sem isto, quem errou quatro vezes, acertou na
     quinta e saiu, voltaria trancado meia hora depois — punido por um erro que
     já corrigiu. */
  for (const [k] of chaves) tentativas.delete(k);
  const id = crypto.randomBytes(24).toString("hex");
  SESSOES.set(id, { usuarioId: u.id, usuario: u.usuario, nome: u.nome, papel: u.papel, ate: Date.now() + DURACAO });
  return { id, usuario: u };
}
function sessaoDe(cookies, nome) {
  const id = cookies && cookies[nome];
  if (!id) return null;
  const s = SESSOES.get(id);
  if (!s) return null;
  if (s.ate < Date.now()) { SESSOES.delete(id); return null; }
  s.ate = Date.now() + DURACAO;          /* renova enquanto se usa */
  return s;
}
const sair = (cookies, nome) => { const id = cookies && cookies[nome]; if (id) SESSOES.delete(id); };

const cookieSessao = (nome, id) =>
  `${nome}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACAO / 1000}`;
const cookieFora = (nome) => `${nome}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

/* ------------------------------------------------------------- as telas */
function telaLogin(o) {
  return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.titulo)} — ${esc(ajuste("empresa"))}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/marca/favicon-32.png" type="image/png">
<link rel="stylesheet" href="/assets/css/painel.css?v=${VERSAO}">
</head><body class="entrar">
<main class="entrar__caixa">
  <img src="/assets/img/marca/simbolo.png" width="150" height="90" alt="Riacho Solar">
  <h1>${esc(o.titulo)}</h1>
  <p class="entrar__sub">${esc(o.subtitulo || "")}</p>
  ${o.erro ? `<div class="aviso aviso--erro">${esc(o.erro)}</div>` : ""}
  <form method="post" action="${esc(o.acao)}">
    <label class="campo"><span>Usuário</span>
      <input name="usuario" required autofocus autocomplete="username" value="${esc(o.usuario || "")}"></label>
    <label class="campo"><span>Senha</span>
      <input type="password" name="senha" required autocomplete="current-password"></label>
    <button class="btn" type="submit" style="width:100%">Entrar</button>
  </form>
  <p class="entrar__pe"><a href="/">← voltar ao site</a></p>
</main></body></html>`;
}

function casca(o) {
  const menu = o.menu.map((g) =>
    `<div class="menu__grupo">${esc(g[0])}</div>` +
    g[1].map(([href, nome]) =>
      `<a href="${href}"${o.aqui === href ? ' aria-current="page"' : ""}>${esc(nome)}</a>`).join("")
  ).join("");

  return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.titulo)} — ${esc(ajuste("empresa"))}</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/marca/favicon-32.png" type="image/png">
<link rel="stylesheet" href="/assets/css/painel.css?v=${VERSAO}">
</head><body>
<header class="pcabeca">
  <a class="pcabeca__marca" href="${esc(o.inicio)}">
    <img src="/assets/img/marca/simbolo.png" width="60" height="36" alt="">
    <b>${esc(o.painel)}</b></a>
  <span class="pcabeca__espaco"></span>
  <a class="btn btn--fino btn--vazio" href="/" target="_blank" rel="noopener">ver o site ↗</a>
  <span class="pcabeca__quem">${esc(o.sessao.nome || o.sessao.usuario)}
    <small>${esc(o.sessao.papel)}</small></span>
  <a class="btn btn--fino" href="${esc(o.sair)}">Sair</a>
</header>
<div class="pcorpo">
  <nav class="pmenu">${menu}<div class="pmenu__versao">v${VERSAO}</div></nav>
  <main class="pprincipal">
    ${o.aviso ? `<div class="aviso aviso--${esc(o.aviso.tipo)}">${esc(o.aviso.texto)}</div>` : ""}
    ${o.corpo}
  </main>
</div>
<script src="/assets/js/painel.js?v=${VERSAO}" defer></script>
</body></html>`;
}

/* Garante que existe UM administrador. A senha inicial não é fixa no código —
   ela é sorteada e IMPRESSA NO LOG do primeiro boot, e o painel obriga a
   trocá-la. Senha padrão em código é a porta que todo mundo esquece aberta. */
function garantirAdmin() {
  const n = Q.um("SELECT COUNT(*) c FROM usuarios WHERE papel = 'admin' AND ativo = 1").c;
  if (n > 0) return null;
  const senha = crypto.randomBytes(6).toString("base64url");
  Q.roda("INSERT INTO usuarios (usuario, nome, papel, senha_hash) VALUES (?,?,?,?)",
    "admin", "Administrador", "admin", gerarHash(senha));
  return senha;
}

module.exports = {
  gerarHash, conferirSenha, entrar, sessaoDe, sair,
  cookieSessao, cookieFora, telaLogin, casca, garantirAdmin, SESSOES,
};
