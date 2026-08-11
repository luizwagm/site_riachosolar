"use strict";
/* ==========================================================================
   /admin — o painel do dono do site

   REGRA DA CASA: tudo que aparece no site é editável aqui. Não existe texto,
   número ou imagem dentro do HTML — todos saem da tabela `textos` ou de
   `ajustes`, e este painel lista o que existe no banco em vez de ter uma tela
   escrita à mão por seção. Assim, quando eu acrescentar uma seção nova ao
   site, ela APARECE no painel sozinha: não há como eu esquecer de "expor no
   admin" um campo que criei.
   ========================================================================== */
const fs = require("node:fs");
const path = require("node:path");
const { Q, txt, gravarTexto, ajuste, gravarAjuste, CAMINHO } = require("./db");
const { esc, dinheiro } = require("./layout");
const P = require("./painel");
const { AJUSTES } = require("./conteudo");

const COOKIE = "adm";
const MENU = [
  ["Site", [["/admin/", "Visão geral"], ["/admin/textos/", "Textos das páginas"],
            ["/admin/imagens/", "Imagens"]]],
  ["Conteúdo", [["/admin/produtos/", "Produtos da loja"], ["/admin/materias/", "Feed"]]],
  ["Configuração", [["/admin/empresa/", "Dados da empresa"], ["/admin/calculo/", "Tarifa e cálculo"],
                    ["/admin/usuarios/", "Usuários"]]],
  ["Operação", [["/admin/acessos/", "Acessos"], ["/admin/backup/", "Backup"]]],
];

const rot = (s) => esc(s);
function pagina(sessao, aqui, titulo, corpo, aviso) {
  return P.casca({
    titulo, painel: "Painel do site", inicio: "/admin/", sair: "/admin/sair",
    menu: MENU, aqui, sessao, corpo, aviso,
  });
}

/* ---------------------------------------------------------------- telas */
function visaoGeral(sessao) {
  const hoje = new Date().toISOString().slice(0, 10);
  const n = (sql, ...a) => Q.um(sql, ...a).c;
  const corpo = `
<h1>Visão geral</h1>
<p class="sub">O que está no ar agora.</p>
<div class="cartoes">
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM produtos WHERE ativo = 1")}</b>
    <span>produtos publicados</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM materias WHERE publicado = 1")}</b>
    <span>matérias no feed</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM pedidos WHERE situacao <> 'cancelado'")}</b>
    <span>pedidos recebidos</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM contatos WHERE situacao = 'novo'")}</b>
    <span>contatos sem resposta</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(DISTINCT ip_hash) c FROM acessos WHERE dia = ?", hoje)}</b>
    <span>visitantes hoje</span></div>
  <div class="cartao"><b class="num">${n("SELECT COUNT(*) c FROM textos")}</b>
    <span>textos editáveis</span></div>
</div>

<div class="bloco">
  <h2>Situação do site</h2>
  <form method="post" action="/admin/situacao">
    <label class="check"><input type="checkbox" name="em_construcao" value="1"
      ${ajuste("em_construcao", "0") === "1" ? "checked" : ""}>
      <span><b>Deixar o site em construção</b><br>
      <small>Todas as páginas respondem "em breve" e os buscadores param de indexar.
      O painel continua aberto.</small></span></label>
    <label class="check"><input type="checkbox" name="loja_ativa" value="1"
      ${ajuste("loja_ativa", "1") === "1" ? "checked" : ""}>
      <span><b>Loja aberta para pedidos</b><br>
      <small>Desmarcado, os produtos continuam à vista mas o botão de comprar some.</small></span></label>
    <button class="btn" type="submit">Salvar</button>
  </form>
</div>

<div class="bloco">
  <h2>Atalhos</h2>
  <p><a class="btn btn--vazio" href="/admin/textos/">Mudar textos das páginas</a>
     <a class="btn btn--vazio" href="/admin/produtos/">Cadastrar produto</a>
     <a class="btn btn--vazio" href="/admin/materias/">Escrever no feed</a>
     <a class="btn btn--vazio" href="/restrito/" target="_blank" rel="noopener">Abrir o atendimento ↗</a></p>
</div>`;
  return pagina(sessao, "/admin/", "Visão geral", corpo);
}

/* ---- TEXTOS: gerado a partir do BANCO, um formulário por grupo ---------- */
function textos(sessao, query, aviso) {
  /* `GROUP BY` e não `DISTINCT`: o SQLite recusa agregado no ORDER BY de um
     SELECT DISTINCT — "misuse of aggregate: MIN()". E a ordem tem de ser a da
     primeira aparição no site, não alfabética: o painel lê como a página lê. */
  const grupos = Q.todos("SELECT grupo, MIN(ordem) o FROM textos GROUP BY grupo ORDER BY o")
    .map((g) => g.grupo);
  const atual = grupos.includes(query.g) ? query.g : grupos[0];
  const itens = Q.todos("SELECT * FROM textos WHERE grupo = ? ORDER BY ordem", atual);

  const campo = (t) => {
    const v = txt(t.chave);
    if (t.tipo === "imagem") {
      return `<label class="campo"><span>${rot(t.rotulo)}</span>
        <input name="${esc(t.chave)}" value="${esc(v)}" data-imagem>
        <small>Caminho da imagem. Use a tela <a href="/admin/imagens/">Imagens</a> para ver o que existe.</small>
        ${v ? `<img class="previa" src="${esc(v)}" alt="" loading="lazy">` : ""}</label>`;
    }
    if (t.tipo === "rico") {
      return `<label class="campo"><span>${rot(t.rotulo)}</span>
        <textarea name="${esc(t.chave)}" rows="8">${esc(v)}</textarea>
        <small>Aceita &lt;p&gt;, &lt;b&gt;, &lt;em&gt;, &lt;a&gt;, listas e &lt;h2&gt;. O resto é removido por segurança.</small></label>`;
    }
    if (t.tipo === "texto") {
      return `<label class="campo"><span>${rot(t.rotulo)}</span>
        <textarea name="${esc(t.chave)}" rows="3">${esc(v)}</textarea></label>`;
    }
    return `<label class="campo"><span>${rot(t.rotulo)}</span>
      <input name="${esc(t.chave)}" value="${esc(v)}"></label>`;
  };

  const corpo = `
<h1>Textos das páginas</h1>
<p class="sub">Tudo que está escrito no site sai daqui. Salvou, apareceu — não há passo de publicação.</p>
<nav class="abas">
  ${grupos.map((g) => `<a href="/admin/textos/?g=${encodeURIComponent(g)}"
     class="${g === atual ? "on" : ""}">${rot(g)}</a>`).join("")}
</nav>
<form method="post" action="/admin/textos/">
  <input type="hidden" name="__grupo" value="${esc(atual)}">
  <div class="bloco">${itens.map(campo).join("")}</div>
  <div class="barra-salvar"><button class="btn" type="submit">Salvar ${rot(atual)}</button></div>
</form>`;
  return pagina(sessao, "/admin/textos/", "Textos", corpo, aviso);
}

/* ---- PRODUTOS ---------------------------------------------------------- */
function produtos(sessao, query, aviso) {
  const id = Number(query.id) | 0;
  if (query.novo !== undefined || id) return produtoForm(sessao, id, aviso);
  const lista = Q.todos("SELECT * FROM produtos ORDER BY ativo DESC, ordem, id");
  const corpo = `
<h1>Produtos da loja</h1>
<p class="sub">${lista.length} cadastrados. O preço aparece no site exatamente como está aqui.</p>
<p><a class="btn" href="/admin/produtos/?novo">+ Novo produto</a></p>
<div class="tabela">
<table><thead><tr><th></th><th>Nome</th><th>Categoria</th><th class="num">Preço</th>
<th class="num">Estoque</th><th>Situação</th><th></th></tr></thead><tbody>
${lista.map((p) => `<tr>
  <td>${p.imagem ? `<img class="mini" src="${esc(p.imagem)}" alt="" loading="lazy">` : ""}</td>
  <td><b>${esc(p.nome)}</b><br><small>/loja/${esc(p.slug)}/</small></td>
  <td>${esc(p.categoria)}</td>
  <td class="num">${dinheiro(p.preco)}</td>
  <td class="num">${p.estoque}</td>
  <td>${p.ativo ? '<span class="selo selo--ok">no ar</span>' : '<span class="selo">fora do ar</span>'}
      ${p.destaque ? '<span class="selo selo--sol">destaque</span>' : ""}</td>
  <td><a class="btn btn--fino btn--vazio" href="/admin/produtos/?id=${p.id}">editar</a></td>
</tr>`).join("")}
</tbody></table></div>`;
  return pagina(sessao, "/admin/produtos/", "Produtos", corpo, aviso);
}

function produtoForm(sessao, id, aviso) {
  const p = id ? Q.um("SELECT * FROM produtos WHERE id = ?", id) : null;
  if (id && !p) return produtos(sessao, {}, { tipo: "erro", texto: "Produto não encontrado." });
  const v = p || { categoria: "Kits", unidade: "un", estoque: 0, ativo: 1, preco: 0, ordem: 0 };
  const corpo = `
<h1>${p ? "Editar produto" : "Novo produto"}</h1>
<form method="post" action="/admin/produtos/">
  <input type="hidden" name="id" value="${p ? p.id : ""}">
  <div class="bloco">
    <div class="dois">
      <label class="campo"><span>Nome</span><input name="nome" required maxlength="140" value="${esc(v.nome || "")}"></label>
      <label class="campo"><span>Endereço na loja (slug)</span>
        <input name="slug" maxlength="140" value="${esc(v.slug || "")}" placeholder="deixe vazio para gerar do nome">
        <small>Só letras minúsculas, números e hífen. Mudar isto quebra o link antigo.</small></label>
    </div>
    <div class="dois">
      <label class="campo"><span>Categoria</span><input name="categoria" value="${esc(v.categoria)}" list="cats">
        <datalist id="cats">${Q.todos("SELECT DISTINCT categoria FROM produtos")
          .map((c) => `<option value="${esc(c.categoria)}">`).join("")}</datalist></label>
      <label class="campo"><span>Unidade</span><input name="unidade" value="${esc(v.unidade)}" maxlength="10"></label>
    </div>
    <label class="campo"><span>Resumo (aparece na vitrine)</span>
      <textarea name="resumo" rows="2" maxlength="300">${esc(v.resumo || "")}</textarea></label>
    <label class="campo"><span>Descrição completa</span>
      <textarea name="descricao" rows="8">${esc(v.descricao || "")}</textarea>
      <small>Linha em branco separa parágrafos.</small></label>
    <div class="tres">
      <label class="campo"><span>Preço (R$)</span>
        <input name="preco" data-moeda inputmode="decimal" value="${v.preco ? (v.preco / 100).toFixed(2).replace(".", ",") : ""}"></label>
      <label class="campo"><span>Preço "de" (opcional)</span>
        <input name="preco_de" data-moeda inputmode="decimal" value="${v.preco_de ? (v.preco_de / 100).toFixed(2).replace(".", ",") : ""}">
        <small>Aparece riscado.</small></label>
      <label class="campo"><span>Estoque</span>
        <input name="estoque" inputmode="numeric" value="${v.estoque}"></label>
    </div>
    <div class="tres">
      <label class="campo"><span>Peso (kg)</span>
        <input name="peso_kg" inputmode="decimal" value="${v.peso_g ? (v.peso_g / 1000).toFixed(1).replace(".", ",") : ""}"></label>
      <label class="campo"><span>Ordem na vitrine</span>
        <input name="ordem" inputmode="numeric" value="${v.ordem || 0}"></label>
      <label class="campo"><span>Imagem</span><input name="imagem" value="${esc(v.imagem || "")}"></label>
    </div>
    <label class="campo"><span>Crédito da foto</span>
      <input name="credito" value="${esc(v.credito || "")}" maxlength="200"></label>
    <label class="check"><input type="checkbox" name="ativo" value="1" ${v.ativo ? "checked" : ""}>
      <span>Publicado na loja</span></label>
    <label class="check"><input type="checkbox" name="destaque" value="1" ${v.destaque ? "checked" : ""}>
      <span>Destacar na página inicial</span></label>
  </div>
  <div class="barra-salvar">
    <button class="btn" type="submit">Salvar</button>
    <a class="btn btn--vazio" href="/admin/produtos/">Voltar</a>
    ${p ? `<button class="btn btn--perigo" type="submit" name="apagar" value="${p.id}"
       data-confirma="Apagar ${esc(p.nome)}? Pedidos antigos continuam guardando o nome e o preço.">Apagar</button>` : ""}
  </div>
</form>`;
  return pagina(sessao, "/admin/produtos/", "Produto", corpo, aviso);
}

/* ---- MATÉRIAS ---------------------------------------------------------- */
function materias(sessao, query, aviso) {
  const id = Number(query.id) | 0;
  if (query.novo !== undefined || id) return materiaForm(sessao, id, aviso);
  const lista = Q.todos("SELECT * FROM materias ORDER BY data DESC, id DESC");
  const corpo = `
<h1>Feed</h1>
<p class="sub">${lista.length} matérias. O feed é o que traz visita do Google sem pagar anúncio.</p>
<p><a class="btn" href="/admin/materias/?novo">+ Nova matéria</a></p>
<div class="tabela"><table><thead><tr><th></th><th>Título</th><th>Data</th><th>Situação</th><th></th></tr></thead><tbody>
${lista.map((m) => `<tr>
  <td>${m.imagem ? `<img class="mini" src="${esc(m.imagem)}" alt="" loading="lazy">` : ""}</td>
  <td><b>${esc(m.titulo)}</b><br><small>/feed/${esc(m.slug)}/</small></td>
  <td class="num">${esc(m.data)}</td>
  <td>${m.publicado ? '<span class="selo selo--ok">no ar</span>' : '<span class="selo">rascunho</span>'}</td>
  <td><a class="btn btn--fino btn--vazio" href="/admin/materias/?id=${m.id}">editar</a></td>
</tr>`).join("")}
</tbody></table></div>`;
  return pagina(sessao, "/admin/materias/", "Feed", corpo, aviso);
}

function materiaForm(sessao, id, aviso) {
  const m = id ? Q.um("SELECT * FROM materias WHERE id = ?", id) : null;
  const v = m || { publicado: 1, data: new Date().toISOString().slice(0, 10), autor: "Riacho Solar" };
  const corpo = `
<h1>${m ? "Editar matéria" : "Nova matéria"}</h1>
<form method="post" action="/admin/materias/">
  <input type="hidden" name="id" value="${m ? m.id : ""}">
  <div class="bloco">
    <label class="campo"><span>Título</span><input name="titulo" required maxlength="200" value="${esc(v.titulo || "")}"></label>
    <div class="dois">
      <label class="campo"><span>Endereço (slug)</span>
        <input name="slug" value="${esc(v.slug || "")}" placeholder="gerado do título"></label>
      <label class="campo"><span>Data</span><input type="date" name="data" value="${esc(v.data)}"></label>
    </div>
    <label class="campo"><span>Resumo</span>
      <textarea name="resumo" rows="2" maxlength="300">${esc(v.resumo || "")}</textarea>
      <small>É o que aparece no cartão e no Google. Até 160 caracteres rende melhor.</small></label>
    <div class="dois">
      <label class="campo"><span>Imagem</span><input name="imagem" value="${esc(v.imagem || "")}"></label>
      <label class="campo"><span>Crédito da foto</span><input name="credito" value="${esc(v.credito || "")}"></label>
    </div>
    <label class="campo"><span>Texto</span>
      <textarea name="corpo" rows="22">${esc(v.corpo || "")}</textarea>
      <small>Aceita &lt;p&gt;, &lt;h2&gt;, &lt;ul&gt;, &lt;b&gt; e &lt;a&gt;.</small></label>
    <label class="check"><input type="checkbox" name="publicado" value="1" ${v.publicado ? "checked" : ""}>
      <span>Publicada</span></label>
  </div>
  <div class="barra-salvar">
    <button class="btn" type="submit">Salvar</button>
    <a class="btn btn--vazio" href="/admin/materias/">Voltar</a>
    ${m ? `<button class="btn btn--perigo" type="submit" name="apagar" value="${m.id}"
       data-confirma="Apagar esta matéria? O link dela sai do ar.">Apagar</button>` : ""}
  </div>
</form>`;
  return pagina(sessao, "/admin/materias/", "Matéria", corpo, aviso);
}

/* ---- EMPRESA / CÁLCULO ------------------------------------------------- */
const CAMPOS_EMPRESA = [
  ["empresa", "Nome da empresa"], ["cnpj", "CNPJ (aparece no rodapé)"],
  ["fundacao", "Ano de fundação"], ["telefone", "Telefone para mostrar"],
  ["whatsapp", "WhatsApp só com números (55 + DDD + número)"],
  ["email", "E-mail"], ["endereco", "Endereço curto (rodapé)"],
  ["endereco_completo", "Endereço completo"], ["cidade", "Cidade"], ["uf", "UF"],
  ["cep", "CEP"], ["horario", "Horário de atendimento"],
  ["instagram", "Instagram (endereço completo)"], ["dominio", "Endereço do site"],
  ["mapa", "Link do mapa (incorporar do Google Maps)"],
];
const CAMPOS_CALCULO = [
  ["tarifa_kwh", "Tarifa por kWh em CENTAVOS (98 = R$ 0,98)"],
  ["hsp", "Irradiação média (kWh/m².dia)"],
  ["latitude", "Latitude da cidade (o arco do sol usa isto)"],
  ["longitude", "Longitude da cidade"],
  ["pix_chave", "Chave PIX"],
];
function ajustesTela(sessao, campos, titulo, sub, aqui, aviso) {
  const corpo = `
<h1>${esc(titulo)}</h1>
<p class="sub">${esc(sub)}</p>
<form method="post" action="${aqui}">
  <div class="bloco">
    ${campos.map(([k, r]) => `<label class="campo"><span>${esc(r)}</span>
      <input name="${esc(k)}" value="${esc(ajuste(k, AJUSTES[k] || ""))}"></label>`).join("")}
  </div>
  <div class="barra-salvar"><button class="btn" type="submit">Salvar</button></div>
</form>`;
  return pagina(sessao, aqui, titulo, corpo, aviso);
}

/* ---- IMAGENS ----------------------------------------------------------- */
function imagens(sessao) {
  const dir = path.join(__dirname, "..", "assets", "img");
  const achar = (sub) => {
    try {
      return fs.readdirSync(path.join(dir, sub))
        .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
        .map((f) => "/assets/img/" + (sub ? sub + "/" : "") + f);
    } catch { return []; }
  };
  const todas = [...achar("banco"), ...achar("marca"), ...achar("")];
  const corpo = `
<h1>Imagens</h1>
<p class="sub">${todas.length} arquivos em <code>assets/img/</code>. Clique para copiar o caminho e cole no campo de imagem.</p>
<div class="galeria">
  ${todas.map((u) => `<figure><img src="${esc(u)}" alt="" loading="lazy">
    <figcaption><button type="button" class="btn btn--fino btn--vazio" data-copiar="${esc(u)}">${esc(u.split("/").pop())}</button></figcaption>
  </figure>`).join("")}
</div>
<div class="bloco">
  <h2>Para colocar imagens novas</h2>
  <p>Envie os arquivos para a pasta <code>assets/img/banco/</code> do servidor. Formatos: JPG, PNG, WebP ou AVIF.
  Largura recomendada: 1600px para fotos grandes, 900px para cartões.</p>
  <p><small>Não há envio pelo painel de propósito: aceitar arquivo pela web abre a porta mais explorada
  que existe em site pequeno. Se precisar, eu ligo um envio com verificação de tipo real e pasta sem execução.</small></p>
</div>`;
  return pagina(sessao, "/admin/imagens/", "Imagens", corpo);
}

/* ---- USUÁRIOS ---------------------------------------------------------- */
function usuarios(sessao, aviso) {
  const lista = Q.todos("SELECT id, usuario, nome, papel, ativo, criado_em FROM usuarios ORDER BY papel, usuario");
  const corpo = `
<h1>Usuários</h1>
<p class="sub"><b>Administrador</b> mexe no site inteiro. <b>Atendente</b> só entra no /restrito, onde ficam pedidos e contatos.</p>
<div class="tabela"><table><thead><tr><th>Usuário</th><th>Nome</th><th>Papel</th><th>Situação</th><th></th></tr></thead><tbody>
${lista.map((u) => `<tr>
  <td><b>${esc(u.usuario)}</b></td><td>${esc(u.nome)}</td>
  <td>${u.papel === "admin" ? "administrador" : "atendente"}</td>
  <td>${u.ativo ? '<span class="selo selo--ok">ativo</span>' : '<span class="selo">inativo</span>'}</td>
  <td><form method="post" action="/admin/usuarios/" class="linha-form">
    <input type="hidden" name="id" value="${u.id}">
    <input type="password" name="senha" placeholder="nova senha" minlength="8" autocomplete="new-password">
    <button class="btn btn--fino" type="submit" name="acao" value="senha">trocar senha</button>
    ${u.id !== sessao.usuarioId ? `<button class="btn btn--fino btn--vazio" type="submit" name="acao"
      value="${u.ativo ? "desativar" : "ativar"}">${u.ativo ? "desativar" : "ativar"}</button>` : ""}
  </form></td>
</tr>`).join("")}
</tbody></table></div>
<div class="bloco">
  <h2>Novo usuário</h2>
  <form method="post" action="/admin/usuarios/">
    <div class="tres">
      <label class="campo"><span>Usuário (login)</span><input name="usuario" required pattern="[a-z0-9._-]{3,}"></label>
      <label class="campo"><span>Nome</span><input name="nome" required></label>
      <label class="campo"><span>Papel</span><select name="papel">
        <option value="atendente">Atendente</option><option value="admin">Administrador</option></select></label>
    </div>
    <label class="campo"><span>Senha (mínimo 8 caracteres)</span>
      <input type="password" name="senha" required minlength="8" autocomplete="new-password"></label>
    <button class="btn" type="submit" name="acao" value="criar">Criar usuário</button>
  </form>
</div>`;
  return pagina(sessao, "/admin/usuarios/", "Usuários", corpo, aviso);
}

/* ---- ACESSOS ----------------------------------------------------------- */
function acessos(sessao) {
  const dias = Q.todos(
    "SELECT dia, COUNT(DISTINCT ip_hash) pessoas, SUM(vezes) vezes FROM acessos " +
    "GROUP BY dia ORDER BY dia DESC LIMIT 30");
  const paginas = Q.todos(
    "SELECT caminho, COUNT(DISTINCT ip_hash) pessoas, SUM(vezes) vezes FROM acessos " +
    "WHERE dia >= date('now','-30 day') GROUP BY caminho ORDER BY pessoas DESC LIMIT 25");
  const maior = Math.max(1, ...dias.map((d) => d.pessoas));
  const corpo = `
<h1>Acessos</h1>
<p class="sub">Contagem própria, sem cookie e sem Google Analytics. O IP é guardado embaralhado —
serve para contar pessoas diferentes e não identifica ninguém.</p>
<div class="bloco">
  <h2>Últimos 30 dias</h2>
  <div class="barras">
    ${dias.slice().reverse().map((d) => `<div class="barra" title="${esc(d.dia)}: ${d.pessoas} pessoas">
      <i style="height:${Math.round(d.pessoas / maior * 100)}%"></i>
      <small>${esc(d.dia.slice(8))}</small></div>`).join("")}
  </div>
</div>
<div class="bloco">
  <h2>Páginas mais vistas (30 dias)</h2>
  <div class="tabela"><table><thead><tr><th>Página</th><th class="num">Pessoas</th><th class="num">Visitas</th></tr></thead><tbody>
  ${paginas.map((p) => `<tr><td><a href="${esc(p.caminho)}" target="_blank" rel="noopener">${esc(p.caminho)}</a></td>
    <td class="num">${p.pessoas}</td><td class="num">${p.vezes}</td></tr>`).join("")}
  </tbody></table></div>
</div>`;
  return pagina(sessao, "/admin/acessos/", "Acessos", corpo);
}

/* ---- BACKUP ------------------------------------------------------------ */
function backup(sessao, aviso) {
  const dir = path.join(__dirname, "..", "backups");
  let arquivos = [];
  try {
    arquivos = fs.readdirSync(dir).filter((f) => f.endsWith(".db"))
      .map((f) => ({ nome: f, tam: fs.statSync(path.join(dir, f)).size,
                     quando: fs.statSync(path.join(dir, f)).mtime }))
      .sort((a, b) => b.quando - a.quando).slice(0, 30);
  } catch { /* ainda não existe */ }
  const tam = (() => { try { return fs.statSync(CAMINHO).size; } catch { return 0; } })();
  const corpo = `
<h1>Backup</h1>
<p class="sub">O banco tem tudo: textos, produtos, matérias, pedidos e contatos. Um arquivo só.</p>
<div class="bloco">
  <h2>Banco agora</h2>
  <p><code>${esc(path.basename(CAMINHO))}</code> — <b class="num">${(tam / 1024).toFixed(0)} KB</b></p>
  <p><a class="btn" href="/admin/backup/baixar">Baixar cópia agora</a></p>
  <p><small>A cópia é feita com o banco em uso, sem parar o site — é para isso que o modo WAL está ligado.</small></p>
</div>
<div class="bloco">
  <h2>Cópias no servidor</h2>
  ${arquivos.length ? `<div class="tabela"><table><thead><tr><th>Arquivo</th><th class="num">Tamanho</th><th>Quando</th></tr></thead><tbody>
  ${arquivos.map((a) => `<tr><td>${esc(a.nome)}</td><td class="num">${(a.tam / 1024).toFixed(0)} KB</td>
    <td>${a.quando.toLocaleString("pt-BR")}</td></tr>`).join("")}</tbody></table></div>`
  : `<p class="aviso aviso--info">Ainda não há cópias automáticas. O <code>deploy.sh</code> cria uma
     a cada entrega, e o serviço cria uma por dia.</p>`}
</div>
<div class="bloco">
  <h2>Onde as cópias ficam</h2>
  <p>Na pasta <code>backups/</code> do próprio servidor. <b>Isso não é backup de verdade</b> — se o disco
  morrer, o banco e as cópias morrem juntos. Baixe a cópia de vez em quando para o seu computador,
  ou peça para eu ligar um envio automático para fora do servidor.</p>
</div>`;
  return pagina(sessao, "/admin/backup/", "Backup", corpo, aviso);
}

function emConstrucao() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(ajuste("empresa"))} — em breve</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/marca/favicon-32.png" type="image/png">
<link rel="stylesheet" href="/assets/css/estilo.css">
</head><body style="display:grid;place-items:center;min-height:100vh;text-align:center">
<main class="limite estreito" style="margin-inline:auto">
  <img src="/assets/img/marca/marca.png" width="280" height="210" alt="${esc(ajuste("empresa"))}" style="margin:0 auto 32px">
  <p class="espinho" style="justify-content:center">Em breve</p>
  <h1>Estamos preparando o site</h1>
  <p style="margin-top:16px;color:var(--tinta-2)">Enquanto isso, fale com a gente direto no WhatsApp.</p>
  <p style="margin-top:28px"><a class="btn" href="https://wa.me/${esc(ajuste("whatsapp"))}">Falar no WhatsApp</a></p>
  <p style="margin-top:40px;font-size:.8rem;color:var(--tinta-3)">
    ${esc(ajuste("empresa"))} · CNPJ ${esc(ajuste("cnpj"))} · ${esc(ajuste("endereco"))}</p>
</main></body></html>`;
}

/* ==========================================================================
   AS ROTAS

   Ficam no mesmo arquivo das telas de propósito: separá-las em `admin-rotas.js`
   criaria um ciclo de `require` entre os dois — e ciclo de require em Node não
   dá erro, dá `undefined` na hora de usar. Já perdi tempo caçando um desses.
   ========================================================================== */
const slugar = (s, alt) =>
  String(s || alt || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "item";
const centavos = (s) => {
  const t = String(s || "").trim().replace(/[^\d,.-]/g, "");
  if (!t) return 0;
  const n = t.lastIndexOf(",") > t.lastIndexOf(".")
    ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  return Math.round((Number(n) || 0) * 100);
};

async function rotas(req, res, ctx) {
  const { caminho, query, cookies, lerCorpo, responder, redirecionar, ipDe } = ctx;
  const sessao = P.sessaoDe(cookies, COOKIE);
  const html = (s, c) => responder(res, s, c, "text/html; charset=utf-8", { "Cache-Control": "no-store" });
  const form = (t) => Object.fromEntries(new URLSearchParams(t));

  /* --- entrar / sair --- */
  if (caminho === "/admin/sair") {
    P.sair(cookies, COOKIE);
    return redirecionar(res, "/admin/", { "Set-Cookie": P.cookieFora(COOKIE) });
  }
  if (!sessao) {
    if (req.method === "POST") {
      const d = form(await lerCorpo(req, 8 * 1024));
      const r = P.entrar(d.usuario, d.senha, ipDe(req));
      if (r.erro) {
        return html(401, P.telaLogin({
          titulo: "Painel do site", subtitulo: "Textos, produtos e feed",
          acao: "/admin/", erro: r.erro, usuario: d.usuario }));
      }
      if (r.usuario.papel !== "admin") {
        P.SESSOES.delete(r.id);
        return html(403, P.telaLogin({
          titulo: "Painel do site", subtitulo: "Textos, produtos e feed", acao: "/admin/",
          erro: "Esta conta é de atendente. Use o /restrito.", usuario: d.usuario }));
      }
      return redirecionar(res, "/admin/", { "Set-Cookie": P.cookieSessao(COOKIE, r.id) });
    }
    return html(200, P.telaLogin({
      titulo: "Painel do site", subtitulo: "Textos, produtos e feed", acao: "/admin/" }));
  }
  if (sessao.papel !== "admin") {
    return html(403, P.telaLogin({
      titulo: "Painel do site", subtitulo: "", acao: "/admin/",
      erro: "Sua conta não tem acesso a este painel." }));
  }

  /* --- POSTs --- */
  if (req.method === "POST") {
    const d = form(await lerCorpo(req, 256 * 1024));

    if (caminho === "/admin/situacao") {
      gravarAjuste("em_construcao", d.em_construcao ? "1" : "0");
      gravarAjuste("loja_ativa", d.loja_ativa ? "1" : "0");
      return redirecionar(res, "/admin/");
    }

    if (caminho === "/admin/textos/") {
      const grupo = String(d.__grupo || "");
      let n = 0;
      for (const t of Q.todos("SELECT chave FROM textos WHERE grupo = ?", grupo)) {
        if (Object.prototype.hasOwnProperty.call(d, t.chave)) { gravarTexto(t.chave, d[t.chave]); n++; }
      }
      return html(200, textos(sessao, { g: grupo },
        { tipo: "ok", texto: `${n} textos salvos. Já estão no ar.` }));
    }

    if (caminho === "/admin/produtos/") {
      if (d.apagar) {
        /* Apagar o produto NÃO apaga o histórico: o item do pedido guarda nome
           e preço próprios, e a chave estrangeira vira nula. */
        Q.roda("UPDATE pedido_itens SET produto_id = NULL WHERE produto_id = ?", Number(d.apagar));
        Q.roda("DELETE FROM produtos WHERE id = ?", Number(d.apagar));
        return html(200, produtos(sessao, {}, { tipo: "ok", texto: "Produto apagado." }));
      }
      const id = Number(d.id) | 0;
      const slug = slugar(d.slug, d.nome);
      const campos = {
        slug, nome: String(d.nome || "").slice(0, 140),
        categoria: String(d.categoria || "Geral").slice(0, 60),
        resumo: String(d.resumo || "").slice(0, 300),
        descricao: String(d.descricao || ""),
        preco: centavos(d.preco), preco_de: centavos(d.preco_de) || null,
        unidade: String(d.unidade || "un").slice(0, 10),
        estoque: Number(d.estoque) | 0,
        peso_g: Math.round((Number(String(d.peso_kg || "0").replace(",", ".")) || 0) * 1000),
        imagem: String(d.imagem || "").slice(0, 300),
        credito: String(d.credito || "").slice(0, 200),
        destaque: d.destaque ? 1 : 0, ativo: d.ativo ? 1 : 0,
        ordem: Number(d.ordem) | 0,
      };
      const jaTem = Q.um("SELECT id FROM produtos WHERE slug = ? AND id <> ?", slug, id || 0);
      if (jaTem) {
        return html(200, produtoForm(sessao, id,
          { tipo: "erro", texto: "Já existe um produto com esse endereço (slug). Mude o slug." }));
      }
      if (id) {
        Q.roda("UPDATE produtos SET " + Object.keys(campos).map((k) => k + " = ?").join(", ") +
          " WHERE id = ?", ...Object.values(campos), id);
      } else {
        Q.roda("INSERT INTO produtos (" + Object.keys(campos).join(",") + ") VALUES (" +
          Object.keys(campos).map(() => "?").join(",") + ")", ...Object.values(campos));
      }
      return html(200, produtos(sessao, {}, { tipo: "ok", texto: "Produto salvo." }));
    }

    if (caminho === "/admin/materias/") {
      if (d.apagar) {
        Q.roda("DELETE FROM materias WHERE id = ?", Number(d.apagar));
        return html(200, materias(sessao, {}, { tipo: "ok", texto: "Matéria apagada." }));
      }
      const id = Number(d.id) | 0;
      const slug = slugar(d.slug, d.titulo);
      const campos = {
        slug, titulo: String(d.titulo || "").slice(0, 200),
        resumo: String(d.resumo || "").slice(0, 300),
        corpo: String(d.corpo || ""),
        imagem: String(d.imagem || "").slice(0, 300),
        credito: String(d.credito || "").slice(0, 200),
        data: /^\d{4}-\d{2}-\d{2}$/.test(d.data) ? d.data : new Date().toISOString().slice(0, 10),
        publicado: d.publicado ? 1 : 0,
      };
      const jaTem = Q.um("SELECT id FROM materias WHERE slug = ? AND id <> ?", slug, id || 0);
      if (jaTem) {
        return html(200, materiaForm(sessao, id,
          { tipo: "erro", texto: "Já existe uma matéria com esse endereço. Mude o slug." }));
      }
      if (id) {
        Q.roda("UPDATE materias SET " + Object.keys(campos).map((k) => k + " = ?").join(", ") +
          " WHERE id = ?", ...Object.values(campos), id);
      } else {
        Q.roda("INSERT INTO materias (" + Object.keys(campos).join(",") + ") VALUES (" +
          Object.keys(campos).map(() => "?").join(",") + ")", ...Object.values(campos));
      }
      return html(200, materias(sessao, {}, { tipo: "ok", texto: "Matéria salva." }));
    }

    if (caminho === "/admin/empresa/" || caminho === "/admin/calculo/") {
      const campos = caminho === "/admin/empresa/" ? CAMPOS_EMPRESA : CAMPOS_CALCULO;
      for (const [k] of campos) if (d[k] !== undefined) gravarAjuste(k, d[k]);
      return html(200, ajustesTela(sessao, campos,
        caminho === "/admin/empresa/" ? "Dados da empresa" : "Tarifa e cálculo",
        caminho === "/admin/empresa/"
          ? "Aparecem no rodapé, no contato e nos dados que o Google lê."
          : "Alimentam o simulador de economia e o arco do sol da página inicial.",
        caminho, { tipo: "ok", texto: "Salvo." }));
    }

    if (caminho === "/admin/usuarios/") {
      const acao = String(d.acao || "");
      if (acao === "criar") {
        const login = slugar(d.usuario).replace(/-/g, ".");
        if (String(d.senha || "").length < 8) {
          return html(200, usuarios(sessao, { tipo: "erro", texto: "A senha precisa de 8 caracteres." }));
        }
        if (Q.um("SELECT id FROM usuarios WHERE usuario = ?", login)) {
          return html(200, usuarios(sessao, { tipo: "erro", texto: "Esse usuário já existe." }));
        }
        Q.roda("INSERT INTO usuarios (usuario, nome, papel, senha_hash) VALUES (?,?,?,?)",
          login, String(d.nome || "").slice(0, 120),
          d.papel === "admin" ? "admin" : "atendente", P.gerarHash(d.senha));
        return html(200, usuarios(sessao, { tipo: "ok", texto: "Usuário criado." }));
      }
      const id = Number(d.id) | 0;
      if (acao === "senha") {
        if (String(d.senha || "").length < 8) {
          return html(200, usuarios(sessao, { tipo: "erro", texto: "A senha precisa de 8 caracteres." }));
        }
        Q.roda("UPDATE usuarios SET senha_hash = ? WHERE id = ?", P.gerarHash(d.senha), id);
        return html(200, usuarios(sessao, { tipo: "ok", texto: "Senha trocada." }));
      }
      if (acao === "desativar" || acao === "ativar") {
        /* Não deixa desativar o ÚLTIMO administrador: o painel ficaria sem
           dono e só voltaria por linha de comando. */
        if (acao === "desativar") {
          const sobram = Q.um(
            "SELECT COUNT(*) c FROM usuarios WHERE papel='admin' AND ativo=1 AND id<>?", id).c;
          if (sobram === 0) {
            return html(200, usuarios(sessao,
              { tipo: "erro", texto: "Este é o último administrador ativo. Crie outro antes de desativá-lo." }));
          }
        }
        Q.roda("UPDATE usuarios SET ativo = ? WHERE id = ?", acao === "ativar" ? 1 : 0, id);
        return html(200, usuarios(sessao, { tipo: "ok", texto: "Feito." }));
      }
      return redirecionar(res, "/admin/usuarios/");
    }

    return html(404, pagina(sessao, "", "Não encontrado", "<h1>Não encontrado</h1>"));
  }

  /* --- GETs --- */
  if (caminho === "/admin" ) return redirecionar(res, "/admin/");
  if (caminho === "/admin/") return html(200, visaoGeral(sessao));
  if (caminho === "/admin/textos/") return html(200, textos(sessao, query));
  if (caminho === "/admin/produtos/") return html(200, produtos(sessao, query));
  if (caminho === "/admin/materias/") return html(200, materias(sessao, query));
  if (caminho === "/admin/imagens/") return html(200, imagens(sessao));
  if (caminho === "/admin/usuarios/") return html(200, usuarios(sessao));
  if (caminho === "/admin/acessos/") return html(200, acessos(sessao));
  if (caminho === "/admin/backup/") return html(200, backup(sessao));
  if (caminho === "/admin/empresa/") {
    return html(200, ajustesTela(sessao, CAMPOS_EMPRESA, "Dados da empresa",
      "Aparecem no rodapé, no contato e nos dados que o Google lê.", "/admin/empresa/"));
  }
  if (caminho === "/admin/calculo/") {
    return html(200, ajustesTela(sessao, CAMPOS_CALCULO, "Tarifa e cálculo",
      "Alimentam o simulador de economia e o arco do sol da página inicial.", "/admin/calculo/"));
  }
  if (caminho === "/admin/backup/baixar") {
    const dados = fs.readFileSync(CAMINHO);
    const nome = "riachosolar-" + new Date().toISOString().slice(0, 10) + ".db";
    return responder(res, 200, dados, "application/octet-stream", {
      "Content-Disposition": `attachment; filename="${nome}"`, "Cache-Control": "no-store" });
  }
  return html(404, pagina(sessao, "", "Não encontrado", "<h1>Página não encontrada</h1>"));
}

module.exports = {
  COOKIE, MENU, pagina, emConstrucao, rotas,
  visaoGeral, textos, produtos, produtoForm, materias, materiaForm,
  ajustesTela, imagens, usuarios, acessos, backup,
  CAMPOS_EMPRESA, CAMPOS_CALCULO, slugar, centavos,
};
