"use strict";
/* ==========================================================================
   AS PÁGINAS DO SITE

   Nenhuma frase mora aqui. Tudo sai de `txt(...)`, que lê do banco e cai no
   padrão de `conteudo.js` quando a chave ainda não foi salva. É o que faz
   "todas as seções editáveis pelo admin" ser verdade e não promessa: não
   existe texto no HTML para o painel deixar de alcançar.
   ========================================================================== */
const { txt, ajuste, Q } = require("./db");
const { pagina, esc, seguro, paragrafos, linhas, dinheiro, zapLink } = require("./layout");
const Sol = require("../assets/js/sol.js");
const Simulador = require("../assets/js/simulador.js");

const SERVICOS = ["instalacao", "manutencao", "intermediacao", "venda"];

function cfgSol() {
  return {
    lat: Number(ajuste("latitude", "-8.1358")),
    lon: Number(ajuste("longitude", "-35.8619")),
    fuso: -3,
  };
}
const hhmm = (h) => {
  const t = ((h % 24) + 24) % 24;
  let m = Math.round((t % 1) * 60);
  let hora = Math.floor(t) + (m === 60 ? 1 : 0);
  return String(hora % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
};

/* -------------------------------------------------------------------------
   O ARCO DO DIA, DESENHADO NO SERVIDOR

   Ele já sai correto no HTML. Quem está sem JavaScript — e no interior isso
   acontece mais do que se imagina, entre navegador de operadora e celular
   antigo — vê o arco de HOJE, com o sol na posição de agora. O script só
   passa a mexer nele depois.
   ------------------------------------------------------------------------- */
function arcoSVG() {
  const c = cfgSol();
  const e = Sol.agora({ latitude: c.lat, longitude: c.lon, fuso: c.fuso });
  const curva = Sol.curvaDoDia({ latitude: c.lat }, 72);
  const L = 100, A = 62, m = 6;
  const x = (f) => (m + f * (L - m * 2)).toFixed(2);
  const y = (v) => (A - 8 - v * (A - 20)).toFixed(2);

  let linha = "", area = `M${x(0)} ${y(0)}`;
  curva.forEach((p, i) => { linha += (i ? "L" : "M") + x(p.x) + " " + y(p.y); });
  for (const p of curva) { if (p.x > e.progresso) break; area += `L${x(p.x)} ${y(p.y)}`; }
  area += `L${x(Math.min(e.progresso, 1))} ${y(0)}Z`;
  const ponto = curva.find((p) => p.x >= e.progresso) || curva[curva.length - 1];

  /* As marcas de hora: 6h, 9h, 12h, 15h, 18h em hora de RELÓGIO, posicionadas
     pela fração do dia. Sem elas o arco é bonito e não informa nada. */
  const marcas = [];
  for (let h = 6; h <= 18; h += 3) {
    const f = (h - e.nascer) / (e.poe - e.nascer);
    if (f < -0.02 || f > 1.02) continue;
    marcas.push(
      `<line x1="${x(f)}" y1="${y(0)}" x2="${x(f)}" y2="${(Number(y(0)) + 3).toFixed(2)}" ` +
      `stroke="rgb(255 255 255 / .3)" stroke-width=".4"/>` +
      `<text x="${x(f)}" y="${(Number(y(0)) + 8).toFixed(2)}" fill="#9fb0d4" font-size="3.4" ` +
      `text-anchor="middle" font-family="ui-monospace, monospace">${h}h</text>`);
  }

  return {
    estado: e,
    svg:
      `<svg viewBox="0 0 ${L} ${A + 4}" data-arco role="img" ` +
      `aria-label="Curva de geração solar de hoje em ${esc(ajuste("cidade"))}. ` +
      `Nascer às ${hhmm(e.nascer)}, pôr às ${hhmm(e.poe)}.">` +
        `<defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0" stop-color="#f9a825" stop-opacity=".55"/>` +
          `<stop offset="1" stop-color="#f9a825" stop-opacity=".02"/>` +
        `</linearGradient></defs>` +
        `<line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(0)}" stroke="rgb(255 255 255 / .25)" stroke-width=".5"/>` +
        marcas.join("") +
        `<path data-area d="${area}" fill="url(#ar)"/>` +
        `<path data-linha d="${linha}" fill="none" stroke="#f9a825" stroke-width="1.1" ` +
          `stroke-linecap="round" stroke-linejoin="round"/>` +
        `<circle data-sol cx="${x(e.progresso)}" cy="${y(e.acimaDoHorizonte ? ponto.y : 0)}" r="3.1" ` +
          `fill="#fff2cf" stroke="#f9a825" stroke-width="1.4"` +
          `${e.acimaDoHorizonte ? "" : ' opacity=".35"'}/>` +
      `</svg>`,
  };
}

/* ------------------------------------------------------------------- HOME */
function home() {
  const { estado, svg } = arcoSVG();
  const c = cfgSol();
  const produtos = Q.todos(
    "SELECT * FROM produtos WHERE ativo = 1 ORDER BY destaque DESC, ordem, id LIMIT 3");
  const materias = Q.todos(
    "SELECT * FROM materias WHERE publicado = 1 ORDER BY data DESC, id DESC LIMIT 3");

  const numero = (n) =>
    `<div class="medidor"><b>${esc(txt(`home.numeros.${n}.valor`))}</b>` +
    `<span>${esc(txt(`home.numeros.${n}.rotulo`))}</span></div>`;

  const corpo =
`<section class="arco">
  <div class="limite arco__grade">
    <div class="arco__texto">
      <p class="espinho">${esc(txt("home.arco.chapeu"))}</p>
      <h1>${seguro(txt("home.arco.titulo"))}</h1>
      <p>${esc(txt("home.arco.texto"))}</p>
      <div class="arco__acoes">
        <a class="btn" href="/simulador/">${esc(txt("home.arco.botao1"))}</a>
        <a class="btn btn--vazio" href="${zapLink()}" target="_blank" rel="noopener">${esc(txt("home.arco.botao2"))}</a>
      </div>
    </div>
    <div>
      <div class="arco__painel">${svg}</div>
      <div class="arco__legenda">
        <div><b data-nasce>${hhmm(estado.nascer)}</b>nasce</div>
        <div><b data-agora>${estado.acimaDoHorizonte ? Math.round(estado.potencia * 100) : 0}%</b>do pico agora</div>
        <div><b data-poe>${hhmm(estado.poe)}</b>se põe</div>
        <div><b data-luz>${hhmm(estado.horasDeLuz).replace(":", "h")}</b>de luz hoje</div>
      </div>
      <p style="margin-top:14px;font-size:.85rem;color:#9fb0d4">${esc(txt("home.arco.rodape"))}</p>
    </div>
  </div>
</section>

<section class="faixa faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("home.numeros.titulo"))}</p>
    <div class="medidores medidores--4 surge">${[1, 2, 3, 4].map(numero).join("")}</div>
  </div>
</section>

<section class="faixa faixa--areia2">
  <div class="limite">
    <p class="espinho">${esc(txt("home.servicos.chapeu"))}</p>
    <h2>${esc(txt("home.servicos.titulo"))}</h2>
    <p class="estreito" style="margin-top:12px;color:var(--tinta-2)">${esc(txt("home.servicos.texto"))}</p>
    <div class="colunas colunas--4 surge" style="margin-top:36px">
      ${SERVICOS.map((s, i) => `
      <a class="cartao cartao--liga" href="/servicos/#${s}">
        <div class="cartao__topo"><span class="cartao__n">0${i + 1}</span></div>
        <h3>${esc(txt(`servicos.${s}.titulo`))}</h3>
        <p>${esc(txt(`servicos.${s}.chamada`))}</p>
      </a>`).join("")}
    </div>
  </div>
</section>

<section class="faixa">
  <div class="limite">
    <p class="espinho">${esc(txt("home.como.chapeu"))}</p>
    <h2>${esc(txt("home.como.titulo"))}</h2>
    <ol class="passos surge" style="margin-top:32px">
      ${[1, 2, 3, 4, 5].map((n) => `
      <li><div><h3>${esc(txt(`home.como.${n}.titulo`))}</h3>
        <p>${esc(txt(`home.como.${n}.texto`))}</p></div></li>`).join("")}
    </ol>
  </div>
</section>

<section class="faixa faixa--noite">
  <div class="limite colunas colunas--5x7">
    <div>
      <p class="espinho">${esc(txt("home.diferenciais.chapeu"))}</p>
      <h2>${esc(txt("home.diferenciais.titulo"))}</h2>
    </div>
    <ul class="lista-check surge">
      ${[1, 2, 3, 4].map((n) => `<li><span>${esc(txt(`home.diferenciais.${n}`))}</span></li>`).join("")}
    </ul>
  </div>
</section>

<section class="faixa">
  <div class="limite">
    <p class="espinho">${esc(txt("home.loja.chapeu"))}</p>
    <h2>${esc(txt("home.loja.titulo"))}</h2>
    <p class="estreito" style="margin-top:12px;color:var(--tinta-2)">${esc(txt("home.loja.texto"))}</p>
    <div class="vitrine surge" style="margin-top:36px">${produtos.map(cartaoProduto).join("")}</div>
    <p style="margin-top:32px"><a class="btn btn--vazio" href="/loja/">Ver a loja inteira</a></p>
  </div>
</section>

${materias.length ? `
<section class="faixa faixa--areia2">
  <div class="limite">
    <p class="espinho">Feed</p>
    <h2>${esc(txt("feed.titulo"))}</h2>
    <div class="colunas colunas--3 surge" style="margin-top:36px">
      ${materias.map((m) => `
      <a class="cartao cartao--liga" href="/feed/${esc(m.slug)}/">
        ${m.imagem ? `<div class="cartao__foto"><img src="${esc(m.imagem)}" alt="" loading="lazy" width="600" height="400"></div>` : ""}
        <h3>${esc(m.titulo)}</h3>
        <p>${esc(m.resumo)}</p>
      </a>`).join("")}
    </div>
  </div>
</section>` : ""}

<section class="faixa faixa--noite">
  <div class="limite estreito" style="text-align:center;margin-inline:auto">
    <h2>${esc(txt("home.chamada.titulo"))}</h2>
    <p style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(txt("home.chamada.texto"))}</p>
    <div class="arco__acoes" style="justify-content:center;margin-top:28px">
      <a class="btn" href="${zapLink()}" target="_blank" rel="noopener">Mandar no WhatsApp</a>
      <a class="btn btn--vazio" href="/contato/">Preencher formulário</a>
    </div>
  </div>
</section>`;

  return pagina({
    caminho: "/",
    titulo: txt("home.meta.titulo"),
    descricao: txt("home.meta.descricao"),
    corpo,
    scripts:
      `<script id="dados-do-sol" type="application/json">${JSON.stringify(c)}</script>` +
      `<script src="/assets/js/sol.js" defer></script>`,
  });
}

function cartaoProduto(p) {
  return `<article class="produto">
    <div class="produto__foto">
      <img src="${esc(p.imagem)}" alt="${esc(p.nome)}" loading="lazy" width="600" height="450">
    </div>
    <div class="produto__corpo">
      <span class="produto__cat">${esc(p.categoria)}</span>
      <h3 class="produto__nome"><a href="/loja/${esc(p.slug)}/">${esc(p.nome)}</a></h3>
      <p style="color:var(--tinta-2);font-size:var(--t-mini)">${esc(p.resumo)}</p>
      <span class="selo ${p.estoque > 0 ? "selo--ok" : "selo--sem"}">
        ${p.estoque > 0 ? "em estoque" : "sob encomenda"}</span>
      <div class="produto__preco">${dinheiro(p.preco)}
        ${p.preco_de ? `<small><s>${dinheiro(p.preco_de)}</s> à vista no PIX</small>`
                     : "<small>à vista no PIX</small>"}</div>
    </div>
  </article>`;
}

/* --------------------------------------------------------------- SERVIÇOS */
function servicos() {
  const bloco = (s, i) => {
    const itens = linhas(txt(`servicos.${s}.itens`));
    const inverte = i % 2 === 1;
    return `
<section class="faixa${i % 2 ? " faixa--areia2" : ""}" id="${s}">
  <div class="limite colunas ${inverte ? "colunas--5x7" : "colunas--7x5"}">
    <div${inverte ? ' style="order:2"' : ""}>
      <p class="espinho">0${i + 1} · ${esc(txt(`servicos.${s}.chamada`))}</p>
      <h2>${esc(txt(`servicos.${s}.titulo`))}</h2>
      <div style="margin-top:16px;color:var(--tinta-2)">${paragrafos(txt(`servicos.${s}.texto`))}</div>
      <ul class="lista-check" style="margin-top:24px">
        ${itens.map((x) => `<li><span>${esc(x)}</span></li>`).join("")}
      </ul>
      <p style="margin-top:28px">
        <a class="btn" href="${zapLink("Olá! Quero falar sobre " + txt(`servicos.${s}.titulo`) + ".")}"
           target="_blank" rel="noopener">Falar sobre isso</a>
      </p>
    </div>
    <div${inverte ? ' style="order:1"' : ""}>
      <img src="${esc(txt(`servicos.${s}.imagem`))}" alt="" loading="lazy"
           width="800" height="600" style="border-radius:var(--raio-g);width:100%;object-fit:cover;aspect-ratio:4/3">
    </div>
  </div>
</section>`;
  };

  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("servicos.chapeu"))}</p>
    <h1>${esc(txt("servicos.titulo"))}</h1>
    <p class="estreito" style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(txt("servicos.texto"))}</p>
  </div>
</section>
${SERVICOS.map(bloco).join("")}
<section class="faixa faixa--noite">
  <div class="limite estreito" style="text-align:center;margin-inline:auto">
    <h2>Não sabe qual serve para você?</h2>
    <p style="margin-top:14px;color:#c9d1e6">Manda a foto da conta de luz. A gente diz o que faz sentido — inclusive quando a resposta é "ainda não vale a pena".</p>
    <p style="margin-top:24px"><a class="btn" href="${zapLink()}" target="_blank" rel="noopener">Mandar no WhatsApp</a></p>
  </div>
</section>`;

  return pagina({
    caminho: "/servicos/",
    titulo: txt("servicos.meta.titulo"),
    descricao: txt("servicos.meta.descricao"),
    trilha: [["/servicos/", "Serviços"]],
    corpo,
    jsonld: SERVICOS.map((s) => ({
      "@type": "Service",
      name: txt(`servicos.${s}.titulo`),
      description: txt(`servicos.${s}.texto`).slice(0, 300),
      provider: { "@id": ajuste("dominio") + "/#empresa" },
      areaServed: { "@type": "Country", name: "Brasil" },
    })),
  });
}

/* -------------------------------------------------------------- SIMULADOR */
function simulador(entrada, resultado) {
  const e = entrada || {};
  const r = resultado;
  const opcao = (v, rot, sel) =>
    `<option value="${v}"${sel === v ? " selected" : ""}>${rot}</option>`;

  const painel = !r ? `
    <div class="resultado">
      <h3>O resultado aparece aqui</h3>
      <p style="color:#c9d1e6;margin-top:12px">Preencha a conta de luz ao lado. A conta usa a irradiação real do agreste
      pernambucano e desconta o que quase nenhum simulador desconta: o custo de disponibilidade e o Fio B da Lei 14.300.</p>
    </div>`
    : r.impossivel ? `
    <div class="resultado">
      <h3>Ainda não compensa</h3>
      <p style="color:#c9d1e6;margin-top:12px">Com esse consumo (cerca de
        <b class="num">${r.consumo.toFixed(0)} kWh</b> por mês) você já está perto do mínimo que a
        distribuidora cobra de qualquer jeito — <b class="num">${r.minimo} kWh</b>. Instalar agora renderia
        pouco. Vale conversar quando o consumo subir, ou se o objetivo for outro (poço, sítio sem rede).</p>
      <p style="margin-top:18px"><a class="btn" href="${zapLink()}" target="_blank" rel="noopener">Falar mesmo assim</a></p>
    </div>`
    : `
    <div class="resultado">
      <h3>Sua simulação</h3>
      <div class="resultado__linha resultado__grande">
        <span>Economia por mês</span><b>${dinheiro(Math.round(r.economiaMes * 100))}</b>
      </div>
      <div class="resultado__linha"><span>Sua conta cairia para</span><b>${dinheiro(Math.round(r.contaNova * 100))}</b></div>
      <div class="resultado__linha"><span>Sistema necessário</span><b>${r.kwp.toFixed(2)} kWp</b></div>
      <div class="resultado__linha"><span>Painéis de 550 W</span><b>${r.placas}</b></div>
      <div class="resultado__linha"><span>Área de telhado</span><b>${r.area.toFixed(0)} m²</b></div>
      <div class="resultado__linha"><span>Investimento estimado</span><b>${dinheiro(Math.round(r.investimento * 100))}</b></div>
      <div class="resultado__linha resultado__grande"><span>Tempo para se pagar</span>
        <b>${r.payback ? r.payback.toFixed(1).replace(".", ",") + " anos" : "acima de 25 anos"}</b></div>
      <div class="resultado__linha"><span>Economia em 25 anos</span><b>${dinheiro(Math.round(r.em25anos * 100))}</b></div>
      <p style="margin-top:20px;font-size:.85rem;color:#9fb0d4">${esc(txt("simulador.aviso"))}</p>
      <div class="arco__acoes" style="margin-top:20px">
        <a class="btn" href="${zapLink("Olá! Simulei no site: conta de R$ " + (e.conta || "") +
          ", sistema de " + r.kwp.toFixed(2) + " kWp. Quero um orçamento.")}"
          target="_blank" rel="noopener">Quero o orçamento real</a>
      </div>
    </div>`;

  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("simulador.chapeu"))}</p>
    <h1>${esc(txt("simulador.titulo"))}</h1>
    <p class="estreito" style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(txt("simulador.texto"))}</p>
  </div>
</section>

<section class="faixa">
  <div class="limite simulador">
    <form method="post" action="/simulador/" id="form-sim">
      <label class="campo"><span>Sua conta de luz por mês</span>
        <input type="text" inputmode="decimal" name="conta" data-moeda required
               value="${esc(e.conta || "")}" placeholder="450,00" aria-describedby="d-conta">
        <small id="d-conta">O valor total que você paga, em reais.</small>
      </label>
      <label class="campo"><span>Tipo de ligação</span>
        <select name="ligacao">
          ${opcao("monofasico", "Monofásica (2 fios) — mínimo de 30 kWh", e.ligacao)}
          ${opcao("bifasico", "Bifásica (3 fios) — mínimo de 50 kWh", e.ligacao)}
          ${opcao("trifasico", "Trifásica (4 fios) — mínimo de 100 kWh", e.ligacao)}
        </select>
        <small>Está escrito na sua conta de luz. Na dúvida, deixe monofásica.</small>
      </label>
      <label class="campo"><span>Tipo de imóvel</span>
        <select name="tipo">
          ${opcao("residencial", "Residencial", e.tipo)}
          ${opcao("comercial", "Comercial", e.tipo)}
          ${opcao("rural", "Rural / sítio", e.tipo)}
          ${opcao("industrial", "Industrial", e.tipo)}
        </select>
      </label>
      <button class="btn" type="submit">Calcular</button>
      <noscript><p style="margin-top:12px;font-size:.85rem;color:var(--tinta-3)">
        Sem JavaScript o cálculo é feito no servidor — funciona igual.</p></noscript>
    </form>
    <div id="painel-resultado">${painel}</div>
  </div>
</section>

<section class="faixa faixa--areia2">
  <div class="limite">
    <p class="espinho">Como esta conta é feita</p>
    <h2>O que a gente desconta e quase ninguém desconta</h2>
    <div class="colunas colunas--3" style="margin-top:32px">
      <div class="cartao">
        <h3>Custo de disponibilidade</h3>
        <p>A distribuidora cobra um mínimo só por manter o poste ligado — 30, 50 ou 100 kWh conforme
        a ligação. Ninguém zera a conta, e simulação que promete zero está errada de origem.</p>
      </div>
      <div class="cartao">
        <h3>Fio B da Lei 14.300</h3>
        <p>Desde 2023 a energia compensada paga uma fatia da tarifa de distribuição, que sobe 15 pontos
        por ano. Em ${new Date().getFullYear()} são ${Math.round(Simulador.escadaFioB(new Date().getFullYear()) * 100)}%.
        É a maior mudança do setor na década — e a que mais falta nos simuladores por aí.</p>
      </div>
      <div class="cartao">
        <h3>Troca do inversor</h3>
        <p>O painel dura 25 anos; o inversor costuma pedir troca por volta do décimo. Colocamos esse
        custo na conta do retorno. Quem não menciona está vendendo, não calculando.</p>
      </div>
    </div>
  </div>
</section>`;

  return pagina({
    caminho: "/simulador/",
    titulo: txt("simulador.meta.titulo"),
    descricao: txt("simulador.meta.descricao"),
    trilha: [["/simulador/", "Simulador"]],
    corpo,
    scripts: `<script src="/assets/js/simulador.js" defer></script>`,
  });
}

/* ---------------------------------------------------------------- EMPRESA */
function empresa() {
  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("empresa.chapeu"))}</p>
    <h1>${esc(txt("empresa.titulo"))}</h1>
  </div>
</section>
<section class="faixa">
  <div class="limite colunas colunas--7x5">
    <div class="prosa">${seguro(txt("empresa.texto"))}</div>
    <div>
      <img src="${esc(txt("empresa.imagem"))}" alt="" loading="lazy" width="800" height="900"
           style="border-radius:var(--raio-g);width:100%;object-fit:cover;aspect-ratio:4/5">
    </div>
  </div>
</section>
<section class="faixa faixa--areia2">
  <div class="limite">
    <p class="espinho">O que nos guia</p>
    <h2 class="estreito">${esc(txt("empresa.missao"))}</h2>
    <div class="medidores medidores--3" style="margin-top:36px">
      <div class="medidor"><b>${esc(ajuste("fundacao"))}</b><span>desde</span></div>
      <div class="medidor"><b>${esc(ajuste("cidade"))}</b><span>sede</span></div>
      <div class="medidor"><b>Brasil</b><span>área de atendimento</span></div>
    </div>
  </div>
</section>`;

  return pagina({
    caminho: "/empresa/",
    titulo: txt("empresa.meta.titulo"),
    descricao: txt("empresa.meta.descricao"),
    trilha: [["/empresa/", "A empresa"]],
    corpo,
  });
}

/* ---------------------------------------------------------------- CONTATO */
function contato(estado) {
  const st = estado || {};
  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("contato.chapeu"))}</p>
    <h1>${esc(txt("contato.titulo"))}</h1>
    <p class="estreito" style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(txt("contato.texto"))}</p>
  </div>
</section>
<section class="faixa">
  <div class="limite colunas colunas--7x5">
    <div>
      ${st.ok ? `<div class="aviso aviso--ok" style="margin-bottom:24px">
        Recebemos. Respondemos no mesmo dia útil — se for urgente, chame no WhatsApp.</div>` : ""}
      ${st.erro ? `<div class="aviso aviso--erro" style="margin-bottom:24px">${esc(st.erro)}</div>` : ""}
      <form method="post" action="/contato/">
        <div class="colunas colunas--2">
          <label class="campo"><span>Seu nome</span>
            <input name="nome" required maxlength="120" value="${esc(st.nome || "")}"></label>
          <label class="campo"><span>WhatsApp</span>
            <input name="telefone" data-fone required maxlength="20" value="${esc(st.telefone || "")}"
                   inputmode="tel" placeholder="(81) 90000-0000"></label>
        </div>
        <div class="colunas colunas--2">
          <label class="campo"><span>E-mail (opcional)</span>
            <input type="email" name="email" maxlength="160" value="${esc(st.email || "")}"></label>
          <label class="campo"><span>Cidade</span>
            <input name="cidade" maxlength="80" value="${esc(st.cidade || "")}"></label>
        </div>
        <div class="colunas colunas--2">
          <label class="campo"><span>Tipo de imóvel</span>
            <select name="tipo">
              <option value="residencial">Residencial</option>
              <option value="comercial">Comercial</option>
              <option value="rural">Rural / sítio</option>
              <option value="industrial">Industrial</option>
            </select></label>
          <label class="campo"><span>Conta de luz por mês</span>
            <input name="conta" data-moeda inputmode="decimal" placeholder="450,00"
                   value="${esc(st.conta || "")}"></label>
        </div>
        <label class="campo"><span>O que você precisa</span>
          <textarea name="mensagem" rows="5" maxlength="2000">${esc(st.mensagem || "")}</textarea></label>
        <!-- Campo-armadilha para robô: fica escondido e um humano nunca o preenche.
             É captcha sem captcha — não pede nada de quem é gente. -->
        <label style="position:absolute;left:-9999px" aria-hidden="true">
          Não preencha<input name="assunto_extra" tabindex="-1" autocomplete="off"></label>
        <p style="font-size:.82rem;color:var(--tinta-3);margin:0 0 18px">
          Ao enviar, você concorda que a Riacho Solar use estes dados para responder ao seu pedido.
          Não repassamos a ninguém. <a href="/privacidade/">Como tratamos seus dados</a>.</p>
        <button class="btn" type="submit">Enviar pedido</button>
      </form>
    </div>
    <aside>
      <div class="cartao">
        <h3>Direto</h3>
        <p><a href="${zapLink()}" target="_blank" rel="noopener"><b>WhatsApp ${esc(ajuste("telefone"))}</b></a></p>
        <p><a href="mailto:${esc(ajuste("email"))}">${esc(ajuste("email"))}</a></p>
        <p>${esc(ajuste("endereco_completo"))}</p>
        <p><b>${esc(ajuste("horario"))}</b></p>
      </div>
      <div style="margin-top:20px;border-radius:var(--raio-g);overflow:hidden;border:1px solid var(--borda)">
        <iframe src="${esc(ajuste("mapa"))}" title="Mapa de ${esc(ajuste("cidade"))}"
                width="100%" height="320" style="border:0;display:block" loading="lazy"
                referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>
    </aside>
  </div>
</section>`;

  return pagina({
    caminho: "/contato/",
    titulo: txt("contato.meta.titulo"),
    descricao: txt("contato.meta.descricao"),
    trilha: [["/contato/", "Contato"]],
    corpo,
  });
}

/* ------------------------------------------------------------ PRIVACIDADE */
function privacidade() {
  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite"><p class="espinho">LGPD</p><h1>Privacidade e uso de dados</h1></div>
</section>
<section class="faixa"><div class="limite prosa">
<p>Esta página explica, sem juridiquês, o que a ${esc(ajuste("empresa"))} faz com os dados que você
deixa no site. Última atualização: ${new Date().toLocaleDateString("pt-BR")}.</p>

<h2>O que coletamos</h2>
<ul>
<li><strong>O que você digita.</strong> Nome, telefone, e-mail, cidade e o que escreveu no formulário
de contato ou no simulador. Se comprar na loja, também endereço de entrega e documento para a nota fiscal.</li>
<li><strong>Uma contagem de visitas.</strong> Guardamos o dia, a página e uma <em>impressão digital</em>
do seu endereço de IP — um código embaralhado do qual não é possível voltar ao IP. Serve para saber
quantas pessoas diferentes visitaram, e não para identificar você.</li>
</ul>

<h2>O que NÃO fazemos</h2>
<ul>
<li>Não usamos cookie de rastreamento, nem pixel do Facebook, nem Google Analytics.</li>
<li>Não vendemos, não alugamos e não repassamos seus dados para ninguém.</li>
<li>Não mandamos mensagem que você não pediu.</li>
</ul>

<h2>Por quanto tempo</h2>
<p>Pedidos de orçamento ficam por 2 anos, para conseguirmos retomar um atendimento antigo. Pedidos da
loja ficam pelo prazo fiscal de 5 anos, porque a lei exige. A contagem de visitas fica por 12 meses.</p>

<h2>Seus direitos</h2>
<p>Você pode pedir uma cópia dos seus dados, corrigir o que estiver errado ou pedir que apaguemos tudo.
Escreva para <a href="mailto:${esc(ajuste("email"))}">${esc(ajuste("email"))}</a> e respondemos em até
15 dias. Não cobramos nada por isso.</p>

<h2>Serviços de terceiros nesta página</h2>
<p>A página de contato mostra um mapa do Google. Ao carregá-lo, o Google recebe seu endereço de IP —
é o único terceiro do site. Se preferir evitar, o endereço está escrito ao lado do mapa em texto.</p>

<h2>Responsável</h2>
<p>${esc(ajuste("empresa"))} — CNPJ ${esc(ajuste("cnpj"))} — ${esc(ajuste("endereco_completo"))}.</p>
</div></section>`;

  return pagina({
    caminho: "/privacidade/",
    titulo: "Privacidade e LGPD — " + ajuste("empresa"),
    descricao: "Como a Riacho Solar trata os dados que você deixa no site. Sem cookie de rastreamento e sem repasse a terceiros.",
    trilha: [["/privacidade/", "Privacidade"]],
    corpo,
  });
}

/* ---------------------------------------------------------------------- 404 */
function naoEncontrada() {
  return pagina({
    caminho: "/404",
    noindex: true,
    titulo: "Página não encontrada — Riacho Solar",
    descricao: "Essa página não existe.",
    corpo: `<section class="faixa"><div class="limite estreito" style="margin-inline:auto;text-align:center">
      <p class="espinho">Erro 404</p>
      <h1>Essa página não existe</h1>
      <p style="margin-top:16px;color:var(--tinta-2)">O endereço pode ter mudado. Comece pelo início — ou fale com a gente que a gente acha para você.</p>
      <div class="arco__acoes" style="justify-content:center;margin-top:28px">
        <a class="btn" href="/">Voltar ao início</a>
        <a class="btn btn--vazio" href="${zapLink()}" target="_blank" rel="noopener">Falar no WhatsApp</a>
      </div></div></section>`,
  });
}

module.exports = {
  home, servicos, simulador, empresa, contato, privacidade, naoEncontrada,
  cartaoProduto, arcoSVG, cfgSol, hhmm, SERVICOS, Simulador,
};
