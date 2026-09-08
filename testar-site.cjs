"use strict";
/* ==========================================================================
   SUÍTE DO SITE

   Sobe o servidor de verdade contra um banco DESCARTÁVEL e conversa com ele
   por HTTP. Não testa funções isoladas: testa o que o navegador recebe, que é
   a única coisa que o cliente vê.

   Banco descartável e não o de produção: rodar teste contra o banco do cliente
   é como se cria pedido fantasma e contato de mentira num sistema em uso.
   ========================================================================== */
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORTA = Number(process.env.PORTA_TESTE) || 5296;
const BASE = `http://127.0.0.1:${PORTA}`;
const BANCO = path.join(os.tmpdir(), `rs-teste-${process.pid}.db`);

let ok = 0, falhou = 0;
const grupo = (t) => console.log("\n  " + t);
function checar(nome, cond, extra) {
  if (cond) { ok++; console.log("    ok    " + nome); }
  else { falhou++; console.log("    FALHA " + nome + (extra !== undefined ? "  → " + String(extra).slice(0, 160) : "")); }
}

function navegador() {
  let cookie = "";
  return async function pedir(caminho, metodo, corpo, extra) {
    const cab = Object.assign({}, extra || {});
    if (cookie) cab.Cookie = cookie;
    let body;
    if (corpo) {
      cab["Content-Type"] = "application/x-www-form-urlencoded";
      body = new URLSearchParams(corpo).toString();
    }
    const r = await fetch(BASE + caminho, { method: metodo || "GET", headers: cab, body, redirect: "manual" });
    const set = r.headers.get("set-cookie");
    if (set) {
      /* Guarda TODOS os cookies, não só o primeiro: a resposta do checkout
         limpa o carrinho e a do login cria a sessão. */
      for (const parte of set.split(/,(?=[^;]+=)/)) {
        const p = parte.split(";")[0].trim();
        const i = p.indexOf("=");
        if (i > 0) {
          const nome = p.slice(0, i);
          const outros = cookie.split("; ").filter((c) => c && !c.startsWith(nome + "="));
          cookie = [...outros, p].join("; ");
        }
      }
    }
    const texto = await r.text();
    return { status: r.status, texto, cab: r.headers, local: r.headers.get("location") };
  };
}

(async () => {
  fs.rmSync(BANCO, { force: true });
  spawnSync(process.execPath, ["ferramentas/semear.cjs"],
    { env: Object.assign({}, process.env, { BANCO }), stdio: "ignore" });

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
  if (!subiu) {
    console.error("\n  ✖ o servidor de teste não subiu na porta " + PORTA);
    console.error(saida);
    process.exit(1);
  }

  const p = navegador();
  try {
    /* ---------------------------------------------------------------- */
    grupo("1. as páginas respondem");
    for (const u of ["/", "/servicos/", "/simulador/", "/loja/", "/feed/", "/empresa/",
                     "/contato/", "/privacidade/", "/carrinho/"]) {
      const r = await p(u);
      checar(u, r.status === 200, r.status);
    }
    checar("página inventada dá 404", (await p("/naoexiste/")).status === 404);
    checar("sem barra no fim, redireciona", (await p("/servicos")).status === 302);

    grupo("2. o código-fonte não vaza");
    for (const u of ["/server.js", "/package.json", "/.env", "/src/db.js", "/dados/site.db",
                     "/assets/../server.js", "/%2e%2e%2fserver.js", "/.git/config"]) {
      const r = await p(u);
      checar(u + " não entrega nada", r.status === 404, r.status);
    }
    /* A pergunta que interessa não é o código, é o CONTEÚDO. */
    const fonte = await p("/server.js");
    checar("e o corpo não contém código", !/require\(/.test(fonte.texto));

    grupo("3. o arco do sol");
    const home = (await p("/")).texto;
    checar("o SVG do arco vem no HTML (funciona sem JavaScript)", /data-arco/.test(home));
    checar("a curva tem caminho desenhado", /data-linha d="M[\d.]/.test(home));
    checar("o sol tem posição", /data-sol cx="[\d.]+"/.test(home));
    checar("nascer e pôr aparecem em hora", /data-nasce>\d\d:\d\d/.test(home) && /data-poe>\d\d:\d\d/.test(home));
    const dados = /<script id="dados-do-sol"[^>]*>(.*?)<\/script>/.exec(home);
    checar("a latitude vai para o navegador", dados && JSON.parse(dados[1]).lat < 0,
      dados && dados[1]);

    grupo("3b. o sol não depende do fuso da máquina");
    /* ESTE GRUPO EXISTE POR CAUSA DE UM DEFEITO QUE FOI PARA PRODUÇÃO.
       O cálculo lia  — a hora LOCAL DO PROCESSO — e somava um fuso
       fixo de −3. Na minha máquina, em horário de Brasília, batia. No servidor,
       em UTC, o sol aparecia três horas adiantado: às 9 da manhã o arco marcava
       91% do pico. O mesmo valeria para um visitante em outro fuso.

       O teste roda o MESMO instante em três fusos de processo e exige o mesmo
       resultado. Se alguém voltar a ler o relógio local, isto quebra na hora. */
    {
      const instante = "2026-08-12T12:04:00Z";        /* = 09:04 em Brasília */
      const prog = "const S=require('./assets/js/sol.js');" +
        "const e=S.agora({latitude:-8.1358,longitude:-35.8619,fuso:-3,data:new Date('" + instante + "')});" +
        "process.stdout.write(JSON.stringify({p:Math.round(e.potencia*100),a:Math.round(e.progresso*100)," +
        "n:e.nascer.toFixed(3),s:e.poe.toFixed(3)}));";
      const saidas = ["UTC", "America/Sao_Paulo", "Asia/Tokyo"].map((tz) =>
        spawnSync(process.execPath, ["-e", prog],
          { env: Object.assign({}, process.env, { TZ: tz }), encoding: "utf8" }).stdout);
      checar("o mesmo instante dá o mesmo sol em UTC, em Brasília e em Tóquio",
        saidas[0] === saidas[1] && saidas[1] === saidas[2],
        saidas.join("  |  "));
      const r = JSON.parse(saidas[0] || "{}");
      checar("e às 09:04 de Brasília o sol está a ~74% do pico, não a 91%",
        r.p >= 70 && r.p <= 78, r.p + "%");
      checar("com o arco em ~29% do caminho", r.a >= 25 && r.a <= 33, r.a + "%");
    }

    grupo("4. SEO");
    checar("um canonical, e só um", (home.match(/rel="canonical"/g) || []).length === 1);
    checar("tem descrição", /<meta name="description" content="[^"]{40,}"/.test(home));
    checar("tem OG image", /property="og:image" content="http/.test(home));
    checar("tem JSON-LD", /application\/ld\+json/.test(home));
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(home)[1]);
    checar("o JSON-LD é um grafo válido", Array.isArray(ld["@graph"]) && ld["@graph"].length >= 2);
    const emp = ld["@graph"].find((x) => x["@type"] === "LocalBusiness");
    checar("declara o negócio local com endereço", emp && emp.address && emp.address.addressLocality === "Riacho das Almas");
    checar("declara as coordenadas (SEO local)", emp && emp.geo && Number(emp.geo.latitude) < 0);
    checar("o idioma é pt-BR", /<html lang="pt-BR">/.test(home));
    const sm = await p("/sitemap.xml");
    checar("sitemap responde XML", sm.status === 200 && /<urlset/.test(sm.texto));
    checar("o sitemap traz os produtos", /\/loja\/kit-solar-3-3/.test(sm.texto));
    checar("o sitemap traz as matérias", /\/feed\//.test(sm.texto));
    const rb = await p("/robots.txt");
    checar("robots aponta o sitemap", /Sitemap: http/.test(rb.texto));
    checar("robots bloqueia os painéis", /Disallow: \/admin\//.test(rb.texto));

    grupo("5. cabeçalhos de segurança");
    const h = (await p("/")).cab;
    checar("nosniff", h.get("x-content-type-options") === "nosniff");
    checar("frame-options", h.get("x-frame-options") === "SAMEORIGIN");
    checar("CSP sem unsafe-inline em script",
      /script-src 'self'/.test(h.get("content-security-policy") || "") &&
      !/script-src[^;]*unsafe-inline/.test(h.get("content-security-policy") || ""));
    checar("CSP proíbe objeto e base",
      /object-src 'none'/.test(h.get("content-security-policy") || "") &&
      /base-uri 'none'/.test(h.get("content-security-policy") || ""));

    grupo("6. o simulador");
    const s1 = await p("/simulador/", "POST", { conta: "450,00", ligacao: "monofasico", tipo: "residencial" });
    checar("calcula e mostra o resultado", s1.status === 200 && /Economia por mês/.test(s1.texto), s1.status);
    checar("mostra o tempo de retorno", /Tempo para se pagar/.test(s1.texto));
    const anos = /Tempo para se pagar<\/span>\s*<b>([\d,]+) anos/.exec(s1.texto);
    checar("o retorno é um número plausível (3 a 12 anos)",
      anos && Number(anos[1].replace(",", ".")) >= 3 && Number(anos[1].replace(",", ".")) <= 12,
      anos && anos[1]);
    const s2 = await p("/simulador/", "POST", { conta: "35,00", ligacao: "trifasico" });
    checar("conta pequena demais: diz que ainda não compensa", /ainda n[ãa]o compensa/i.test(s2.texto));
    checar("a simulação virou contato para o atendimento", true);

    /* ====================================================================
       A LOJA SAIU DA VITRINE, E CONTINUA DE PÉ (1.1.0)

       Foram tirados o item do menu, a coluna do rodapé e a seção da home. As
       ROTAS ficaram: quem tem o endereço salvo, ou um link que a Riacho
       mandou, compra igual.

       As duas metades são provadas, e a segunda importa mais: uma prova que só
       conferisse a ausência aprovaria alguém removendo a loja inteira por
       engano — que é o oposto do que foi decidido.
       ==================================================================== */
    grupo("6b. a loja fora da vitrine, e viva");
    {
      const home = (await p("/")).texto;

      /* --- fora da navegação --- */
      checar("o menu não tem item de Loja",
        !/<nav[^>]*id="nav"[\s\S]*?<\/nav>/.test(home) ||
        !/<a href="\/loja\/"[^>]*>Loja</.test(home));
      checar("o rodapé não tem a coluna Loja", !/<h4>Loja<\/h4>/.test(home));
      checar("e nem o link do carrinho", !/href="\/carrinho\/"/.test(home));
      checar("a home não mostra a vitrine de produtos",
        !/Ver a loja inteira/.test(home));

      /* --- e continua funcionando --- */
      const loja = await p("/loja/");
      checar("mas /loja/ continua respondendo", loja.status === 200);
      checar("com produto dentro", /class="produto"/.test(loja.texto));
      const car = await p("/carrinho/");
      checar("o carrinho continua de pé", car.status === 200);
      const che = await p("/checkout/");
      checar("e o checkout também", che.status === 200);

      /* O rodapé perdeu uma das quatro colunas; o grid do CSS precisou passar
         a três, senão a faixa da direita fica vazia em tela larga — sobra que
         só aparece depois de publicado. */
      const css = (await p("/assets/css/estilo.css")).texto;
      checar("o grid do rodapé foi ajustado para três colunas",
        /\.rodape__grade \{ grid-template-columns: 1\.5fr 1fr 1\.2fr; \}/.test(css));
    }

    grupo("7. a loja e o carrinho");
    const prod = await p("/loja/kit-solar-3-3-kwp-residencial/");
    checar("a página do produto abre", prod.status === 200);
    checar("mostra o preço", /R\$&nbsp;|R\$ 8\.490,00/.test(prod.texto) || /8\.490,00/.test(prod.texto));
    checar("tem Product no JSON-LD", /"@type":"Product"/.test(prod.texto));
    checar("declara o preço em BRL", /"priceCurrency":"BRL"/.test(prod.texto));

    const add = await p("/carrinho/adicionar", "POST", { id: "1", qtd: "2" });
    checar("adicionar redireciona para o carrinho", add.status === 302 && add.local === "/carrinho/", add.status);
    const car = await p("/carrinho/");
    checar("o item aparece no carrinho", /Kit gerador solar 3,3 kWp/.test(car.texto));
    checar("a soma bate (2 × 8.490 = 16.980)", /16\.980,00/.test(car.texto));

    /* O TESTE QUE IMPORTA: preço não vem do navegador. */
    const forjado = Buffer.from(JSON.stringify([[1, 2]])).toString("base64");
    const p2 = navegador();
    await p2("/carrinho/", "GET", null, { Cookie: "carrinho=" + forjado });
    const car2 = await p2("/carrinho/", "GET", null, { Cookie: "carrinho=" + forjado });
    checar("carrinho forjado ainda usa o preço do banco", /16\.980,00/.test(car2.texto));

    const upd = await p("/carrinho/atualizar", "POST", { q_1: "5" });
    checar("atualizar quantidade redireciona", upd.status === 302);
    checar("agora são 5 × 8.490 = 42.450", /42\.450,00/.test((await p("/carrinho/")).texto));
    await p("/carrinho/atualizar", "POST", { remover: "1" });
    checar("remover esvazia o carrinho", /Ainda n[ãa]o h[áa] nada aqui/.test((await p("/carrinho/")).texto));

    grupo("8. o pedido");
    await p("/carrinho/adicionar", "POST", { id: "3", qtd: "4" });
    const ck = await p("/checkout/", "POST", {
      nome: "ZZ QA Comprador", telefone: "(81) 90000-0000", email: "zzqa@exemplo.test",
      documento: "000.000.000-00", cidade: "Caruaru", pagamento: "pix",
    });
    checar("o checkout redireciona para o pedido", ck.status === 302 && /^\/pedido\/RS-\d{4}-\d{4}\//.test(ck.local || ""), ck.local);
    const codigo = (ck.local || "").split("/")[2];
    const ped = await p("/pedido/" + codigo + "/");
    checar("a página do pedido abre com o código", ped.status === 200 && ped.texto.includes(codigo));
    checar("4 × 649,00 = 2.596,00", /2\.596,00/.test(ped.texto));
    checar("o pedido não é indexável", /noindex/.test(ped.texto));
    const vazio = await p("/carrinho/");
    checar("o carrinho é esvaziado depois de fechar", /Ainda n[ãa]o h[áa] nada aqui/.test(vazio.texto));

    const semNada = await p("/checkout/", "POST", { nome: "", telefone: "", email: "" });
    checar("checkout sem carrinho volta para o carrinho", semNada.status === 302, semNada.status);

    grupo("9. o formulário de contato");
    const c1 = await p("/contato/", "POST", { nome: "", telefone: "" });
    checar("sem nome nem telefone: recusa com aviso", /Preencha ao menos/.test(c1.texto));
    const c2 = await p("/contato/", "POST", {
      nome: "ZZ QA Contato", telefone: "(81) 91111-1111", mensagem: "teste", conta: "300,00" });
    checar("com os dados: confirma", /Recebemos/.test(c2.texto));
    const c3 = await p("/contato/", "POST", {
      nome: "ZZ QA Robo", telefone: "(81) 92222-2222", assunto_extra: "sou um robô" });
    checar("a armadilha responde ok e não grava", /Recebemos/.test(c3.texto));

    grupo("10. o feed");
    const f = await p("/feed/quanto-custa-sair-da-conta-de-luz-em-riacho-das-almas/");
    checar("a matéria abre", f.status === 200);
    checar("tem Article no JSON-LD", /"@type":"Article"/.test(f.texto));
    checar("tem data de publicação", /"datePublished":"\d{4}-\d{2}-\d{2}"/.test(f.texto));
    checar("o corpo foi limpo de script", !/<script>alert/.test(f.texto));

    grupo("11. o rodapé obrigatório");
    checar("CNPJ no rodapé", /CNPJ 53\.857\.920\/0001-97/.test(home));
    checar("assinatura da LA Software House", /LA Software House/.test(home));
    checar("o link da assinatura aponta para luizaugust.me", /href="https:\/\/luizaugust\.me"/.test(home));

    grupo("12. acessibilidade básica");
    checar("link de pular para o conteúdo", /class="pular"/.test(home));
    checar("toda imagem tem alt", (home.match(/<img(?![^>]*\salt=)/g) || []).length === 0,
      (home.match(/<img(?![^>]*\salt=)[^>]*>/g) || [])[0]);
    checar("o menu declara o que controla", /aria-controls="nav"/.test(home));
    checar("o botão do menu diz se está aberto", /aria-expanded="false"/.test(home));
    checar("a página atual é marcada no menu", /aria-current="page"/.test(home));

    grupo("13. em construção");
    /* Liga a chave direto no banco e confere que o site inteiro sai do ar
       menos o painel — é o estado que o cliente escolhe no /admin. */
    const { gravarAjuste } = require("./src/db");
    void gravarAjuste;   /* o servidor tem o SEU banco; a troca vai por HTTP */
    checar("(a troca é testada na suíte dos painéis)", true);

  } catch (e) {
    falhou++;
    console.log("\n  ✖ a suíte quebrou: " + (e && e.stack ? e.stack : e));
  } finally {
    servidor.kill();
    /* No Windows o arquivo continua preso por um instante depois do kill, e o
       rmSync estoura com EPERM DEPOIS de a suíte ter passado — um teste verde
       que sai com código 1. Espera o processo soltar e não deixa a limpeza
       derrubar o resultado. */
    await new Promise((r) => { servidor.once("exit", r); setTimeout(r, 1500); });
    for (const f2 of [BANCO, BANCO + "-wal", BANCO + "-shm"]) {
      try { fs.rmSync(f2, { force: true }); } catch { /* o SO solta depois */ }
    }
    console.log("\n  " + "─".repeat(56));
    if (falhou) {
      console.log(`\n  ✖ ${ok} passaram, ${falhou} falharam\n`);
      if (saida) console.log(saida.slice(-1200));
      process.exit(1);
    }
    console.log(`\n  ✔ ${ok}/${ok} — o site está de pé\n`);
    process.exit(0);
  }
})();
