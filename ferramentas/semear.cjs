"use strict";
/* ==========================================================================
   SEMEIA O BANCO

   Roda sozinho no primeiro boot e pode rodar de novo sem estragar nada:

   · AJUSTES e TEXTOS entram só se a chave AINDA NÃO EXISTE. O texto que o
     cliente editou nunca é sobrescrito por um deploy — que é o defeito
     clássico de "seed" feito com INSERT OR REPLACE, e o jeito mais rápido de
     apagar o trabalho de alguém.

   · PRODUTOS e MATÉRIAS entram só se a tabela estiver vazia. Depois disso, o
     conteúdo é do cliente.

   Uso:  npm run semear
   ========================================================================== */
const { Q, gravarAjuste, carregarTextos } = require("../src/db");
const { AJUSTES, TEXTOS, PRODUTOS, MATERIAS } = require("../src/conteudo");
const { garantirAdmin } = require("../src/painel");

let novos = { ajustes: 0, textos: 0, produtos: 0, materias: 0 };

Q.tx(() => {
  for (const [k, v] of Object.entries(AJUSTES)) {
    if (!Q.um("SELECT 1 x FROM ajustes WHERE chave = ?", k)) {
      gravarAjuste(k, v); novos.ajustes++;
    }
  }

  for (const t of TEXTOS) {
    const existe = Q.um("SELECT chave FROM textos WHERE chave = ?", t.chave);
    if (existe) {
      /* O RÓTULO e o GRUPO são atualizados mesmo quando a chave já existe:
         eles são a etiqueta do painel, não conteúdo do cliente. Se eu melhorar
         o nome de um campo, o cliente vê o nome melhor sem perder o texto. */
      Q.roda("UPDATE textos SET grupo = ?, rotulo = ?, tipo = ?, ordem = ? WHERE chave = ?",
        t.grupo, t.rotulo, t.tipo, t.ordem, t.chave);
    } else {
      Q.roda("INSERT INTO textos (chave, valor, grupo, rotulo, tipo, ordem) VALUES (?,?,?,?,?,?)",
        t.chave, t.valor, t.grupo, t.rotulo, t.tipo, t.ordem);
      novos.textos++;
    }
  }

  if (Q.um("SELECT COUNT(*) c FROM produtos").c === 0) {
    PRODUTOS.forEach((p, i) => {
      Q.roda(
        "INSERT INTO produtos (slug, nome, categoria, resumo, descricao, preco, preco_de, unidade, " +
        "estoque, peso_g, imagem, credito, destaque, ordem) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        p.slug, p.nome, p.categoria, p.resumo, p.descricao, p.preco, p.preco_de || null,
        p.unidade, p.estoque, p.peso_g || 0, p.imagem, p.credito || "", p.destaque || 0, i);
      novos.produtos++;
    });
  }

  if (Q.um("SELECT COUNT(*) c FROM materias").c === 0) {
    MATERIAS.forEach((m, i) => {
      /* As datas caem em dias diferentes para o feed não nascer com três
         matérias do mesmo minuto — o que parece publicação automática. */
      const d = new Date(Date.now() - (i * 9 + 3) * 86400000).toISOString().slice(0, 10);
      Q.roda(
        "INSERT INTO materias (slug, titulo, resumo, corpo, imagem, credito, data) VALUES (?,?,?,?,?,?,?)",
        m.slug, m.titulo, m.resumo, m.corpo, m.imagem || "", m.credito || "", d);
      novos.materias++;
    });
  }
})();

carregarTextos();
const senha = garantirAdmin();

console.log("");
console.log("  semeado:");
console.log(`    ajustes  ${novos.ajustes} novos`);
console.log(`    textos   ${novos.textos} novos (rótulos dos existentes atualizados)`);
console.log(`    produtos ${novos.produtos}`);
console.log(`    matérias ${novos.materias}`);
if (senha) {
  console.log("");
  console.log("  ┌──────────────────────────────────────────────────────────┐");
  console.log("  │  ADMINISTRADOR CRIADO                                    │");
  console.log("  │  usuário: admin                                          │");
  console.log(`  │  senha:   ${senha.padEnd(47)}│`);
  console.log("  │  Troque em /admin/usuarios/ e guarde num gerenciador.    │");
  console.log("  └──────────────────────────────────────────────────────────┘");
}
console.log("");
