"use strict";
/* ==========================================================================
   BAIXA AS FOTOS DE BANCO GRATUITO

   Fonte: OPENVERSE (api.openverse.org) — o buscador de mídia livre mantido
   pela Wikimedia. Filtro "license_type=commercial": só entra imagem que pode
   ser usada comercialmente.

   A PRIMEIRA VERSÃO USAVA O PEXELS e morreu no meio da entrega: ele passou a
   responder 403 a qualquer requisição que não venha de navegador. Raspar HTML
   de um site que não quer ser raspado é uma dependência que quebra sem aviso e
   sem culpa de ninguém. O Openverse tem API pública, documentada e sem chave —
   é isso que faz disto uma escolha e não uma gambiarra.

   O CRÉDITO AQUI NÃO É OPCIONAL. Boa parte do acervo é CC-BY, que EXIGE
   atribuição. Cada arquivo baixado entra em CREDITOS.md com título, autor,
   licença e endereço de origem, e o campo "credito" do produto ou da matéria
   sai preenchido — o site mostra a linha de crédito embaixo da foto.

   Uso:  npm run imagens              (baixa o que falta)
         npm run imagens -- --forcar  (baixa tudo de novo)
   ========================================================================== */
const fs = require("node:fs");
const path = require("node:path");

const DESTINO = path.join(__dirname, "..", "assets", "img", "banco");
const FORCAR = process.argv.includes("--forcar");
const UA = "RiachoSolar/1.0 (site institucional; contato@riachosolar.com.br)";

/* Uma busca por arquivo, com termos específicos. O Openverse aceita frase, ao
   contrário do que o Pexels fazia — então dá para pedir exatamente a cena. */
const ALVOS = [
  { nome: "serv-instalacao.jpg", buscas: ["solar panel installation roof", "installing solar panels", "solar roof workers"], precisa: ["solar", "panel", "photovoltaic"] },
  { nome: "serv-manutencao.jpg", buscas: ["cleaning solar panels", "solar panel maintenance"], precisa: ["solar", "panel", "clean"] },
  { nome: "serv-intermediacao.jpg", buscas: ["electrical schematic drawing", "blueprint plan drawing", "engineering drawing"], precisa: ["drawing", "blueprint", "plan", "schematic", "diagram"] },
  { nome: "serv-venda.jpg", buscas: ["warehouse", "solar panels stacked", "boxes storage room"], precisa: ["warehouse", "storage", "box", "shelf", "pallet", "stack"] },
  { nome: "empresa.jpg", buscas: ["solar technician worker", "electrician working outdoors", "worker solar panel"], precisa: ["solar", "technician", "worker", "electrician"] },
  { nome: "prod-kit-33.jpg", buscas: ["rooftop solar array house", "residential solar roof"], precisa: ["solar", "roof", "panel"] },
  { nome: "prod-kit-55.jpg", buscas: ["solar panels farm field", "solar array ground"], precisa: ["solar", "panel", "array"] },
  { nome: "prod-painel.jpg", buscas: ["photovoltaic cell", "solar cell close", "solar module"], precisa: ["solar", "photovoltaic", "cell", "module", "panel"] },
  { nome: "prod-inversor.jpg", buscas: ["solar inverter", "electrical panel box", "electric meter box"], precisa: ["inverter", "electric", "panel", "meter", "box"] },
  { nome: "prod-estrutura.jpg", buscas: ["solar mounting", "metal roof structure", "steel frame roof"], precisa: ["mount", "rail", "metal", "steel", "frame", "structure", "roof", "bracket"] },
  { nome: "prod-bomba.jpg", buscas: ["solar water pump irrigation", "water pump farm"], precisa: ["pump", "water", "irrigation"] },
  { nome: "feed-conta.jpg", buscas: ["electric meter", "energy meter", "electricity consumption"], precisa: ["meter", "electric", "energy", "bill", "consumption", "power"] },
  { nome: "feed-limpeza.jpg", buscas: ["solar panel dust", "solar panel dirt", "soiled solar panels"], precisa: ["solar", "panel", "dust", "dirt", "soil", "clean"] },
  { nome: "feed-bomba.jpg", buscas: ["water tank farm", "windmill water pump", "rural water"], precisa: ["water", "tank", "pump", "windmill", "rural", "farm", "well"] },
];

const usadas = new Set();

async function buscar(termo) {
  const u = "https://api.openverse.org/v1/images/?q=" + encodeURIComponent(termo) +
    "&license_type=commercial&page_size=20&mature=false";
  const r = await fetch(u, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error("Openverse respondeu " + r.status);
  const j = await r.json();
  /* Uma pausa entre buscas. A API é aberta e sem chave; martelá-la seria
     abusar de um serviço que não cobra nada. */
  await new Promise((s) => setTimeout(s, 900));
  return j.results || [];
}

async function baixar(alvo) {
  const destino = path.join(DESTINO, alvo.nome);
  if (!FORCAR && fs.existsSync(destino)) { console.log(`  ·  ${alvo.nome} (já existe)`); return null; }

  /* PERTINÊNCIA É EXIGIDA, não torcida.
     A primeira versão pegava o primeiro resultado que fosse grande o bastante,
     e o resultado apareceu na tela: uma foto chamada "Sun Stage" ilustrando
     "painel sujo" e um laboratório de automação ilustrando "projeto elétrico".
     Buscador devolve o que tem, não o que se pediu — então o título precisa
     conter uma das palavras que descrevem a cena, senão o arquivo não serve.

     E há uma LISTA de buscas por alvo: quando a primeira não rende nada
     pertinente, tenta a seguinte em vez de aceitar qualquer coisa. */
  const serve = (x) => {
    if (!x || !x.url || usadas.has(x.url)) return false;
    if (!/\.(jpe?g|png)$/i.test(String(x.url).split("?")[0])) return false;
    if ((x.width || 0) < 900) return false;
    const t = String(x.title || "").toLowerCase();
    /* TÍTULO QUE É NOME DE ARQUIVO NÃO VALE.
       "File:C2007N3Lulin2panel brimacombe.jpg" passou no filtro porque contém
       "panel" — e é uma foto do COMETA LULIN, que foi parar ilustrando "painel
       sujo". Nome de arquivo não descreve nada; a palavra dentro dele casa por
       acaso. */
    if (/^file:/i.test(t) || /\.(jpe?g|png)\s*$/i.test(t)) return false;
    return (alvo.precisa || []).some((p) => t.includes(p));
  };

  let escolha = null;
  for (const termo of alvo.buscas) {
    let achados = [];
    try { achados = await buscar(termo); }
    catch (e) { console.log(`     (busca "${termo}" falhou: ${e.message})`); continue; }
    escolha = achados.find(serve);
    if (escolha) break;
  }
  if (!escolha) {
    console.log(`  ✖  ${alvo.nome}: nenhuma foto PERTINENTE em ${alvo.buscas.length} buscas`);
    return null;
  }
  usadas.add(escolha.url);

  const pegar = async (u) => {
    const r = await fetch(u, { headers: { "User-Agent": UA } });
    if (!r.ok) return null;
    return Buffer.from(await r.arrayBuffer());
  };

  let buf = await pegar(escolha.url);
  if (!buf) { console.log(`  ✖  ${alvo.nome}: download falhou`); return null; }

  /* TETO DE PESO. Um original de museu tem 6,7 MB — e foi exatamente o que
     veio para a foto do inversor. Numa vitrine com seis produtos isso é
     quarenta megabytes de página. Acima do teto, cai para a versão reduzida
     que o próprio Openverse serve. */
  const TETO = 900 * 1024;
  if (buf.length > TETO && escolha.thumbnail) {
    const menor = await pegar(escolha.thumbnail);
    if (menor && menor.length > 12000) {
      console.log(`     (${(buf.length / 1024 / 1024).toFixed(1)} MB é demais — usando a versão reduzida)`);
      buf = menor;
    }
  }
  if (buf.length > TETO) {
    console.log(`  ✖  ${alvo.nome}: ${(buf.length / 1024 / 1024).toFixed(1)} MB e sem versão menor`);
    return null;
  }
  /* Um "JPEG" de 3 KB é página de erro disfarçada. Já gravei uma dessas como
     foto de produto e só descobri olhando a vitrine. */
  if (buf.length < 12000) { console.log(`  ✖  ${alvo.nome}: arquivo pequeno demais (${buf.length} B)`); return null; }
  fs.writeFileSync(destino, buf);

  const autor = escolha.creator || "autor não informado";
  const lic = String(escolha.license || "").toUpperCase() +
    (escolha.license_version ? " " + escolha.license_version : "");
  console.log(`  ✔  ${alvo.nome}  ${(buf.length / 1024).toFixed(0)} KB  — ${String(escolha.title || "").slice(0, 44)} (${lic})`);
  return {
    arquivo: alvo.nome,
    titulo: escolha.title || "",
    autor,
    licenca: lic,
    origem: escolha.foreign_landing_url || escolha.url,
    /* A linha que vai embaixo da foto no site. */
    credito: `${escolha.title || "Foto"} — ${autor} (${lic}), via Openverse`,
  };
}

(async () => {
  fs.mkdirSync(DESTINO, { recursive: true });
  const creditos = [];
  for (const a of ALVOS) {
    try {
      const c = await baixar(a);
      if (c) creditos.push(c);
    } catch (e) { console.log(`  ✖  ${a.nome}: ${e.message}`); }
  }

  /* OS CRÉDITOS SE ACUMULAM, não se substituem.
     Cada corrida baixa só o que falta — e a versão anterior reescrevia o
     arquivo com o resultado DESSA corrida, apagando a atribuição de tudo que
     já estava lá. Numa licença CC-BY isso não é desleixo de arquivo: é deixar
     de cumprir a condição de uso da foto. */
  const jsonAntigo = path.join(DESTINO, "creditos.json");
  if (fs.existsSync(jsonAntigo)) {
    try {
      const antes = JSON.parse(fs.readFileSync(jsonAntigo, "utf8"));
      const novos = new Set(creditos.map((c) => c.arquivo));
      for (const c of antes) if (!novos.has(c.arquivo)) creditos.push(c);
    } catch { /* arquivo estragado: recomeça */ }
  }
  creditos.sort((a, b) => a.arquivo.localeCompare(b.arquivo));

  if (creditos.length) {
    const md = path.join(DESTINO, "CREDITOS.md");
    const cab =
      "# Créditos das imagens\n\n" +
      "Todas vieram do **Openverse** (openverse.org), filtradas por licença que permite uso\n" +
      "comercial. Boa parte é **CC-BY**, que **exige** atribuição — por isso o crédito aparece\n" +
      "embaixo da foto no site, e não só neste arquivo.\n\n" +
      "| Arquivo | Título | Autor | Licença | Origem |\n|---|---|---|---|---|\n";
    const linhas = creditos.map((c) =>
      `| ${c.arquivo} | ${String(c.titulo).replace(/\|/g, "/").slice(0, 60)} | ` +
      `${String(c.autor).replace(/\|/g, "/")} | ${c.licenca} | ${c.origem} |`);
    fs.writeFileSync(md, cab + linhas.join("\n") + "\n");
    fs.writeFileSync(path.join(DESTINO, "creditos.json"), JSON.stringify(creditos, null, 2));
    console.log(`\n  ${creditos.length} imagens · créditos em assets/img/banco/CREDITOS.md`);
    console.log("  rode 'node ferramentas/aplicar-creditos.cjs' para gravá-los no banco.");
  }
})();
