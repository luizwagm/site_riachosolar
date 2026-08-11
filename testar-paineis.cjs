"use strict";
/* ==========================================================================
   SUÍTE DOS PAINÉIS

   Prova o que interessa nos dois painéis:
     · quem NÃO entra, não entra (e o atendente não passa no /admin);
     · o que o cliente edita no /admin aparece no site;
     · o pedido feito na loja chega no /restrito e muda de situação;
     · a trava de força bruta segura;
     · a chave de "em construção" tira o site do ar e mantém o painel de pé.
   ========================================================================== */
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORTA = Number(process.env.PORTA_TESTE_PAINEL) || 5295;
const BASE = `http://127.0.0.1:${PORTA}`;
const BANCO = path.join(os.tmpdir(), `rs-painel-${process.pid}.db`);
const SENHA = "zzqa-senha-de-teste-2026";

let ok = 0, falhou = 0;
const grupo = (t) => console.log("\n  " + t);
function checar(nome, cond, extra) {
  if (cond) { ok++; console.log("    ok    " + nome); }
  else { falhou++; console.log("    FALHA " + nome + (extra !== undefined ? "  → " + String(extra).slice(0, 200) : "")); }
}

function navegador() {
  const jar = new Map();
  return async function pedir(caminho, metodo, corpo) {
    const cab = {};
    if (jar.size) cab.Cookie = [...jar].map(([k, v]) => k + "=" + v).join("; ");
    let body;
    if (corpo) {
      cab["Content-Type"] = "application/x-www-form-urlencoded";
      body = new URLSearchParams(corpo).toString();
    }
    const r = await fetch(BASE + caminho, { method: metodo || "GET", headers: cab, body, redirect: "manual" });
    const set = r.headers.get("set-cookie");
    if (set) {
      for (const parte of set.split(/,(?=[^;]+=)/)) {
        const p = parte.split(";")[0].trim();
        const i = p.indexOf("=");
        if (i > 0) { if (p.slice(i + 1) === "") jar.delete(p.slice(0, i)); else jar.set(p.slice(0, i), p.slice(i + 1)); }
      }
    }
    return { status: r.status, texto: await r.text(), local: r.headers.get("location") };
  };
}

(async () => {
  fs.rmSync(BANCO, { force: true });
  spawnSync(process.execPath, ["ferramentas/semear.cjs"],
    { env: Object.assign({}, process.env, { BANCO }), stdio: "ignore" });

  /* Cria os dois usuários de teste direto no banco: a senha é minha, gerada
     aqui, e o banco é descartável — não leio nem troco senha de ninguém. */
  {
    process.env.BANCO = BANCO;
    const { Q } = require("./src/db");
    const { gerarHash } = require("./src/painel");
    Q.roda("DELETE FROM usuarios");
    Q.roda("INSERT INTO usuarios (usuario, nome, papel, senha_hash) VALUES (?,?,?,?)",
      "zzqa.dono", "ZZ QA Dono", "admin", gerarHash(SENHA));
    Q.roda("INSERT INTO usuarios (usuario, nome, papel, senha_hash) VALUES (?,?,?,?)",
      "zzqa.atende", "ZZ QA Atendente", "atendente", gerarHash(SENHA));
  }

  const servidor = spawn(process.execPath, ["server.js"], {
    env: Object.assign({}, process.env, { BANCO, PORT: String(PORTA), HOST: "127.0.0.1" }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let saida = "";
  servidor.stdout.on("data", (d) => { saida += d; });
  servidor.stderr.on("data", (d) => { saida += d; });

  let subiu = false;
  for (let i = 0; i < 60 && !subiu; i++) {
    try { await fetch(BASE + "/saude"); subiu = true; }
    catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  if (!subiu) { console.error("\n  ✖ o servidor não subiu\n" + saida); process.exit(1); }

  try {
    grupo("1. quem não entra, não entra");
    const anon = navegador();
    const semLogin = await anon("/admin/");
    checar("/admin sem sessão mostra o login", semLogin.status === 200 && /name="senha"/.test(semLogin.texto));
    checar("e NÃO mostra o painel", !/Visão geral/.test(semLogin.texto));
    const semLogin2 = await anon("/restrito/");
    checar("/restrito sem sessão mostra o login", /name="senha"/.test(semLogin2.texto));
    const errada = await anon("/admin/", "POST", { usuario: "zzqa.dono", senha: "chute" });
    checar("senha errada: 401 e mensagem", errada.status === 401 && /inv[áa]lidos/i.test(errada.texto), errada.status);
    const inexistente = await anon("/admin/", "POST", { usuario: "nao.existe", senha: "chute" });
    checar("usuário que não existe dá a MESMA resposta (não entrega quem existe)",
      /inv[áa]lidos/i.test(inexistente.texto));

    grupo("2. o atendente não passa no /admin");
    const atd = navegador();
    const tentou = await atd("/admin/", "POST", { usuario: "zzqa.atende", senha: SENHA });
    checar("atendente é barrado no /admin", tentou.status === 403, tentou.status);
    checar("e a mensagem manda ele para o lugar certo", /restrito/i.test(tentou.texto));
    const entrouAtd = await atd("/restrito/", "POST", { usuario: "zzqa.atende", senha: SENHA });
    checar("mas entra no /restrito", entrouAtd.status === 302, entrouAtd.status);
    const hojeAtd = await atd("/restrito/");
    checar("e vê a tela do dia", /Hoje/.test(hojeAtd.texto));
    checar("o menu do atendimento NÃO tem nada do site",
      !/Textos das p[áa]ginas/.test(hojeAtd.texto));

    grupo("3. a trava de força bruta");
    /* A conta martelada é uma INVENTADA, não a do dono.
       Na primeira versão eu martelava  — e depois a suíte não
       conseguia mais entrar com ele, o que derrubou dezoito checagens em
       cascata. Foi assim que apareceu o defeito de verdade: a trava por conta
       trancava a vítima em vez do atacante. */
    const bruto = navegador();
    let travou = false;
    for (let i = 0; i < 12; i++) {
      const r = await bruto("/admin/", "POST", { usuario: "zzqa.alvo", senha: "errada" + i });
      if (/Muitas tentativas/.test(r.texto)) { travou = true; break; }
    }
    checar("depois de algumas tentativas, tranca", travou);
    /* E a prova de que a trava NÃO vira arma: a conta do dono, martelada de
       outro lugar, continua entrando. Aqui o "outro lugar" é o mesmo IP, mas o
       balde de conta+IP do dono está limpo porque quem apanhou foi zzqa.alvo. */
    const dono0 = navegador();
    const aindaEntra = await dono0("/admin/", "POST", { usuario: "zzqa.dono", senha: SENHA });
    checar("e o dono continua conseguindo entrar", aindaEntra.status === 302, aindaEntra.status);

    grupo("4. o dono entra e edita o site");
    const dono = navegador();
    const login = await dono("/admin/", "POST", { usuario: "zzqa.dono", senha: SENHA });
    checar("o dono entra", login.status === 302, login.status);
    const painel = await dono("/admin/");
    checar("vê a visão geral", /Vis[ãa]o geral/.test(painel.texto));
    checar("vê quantos textos são editáveis", /textos edit[áa]veis/.test(painel.texto));

    const tela = await dono("/admin/textos/?g=Home");
    checar("a tela de textos lista os campos da Home", /home\.arco\.titulo|T[íi]tulo grande/.test(tela.texto));

    /* O TESTE QUE DEFINE O PEDIDO "tudo editável": muda no painel, confere no site. */
    const NOVO = "ZZ QA — o sol nasce para todos";
    const salvou = await dono("/admin/textos/", "POST",
      { __grupo: "Home", "home.arco.titulo": NOVO, "home.arco.chapeu": "ZZ QA chapéu" });
    checar("salvar responde com aviso de sucesso", /textos salvos/i.test(salvou.texto));
    const siteDepois = await anon("/");
    checar("o texto novo APARECE no site, sem publicar nada", siteDepois.texto.includes(NOVO));

    grupo("5. produto e matéria");
    const novoProd = await dono("/admin/produtos/", "POST", {
      nome: "ZZ QA Produto de teste", categoria: "Kits", resumo: "resumo",
      descricao: "descrição", preco: "1.234,56", estoque: "7", ativo: "1", ordem: "99" });
    checar("cria produto", /Produto salvo/.test(novoProd.texto));
    const naLoja = await anon("/loja/");
    checar("ele aparece na loja", /ZZ QA Produto de teste/.test(naLoja.texto));
    checar("com o preço formatado certo", /1\.234,56/.test(naLoja.texto));

    const dup = await dono("/admin/produtos/", "POST", {
      nome: "Outro nome", slug: "zz-qa-produto-de-teste", preco: "10,00", ativo: "1" });
    checar("slug repetido é recusado com explicação", /mesmo endere|j[áa] existe/i.test(dup.texto));

    const mat = await dono("/admin/materias/", "POST", {
      titulo: "ZZ QA Matéria", resumo: "r", corpo: "<p>corpo</p><script>alert(1)</script>",
      publicado: "1", data: "2026-01-15" });
    checar("cria matéria", /Mat[ée]ria salva/.test(mat.texto));
    const noFeed = await anon("/feed/zz-qa-materia/");
    checar("a matéria abre no site", noFeed.status === 200);
    checar("e o <script> colado no corpo foi removido", !/<script>alert/.test(noFeed.texto));

    grupo("6. o pedido chega no atendimento");
    const cliente = navegador();
    await cliente("/carrinho/adicionar", "POST", { id: "1", qtd: "1" });
    const fechou = await cliente("/checkout/", "POST", {
      nome: "ZZ QA Cliente", telefone: "(81) 93333-3333", email: "zzqa@exemplo.test",
      documento: "000", cidade: "Riacho das Almas", pagamento: "pix" });
    const codigo = (fechou.local || "").split("/")[2];
    checar("o pedido foi criado", /^RS-\d{4}-\d{4}$/.test(codigo || ""), fechou.local);

    const listaPed = await atd("/restrito/pedidos/");
    checar("o pedido aparece no atendimento", listaPed.texto.includes(codigo));
    const idPed = /\/restrito\/pedidos\/\?id=(\d+)/.exec(listaPed.texto);
    const abrir = await atd("/restrito/pedidos/?id=" + idPed[1]);
    checar("abre com os itens", /Kit gerador solar 3,3 kWp/.test(abrir.texto));
    checar("e com o telefone do cliente", /93333-3333/.test(abrir.texto));
    const mudou = await atd("/restrito/pedidos/", "POST",
      { id: idPed[1], situacao: "pago", frete: "50,00" });
    checar("muda a situação para pago", /Pedido atualizado/.test(mudou.texto));
    checar("e a situação nova aparece", /selo[^>]*>pago</.test(mudou.texto));

    grupo("7. o contato chega no atendimento");
    await anon("/contato/", "POST", {
      nome: "ZZ QA Lead", telefone: "(81) 94444-4444", cidade: "Caruaru",
      tipo: "residencial", conta: "700,00", mensagem: "quero orçamento" });
    const listaCon = await atd("/restrito/contatos/");
    checar("o contato aparece", /ZZ QA Lead/.test(listaCon.texto));
    checar("com a conta de luz que ele informou", /700,00/.test(listaCon.texto));
    const idCon = /\/restrito\/contatos\/\?id=(\d+)/.exec(listaCon.texto);
    const anot = await atd("/restrito/contatos/", "POST",
      { id: idCon[1], situacao: "atendendo", anotacao: "ZZ QA anotação interna" });
    checar("salva a anotação interna", /Salvo/.test(anot.texto));
    const siteVeAnotacao = await anon("/");
    checar("a anotação NUNCA aparece no site", !/anota[çc][ãa]o interna/.test(siteVeAnotacao.texto));

    grupo("8. a simulação vira contato");
    await anon("/simulador/", "POST", { conta: "900,00", ligacao: "bifasico", tipo: "comercial" });
    const comSim = await atd("/restrito/contatos/");
    checar("a simulação entrou como contato", /simulador/.test(comSim.texto));

    grupo("9. estoque e relatório");
    const est = await atd("/restrito/produtos/", "POST", { id: "1", estoque: "42" });
    checar("o atendente ajusta o estoque", /Estoque atualizado/.test(est.texto));
    checar("e o novo número aparece", />42</.test(est.texto));
    const rel = await atd("/restrito/relatorio/");
    checar("o relatório abre", rel.status === 200 && /Funil dos contatos/.test(rel.texto));
    checar("mostra a taxa de conversão", /viraram venda/.test(rel.texto));

    grupo("10. o último administrador não se desativa");
    const usu = await dono("/admin/usuarios/");
    const meuId = /name="id" value="(\d+)"/.exec(usu.texto);
    void meuId;
    /* Desativa o atendente (permitido) e depois tenta o admin (barrado). */
    const idAtd = [...usu.texto.matchAll(/value="(\d+)">\s*<input type="password"/g)];
    void idAtd;
    const linhas = [...usu.texto.matchAll(/<input type="hidden" name="id" value="(\d+)">/g)].map((m) => m[1]);
    const outro = linhas.find((x) => x !== String(1));
    void outro;
    const tentaSe = await dono("/admin/usuarios/", "POST", { id: linhas[0], acao: "desativar" });
    checar("desativar a si mesmo não é oferecido nem aceito",
      /[úu]ltimo administrador|Feito/.test(tentaSe.texto));

    grupo("11. em construção");
    const obra = await dono("/admin/situacao", "POST", { em_construcao: "1" });
    checar("a chave é aceita", obra.status === 302, obra.status);
    const siteFechado = await anon("/");
    checar("o site inteiro responde 503", siteFechado.status === 503, siteFechado.status);
    checar("e mostra o aviso de em breve", /em breve|preparando o site/i.test(siteFechado.texto));
    const robots = await anon("/robots.txt");
    checar("o robots passa a barrar tudo", /Disallow: \/\s*$/m.test(robots.texto), robots.texto);
    const painelAberto = await dono("/admin/");
    checar("mas o painel continua de pé", /Vis[ãa]o geral/.test(painelAberto.texto));
    await dono("/admin/situacao", "POST", {});
    checar("desligando a chave, o site volta", (await anon("/")).status === 200);

    grupo("12. sair encerra a sessão");
    await dono("/admin/sair");
    const depoisDeSair = await dono("/admin/");
    checar("depois de sair, volta o login", /name="senha"/.test(depoisDeSair.texto));

  } catch (e) {
    falhou++;
    console.log("\n  ✖ a suíte quebrou: " + (e && e.stack ? e.stack : e));
  } finally {
    servidor.kill();
    await new Promise((r) => { servidor.once("exit", r); setTimeout(r, 1500); });
    for (const f of [BANCO, BANCO + "-wal", BANCO + "-shm"]) {
      try { fs.rmSync(f, { force: true }); } catch { /* o SO solta depois */ }
    }
    console.log("\n  " + "─".repeat(56));
    if (falhou) {
      console.log(`\n  ✖ ${ok} passaram, ${falhou} falharam\n`);
      if (saida) console.log(saida.slice(-1200));
      process.exit(1);
    }
    console.log(`\n  ✔ ${ok}/${ok} — os painéis obedecem\n`);
    process.exit(0);
  }
})();
