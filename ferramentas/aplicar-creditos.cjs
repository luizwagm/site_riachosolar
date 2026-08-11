"use strict";
/* Grava, no banco, o crédito de cada foto — no produto e na matéria que a
   usam. A licença CC-BY EXIGE atribuição, e crédito que vive só num .md do
   repositório não cumpre a exigência: quem vê a foto é quem abre o site. */
const fs = require("node:fs");
const path = require("node:path");
const { Q } = require("../src/db");

const arq = path.join(__dirname, "..", "assets", "img", "banco", "creditos.json");
if (!fs.existsSync(arq)) { console.log("  rode 'npm run imagens' antes."); process.exit(0); }

let n = 0;
for (const c of JSON.parse(fs.readFileSync(arq, "utf8"))) {
  const caminho = "/assets/img/banco/" + c.arquivo;
  const a = Q.roda("UPDATE produtos SET credito = ? WHERE imagem = ?", c.credito, caminho);
  const b = Q.roda("UPDATE materias SET credito = ? WHERE imagem = ?", c.credito, caminho);
  n += a.changes + b.changes;
}
console.log(`  ${n} créditos gravados no banco.`);
