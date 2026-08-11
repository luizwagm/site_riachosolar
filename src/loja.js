"use strict";
/* ==========================================================================
   A LOJA

   O PREÇO NUNCA VEM DO NAVEGADOR. O carrinho guarda só `id` e `quantidade`;
   o valor de cada item é lido do banco na hora de somar e na hora de fechar o
   pedido. Um carrinho que carrega preço é um carrinho em que se compra um kit
   de treze mil por um real trocando um número no cookie — e o pedido chega
   bonito, com nota e tudo.

   Por isso o cookie do carrinho não precisa de assinatura: adulterá-lo só
   muda quantidade, e quantidade é limitada ao estoque no fechamento.
   ========================================================================== */
const { txt, ajuste, Q } = require("./db");
const { pagina, esc, paragrafos, dinheiro, zapLink } = require("./layout");
const { cartaoProduto } = require("./paginas");

const MAX_ITEM = 99;

/* ------------------------------------------------------------- o carrinho */
function lerCarrinho(cookies) {
  const bruto = cookies && cookies.carrinho;
  if (!bruto) return [];
  try {
    const j = JSON.parse(Buffer.from(bruto, "base64").toString("utf8"));
    if (!Array.isArray(j)) return [];
    return j
      .map((x) => [Number(x[0]) | 0, Math.max(1, Math.min(MAX_ITEM, Number(x[1]) | 0))])
      .filter((x) => x[0] > 0)
      .slice(0, 40);                     /* teto para o cookie não estourar */
  } catch { return []; }
}
function escreverCarrinho(itens) {
  return "carrinho=" + Buffer.from(JSON.stringify(itens)).toString("base64") +
    "; Path=/; Max-Age=" + (60 * 60 * 24 * 30) + "; SameSite=Lax";
}

/* Resolve o carrinho contra o BANCO: nomes, preços e estoque de agora. Um item
   que saiu do ar desaparece do carrinho em vez de virar erro no fechamento. */
function resolver(itens) {
  const linhas = [];
  let total = 0;
  for (const [id, qtd] of itens) {
    const p = Q.um("SELECT * FROM produtos WHERE id = ? AND ativo = 1", id);
    if (!p) continue;
    const q = Math.max(1, Math.min(qtd, MAX_ITEM));
    linhas.push({ produto: p, qtd: q, subtotal: p.preco * q });
    total += p.preco * q;
  }
  return { linhas, total, itens: linhas.reduce((s, l) => s + l.qtd, 0) };
}

/* ------------------------------------------------------------- o catálogo */
function lista(query) {
  const cat = String((query && query.c) || "").trim();
  const busca = String((query && query.q) || "").trim();
  const args = [];
  let onde = "ativo = 1";
  if (cat) { onde += " AND categoria = ?"; args.push(cat); }
  if (busca) { onde += " AND (nome LIKE ? OR resumo LIKE ?)"; args.push("%" + busca + "%", "%" + busca + "%"); }
  const produtos = Q.todos(
    `SELECT * FROM produtos WHERE ${onde} ORDER BY destaque DESC, ordem, id`, ...args);
  const cats = Q.todos(
    "SELECT categoria, COUNT(*) n FROM produtos WHERE ativo = 1 GROUP BY categoria ORDER BY categoria");

  const filtro = (valor, rotulo, n) =>
    `<a class="btn btn--fino ${cat === valor ? "" : "btn--vazio"}" href="/loja/${valor ? "?c=" + encodeURIComponent(valor) : ""}">` +
    `${esc(rotulo)}${n !== undefined ? ` <span class="num">(${n})</span>` : ""}</a>`;

  const corpo =
`<section class="faixa faixa--noite faixa--curta">
  <div class="limite">
    <p class="espinho">${esc(txt("loja.chapeu"))}</p>
    <h1>${esc(txt("loja.titulo"))}</h1>
    <p class="estreito" style="margin-top:16px;color:#c9d1e6;font-size:var(--t-md)">${esc(txt("loja.texto"))}</p>
  </div>
</section>
<section class="faixa">
  <div class="limite">
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:32px">
      ${filtro("", "Tudo", produtos.length && !cat ? undefined : undefined)}
      ${cats.map((c) => filtro(c.categoria, c.categoria, c.n)).join("")}
      <form method="get" action="/loja/" style="margin-left:auto;display:flex;gap:8px">
        ${cat ? `<input type="hidden" name="c" value="${esc(cat)}">` : ""}
        <input name="q" value="${esc(busca)}" placeholder="buscar…" aria-label="Buscar produto"
               style="padding:9px 12px;border:2px solid var(--borda);border-radius:var(--raio);min-height:40px">
        <button class="btn btn--fino btn--noite" type="submit">Buscar</button>
      </form>
    </div>
    ${produtos.length
      ? `<div class="vitrine">${produtos.map(cartaoProduto).join("")}</div>`
      : `<p class="aviso aviso--info">Nada encontrado${busca ? " para “" + esc(busca) + "”" : ""}.
         <a href="/loja/">Ver tudo</a>.</p>`}
    <p class="aviso aviso--info" style="margin-top:36px">${esc(txt("loja.aviso_frete"))}</p>
  </div>
</section>`;

  return pagina({
    caminho: "/loja/",
    titulo: txt("loja.meta.titulo"),
    descricao: txt("loja.meta.descricao"),
    trilha: [["/loja/", "Loja"]],
    corpo,
    jsonld: {
      "@type": "ItemList",
      itemListElement: produtos.map((p, i) => ({
        "@type": "ListItem", position: i + 1,
        url: ajuste("dominio") + "/loja/" + p.slug + "/",
        name: p.nome,
      })),
    },
  });
}

/* --------------------------------------------------------------- o produto */
function produto(slug) {
  const p = Q.um("SELECT * FROM produtos WHERE slug = ? AND ativo = 1", slug);
  if (!p) return null;
  const irmaos = Q.todos(
    "SELECT * FROM produtos WHERE ativo = 1 AND categoria = ? AND id <> ? ORDER BY ordem LIMIT 3",
    p.categoria, p.id);
  const base = ajuste("dominio");

  const corpo =
`<section class="faixa">
  <div class="limite">
    <nav aria-label="Trilha" style="margin-bottom:28px;font-size:var(--t-mini)">
      <a href="/loja/">Loja</a> ›
      <a href="/loja/?c=${encodeURIComponent(p.categoria)}">${esc(p.categoria)}</a> ›
      <span style="color:var(--tinta-3)">${esc(p.nome)}</span>
    </nav>
    <div class="colunas colunas--7x5" style="align-items:start">
      <div>
        <img src="${esc(p.imagem)}" alt="${esc(p.nome)}" width="900" height="675"
             style="width:100%;border-radius:var(--raio-g);aspect-ratio:4/3;object-fit:cover">
        ${p.credito ? `<p style="font-size:.75rem;color:var(--tinta-3);margin-top:8px">${esc(p.credito)}</p>` : ""}
        <div class="prosa" style="margin-top:32px">
          <h2 style="margin-top:0">Sobre este item</h2>
          ${paragrafos(p.descricao)}
        </div>
      </div>
      <aside>
        <div class="cartao" style="position:sticky;top:96px">
          <span class="produto__cat">${esc(p.categoria)}</span>
          <h1 style="font-size:var(--t-lg)">${esc(p.nome)}</h1>
          <p style="color:var(--tinta-2)">${esc(p.resumo)}</p>
          <span class="selo ${p.estoque > 0 ? "selo--ok" : "selo--sem"}">
            ${p.estoque > 0 ? p.estoque + " em estoque" : "sob encomenda"}</span>
          <div class="produto__preco" style="margin-top:12px">
            ${p.preco_de ? `<s style="font-size:1rem;color:var(--tinta-3)">${dinheiro(p.preco_de)}</s><br>` : ""}
            ${dinheiro(p.preco)}<small>à vista no PIX · por ${esc(p.unidade)}</small>
          </div>
          <form method="post" action="/carrinho/adicionar" style="margin-top:8px">
            <input type="hidden" name="id" value="${p.id}">
            <div style="display:flex;gap:12px;align-items:center;margin-bottom:14px">
              <span class="qtd">
                <button type="button" data-qtd="-" aria-label="Diminuir">−</button>
                <input name="qtd" value="1" inputmode="numeric" aria-label="Quantidade">
                <button type="button" data-qtd="+" aria-label="Aumentar">+</button>
              </span>
              <span style="font-size:var(--t-mini);color:var(--tinta-3)">
                ${p.peso_g ? (p.peso_g / 1000).toFixed(1).replace(".", ",") + " kg" : ""}</span>
            </div>
            <button class="btn" type="submit" style="width:100%">Adicionar ao carrinho</button>
          </form>
          <a class="btn btn--vazio" style="width:100%;margin-top:10px"
             href="${zapLink("Olá! Tenho interesse no produto: " + p.nome + " (" + dinheiro(p.preco) + ").")}"
             target="_blank" rel="noopener">Tirar dúvida no WhatsApp</a>
          <p style="font-size:var(--t-micro);color:var(--tinta-3);margin-top:14px">
            Precisa de instalação junto? Marque no fechamento do pedido e a gente inclui o serviço no orçamento.</p>
        </div>
      </aside>
    </div>
    ${irmaos.length ? `
    <div style="margin-top:72px">
      <p class="espinho">Da mesma categoria</p>
      <div class="vitrine">${irmaos.map(cartaoProduto).join("")}</div>
    </div>` : ""}
  </div>
</section>`;

  return pagina({
    caminho: "/loja/" + p.slug + "/",
    titulo: p.nome + " — Loja Riacho Solar",
    descricao: p.resumo,
    og: p.imagem,
    tipoOG: "product",
    trilha: [["/loja/", "Loja"], ["/loja/" + p.slug + "/", p.nome]],
    corpo,
    jsonld: {
      "@type": "Product",
      name: p.nome,
      description: p.resumo,
      image: base + p.imagem,
      sku: p.slug,
      category: p.categoria,
      brand: { "@type": "Brand", name: ajuste("empresa") },
      offers: {
        "@type": "Offer",
        url: base + "/loja/" + p.slug + "/",
        priceCurrency: "BRL",
        price: (p.preco / 100).toFixed(2),
        availability: p.estoque > 0
          ? "https://schema.org/InStock" : "https://schema.org/PreOrder",
        seller: { "@id": base + "/#empresa" },
      },
    },
  });
}

/* ------------------------------------------------------------- o carrinho */
function carrinho(itens, estado) {
  const r = resolver(itens);
  const st = estado || {};
  const corpo =
`<section class="faixa">
  <div class="limite">
    <p class="espinho">Carrinho</p>
    <h1>Seu pedido</h1>
    ${st.erro ? `<div class="aviso aviso--erro" style="margin-top:20px">${esc(st.erro)}</div>` : ""}
    ${!r.linhas.length
      ? `<p style="margin-top:24px;color:var(--tinta-2)">Ainda não há nada aqui.</p>
         <p style="margin-top:20px"><a class="btn" href="/loja/">Ir para a loja</a></p>`
      : `<div class="colunas colunas--7x5" style="margin-top:36px;align-items:start">
        <div>
          <form method="post" action="/carrinho/atualizar">
          ${r.linhas.map((l) => `
            <div class="carrinho-linha">
              <img src="${esc(l.produto.imagem)}" alt="" width="84" height="64" loading="lazy">
              <div>
                <a href="/loja/${esc(l.produto.slug)}/" style="font-weight:800;text-decoration:none">${esc(l.produto.nome)}</a>
                <div style="font-size:var(--t-mini);color:var(--tinta-3)">${dinheiro(l.produto.preco)} cada</div>
                <div style="margin-top:8px" class="qtd">
                  <button type="button" data-qtd="-" aria-label="Diminuir">−</button>
                  <input name="q_${l.produto.id}" value="${l.qtd}" inputmode="numeric"
                         aria-label="Quantidade de ${esc(l.produto.nome)}">
                  <button type="button" data-qtd="+" aria-label="Aumentar">+</button>
                </div>
              </div>
              <div style="text-align:right">
                <b class="num" style="font-size:var(--t-md)">${dinheiro(l.subtotal)}</b><br>
                <button class="btn btn--fino btn--vazio" type="submit" name="remover" value="${l.produto.id}"
                        style="margin-top:8px">remover</button>
              </div>
            </div>`).join("")}
            <p style="margin-top:24px"><button class="btn btn--vazio btn--fino" type="submit">Atualizar quantidades</button></p>
          </form>
        </div>
        <aside>
          <div class="resultado">
            <h3>Resumo</h3>
            <div class="resultado__linha"><span>${r.itens} ${r.itens === 1 ? "item" : "itens"}</span>
              <b>${dinheiro(r.total)}</b></div>
            <div class="resultado__linha"><span>Frete</span><b>a combinar</b></div>
            <div class="resultado__linha resultado__grande"><span>Total</span><b>${dinheiro(r.total)}</b></div>
            <p style="margin-top:16px;font-size:.85rem;color:#9fb0d4">${esc(txt("loja.aviso_frete"))}</p>
            <p style="margin-top:20px"><a class="btn" style="width:100%" href="/checkout/">Fechar pedido</a></p>
          </div>
        </aside>
      </div>`}
  </div>
</section>`;
  return pagina({
    caminho: "/carrinho/", noindex: true,
    titulo: "Carrinho — Riacho Solar",
    descricao: "Itens do seu pedido.",
    corpo,
  });
}

/* -------------------------------------------------------------- o checkout */
function checkout(itens, estado) {
  const r = resolver(itens);
  const st = estado || {};
  if (!r.linhas.length) return carrinho(itens, {});

  const corpo =
`<section class="faixa">
  <div class="limite">
    <p class="espinho">Fechamento</p>
    <h1>Seus dados</h1>
    ${st.erro ? `<div class="aviso aviso--erro" style="margin-top:20px">${esc(st.erro)}</div>` : ""}
    <div class="colunas colunas--7x5" style="margin-top:36px;align-items:start">
      <form method="post" action="/checkout/">
        <div class="colunas colunas--2">
          <label class="campo"><span>Nome completo</span>
            <input name="nome" required maxlength="120" value="${esc(st.nome || "")}"></label>
          <label class="campo"><span>CPF ou CNPJ</span>
            <input name="documento" required maxlength="20" inputmode="numeric"
                   value="${esc(st.documento || "")}"></label>
        </div>
        <div class="colunas colunas--2">
          <label class="campo"><span>WhatsApp</span>
            <input name="telefone" data-fone required maxlength="20" inputmode="tel"
                   value="${esc(st.telefone || "")}"></label>
          <label class="campo"><span>E-mail</span>
            <input type="email" name="email" required maxlength="160" value="${esc(st.email || "")}"></label>
        </div>
        <div class="colunas colunas--2">
          <label class="campo"><span>CEP</span>
            <input name="cep" maxlength="9" inputmode="numeric" value="${esc(st.cep || "")}"></label>
          <label class="campo"><span>Cidade / UF</span>
            <input name="cidade" maxlength="90" value="${esc(st.cidade || "")}"></label>
        </div>
        <label class="campo"><span>Endereço com número e complemento</span>
          <input name="endereco" maxlength="200" value="${esc(st.endereco || "")}"></label>
        <label class="campo"><span>Forma de pagamento</span>
          <select name="pagamento">
            <option value="pix">PIX — à vista, com o preço da tela</option>
            <option value="cartao">Cartão de crédito — combinamos as parcelas</option>
            <option value="boleto">Boleto</option>
            <option value="financiamento">Financiamento solar — a gente indica</option>
          </select></label>
        <label class="campo"><span>Observação (opcional)</span>
          <textarea name="observacao" rows="4" maxlength="1000">${esc(st.observacao || "")}</textarea>
          <small>Quer instalação junto? Escreva aqui a cidade e o tipo de telhado.</small></label>
        <label style="position:absolute;left:-9999px" aria-hidden="true">
          Não preencha<input name="assunto_extra" tabindex="-1" autocomplete="off"></label>
        <p style="font-size:.82rem;color:var(--tinta-3);margin:0 0 18px">
          O pedido é registrado e a Riacho Solar confirma o frete e o pagamento por WhatsApp antes de qualquer cobrança.
          <a href="/privacidade/">Como tratamos seus dados</a>.</p>
        <button class="btn" type="submit">Enviar pedido</button>
      </form>
      <aside>
        <div class="resultado">
          <h3>O que vai no pedido</h3>
          ${r.linhas.map((l) => `<div class="resultado__linha">
            <span>${l.qtd}× ${esc(l.produto.nome)}</span><b>${dinheiro(l.subtotal)}</b></div>`).join("")}
          <div class="resultado__linha resultado__grande"><span>Total</span><b>${dinheiro(r.total)}</b></div>
          <p style="margin-top:16px;font-size:.85rem;color:#9fb0d4">
            Frete e prazo confirmados por WhatsApp. Nada é cobrado antes disso.</p>
        </div>
      </aside>
    </div>
  </div>
</section>`;
  return pagina({
    caminho: "/checkout/", noindex: true,
    titulo: "Fechar pedido — Riacho Solar",
    descricao: "Dados para o pedido.",
    corpo,
  });
}

function pedidoFeito(codigo) {
  const p = Q.um("SELECT * FROM pedidos WHERE codigo = ?", codigo);
  if (!p) return null;
  const itens = Q.todos("SELECT * FROM pedido_itens WHERE pedido_id = ?", p.id);
  const corpo =
`<section class="faixa">
  <div class="limite estreito" style="margin-inline:auto">
    <div class="aviso aviso--ok" style="font-size:var(--t-md);padding:20px">
      Pedido registrado. Guarde o código <b class="num">${esc(p.codigo)}</b>.</div>
    <h1 style="margin-top:32px">Obrigado, ${esc(p.nome.split(" ")[0])}</h1>
    <p style="margin-top:16px;color:var(--tinta-2)">A Riacho Solar vai confirmar o frete, o prazo e a forma de
    pagamento pelo WhatsApp <b class="num">${esc(p.telefone)}</b>. <b>Nada é cobrado antes dessa confirmação.</b></p>
    <div class="cartao" style="margin-top:32px">
      <h3>Resumo</h3>
      ${itens.map((i) => `<div class="resultado__linha" style="border-color:var(--borda)">
        <span style="color:var(--tinta-2)">${i.quantidade}× ${esc(i.nome)}</span>
        <b class="num" style="color:var(--noite)">${dinheiro(i.preco * i.quantidade)}</b></div>`).join("")}
      <div class="resultado__linha" style="border:0">
        <span style="color:var(--tinta-2)"><b>Total</b></span>
        <b class="num" style="color:var(--noite);font-size:var(--t-lg)">${dinheiro(p.total)}</b></div>
    </div>
    <div class="arco__acoes" style="margin-top:28px">
      <a class="btn" href="${zapLink("Olá! Fiz o pedido " + p.codigo + " no site.")}"
         target="_blank" rel="noopener">Falar sobre o pedido</a>
      <a class="btn btn--vazio" href="/loja/">Continuar comprando</a>
      <button class="btn btn--vazio" type="button" onclick="window.print()">Imprimir</button>
    </div>
  </div>
</section>`;
  return pagina({
    caminho: "/pedido/" + p.codigo + "/", noindex: true,
    titulo: "Pedido " + p.codigo + " — Riacho Solar",
    descricao: "Pedido registrado.",
    corpo,
  });
}

module.exports = {
  lista, produto, carrinho, checkout, pedidoFeito,
  lerCarrinho, escreverCarrinho, resolver, MAX_ITEM,
};
