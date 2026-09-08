"use strict";
/* ==========================================================================
   O ESQUELETO DE TODA PÁGINA

   Uma função só monta <head>, cabeçalho e rodapé. Páginas passam só o miolo.
   O motivo é chato e importante: cada página que escreve o próprio <head> é
   uma página onde alguém vai esquecer o canonical, o OG ou o idioma — e SEO
   quebrado não dá erro, só some do Google.
   ========================================================================== */
const { txt, ajuste } = require("./db");
const { marca, simbolo, EMBLEMA_LA } = require("./marca");
const VERSAO = require("../package.json").version;

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/* Texto do cliente pode conter <b>, <a>, <p>. Não pode conter <script>. Esta
   função deixa passar uma lista curta de marcações e mata o resto — inclusive
   atributos `on*` e `href="javascript:"`, que são as duas portas por onde um
   texto colado de um e-mail vira XSS. */
const TAGS_OK = /^(p|br|b|strong|i|em|u|ul|ol|li|h2|h3|h4|a|blockquote|small)$/i;
function seguro(html) {
  return String(html ?? "")
    .replace(/<\s*\/?\s*([a-z0-9]+)([^>]*)>/gi, (todo, tag, atrs) => {
      if (!TAGS_OK.test(tag)) return "";
      if (/^a$/i.test(tag) && atrs) {
        const m = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(atrs);
        const url = (m && (m[2] || m[3]) || "").trim();
        if (!/^(https?:\/\/|mailto:|tel:|\/)/i.test(url)) return todo.startsWith("</") ? "</a>" : "<a>";
        const externo = /^https?:\/\//i.test(url) && !url.includes("riachosolar");
        return todo.startsWith("</") ? "</a>"
          : `<a href="${esc(url)}"${externo ? ' target="_blank" rel="noopener"' : ""}>`;
      }
      return `<${todo.startsWith("</") ? "/" : ""}${tag.toLowerCase()}>`;
    });
}

/* Texto simples com quebras de linha viradas em parágrafo. */
function paragrafos(s) {
  return String(s ?? "").split(/\n{2,}/).filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
}
function linhas(s) {
  return String(s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
}
const dinheiro = (centavos) =>
  "R$ " + (Number(centavos || 0) / 100).toLocaleString("pt-BR",
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* A LOJA SAIU DAQUI (1.1.0) — e continua funcionando.
   `/loja/`, `/carrinho/` e `/checkout/` respondem como antes: quem tem o
   endereço salvo, ou um link que a Riacho mandou, compra igual. O que saiu foi
   a presença dela na navegação. Para trazê-la de volta, basta a linha. */
const MENU = [
  ["/", "Início"],
  ["/servicos/", "Serviços"],
  ["/simulador/", "Simulador"],
  ["/feed/", "Feed"],
  ["/empresa/", "A empresa"],
  ["/contato/", "Contato"],
];

function zapLink(texto) {
  const num = ajuste("whatsapp", "5581900000000");
  const msg = encodeURIComponent(texto || "Olá! Vim pelo site e quero um orçamento de energia solar.");
  return `https://wa.me/${num}?text=${msg}`;
}

/* -------------------------------------------------------------------------
   JSON-LD. Três blocos, e cada um responde uma pergunta diferente do Google:
   quem é a empresa (LocalBusiness), como navegar (BreadcrumbList) e o que a
   página é (WebPage/Product/Article). Sem o LocalBusiness com endereço e
   geo, o site não disputa "energia solar perto de mim".
   ------------------------------------------------------------------------- */
function empresaJSONLD() {
  const base = ajuste("dominio", "https://riachosolar.com.br");
  return {
    "@type": "LocalBusiness",
    "@id": base + "/#empresa",
    name: ajuste("empresa", "Riacho Solar"),
    description: txt("home.meta.descricao"),
    url: base + "/",
    telephone: "+" + ajuste("whatsapp", ""),
    email: ajuste("email", ""),
    image: base + "/assets/img/marca/og.png",
    logo: base + "/assets/img/marca/og.png",
    foundingDate: ajuste("fundacao", "2024"),
    address: {
      "@type": "PostalAddress",
      addressLocality: ajuste("cidade", "Riacho das Almas"),
      addressRegion: ajuste("uf", "PE"),
      postalCode: ajuste("cep", ""),
      addressCountry: "BR",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: ajuste("latitude", "-8.1358"),
      longitude: ajuste("longitude", "-35.8619"),
    },
    areaServed: [
      { "@type": "City", name: "Riacho das Almas" },
      { "@type": "State", name: "Pernambuco" },
      { "@type": "Country", name: "Brasil" },
    ],
    sameAs: [ajuste("instagram", "")].filter(Boolean),
    openingHours: "Mo-Fr 08:00-18:00, Sa 08:00-12:00",
  };
}

function pagina(o) {
  const base = ajuste("dominio", "https://riachosolar.com.br");
  const url = base + (o.caminho || "/");
  const titulo = o.titulo || "Riacho Solar";
  const descricao = (o.descricao || "").slice(0, 300);
  const og = base + (o.og || "/assets/img/marca/og.png");

  const trilha = [{ "@type": "ListItem", position: 1, name: "Início", item: base + "/" }];
  (o.trilha || []).forEach((p, i) =>
    trilha.push({ "@type": "ListItem", position: i + 2, name: p[1], item: base + p[0] }));

  const grafo = [empresaJSONLD(),
    { "@type": "BreadcrumbList", "@id": url + "#trilha", itemListElement: trilha }];
  if (o.jsonld) grafo.push(...(Array.isArray(o.jsonld) ? o.jsonld : [o.jsonld]));

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#1b2a5c">
<meta name="robots" content="${o.noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large"}">
<meta name="author" content="${esc(ajuste("empresa", "Riacho Solar"))}">
<meta name="geo.region" content="BR-PE">
<meta name="geo.placename" content="${esc(ajuste("cidade", "Riacho das Almas"))}">
<meta property="og:type" content="${o.tipoOG || "website"}">
<meta property="og:site_name" content="${esc(ajuste("empresa", "Riacho Solar"))}">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descricao)}">
<meta name="twitter:image" content="${esc(og)}">
<link rel="icon" href="/assets/img/marca/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/assets/img/marca/favicon-180.png" sizes="180x180" type="image/png">
<link rel="apple-touch-icon" href="/assets/img/marca/favicon-180.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preconnect" href="${esc(base)}">
<link rel="stylesheet" href="/assets/css/estilo.css?v=${VERSAO}">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": grafo })}</script>
</head>
<body${o.classe ? ` class="${o.classe}"` : ""}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="topo">
  <div class="limite topo__linha">
    ${marca({ altura: 42 })}
    <button class="menu-btn" id="menu-btn" aria-expanded="false" aria-controls="nav" aria-label="Abrir menu">
      <span></span><span></span><span></span>
    </button>
    <nav class="nav" id="nav" aria-label="Principal">
      ${MENU.map(([href, nome]) =>
        `<a href="${href}"${o.caminho === href ? ' aria-current="page"' : ""}>${nome}</a>`).join("")}
      <a class="btn btn--fino" href="/contato/">Pedir orçamento</a>
    </nav>
  </div>
</header>

<main id="conteudo">${o.corpo}</main>

<footer class="rodape">
  <div class="limite">
    <div class="rodape__grade">
      <div class="rodape__marca">
        ${simbolo(46, { alt: "Riacho Solar" })}
        <p>${esc(txt("rodape.frase"))}</p>
        <p><a href="${esc(ajuste("instagram", "#"))}" target="_blank" rel="noopener">Instagram @riachosolar</a></p>
      </div>
      <div>
        <h4>Serviços</h4>
        <ul>
          <li><a href="/servicos/#instalacao">Instalação</a></li>
          <li><a href="/servicos/#manutencao">Manutenção</a></li>
          <li><a href="/servicos/#intermediacao">Intermediação</a></li>
          <li><a href="/servicos/#venda">Venda de equipamento</a></li>
          <li><a href="/simulador/">Simulador de economia</a></li>
        </ul>
      </div>
      <!-- A coluna "Loja" saiu com o item do menu (1.1.0). Ela tinha cinco
           links e aparecia em TODA página — deixá-la de pé faria a remoção não
           significar nada. O grid do rodapé passou de quatro colunas para
           três, no estilo.css. -->
      <div>
        <h4>Contato</h4>
        <ul>
          <li><a href="${zapLink()}" target="_blank" rel="noopener">WhatsApp ${esc(ajuste("telefone"))}</a></li>
          <li><a href="mailto:${esc(ajuste("email"))}">${esc(ajuste("email"))}</a></li>
          <li>${esc(ajuste("endereco"))}</li>
          <li>${esc(ajuste("horario"))}</li>
          <li><a href="/privacidade/">Privacidade e LGPD</a></li>
        </ul>
      </div>
    </div>
    <div class="rodape__base">
      <span>© ${new Date().getFullYear()} ${esc(ajuste("empresa"))} ·
        <span class="rodape__cnpj">CNPJ ${esc(ajuste("cnpj"))}</span></span>
      <a class="dev-credit" href="https://luizaugust.me" target="_blank" rel="noopener">
        ${EMBLEMA_LA}<span>Desenvolvido por <b>LA Software House</b></span>
      </a>
    </div>
  </div>
</footer>

<a class="zap-flutua" href="${zapLink()}" target="_blank" rel="noopener" aria-label="Falar no WhatsApp">
  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.2 8.2 0 0 1 5.83 2.42 8.19 8.19 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.13-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.48c-.16 0-.43.06-.65.31-.22.25-.85.84-.85 2.03 0 1.2.87 2.35.99 2.51.12.17 1.71 2.61 4.14 3.66.58.25 1.03.4 1.38.51.58.19 1.11.16 1.53.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.11-.22-.17-.47-.29Z"/></svg>
</a>

<script src="/assets/js/curva.js?v=${VERSAO}" defer></script>
${o.scripts || ""}
</body>
</html>`;
}

module.exports = { pagina, esc, seguro, paragrafos, linhas, dinheiro, zapLink, MENU, VERSAO };
