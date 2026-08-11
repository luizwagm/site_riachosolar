"use strict";
/* ==========================================================================
   O BANCO

   SQLite em arquivo, com `better-sqlite3`. Não é preguiça de não usar Postgres:
   este site tem um catálogo de dezenas de itens e pedidos de uma cidade do
   agreste. SQLite aguenta isso com folga, roda sem servidor, e o backup é
   copiar UM arquivo — que é a diferença entre ter backup e "ter backup".

   `better-sqlite3` e não o `node:sqlite` embutido: o embutido ainda imprime
   ExperimentalWarning a cada boot e sua API pode mudar. Os serviços irmãos
   deste servidor já rodam com o `better-sqlite3` há meses.

   WAL ligado: o backup consegue ler enquanto alguém compra. Sem ele, a cópia
   pega o arquivo no meio de uma escrita e nasce corrompida — um backup que só
   se descobre quebrado no dia em que se precisa dele.
   ========================================================================== */
const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const RAIZ = path.join(__dirname, "..");
const CAMINHO = process.env.BANCO || path.join(RAIZ, "dados", "site.db");

fs.mkdirSync(path.dirname(CAMINHO), { recursive: true });
const db = new Database(CAMINHO);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
/* NORMAL basta com WAL: em FULL cada compra espera o disco confirmar, e o
   ganho é sobreviver a uma queda de energia no meio do commit — cenário em que
   o WAL já recupera sozinho. */
db.pragma("synchronous = NORMAL");

db.exec(`
CREATE TABLE IF NOT EXISTS ajustes (
  chave  TEXT PRIMARY KEY,
  valor  TEXT NOT NULL DEFAULT ''
);

/* SEÇÕES — cada pedaço editável de cada página.
   Uma tabela só, com chave em texto ("home.arco.titulo"), e não uma coluna por
   texto: o dia em que o cliente pedir mais um parágrafo, isso é uma linha
   nova, não uma migração de esquema. */
CREATE TABLE IF NOT EXISTS textos (
  chave   TEXT PRIMARY KEY,
  valor   TEXT NOT NULL DEFAULT '',
  grupo   TEXT NOT NULL DEFAULT 'geral',   -- para agrupar no painel
  rotulo  TEXT NOT NULL DEFAULT '',        -- o nome que o cliente lê
  tipo    TEXT NOT NULL DEFAULT 'linha',   -- linha | texto | rico | imagem | numero
  ordem   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS produtos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  nome       TEXT NOT NULL,
  categoria  TEXT NOT NULL DEFAULT 'Geral',
  resumo     TEXT NOT NULL DEFAULT '',
  descricao  TEXT NOT NULL DEFAULT '',
  /* PREÇO EM CENTAVOS, inteiro. Ponto flutuante em dinheiro é como se ganha
     um centavo de diferença por pedido e se perde uma tarde conferindo. */
  preco      INTEGER NOT NULL DEFAULT 0,
  preco_de   INTEGER,                       -- preço "de" riscado; nulo = sem promoção
  unidade    TEXT NOT NULL DEFAULT 'un',
  estoque    INTEGER NOT NULL DEFAULT 0,
  peso_g     INTEGER NOT NULL DEFAULT 0,
  imagem     TEXT NOT NULL DEFAULT '',
  credito    TEXT NOT NULL DEFAULT '',      -- crédito da foto de banco
  destaque   INTEGER NOT NULL DEFAULT 0,
  ativo      INTEGER NOT NULL DEFAULT 1,
  ordem      INTEGER NOT NULL DEFAULT 0,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_produtos_ativo ON produtos(ativo, ordem);

CREATE TABLE IF NOT EXISTS materias (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  titulo     TEXT NOT NULL,
  resumo     TEXT NOT NULL DEFAULT '',
  corpo      TEXT NOT NULL DEFAULT '',
  imagem     TEXT NOT NULL DEFAULT '',
  credito    TEXT NOT NULL DEFAULT '',
  autor      TEXT NOT NULL DEFAULT 'Riacho Solar',
  publicado  INTEGER NOT NULL DEFAULT 1,
  data       TEXT NOT NULL DEFAULT (date('now')),
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pedidos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo      TEXT NOT NULL UNIQUE,
  nome        TEXT NOT NULL,
  email       TEXT NOT NULL DEFAULT '',
  telefone    TEXT NOT NULL DEFAULT '',
  documento   TEXT NOT NULL DEFAULT '',
  cep         TEXT NOT NULL DEFAULT '',
  endereco    TEXT NOT NULL DEFAULT '',
  cidade      TEXT NOT NULL DEFAULT '',
  uf          TEXT NOT NULL DEFAULT '',
  pagamento   TEXT NOT NULL DEFAULT 'pix',
  frete       INTEGER NOT NULL DEFAULT 0,
  total       INTEGER NOT NULL DEFAULT 0,
  situacao    TEXT NOT NULL DEFAULT 'novo',   -- novo|pago|separado|enviado|entregue|cancelado
  observacao  TEXT NOT NULL DEFAULT '',
  criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_pedidos_situacao ON pedidos(situacao, criado_em DESC);

CREATE TABLE IF NOT EXISTS pedido_itens (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id   INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  produto_id  INTEGER REFERENCES produtos(id),
  /* Nome e preço COPIADOS no momento da compra. Ler do produto na hora de
     imprimir a nota faria o pedido de março mudar de valor quando o preço
     subisse em abril. */
  nome        TEXT NOT NULL,
  preco       INTEGER NOT NULL,
  quantidade  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_itens_pedido ON pedido_itens(pedido_id);

/* CONTATOS — orçamento, simulação e formulário. Uma tabela só, com a coluna
   "origem", porque a pergunta que o atendimento faz é sempre "quem me procurou
   hoje", e não "quem me procurou hoje pelo formulário X".
   (Sem crase neste comentário: ele mora DENTRO de um template literal, e uma
   crase aqui fecha a string do JavaScript no meio do SQL.) */
CREATE TABLE IF NOT EXISTS contatos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  origem     TEXT NOT NULL DEFAULT 'contato',  -- contato|orcamento|simulador
  nome       TEXT NOT NULL,
  email      TEXT NOT NULL DEFAULT '',
  telefone   TEXT NOT NULL DEFAULT '',
  cidade     TEXT NOT NULL DEFAULT '',
  tipo       TEXT NOT NULL DEFAULT '',         -- residencial|comercial|rural|industrial
  conta      INTEGER NOT NULL DEFAULT 0,       -- conta de luz em centavos
  mensagem   TEXT NOT NULL DEFAULT '',
  simulacao  TEXT NOT NULL DEFAULT '',         -- JSON do que a pessoa viu na tela
  situacao   TEXT NOT NULL DEFAULT 'novo',     -- novo|atendendo|proposta|fechado|perdido
  anotacao   TEXT NOT NULL DEFAULT '',
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS ix_contatos_situacao ON contatos(situacao, criado_em DESC);

CREATE TABLE IF NOT EXISTS usuarios (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario     TEXT NOT NULL UNIQUE,
  nome        TEXT NOT NULL DEFAULT '',
  papel       TEXT NOT NULL DEFAULT 'atendente',  -- admin|atendente
  senha_hash  TEXT NOT NULL,
  ativo       INTEGER NOT NULL DEFAULT 1,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);

/* Uma linha por acesso ÚNICO por dia e por caminho. Não é analytics: é a
   resposta para "o site recebeu visita depois que anunciamos?", sem cookie,
   sem terceiro e sem consentimento a pedir. O IP é guardado em HASH — serve
   para contar visitantes distintos e não identifica ninguém. */
CREATE TABLE IF NOT EXISTS acessos (
  dia      TEXT NOT NULL,
  caminho  TEXT NOT NULL,
  ip_hash  TEXT NOT NULL,
  vezes    INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (dia, caminho, ip_hash)
);
`);

/* ---------------------------------------------------------------- atalhos */
const Q = {
  todos: (sql, ...a) => db.prepare(sql).all(...a),
  um: (sql, ...a) => db.prepare(sql).get(...a),
  roda: (sql, ...a) => db.prepare(sql).run(...a),
  tx: (fn) => db.transaction(fn),
  db,
};

/* ------------------------------------------------------- textos e ajustes */
const cacheTextos = new Map();
let cacheValido = false;

function carregarTextos() {
  cacheTextos.clear();
  for (const t of Q.todos("SELECT chave, valor FROM textos")) cacheTextos.set(t.chave, t.valor);
  cacheValido = true;
}
/* O cache existe porque uma página desenha ~60 textos e ir ao banco 60 vezes
   por requisição é desperdício puro. Ele é invalidado na escrita, não por
   tempo: por tempo, o cliente salva no painel e não vê a mudança, conclui que
   não salvou, e salva de novo. */
function txt(chave, padrao) {
  if (!cacheValido) carregarTextos();
  const v = cacheTextos.get(chave);
  return v === undefined || v === "" ? (padrao === undefined ? "" : padrao) : v;
}
function gravarTexto(chave, valor) {
  Q.roda(
    "INSERT INTO textos (chave, valor) VALUES (?, ?) " +
    "ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", chave, String(valor ?? ""));
  cacheValido = false;
}
function ajuste(chave, padrao) {
  const r = Q.um("SELECT valor FROM ajustes WHERE chave = ?", chave);
  return r && r.valor !== "" ? r.valor : (padrao === undefined ? "" : padrao);
}
function gravarAjuste(chave, valor) {
  Q.roda(
    "INSERT INTO ajustes (chave, valor) VALUES (?, ?) " +
    "ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", chave, String(valor ?? ""));
}

module.exports = { db, Q, txt, gravarTexto, ajuste, gravarAjuste, carregarTextos, CAMINHO };
