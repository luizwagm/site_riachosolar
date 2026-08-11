"use strict";
/* Cópia do banco com o site EM USO. `VACUUM INTO` e não `cp`: com o WAL
   ligado, copiar o arquivo no meio de uma escrita produz um banco que abre e
   está corrompido — o pior tipo de backup, porque parece que existe.
   Guarda as N mais recentes e apaga o resto. */
const fs = require("node:fs");
const path = require("node:path");
const { db, CAMINHO } = require("../src/db");

const DIR = path.join(__dirname, "..", "backups");
const GUARDAR = Number(process.env.GUARDAR_BACKUPS) || 30;
fs.mkdirSync(DIR, { recursive: true });

const carimbo = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const alvo = path.join(DIR, `site-${carimbo}.db`);
db.exec(`VACUUM INTO '${alvo.replace(/'/g, "''")}'`);

const antigos = fs.readdirSync(DIR).filter((f) => /^site-.*\.db$/.test(f)).sort().reverse();
for (const f of antigos.slice(GUARDAR)) fs.rmSync(path.join(DIR, f), { force: true });

console.log(`  ${path.relative(process.cwd(), alvo)} — ${(fs.statSync(alvo).size / 1024).toFixed(0)} KB`);
console.log(`  origem: ${CAMINHO} · guardando as ${GUARDAR} mais recentes`);
