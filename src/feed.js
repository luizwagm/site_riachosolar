"use strict";
/* ==========================================================================
   O FEED

   "Feed" e não "blog": foi o nome pedido, e ele é melhor mesmo — quem chega do
   Instagram entende "feed"; "blog" carrega cheiro de 2010.

   Cada matéria vira um `Article` no JSON-LD com `datePublished`. Sem essa data,
   o Google trata conteúdo novo como conteúdo sem idade, e matéria sobre lei que
   mudou vale justamente por ser recente.
   ========================================================================== */
const { txt, ajuste, Q } = require("./db");
const { pagina, esc, seguro, zapLink } = require("./layout");

const dataBR = (iso) => {
  const [a, m, d] = String(iso || "").slice(0, 10).split("-");
  return d && m && a ? `${d}/${m}/${a}` : "";
};

function lista() {
  const materias = Q.todos(
    "SELECT * FROM materias WHERE publicado = 1 ORDER BY data DESC, id DESC");

  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("feed.chapeu"))}</p>
    <h1>${esc(txt("feed.titulo"))}</h1>
    <p class="estreito" style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(txt("feed.texto"))}</p>
  </div>
</section>
<section class="faixa">
  <div class="limite">
    ${materias.length ? `<div class="colunas colunas--3">
      ${materias.map((m) => `
      <a class="cartao cartao--liga" href="/feed/${esc(m.slug)}/">
        ${m.imagem ? `<div class="cartao__foto">
          <img src="${esc(m.imagem)}" alt="" loading="lazy" width="600" height="400"></div>` : ""}
        <span class="cartao__n">${esc(dataBR(m.data))}</span>
        <h3>${esc(m.titulo)}</h3>
        <p>${esc(m.resumo)}</p>
      </a>`).join("")}
    </div>` : `<p class="aviso aviso--info">Ainda não há matérias publicadas.</p>`}
  </div>
</section>`;

  return pagina({
    caminho: "/feed/",
    titulo: txt("feed.meta.titulo"),
    descricao: txt("feed.meta.descricao"),
    trilha: [["/feed/", "Feed"]],
    corpo,
  });
}

function materia(slug) {
  const m = Q.um("SELECT * FROM materias WHERE slug = ? AND publicado = 1", slug);
  if (!m) return null;
  const outras = Q.todos(
    "SELECT slug, titulo, resumo, imagem FROM materias WHERE publicado = 1 AND id <> ? " +
    "ORDER BY data DESC LIMIT 2", m.id);
  const base = ajuste("dominio");

  const corpo =
`<article>
<section class="faixa faixa--noite faixa--curta">
  <div class="limite estreito" style="margin-inline:auto">
    <p class="espinho">Feed · ${esc(dataBR(m.data))}</p>
    <h1>${esc(m.titulo)}</h1>
    <p style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(m.resumo)}</p>
  </div>
</section>
${m.imagem ? `<div class="limite" style="margin-top:-32px;position:relative;z-index:1">
  <img src="${esc(m.imagem)}" alt="" width="1200" height="630"
       style="width:100%;border-radius:var(--raio-g);aspect-ratio:16/8;object-fit:cover;box-shadow:var(--sombra-alta)">
  ${m.credito ? `<p style="font-size:.75rem;color:var(--tinta-3);margin-top:8px">${esc(m.credito)}</p>` : ""}
</div>` : ""}
<section class="faixa">
  <div class="limite">
    <div class="prosa" style="margin-inline:auto">${seguro(m.corpo)}</div>
    <div class="cartao" style="max-width:72ch;margin:56px auto 0">
      <h3>Quer esse número com a sua conta de luz?</h3>
      <p>Manda a foto da conta que a gente devolve o cálculo com o seu consumo, não com média de ninguém.</p>
      <div class="arco__acoes">
        <a class="btn" href="${zapLink("Olá! Li a matéria “" + m.titulo + "” no site.")}"
           target="_blank" rel="noopener">Mandar no WhatsApp</a>
        <a class="btn btn--vazio" href="/simulador/">Usar o simulador</a>
      </div>
    </div>
  </div>
</section>
${outras.length ? `
<section class="faixa faixa--areia2">
  <div class="limite">
    <p class="espinho">Leia também</p>
    <div class="colunas colunas--2" style="margin-top:28px">
      ${outras.map((o) => `
      <a class="cartao cartao--liga" href="/feed/${esc(o.slug)}/">
        <h3>${esc(o.titulo)}</h3><p>${esc(o.resumo)}</p></a>`).join("")}
    </div>
  </div>
</section>` : ""}
</article>`;

  return pagina({
    caminho: "/feed/" + m.slug + "/",
    titulo: m.titulo + " — Riacho Solar",
    descricao: m.resumo,
    og: m.imagem || undefined,
    tipoOG: "article",
    trilha: [["/feed/", "Feed"], ["/feed/" + m.slug + "/", m.titulo]],
    corpo,
    jsonld: {
      "@type": "Article",
      headline: m.titulo,
      description: m.resumo,
      image: m.imagem ? base + m.imagem : undefined,
      datePublished: m.data,
      dateModified: m.data,
      author: { "@type": "Organization", name: m.autor, "@id": base + "/#empresa" },
      publisher: { "@id": base + "/#empresa" },
      mainEntityOfPage: base + "/feed/" + m.slug + "/",
      inLanguage: "pt-BR",
    },
  });
}

module.exports = { lista, materia, dataBR };
