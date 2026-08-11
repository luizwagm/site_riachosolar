"use strict";
/* ==========================================================================
   RIACHO SOLAR — servidor

   Node puro, sem framework. O site tem umas quinze rotas; um framework aqui
   traria mais superfície de atualização de segurança do que economia de
   código.

   AS PÁGINAS SÃO GERADAS A CADA PEDIDO, a partir do banco. Não há arquivo HTML
   para o painel reescrever, e por isso "editou no admin, apareceu no site" é
   consequência da arquitetura e não de um passo de publicação que alguém pode
   esquecer de rodar.
   ========================================================================== */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { URL } = require("node:url");

const { Q, txt, ajuste, CAMINHO } = require("./src/db");
const Paginas = require("./src/paginas");
const Loja = require("./src/loja");
const Feed = require("./src/feed");
const Admin = require("./src/admin");
const Restrito = require("./src/restrito");
const Simulador = require("./assets/js/simulador.js");
const VERSAO = require("./package.json").version;

const PORTA = Number(process.env.PORT) || 5196;
const HOST = process.env.HOST || "127.0.0.1";
const RAIZ = __dirname;

/* ------------------------------------------------------------- utilitários */
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".woff2": "font/woff2",
};

/* AUTORIZA POR LUGAR, NÃO POR EXTENSÃO.
   Já entreguei um site em que `GET /server.js` respondia 200 porque a lista de
   permitidos era por extensão e `.js` precisava passar para o script do site.
   Aqui o que passa é: qualquer coisa dentro de `assets/`, e uma lista curta na
   raiz. O código-fonte não está em nenhum dos dois. */
const RAIZ_PUBLICA = new Set(["manifest.webmanifest", "favicon.ico", "robots.txt", "sitemap.xml"]);
function arquivoPermitido(rel) {
  const partes = rel.split(/[\\/]+/).filter(Boolean).map((p) => p.toLowerCase());
  if (!partes.length || partes.some((p) => p.startsWith("."))) return false;
  if (!Object.prototype.hasOwnProperty.call(TIPOS, path.extname(rel).toLowerCase())) return false;
  if (partes[0] === "assets") return true;
  return partes.length === 1 && RAIZ_PUBLICA.has(partes[0]);
}

function cookiesDe(req) {
  const out = {};
  for (const p of String(req.headers.cookie || "").split(";")) {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  }
  return out;
}

function lerCorpo(req, limite) {
  return new Promise((resolve, reject) => {
    const max = limite || 64 * 1024;
    let tam = 0;
    const partes = [];
    req.on("data", (c) => {
      tam += c.length;
      /* Corta ANTES de acumular: sem este teto, um POST de 2 GB derruba o
         processo por memória, e derrubar o processo é o ataque mais barato
         que existe. */
      if (tam > max) { req.destroy(); reject(new Error("corpo grande demais")); return; }
      partes.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(partes).toString("utf8")));
    req.on("error", reject);
  });
}
function form(texto) {
  const o = {};
  for (const [k, v] of new URLSearchParams(texto)) o[k] = v;
  return o;
}
const moeda = (s) => {
  /* "1.234,56" e "1234.56" e "1234" viram 1234.56 / 1234. Aceitar os três é o
     mínimo: a pessoa digita como está acostumada, não como o código quer. */
  const t = String(s || "").trim().replace(/[^\d,.-]/g, "");
  if (!t) return 0;
  const n = t.lastIndexOf(",") > t.lastIndexOf(".")
    ? t.replace(/\./g, "").replace(",", ".")
    : t.replace(/,/g, "");
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
};

function responder(res, status, corpo, tipo, extra) {
  const cab = Object.assign({
    "Content-Type": tipo || "text/html; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "geolocation=(), microphone=(), camera=(), interest-cohort=()",
    /* CSP sem `unsafe-inline` em script: todo o JavaScript da página vem de
       arquivo. O `unsafe-inline` do style é o preço dos `style=""` pontuais,
       e ele não permite executar nada. O mapa do Google é o único terceiro. */
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data:; font-src 'self'; connect-src 'self'; " +
      "frame-src https://www.google.com https://maps.google.com; " +
      "form-action 'self'; base-uri 'none'; frame-ancestors 'self'; object-src 'none'",
  }, extra || {});
  res.writeHead(status, cab);
  res.end(corpo);
}
const redirecionar = (res, para, extra) => {
  res.writeHead(302, Object.assign({ Location: para }, extra || {}));
  res.end();
};

/* --------------------------------------------------------- contagem de IP
   Sem cookie, sem terceiro e sem consentimento a pedir: uma linha por dia, por
   caminho e por IP EMBARALHADO. O sal muda a cada boot? Não — ele é fixo por
   instalação, senão o mesmo visitante viraria pessoas diferentes a cada
   reinício e a contagem de "visitantes únicos" viraria ficção. */
let SAL = null;
function salDaCasa() {
  if (SAL) return SAL;
  SAL = ajuste("sal_acessos", "");
  if (!SAL) {
    SAL = crypto.randomBytes(16).toString("hex");
    require("./src/db").gravarAjuste("sal_acessos", SAL);
  }
  return SAL;
}
function ipDe(req) {
  /* O `X-Forwarded-For` é TEXTO DO CLIENTE quando não há proxy confiável na
     frente. Atrás do nginx, o ÚLTIMO item é o que o nginx escreveu; o
     primeiro é o que o atacante mandou. Já me queimei lendo o primeiro. */
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
  return (xff.length ? xff[xff.length - 1] : (req.socket.remoteAddress || "")).slice(0, 60);
}
function contar(req, caminho) {
  try {
    const dia = new Date().toISOString().slice(0, 10);
    const h = crypto.createHash("sha256").update(salDaCasa() + "|" + ipDe(req)).digest("hex").slice(0, 24);
    Q.roda(
      "INSERT INTO acessos (dia, caminho, ip_hash, vezes) VALUES (?, ?, ?, 1) " +
      "ON CONFLICT(dia, caminho, ip_hash) DO UPDATE SET vezes = vezes + 1",
      dia, caminho.slice(0, 120), h);
  } catch { /* contagem nunca pode derrubar uma página */ }
}

/* ------------------------------------------------- freio de POST por IP
   Balde simples em memória. Não substitui o limite do nginx; ele impede que um
   formulário vire fonte de spam mesmo quando o nginx está fora do caminho (por
   exemplo, no ambiente de testes). */
const baldes = new Map();
function podePostar(req, custo) {
  const ip = ipDe(req);
  const agora = Date.now();
  const b = baldes.get(ip) || { fichas: 12, quando: agora };
  b.fichas = Math.min(12, b.fichas + (agora - b.quando) / 60000 * 4);   /* +4 por minuto */
  b.quando = agora;
  if (b.fichas < (custo || 1)) { baldes.set(ip, b); return false; }
  b.fichas -= (custo || 1);
  baldes.set(ip, b);
  if (baldes.size > 5000) baldes.clear();      /* teto de memória */
  return true;
}

/* --------------------------------------------------------------- servidor */
const servidor = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, "http://" + (req.headers.host || "localhost")); }
  catch { return responder(res, 400, "pedido inválido", "text/plain; charset=utf-8"); }
  let caminho = decodeURIComponent(url.pathname);
  const cookies = cookiesDe(req);
  const query = Object.fromEntries(url.searchParams);

  try {
    /* ---- saúde: antes de tudo, para o verificar.sh não depender de rota ---- */
    if (caminho === "/saude") {
      return responder(res, 200, JSON.stringify({
        ok: true, versao: VERSAO, banco: path.basename(CAMINHO),
        produtos: Q.um("SELECT COUNT(*) c FROM produtos").c,
      }), "application/json; charset=utf-8");
    }

    /* ---- arquivos ---- */
    if (caminho.startsWith("/assets/") || RAIZ_PUBLICA.has(caminho.slice(1))) {
      const rel = caminho.slice(1);
      if (!arquivoPermitido(rel)) return responder(res, 404, "não encontrado", "text/plain; charset=utf-8");
      const alvo = path.join(RAIZ, rel);
      /* Confere o caminho RESOLVIDO: `%2e%2e%2f` já passou por lista de
         permitidos em projeto meu. */
      if (!path.resolve(alvo).startsWith(path.resolve(RAIZ) + path.sep) || !fs.existsSync(alvo)) {
        if (caminho === "/sitemap.xml" || caminho === "/robots.txt" ||
            caminho === "/manifest.webmanifest") { /* gerados abaixo */ }
        else return responder(res, 404, "não encontrado", "text/plain; charset=utf-8");
      } else {
        const ext = path.extname(alvo).toLowerCase();
        const dados = fs.readFileSync(alvo);
        return responder(res, 200, dados, TIPOS[ext], {
          /* 7 dias, e o `?v=` da versão é quem invalida. Sem o `?v=`, subir
             CSS novo não chegaria a quem já visitou. */
          "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=604800",
        });
      }
    }

    /* ---- gerados ---- */
    if (caminho === "/robots.txt") {
      const base = ajuste("dominio");
      const emObra = ajuste("em_construcao", "0") === "1";
      return responder(res, 200,
        emObra
          ? "User-agent: *\nDisallow: /\n"
          : "User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /restrito/\n" +
            "Disallow: /carrinho/\nDisallow: /checkout/\nDisallow: /pedido/\n\n" +
            "Sitemap: " + base + "/sitemap.xml\n",
        "text/plain; charset=utf-8");
    }
    if (caminho === "/sitemap.xml") {
      const base = ajuste("dominio");
      const hoje = new Date().toISOString().slice(0, 10);
      const urls = [
        ["/", "1.0", "weekly"], ["/servicos/", "0.9", "monthly"],
        ["/simulador/", "0.9", "monthly"], ["/loja/", "0.9", "weekly"],
        ["/feed/", "0.7", "weekly"], ["/empresa/", "0.6", "yearly"],
        ["/contato/", "0.7", "yearly"], ["/privacidade/", "0.2", "yearly"],
      ];
      for (const p of Q.todos("SELECT slug FROM produtos WHERE ativo = 1"))
        urls.push(["/loja/" + p.slug + "/", "0.8", "weekly"]);
      for (const m of Q.todos("SELECT slug, data FROM materias WHERE publicado = 1"))
        urls.push(["/feed/" + m.slug + "/", "0.6", "monthly", m.data]);
      return responder(res, 200,
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.map(([u, p, f, d]) =>
          `  <url><loc>${base}${u}</loc><lastmod>${d || hoje}</lastmod>` +
          `<changefreq>${f}</changefreq><priority>${p}</priority></url>`).join("\n") +
        "\n</urlset>\n", "application/xml; charset=utf-8");
    }
    if (caminho === "/manifest.webmanifest") {
      return responder(res, 200, JSON.stringify({
        name: ajuste("empresa"), short_name: "Riacho Solar",
        description: txt("home.meta.descricao"),
        start_url: "/", display: "standalone",
        background_color: "#fbf8f2", theme_color: "#1b2a5c", lang: "pt-BR",
        icons: [
          { src: "/assets/img/marca/favicon-180.png", sizes: "180x180", type: "image/png" },
          { src: "/assets/img/marca/favicon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      }), "application/manifest+json; charset=utf-8");
    }

    /* ---- painéis ----
       COM `await`, e isso não é estilo. Sem ele a promessa escapa do
       `try/catch` deste manipulador: um erro dentro de qualquer rota de painel
       vira rejeição não tratada e o Node DERRUBA O PROCESSO INTEIRO. Foi assim
       que uma consulta SQL errada no /admin tirou o site do ar na suíte — o
       cliente perderia a loja por causa de um defeito numa tela de
       administração que ele nem estava usando. */
    const ctx = { caminho, query, cookies, url, lerCorpo, responder, redirecionar, ipDe };
    if (caminho === "/admin" || caminho.startsWith("/admin/")) return await Admin.rotas(req, res, ctx);
    if (caminho === "/restrito" || caminho.startsWith("/restrito/")) return await Restrito.rotas(req, res, ctx);

    /* ---- API do carrinho ---- */
    if (caminho === "/api/carrinho") {
      const r = Loja.resolver(Loja.lerCarrinho(cookies));
      return responder(res, 200, JSON.stringify({ itens: r.itens, total: r.total }),
        "application/json; charset=utf-8", { "Cache-Control": "no-store" });
    }

    /* ---- POSTs ---- */
    if (req.method === "POST") {
      /* O CUSTO É PROPORCIONAL AO ESTRAGO.
         Mexer no carrinho não escreve nada no banco — só troca um cookie — e
         cobrar por isso foi um erro que a suíte encontrou: uma pessoa que
         monta o carrinho com calma esgotava o balde e levava 429 ao mandar o
         formulário de contato. O freio existe contra spam de formulário, não
         contra quem está comprando.

         Checkout custa mais porque grava pedido e itens; contato e simulador
         custam um porque gravam uma linha. */
      const custo =
        caminho.startsWith("/carrinho/") ? 0 :
        caminho === "/checkout/" ? 3 : 1;
      if (custo && !podePostar(req, custo)) {
        return responder(res, 429,
          Paginas.naoEncontrada(), "text/html; charset=utf-8", { "Retry-After": "60" });
      }
      const dados = form(await lerCorpo(req));
      /* A armadilha: só robô preenche. Responde 200 e não grava — devolver
         erro ensinaria o robô a contornar. */
      const robo = String(dados.assunto_extra || "").length > 0;

      if (caminho === "/contato/") {
        const nome = String(dados.nome || "").trim().slice(0, 120);
        const telefone = String(dados.telefone || "").trim().slice(0, 20);
        if (!nome || !telefone) {
          return responder(res, 200, Paginas.contato(
            Object.assign({}, dados, { erro: "Preencha ao menos o nome e o WhatsApp." })));
        }
        if (!robo) {
          Q.roda(
            "INSERT INTO contatos (origem, nome, email, telefone, cidade, tipo, conta, mensagem) " +
            "VALUES ('contato', ?, ?, ?, ?, ?, ?, ?)",
            nome, String(dados.email || "").slice(0, 160), telefone,
            String(dados.cidade || "").slice(0, 80), String(dados.tipo || "").slice(0, 20),
            Math.round(moeda(dados.conta) * 100), String(dados.mensagem || "").slice(0, 2000));
        }
        return responder(res, 200, Paginas.contato({ ok: true }));
      }

      if (caminho === "/simulador/") {
        const conta = moeda(dados.conta);
        const r = Simulador.calcular({
          conta,
          tarifa: Number(ajuste("tarifa_kwh", "98")) / 100,
          hsp: Number(ajuste("hsp", "5.4")),
          ligacao: String(dados.ligacao || "monofasico"),
        });
        /* Guarda a simulação como lead. É o dado mais valioso do site: quem
           simulou já disse quanto paga de luz. */
        if (!robo && conta > 0) {
          Q.roda(
            "INSERT INTO contatos (origem, nome, tipo, conta, simulacao) VALUES ('simulador', '', ?, ?, ?)",
            String(dados.tipo || "").slice(0, 20), Math.round(conta * 100),
            JSON.stringify({ ligacao: dados.ligacao, kwp: r && r.kwp, payback: r && r.payback }));
        }
        return responder(res, 200, Paginas.simulador(dados, r));
      }

      if (caminho === "/carrinho/adicionar") {
        const id = Number(dados.id) | 0;
        const qtd = Math.max(1, Math.min(Loja.MAX_ITEM, Number(dados.qtd) | 0 || 1));
        const p = Q.um("SELECT id FROM produtos WHERE id = ? AND ativo = 1", id);
        if (!p) return redirecionar(res, "/loja/");
        const itens = Loja.lerCarrinho(cookies);
        const i = itens.findIndex((x) => x[0] === id);
        if (i >= 0) itens[i][1] = Math.min(Loja.MAX_ITEM, itens[i][1] + qtd);
        else itens.push([id, qtd]);
        return redirecionar(res, "/carrinho/", { "Set-Cookie": Loja.escreverCarrinho(itens) });
      }

      if (caminho === "/carrinho/atualizar") {
        let itens = Loja.lerCarrinho(cookies);
        const remover = Number(dados.remover) | 0;
        if (remover) itens = itens.filter((x) => x[0] !== remover);
        else {
          itens = itens.map(([id, q]) => {
            const novo = dados["q_" + id];
            return [id, novo === undefined ? q : Math.max(1, Math.min(Loja.MAX_ITEM, Number(novo) | 0 || 1))];
          });
        }
        return redirecionar(res, "/carrinho/", { "Set-Cookie": Loja.escreverCarrinho(itens) });
      }

      if (caminho === "/checkout/") {
        const itens = Loja.lerCarrinho(cookies);
        const r = Loja.resolver(itens);
        if (!r.linhas.length) return redirecionar(res, "/carrinho/");
        const nome = String(dados.nome || "").trim().slice(0, 120);
        const telefone = String(dados.telefone || "").trim().slice(0, 20);
        const email = String(dados.email || "").trim().slice(0, 160);
        if (!nome || !telefone || !email) {
          return responder(res, 200, Loja.checkout(itens,
            Object.assign({}, dados, { erro: "Nome, WhatsApp e e-mail são obrigatórios." })));
        }
        if (robo) return redirecionar(res, "/carrinho/");

        /* Código legível: RS-AAAA-NNNN. O cliente lê no telefone, e um id
           numérico cru ("pedido 37") não dá para conferir por voz. */
        const ano = new Date().getFullYear();
        const seq = (Q.um("SELECT COUNT(*) c FROM pedidos WHERE codigo LIKE ?", `RS-${ano}-%`).c) + 1;
        const codigo = `RS-${ano}-${String(seq).padStart(4, "0")}`;

        /* TUDO NUMA TRANSAÇÃO. Sem ela, uma queda entre gravar o pedido e
           gravar os itens deixa um pedido fantasma sem nada dentro — e ele
           aparece no painel como "pedido de R$ 0,00" que ninguém entende. */
        Q.tx(() => {
          Q.roda(
            "INSERT INTO pedidos (codigo, nome, email, telefone, documento, cep, endereco, cidade, uf, " +
            "pagamento, total, observacao) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            codigo, nome, email, telefone, String(dados.documento || "").slice(0, 20),
            String(dados.cep || "").slice(0, 9), String(dados.endereco || "").slice(0, 200),
            String(dados.cidade || "").slice(0, 90), String(dados.uf || "").slice(0, 2),
            String(dados.pagamento || "pix").slice(0, 20), r.total,
            String(dados.observacao || "").slice(0, 1000));
          const pid = Q.um("SELECT id FROM pedidos WHERE codigo = ?", codigo).id;
          for (const l of r.linhas) {
            Q.roda(
              "INSERT INTO pedido_itens (pedido_id, produto_id, nome, preco, quantidade) VALUES (?,?,?,?,?)",
              pid, l.produto.id, l.produto.nome, l.produto.preco, l.qtd);
          }
        })();

        return redirecionar(res, "/pedido/" + codigo + "/",
          { "Set-Cookie": "carrinho=; Path=/; Max-Age=0; SameSite=Lax" });
      }

      return responder(res, 404, Paginas.naoEncontrada());
    }

    /* ---- caminho oculto morre aqui ----
       `path.extname("/.env")` devolve VAZIO — para o Node, o ponto inicial não
       é extensão, é nome. Sem este teste, `/.env` caía no redirecionamento de
       barra abaixo e respondia 302 para `/.env/`. Não vazava nada, mas um 302
       num arquivo de segredo é o tipo de resposta que faz um scanner insistir
       — e é errado de qualquer forma. */
    if (caminho.split("/").some((p) => p.startsWith("."))) {
      return responder(res, 404, "não encontrado", "text/plain; charset=utf-8");
    }

    /* ---- barra no fim, uma URL só por página ---- */
    if (caminho !== "/" && !caminho.endsWith("/") && !path.extname(caminho)) {
      return redirecionar(res, caminho + "/" + url.search, { "Cache-Control": "no-store" });
    }

    /* ---- em construção ---- */
    if (ajuste("em_construcao", "0") === "1" && !caminho.startsWith("/admin")) {
      return responder(res, 503, Admin.emConstrucao(), "text/html; charset=utf-8",
        { "Retry-After": "3600" });
    }

    contar(req, caminho);

    /* ---- páginas ---- */
    if (caminho === "/") return responder(res, 200, Paginas.home());
    if (caminho === "/servicos/") return responder(res, 200, Paginas.servicos());
    if (caminho === "/simulador/") return responder(res, 200, Paginas.simulador({}, null));
    if (caminho === "/empresa/") return responder(res, 200, Paginas.empresa());
    if (caminho === "/contato/") return responder(res, 200, Paginas.contato({}));
    if (caminho === "/privacidade/") return responder(res, 200, Paginas.privacidade());
    if (caminho === "/feed/") return responder(res, 200, Feed.lista());
    if (caminho === "/loja/") return responder(res, 200, Loja.lista(query));
    if (caminho === "/carrinho/") return responder(res, 200, Loja.carrinho(Loja.lerCarrinho(cookies), {}));
    if (caminho === "/checkout/") return responder(res, 200, Loja.checkout(Loja.lerCarrinho(cookies), {}));

    let m = /^\/loja\/([a-z0-9-]+)\/$/.exec(caminho);
    if (m) {
      const html = Loja.produto(m[1]);
      if (html) return responder(res, 200, html);
    }
    m = /^\/feed\/([a-z0-9-]+)\/$/.exec(caminho);
    if (m) {
      const html = Feed.materia(m[1]);
      if (html) return responder(res, 200, html);
    }
    m = /^\/pedido\/(RS-\d{4}-\d{4})\/$/.exec(caminho);
    if (m) {
      const html = Loja.pedidoFeito(m[1]);
      if (html) return responder(res, 200, html, "text/html; charset=utf-8", { "Cache-Control": "no-store" });
    }

    return responder(res, 404, Paginas.naoEncontrada());
  } catch (e) {
    /* O erro vai para o log do serviço com pilha; para a tela vai uma frase.
       Pilha na tela é mapa da casa para quem estiver procurando. */
    console.error("[erro]", req.method, caminho, "→", e && e.stack ? e.stack : e);
    try { return responder(res, 500, Paginas.naoEncontrada()); } catch { res.end(); }
  }
});

servidor.listen(PORTA, HOST, () => {
  const linha = (t) => console.log("  " + t);
  console.log("");
  linha(`Riacho Solar — site, loja e painéis  v${VERSAO}`);
  linha(`· Site:     http://${HOST}:${PORTA}/`);
  linha(`· Admin:    http://${HOST}:${PORTA}/admin/`);
  linha(`· Restrito: http://${HOST}:${PORTA}/restrito/`);
  linha(`· Banco:    ${CAMINHO}`);
  console.log("");
});

module.exports = servidor;
