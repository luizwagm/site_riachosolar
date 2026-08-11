"use strict";
/* ==========================================================================
   /restrito — a loja e o atendimento

   Aqui se toca o DIA: pedido que chegou, contato para responder. É a tela em
   que o atendente passa o expediente, e por isso ela não tem nenhum botão que
   mexa no site — quem entra aqui não consegue despublicar a home nem sem
   querer.

   O ADMINISTRADOR TAMBÉM ENTRA, porque numa empresa de dois é ele quem atende.
   O contrário não vale: atendente não entra no /admin.

   O FUNIL DO CONTATO tem cinco situações e elas não são decoração — é a única
   forma de saber quantos orçamentos viram venda, que é a pergunta que decide
   se vale continuar anunciando.
   ========================================================================== */
const { Q, ajuste } = require("./db");
const { esc, dinheiro, zapLink } = require("./layout");
const P = require("./painel");

const COOKIE = "atd";
const MENU = [
  ["Dia a dia", [["/restrito/", "Hoje"], ["/restrito/pedidos/", "Pedidos"],
                 ["/restrito/contatos/", "Contatos e orçamentos"]]],
  ["Consulta", [["/restrito/produtos/", "Estoque"], ["/restrito/relatorio/", "Relatório"]]],
];

const SIT_PEDIDO = ["novo", "pago", "separado", "enviado", "entregue", "cancelado"];
const SIT_CONTATO = ["novo", "atendendo", "proposta", "fechado", "perdido"];
const COR = {
  novo: "sol", pago: "ok", separado: "info", enviado: "info", entregue: "ok", cancelado: "",
  atendendo: "info", proposta: "sol", fechado: "ok", perdido: "",
};
const selo = (s) => `<span class="selo ${COR[s] ? "selo--" + COR[s] : ""}">${esc(s)}</span>`;
const quando = (iso) => {
  const d = new Date(String(iso).replace(" ", "T") + "Z");
  return isNaN(d) ? esc(iso) : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
};

function pagina(sessao, aqui, titulo, corpo, aviso) {
  return P.casca({
    titulo, painel: "Atendimento", inicio: "/restrito/", sair: "/restrito/sair",
    menu: MENU, aqui, sessao, corpo, aviso,
  });
}

/* ------------------------------------------------------------------ HOJE */
function hoje(sessao) {
  const novos = Q.todos("SELECT * FROM pedidos WHERE situacao = 'novo' ORDER BY criado_em DESC LIMIT 10");
  const contatos = Q.todos("SELECT * FROM contatos WHERE situacao = 'novo' ORDER BY criado_em DESC LIMIT 10");
  const n = (sql, ...a) => Q.um(sql, ...a).c;
  const receita = Q.um(
    "SELECT COALESCE(SUM(total),0) t FROM pedidos WHERE situacao NOT IN ('cancelado','novo')").t;

  const corpo = `
<h1>Hoje</h1>
<p class="sub">O que está esperando resposta.</p>
<div class="cartoes">
  <div class="cartao ${novos.length ? "cartao--alerta" : ""}">
    <b class="num">${novos.length}</b><span>pedidos novos</span></div>
  <div class="cartao ${contatos.length ? "cartao--alerta" : ""}">
    <b class="num">${contatos.length}</b><span>contatos sem resposta</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM contatos WHERE situacao='atendendo'")}</b>
    <span>em atendimento</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM contatos WHERE situacao='fechado'")}</b>
    <span>fechados</span></div>
  <div class="cartao"><b class="num">${dinheiro(receita)}</b><span>em pedidos confirmados</span></div>
</div>

<div class="bloco">
  <h2>Pedidos novos</h2>
  ${novos.length ? tabelaPedidos(novos) : '<p class="vazio">Nenhum pedido esperando.</p>'}
</div>
<div class="bloco">
  <h2>Contatos sem resposta</h2>
  ${contatos.length ? tabelaContatos(contatos) : '<p class="vazio">Tudo respondido.</p>'}
</div>`;
  return pagina(sessao, "/restrito/", "Hoje", corpo);
}

function tabelaPedidos(lista) {
  return `<div class="tabela"><table><thead><tr>
    <th>Código</th><th>Cliente</th><th>Quando</th><th class="num">Total</th><th>Situação</th><th></th>
    </tr></thead><tbody>
    ${lista.map((p) => `<tr>
      <td><b class="num">${esc(p.codigo)}</b></td>
      <td>${esc(p.nome)}<br><small>${esc(p.telefone)}</small></td>
      <td>${quando(p.criado_em)}</td>
      <td class="num">${dinheiro(p.total)}</td>
      <td>${selo(p.situacao)}</td>
      <td><a class="btn btn--fino btn--vazio" href="/restrito/pedidos/?id=${p.id}">abrir</a></td>
    </tr>`).join("")}</tbody></table></div>`;
}
function tabelaContatos(lista) {
  return `<div class="tabela"><table><thead><tr>
    <th>Quem</th><th>Origem</th><th>Conta de luz</th><th>Quando</th><th>Situação</th><th></th>
    </tr></thead><tbody>
    ${lista.map((c) => `<tr>
      <td>${esc(c.nome || "(pelo simulador)")}<br><small>${esc(c.telefone || c.email || "—")}</small></td>
      <td>${esc(c.origem)}</td>
      <td class="num">${c.conta ? dinheiro(c.conta) : "—"}</td>
      <td>${quando(c.criado_em)}</td>
      <td>${selo(c.situacao)}</td>
      <td><a class="btn btn--fino btn--vazio" href="/restrito/contatos/?id=${c.id}">abrir</a></td>
    </tr>`).join("")}</tbody></table></div>`;
}

/* --------------------------------------------------------------- PEDIDOS */
function pedidos(sessao, query, aviso) {
  const id = Number(query.id) | 0;
  if (id) return pedido(sessao, id, aviso);
  const sit = SIT_PEDIDO.includes(query.s) ? query.s : "";
  const lista = Q.todos(
    "SELECT * FROM pedidos " + (sit ? "WHERE situacao = ? " : "") + "ORDER BY criado_em DESC LIMIT 200",
    ...(sit ? [sit] : []));
  const corpo = `
<h1>Pedidos</h1>
<nav class="abas">
  <a href="/restrito/pedidos/" class="${sit ? "" : "on"}">Todos</a>
  ${SIT_PEDIDO.map((s) => `<a href="/restrito/pedidos/?s=${s}" class="${sit === s ? "on" : ""}">${s}
    <span class="num">${Q.um("SELECT COUNT(*) c FROM pedidos WHERE situacao = ?", s).c}</span></a>`).join("")}
</nav>
${lista.length ? tabelaPedidos(lista) : '<p class="vazio">Nada aqui.</p>'}`;
  return pagina(sessao, "/restrito/pedidos/", "Pedidos", corpo, aviso);
}

function pedido(sessao, id, aviso) {
  const p = Q.um("SELECT * FROM pedidos WHERE id = ?", id);
  if (!p) return pedidos(sessao, {}, { tipo: "erro", texto: "Pedido não encontrado." });
  const itens = Q.todos("SELECT * FROM pedido_itens WHERE pedido_id = ?", id);
  const corpo = `
<p><a href="/restrito/pedidos/">← todos os pedidos</a></p>
<h1>Pedido <span class="num">${esc(p.codigo)}</span> ${selo(p.situacao)}</h1>
<p class="sub">Recebido em ${quando(p.criado_em)}.</p>
<div class="duas-colunas">
  <div>
    <div class="bloco">
      <h2>Itens</h2>
      <div class="tabela"><table><tbody>
        ${itens.map((i) => `<tr><td>${i.quantidade}× ${esc(i.nome)}</td>
          <td class="num">${dinheiro(i.preco * i.quantidade)}</td></tr>`).join("")}
        <tr><td><b>Total</b></td><td class="num"><b>${dinheiro(p.total)}</b></td></tr>
      </tbody></table></div>
      <p><small>Nome e preço são os do momento da compra — mudar o produto na loja não mexe neste pedido.</small></p>
    </div>
    ${p.observacao ? `<div class="bloco"><h2>Observação do cliente</h2>
      <p style="white-space:pre-wrap">${esc(p.observacao)}</p></div>` : ""}
  </div>
  <div>
    <div class="bloco">
      <h2>Cliente</h2>
      <p><b>${esc(p.nome)}</b><br>
      ${esc(p.documento || "—")}<br>
      <a href="${zapLink("Olá " + p.nome.split(" ")[0] + "! Sobre o pedido " + p.codigo + "…")
        .replace(/wa\.me\/\d+/, "wa.me/55" + String(p.telefone).replace(/\D/g, ""))}"
        target="_blank" rel="noopener">${esc(p.telefone)}</a><br>
      <a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p>
      <p>${esc(p.endereco || "")}<br>${esc(p.cidade || "")} ${esc(p.uf || "")} ${esc(p.cep || "")}</p>
      <p>Pagamento escolhido: <b>${esc(p.pagamento)}</b></p>
    </div>
    <div class="bloco">
      <h2>Andamento</h2>
      <form method="post" action="/restrito/pedidos/">
        <input type="hidden" name="id" value="${p.id}">
        <label class="campo"><span>Situação</span>
          <select name="situacao">${SIT_PEDIDO.map((s) =>
            `<option value="${s}"${p.situacao === s ? " selected" : ""}>${s}</option>`).join("")}</select></label>
        <label class="campo"><span>Frete (R$)</span>
          <input name="frete" data-moeda inputmode="decimal"
                 value="${p.frete ? (p.frete / 100).toFixed(2).replace(".", ",") : ""}"></label>
        <button class="btn" type="submit">Salvar</button>
      </form>
      <p style="margin-top:14px"><button class="btn btn--vazio btn--fino" type="button"
        onclick="window.print()">Imprimir pedido</button></p>
    </div>
  </div>
</div>`;
  return pagina(sessao, "/restrito/pedidos/", "Pedido " + p.codigo, corpo, aviso);
}

/* -------------------------------------------------------------- CONTATOS */
function contatos(sessao, query, aviso) {
  const id = Number(query.id) | 0;
  if (id) return contato(sessao, id, aviso);
  const sit = SIT_CONTATO.includes(query.s) ? query.s : "";
  const lista = Q.todos(
    "SELECT * FROM contatos " + (sit ? "WHERE situacao = ? " : "") + "ORDER BY criado_em DESC LIMIT 300",
    ...(sit ? [sit] : []));
  const corpo = `
<h1>Contatos e orçamentos</h1>
<p class="sub">Quem preencheu o formulário e quem usou o simulador. Quem simulou já disse quanto paga de luz —
é o contato mais quente que o site produz.</p>
<nav class="abas">
  <a href="/restrito/contatos/" class="${sit ? "" : "on"}">Todos</a>
  ${SIT_CONTATO.map((s) => `<a href="/restrito/contatos/?s=${s}" class="${sit === s ? "on" : ""}">${s}
    <span class="num">${Q.um("SELECT COUNT(*) c FROM contatos WHERE situacao = ?", s).c}</span></a>`).join("")}
</nav>
${lista.length ? tabelaContatos(lista) : '<p class="vazio">Nada aqui.</p>'}`;
  return pagina(sessao, "/restrito/contatos/", "Contatos", corpo, aviso);
}

function contato(sessao, id, aviso) {
  const c = Q.um("SELECT * FROM contatos WHERE id = ?", id);
  if (!c) return contatos(sessao, {}, { tipo: "erro", texto: "Contato não encontrado." });
  let sim = null;
  try { sim = c.simulacao ? JSON.parse(c.simulacao) : null; } catch { sim = null; }
  const fone = String(c.telefone || "").replace(/\D/g, "");
  const corpo = `
<p><a href="/restrito/contatos/">← todos os contatos</a></p>
<h1>${esc(c.nome || "Contato pelo simulador")} ${selo(c.situacao)}</h1>
<p class="sub">${esc(c.origem)} · ${quando(c.criado_em)}</p>
<div class="duas-colunas">
  <div>
    <div class="bloco">
      <h2>O que a pessoa disse</h2>
      <dl class="dados">
        <dt>Telefone</dt><dd>${fone ? `<a href="https://wa.me/55${fone}" target="_blank" rel="noopener">${esc(c.telefone)}</a>` : "—"}</dd>
        <dt>E-mail</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "—"}</dd>
        <dt>Cidade</dt><dd>${esc(c.cidade || "—")}</dd>
        <dt>Tipo de imóvel</dt><dd>${esc(c.tipo || "—")}</dd>
        <dt>Conta de luz</dt><dd class="num">${c.conta ? dinheiro(c.conta) : "—"}</dd>
      </dl>
      ${c.mensagem ? `<p style="white-space:pre-wrap;margin-top:16px">${esc(c.mensagem)}</p>` : ""}
      ${sim ? `<div class="aviso aviso--info" style="margin-top:16px">
        <b>Simulou no site:</b> ligação ${esc(sim.ligacao || "—")},
        sistema de <b class="num">${sim.kwp ? sim.kwp.toFixed(2) : "?"} kWp</b>,
        retorno em <b class="num">${sim.payback ? sim.payback.toFixed(1) : "?"} anos</b>.</div>` : ""}
    </div>
  </div>
  <div>
    <div class="bloco">
      <h2>Atendimento</h2>
      <form method="post" action="/restrito/contatos/">
        <input type="hidden" name="id" value="${c.id}">
        <label class="campo"><span>Situação</span>
          <select name="situacao">${SIT_CONTATO.map((s) =>
            `<option value="${s}"${c.situacao === s ? " selected" : ""}>${s}</option>`).join("")}</select></label>
        <label class="campo"><span>Anotação interna</span>
          <textarea name="anotacao" rows="8">${esc(c.anotacao || "")}</textarea>
          <small>Só o atendimento vê. A pessoa nunca lê isto.</small></label>
        <button class="btn" type="submit">Salvar</button>
      </form>
      ${fone ? `<p style="margin-top:14px"><a class="btn btn--vazio" style="width:100%"
        href="https://wa.me/55${fone}?text=${encodeURIComponent(
          "Olá" + (c.nome ? " " + c.nome.split(" ")[0] : "") +
          "! Aqui é da Riacho Solar. Recebemos seu contato pelo site.")}"
        target="_blank" rel="noopener">Chamar no WhatsApp</a></p>` : ""}
    </div>
  </div>
</div>`;
  return pagina(sessao, "/restrito/contatos/", "Contato", corpo, aviso);
}

/* --------------------------------------------------------------- ESTOQUE */
function produtos(sessao, aviso) {
  const lista = Q.todos("SELECT * FROM produtos WHERE ativo = 1 ORDER BY estoque, nome");
  const corpo = `
<h1>Estoque</h1>
<p class="sub">Só para consultar e ajustar a quantidade. Preço, foto e texto ficam no painel do site.</p>
<div class="tabela"><table><thead><tr><th>Produto</th><th class="num">Preço</th>
<th class="num">Estoque</th><th></th></tr></thead><tbody>
${lista.map((p) => `<tr class="${p.estoque <= 0 ? "linha--alerta" : ""}">
  <td><b>${esc(p.nome)}</b><br><small>${esc(p.categoria)}</small></td>
  <td class="num">${dinheiro(p.preco)}</td>
  <td class="num">${p.estoque}</td>
  <td><form method="post" action="/restrito/produtos/" class="linha-form">
    <input type="hidden" name="id" value="${p.id}">
    <input name="estoque" inputmode="numeric" value="${p.estoque}" style="width:90px">
    <button class="btn btn--fino" type="submit">salvar</button>
  </form></td>
</tr>`).join("")}
</tbody></table></div>`;
  return pagina(sessao, "/restrito/produtos/", "Estoque", corpo, aviso);
}

/* ------------------------------------------------------------- RELATÓRIO */
function relatorio(sessao, query) {
  const de = /^\d{4}-\d{2}-\d{2}$/.test(query.de) ? query.de
    : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const ate = /^\d{4}-\d{2}-\d{2}$/.test(query.ate) ? query.ate
    : new Date().toISOString().slice(0, 10);

  const ped = Q.um(
    "SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM pedidos " +
    "WHERE date(criado_em) BETWEEN ? AND ? AND situacao <> 'cancelado'", de, ate);
  const cont = Q.todos(
    "SELECT situacao, COUNT(*) n FROM contatos WHERE date(criado_em) BETWEEN ? AND ? GROUP BY situacao",
    de, ate);
  const maisVendidos = Q.todos(
    "SELECT i.nome, SUM(i.quantidade) q, SUM(i.quantidade * i.preco) t FROM pedido_itens i " +
    "JOIN pedidos p ON p.id = i.pedido_id WHERE date(p.criado_em) BETWEEN ? AND ? " +
    "AND p.situacao <> 'cancelado' GROUP BY i.nome ORDER BY q DESC LIMIT 10", de, ate);
  const total = cont.reduce((s, c) => s + c.n, 0);
  const fechados = (cont.find((c) => c.situacao === "fechado") || { n: 0 }).n;

  const corpo = `
<h1>Relatório</h1>
<form method="get" action="/restrito/relatorio/" class="linha-form" style="margin-bottom:24px">
  <label class="campo"><span>De</span><input type="date" name="de" value="${esc(de)}"></label>
  <label class="campo"><span>Até</span><input type="date" name="ate" value="${esc(ate)}"></label>
  <button class="btn" type="submit">Ver</button>
</form>
<div class="cartoes">
  <div class="cartao"><b class="num">${ped.n}</b><span>pedidos</span></div>
  <div class="cartao"><b class="num">${dinheiro(ped.t)}</b><span>em pedidos</span></div>
  <div class="cartao"><b class="num">${total}</b><span>contatos</span></div>
  <div class="cartao"><b class="num">${total ? Math.round(fechados / total * 100) : 0}%</b>
    <span>viraram venda</span></div>
</div>
<div class="bloco">
  <h2>Funil dos contatos</h2>
  ${total ? `<div class="tabela"><table><tbody>
    ${SIT_CONTATO.map((s) => {
      const n = (cont.find((c) => c.situacao === s) || { n: 0 }).n;
      return `<tr><td>${selo(s)}</td><td class="num">${n}</td>
        <td style="width:60%"><div class="barra-linha"><i style="width:${total ? n / total * 100 : 0}%"></i></div></td></tr>`;
    }).join("")}</tbody></table></div>`
  : '<p class="vazio">Nenhum contato no período.</p>'}
</div>
<div class="bloco">
  <h2>Mais vendidos</h2>
  ${maisVendidos.length ? `<div class="tabela"><table><thead><tr><th>Produto</th>
    <th class="num">Unidades</th><th class="num">Valor</th></tr></thead><tbody>
    ${maisVendidos.map((m) => `<tr><td>${esc(m.nome)}</td><td class="num">${m.q}</td>
      <td class="num">${dinheiro(m.t)}</td></tr>`).join("")}</tbody></table></div>`
  : '<p class="vazio">Nenhuma venda no período.</p>'}
</div>`;
  return pagina(sessao, "/restrito/relatorio/", "Relatório", corpo);
}

/* ----------------------------------------------------------------- ROTAS */
async function rotas(req, res, ctx) {
  const { caminho, query, cookies, lerCorpo, responder, redirecionar, ipDe } = ctx;
  const sessao = P.sessaoDe(cookies, COOKIE);
  const html = (s, c) => responder(res, s, c, "text/html; charset=utf-8", { "Cache-Control": "no-store" });
  const form = (t) => Object.fromEntries(new URLSearchParams(t));
  const centavos = (s) => {
    const t = String(s || "").replace(/[^\d,.-]/g, "");
    if (!t) return 0;
    const n = t.lastIndexOf(",") > t.lastIndexOf(".")
      ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    return Math.round((Number(n) || 0) * 100);
  };

  if (caminho === "/restrito/sair") {
    P.sair(cookies, COOKIE);
    return redirecionar(res, "/restrito/", { "Set-Cookie": P.cookieFora(COOKIE) });
  }
  if (!sessao) {
    if (req.method === "POST") {
      const d = form(await lerCorpo(req, 8 * 1024));
      const r = P.entrar(d.usuario, d.senha, ipDe(req));
      if (r.erro) {
        return html(401, P.telaLogin({ titulo: "Atendimento",
          subtitulo: "Pedidos e contatos", acao: "/restrito/", erro: r.erro, usuario: d.usuario }));
      }
      return redirecionar(res, "/restrito/", { "Set-Cookie": P.cookieSessao(COOKIE, r.id) });
    }
    return html(200, P.telaLogin({ titulo: "Atendimento",
      subtitulo: "Pedidos e contatos", acao: "/restrito/" }));
  }

  if (req.method === "POST") {
    const d = form(await lerCorpo(req, 64 * 1024));
    const id = Number(d.id) | 0;

    if (caminho === "/restrito/pedidos/") {
      const sit = SIT_PEDIDO.includes(d.situacao) ? d.situacao : "novo";
      Q.roda("UPDATE pedidos SET situacao = ?, frete = ? WHERE id = ?", sit, centavos(d.frete), id);
      return html(200, pedido(sessao, id, { tipo: "ok", texto: "Pedido atualizado." }));
    }
    if (caminho === "/restrito/contatos/") {
      const sit = SIT_CONTATO.includes(d.situacao) ? d.situacao : "novo";
      Q.roda("UPDATE contatos SET situacao = ?, anotacao = ? WHERE id = ?",
        sit, String(d.anotacao || "").slice(0, 4000), id);
      return html(200, contato(sessao, id, { tipo: "ok", texto: "Salvo." }));
    }
    if (caminho === "/restrito/produtos/") {
      Q.roda("UPDATE produtos SET estoque = ? WHERE id = ?", Number(d.estoque) | 0, id);
      return html(200, produtos(sessao, { tipo: "ok", texto: "Estoque atualizado." }));
    }
    return html(404, pagina(sessao, "", "Não encontrado", "<h1>Não encontrado</h1>"));
  }

  if (caminho === "/restrito") return redirecionar(res, "/restrito/");
  if (caminho === "/restrito/") return html(200, hoje(sessao));
  if (caminho === "/restrito/pedidos/") return html(200, pedidos(sessao, query));
  if (caminho === "/restrito/contatos/") return html(200, contatos(sessao, query));
  if (caminho === "/restrito/produtos/") return html(200, produtos(sessao));
  if (caminho === "/restrito/relatorio/") return html(200, relatorio(sessao, query));
  return html(404, pagina(sessao, "", "Não encontrado", "<h1>Página não encontrada</h1>"));
}

module.exports = { COOKIE, MENU, rotas, SIT_PEDIDO, SIT_CONTATO };
