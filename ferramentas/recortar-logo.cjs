"use strict";
/* ==========================================================================
   RECORTA O LOGOTIPO DO CLIENTE

   O arquivo que chegou é PNG 1254×1254, RGB, SEM canal alfa: o fundo é branco
   opaco de verdade. Colado num cabeçalho creme, ele aparece como um quadrado
   branco em volta da marca. É o defeito que ninguém relata e todo mundo vê.

   O QUE ESTA FERRAMENTA FAZ

   1. Decodifica o PNG na unha (zlib + desfiltragem). Sem dependência: uma
      biblioteca de imagem inteira para ler um arquivo uma vez, e que depois
      vive no `node_modules` do servidor de produção, não se paga.

   2. Vaza o fundo por PREENCHIMENTO A PARTIR DA BORDA, e não por "todo pixel
      branco vira transparente". A diferença importa: este logotipo tem branco
      DENTRO — as linhas que separam as células do painel e o aro em volta da
      cúpula. Trocar todo branco por transparência abriria buracos no meio do
      desenho, e sobre fundo escuro a marca apareceria rasgada.

   3. Suaviza a borda. O PNG veio com anti-serrilhado contra branco; se o corte
      for binário, sobra um halo claro de um pixel em volta de tudo. Cada pixel
      de transição recebe alfa proporcional ao quanto ele ainda é branco, e a
      cor é DESPREMULTIPLICADA — sem isso, a borda continua clara mesmo com o
      alfa certo.

   4. Recorta no conteúdo, gera a marca sem a tipografia (para o cabeçalho, que
      já escreve "Riacho Solar" em texto de verdade), os favicons e a imagem de
      compartilhamento.

   Uso:  npm run logo
   ========================================================================== */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const RAIZ = path.join(__dirname, "..");
const ENTRADA = path.join(RAIZ, "assets", "img", "logo.png");
const SAIDA = path.join(RAIZ, "assets", "img", "marca");

/* ----------------------------------------------------------- decodificar */
function lerPNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("não é PNG");
  let p = 8, larg = 0, alt = 0, prof = 0, tipo = 0, interlace = 0;
  const pedacos = [];
  while (p < buf.length) {
    const tam = buf.readUInt32BE(p);
    const nome = buf.toString("ascii", p + 4, p + 8);
    const dados = buf.subarray(p + 8, p + 8 + tam);
    if (nome === "IHDR") {
      larg = dados.readUInt32BE(0); alt = dados.readUInt32BE(4);
      prof = dados[8]; tipo = dados[9]; interlace = dados[12];
    } else if (nome === "IDAT") pedacos.push(dados);
    else if (nome === "IEND") break;
    p += 12 + tam;
  }
  if (prof !== 8) throw new Error("só 8 bits por canal (veio " + prof + ")");
  if (interlace) throw new Error("PNG entrelaçado não é suportado");
  const canais = { 0: 1, 2: 3, 4: 2, 6: 4 }[tipo];
  if (!canais) throw new Error("tipo de cor " + tipo + " não suportado");

  const cru = zlib.inflateSync(Buffer.concat(pedacos));
  const bpp = canais;
  const linha = larg * bpp;
  const saida = Buffer.alloc(larg * alt * 4);
  let anterior = Buffer.alloc(linha);
  let off = 0;

  for (let y = 0; y < alt; y++) {
    const filtro = cru[off++];
    const atual = Buffer.from(cru.subarray(off, off + linha));
    off += linha;
    /* Desfiltragem — os cinco filtros do PNG. Errar um deles produz uma
       imagem "quase certa" com faixas diagonais, que é como se descobre que
       errou. */
    for (let i = 0; i < linha; i++) {
      const a = i >= bpp ? atual[i - bpp] : 0;
      const b = anterior[i];
      const c = i >= bpp ? anterior[i - bpp] : 0;
      let v = atual[i];
      if (filtro === 1) v += a;
      else if (filtro === 2) v += b;
      else if (filtro === 3) v += (a + b) >> 1;
      else if (filtro === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      atual[i] = v & 255;
    }
    anterior = atual;
    for (let x = 0; x < larg; x++) {
      const s = x * bpp, d = (y * larg + x) * 4;
      if (canais === 1) { saida[d] = saida[d + 1] = saida[d + 2] = atual[s]; saida[d + 3] = 255; }
      else if (canais === 2) { saida[d] = saida[d + 1] = saida[d + 2] = atual[s]; saida[d + 3] = atual[s + 1]; }
      else if (canais === 3) { saida[d] = atual[s]; saida[d + 1] = atual[s + 1]; saida[d + 2] = atual[s + 2]; saida[d + 3] = 255; }
      else { saida[d] = atual[s]; saida[d + 1] = atual[s + 1]; saida[d + 2] = atual[s + 2]; saida[d + 3] = atual[s + 3]; }
    }
  }
  return { larg, alt, px: saida };
}

/* ------------------------------------------------------------- codificar */
function crc32(buf) {
  let c, tabela = crc32.t;
  if (!tabela) {
    tabela = crc32.t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabela[n] = c;
    }
  }
  c = -1;
  for (let i = 0; i < buf.length; i++) c = tabela[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function pedaco(nome, dados) {
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(nome, "ascii"), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
}
function escreverPNG(larg, alt, px) {
  const cru = Buffer.alloc(alt * (1 + larg * 4));
  for (let y = 0; y < alt; y++) {
    cru[y * (1 + larg * 4)] = 0;                       /* filtro "nenhum" */
    px.copy(cru, y * (1 + larg * 4) + 1, y * larg * 4, (y + 1) * larg * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(larg, 0); ihdr.writeUInt32BE(alt, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco("IHDR", ihdr),
    pedaco("IDAT", zlib.deflateSync(cru, { level: 9 })),
    pedaco("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------------------------------------------- morfologia (1 bit, quadrado)

   Erosão e dilatação com janela quadrada são SEPARÁVEIS: passar em x e depois
   em y dá o mesmo resultado que a janela 2D inteira, e custa 2·N·k em vez de
   N·k². Com 1,5 milhão de pixels e janela de 29, a diferença é entre um
   segundo e quase um minuto.
   ------------------------------------------------------------------------- */
function passada(mascara, larg, alt, r, querMin) {
  const tmp = new Uint8Array(mascara.length);
  /* horizontal */
  for (let y = 0; y < alt; y++) {
    const base = y * larg;
    for (let x = 0; x < larg; x++) {
      let v = querMin ? 1 : 0;
      const a = Math.max(0, x - r), b = Math.min(larg - 1, x + r);
      for (let i = a; i <= b; i++) {
        const m = mascara[base + i];
        if (querMin) { if (!m) { v = 0; break; } }
        else if (m) { v = 1; break; }
      }
      tmp[base + x] = v;
    }
  }
  /* vertical */
  for (let x = 0; x < larg; x++) {
    for (let y = 0; y < alt; y++) {
      let v = querMin ? 1 : 0;
      const a = Math.max(0, y - r), b = Math.min(alt - 1, y + r);
      for (let j = a; j <= b; j++) {
        const m = tmp[j * larg + x];
        if (querMin) { if (!m) { v = 0; break; } }
        else if (m) { v = 1; break; }
      }
      mascara[y * larg + x] = v;
    }
  }
}
function abrir(mascara, larg, alt, r) {
  passada(mascara, larg, alt, r, true);    /* erode */
  passada(mascara, larg, alt, r, false);   /* dilata */
}

/* -------------------------------------------------- vazar o fundo branco */
function vazarFundo(img) {
  const { larg, alt, px } = img;
  const fundo = new Uint8Array(larg * alt);
  const fila = [];
  const ehClaro = (i) => px[i * 4] > 232 && px[i * 4 + 1] > 232 && px[i * 4 + 2] > 232;

  /* Só o branco LIGADO À BORDA. O branco de dentro do desenho (as linhas entre
     as células do painel, o aro da cúpula) nunca é alcançado, e por isso não
     vira buraco. */
  for (let x = 0; x < larg; x++) {
    for (const y of [0, alt - 1]) { const i = y * larg + x; if (ehClaro(i) && !fundo[i]) { fundo[i] = 1; fila.push(i); } }
  }
  for (let y = 0; y < alt; y++) {
    for (const x of [0, larg - 1]) { const i = y * larg + x; if (ehClaro(i) && !fundo[i]) { fundo[i] = 1; fila.push(i); } }
  }
  while (fila.length) {
    const i = fila.pop();
    const x = i % larg, y = (i / larg) | 0;
    const viz = [];
    if (x > 0) viz.push(i - 1);
    if (x < larg - 1) viz.push(i + 1);
    if (y > 0) viz.push(i - larg);
    if (y < alt - 1) viz.push(i + larg);
    for (const j of viz) if (!fundo[j] && ehClaro(j)) { fundo[j] = 1; fila.push(j); }
  }

  /* ------------------------------------------------------------------
     O VAZAMENTO PELAS LINHAS FINAS — e o conserto

     O preenchimento a partir da borda resolve o branco de FORA, mas neste
     logotipo as linhas brancas que separam as células do painel ENCOSTAM na
     borda do painel, e a borda do painel encosta no fundo. O preenchimento
     entrou por elas e vazou o desenho por dentro: sobre marinho, a marca
     virava um borrão azul sem as separações e sem o aro da cúpula.

     Vi isso compondo a saída sobre o marinho da marca. Sobre branco — que é
     como quase todo visualizador mostra PNG — o defeito é INVISÍVEL: a
     transparência aparece branca, exatamente igual ao branco que deveria
     estar ali. Era um erro que só o fundo escuro denuncia.

     O conserto é uma ABERTURA MORFOLÓGICA na máscara do fundo: erode e
     depois dilata com o mesmo raio. Canal mais estreito que 2R desaparece na
     erosão e não volta na dilatação — as linhas do painel deixam de ser
     "fundo" e continuam brancas. A área grande de fora perde R pixels na
     erosão e recupera os mesmos R na dilatação, então fica intacta.

     R = 14 foi MEDIDO no arquivo, não chutado: as corridas de branco internas
     vão de 7 a 24 pixels, e 2R = 28 cobre todas.
     ------------------------------------------------------------------ */
  abrir(fundo, larg, alt, 14);

  for (let i = 0; i < larg * alt; i++) {
    const d = i * 4;
    if (fundo[i]) { px[d + 3] = 0; continue; }
    /* Borda anti-serrilhada: o pixel encosta no fundo e ainda é claro. O alfa
       vem do quanto ele deixou de ser branco, e a cor é DESPREMULTIPLICADA —
       `cor = (c - 255·(1-a)) / a`. Sem esta divisão, a borda fica leitosa
       sobre fundo escuro por mais correto que o alfa esteja. */
    const x = i % larg, y = (i / larg) | 0;
    const encosta =
      (x > 0 && fundo[i - 1]) || (x < larg - 1 && fundo[i + 1]) ||
      (y > 0 && fundo[i - larg]) || (y < alt - 1 && fundo[i + larg]);
    if (!encosta) continue;
    const lum = (px[d] * 0.299 + px[d + 1] * 0.587 + px[d + 2] * 0.114) / 255;
    const a = Math.max(0, Math.min(1, 1 - (lum - 0.72) / 0.28));
    if (a >= 0.995) continue;
    if (a <= 0.02) { px[d + 3] = 0; continue; }
    for (let c = 0; c < 3; c++) {
      px[d + c] = Math.max(0, Math.min(255, Math.round((px[d + c] - 255 * (1 - a)) / a)));
    }
    px[d + 3] = Math.round(a * 255);
  }
  return img;
}

/* --------------------------------------------------------------- recorte */
function caixaDoConteudo(img, y0, y1) {
  const { larg, px } = img;
  let x1 = larg, x2 = -1, ya = y1, yb = -1;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < larg; x++) {
      if (px[(y * larg + x) * 4 + 3] > 12) {
        if (x < x1) x1 = x; if (x > x2) x2 = x;
        if (y < ya) ya = y; if (y > yb) yb = y;
      }
    }
  }
  return { x: x1, y: ya, l: x2 - x1 + 1, a: yb - ya + 1 };
}
function cortar(img, c) {
  const px = Buffer.alloc(c.l * c.a * 4);
  for (let y = 0; y < c.a; y++) {
    img.px.copy(px, y * c.l * 4, ((c.y + y) * img.larg + c.x) * 4,
      ((c.y + y) * img.larg + c.x + c.l) * 4);
  }
  return { larg: c.l, alt: c.a, px };
}

/* Redução por MÉDIA DE ÁREA, não por vizinho mais próximo: reduzir 1254px para
   32px pegando um pixel a cada 39 escolhe, na prática, ruído — os raios finos
   do sol somem ou viram serrilha grossa. A média preserva a forma. */
function reduzir(img, larg, alt) {
  const px = Buffer.alloc(larg * alt * 4);
  const ex = img.larg / larg, ey = img.alt / alt;
  for (let y = 0; y < alt; y++) {
    for (let x = 0; x < larg; x++) {
      const x0 = Math.floor(x * ex), x1 = Math.max(x0 + 1, Math.ceil((x + 1) * ex));
      const y0 = Math.floor(y * ey), y1 = Math.max(y0 + 1, Math.ceil((y + 1) * ey));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let j = y0; j < y1 && j < img.alt; j++) {
        for (let i = x0; i < x1 && i < img.larg; i++) {
          const d = (j * img.larg + i) * 4, al = img.px[d + 3] / 255;
          /* Média PREMULTIPLICADA: sem isso, o preto transparente das bordas
             puxa a cor da média para escuro e a marca ganha contorno sujo. */
          r += img.px[d] * al; g += img.px[d + 1] * al; b += img.px[d + 2] * al;
          a += al; n++;
        }
      }
      const d = (y * larg + x) * 4;
      if (a < 0.0001) { px[d] = px[d + 1] = px[d + 2] = px[d + 3] = 0; continue; }
      px[d] = Math.round(r / a); px[d + 1] = Math.round(g / a);
      px[d + 2] = Math.round(b / a); px[d + 3] = Math.round((a / n) * 255);
    }
  }
  return { larg, alt, px };
}

function sobre(fundo, img, x, y) {
  for (let j = 0; j < img.alt; j++) {
    for (let i = 0; i < img.larg; i++) {
      const s = (j * img.larg + i) * 4;
      const a = img.px[s + 3] / 255;
      if (a <= 0) continue;
      const dx = x + i, dy = y + j;
      if (dx < 0 || dy < 0 || dx >= fundo.larg || dy >= fundo.alt) continue;
      const d = (dy * fundo.larg + dx) * 4;
      for (let c = 0; c < 3; c++) fundo.px[d + c] = Math.round(img.px[s + c] * a + fundo.px[d + c] * (1 - a));
      fundo.px[d + 3] = 255;
    }
  }
}
function tela(larg, alt, cor) {
  const px = Buffer.alloc(larg * alt * 4);
  for (let i = 0; i < larg * alt; i++) {
    px[i * 4] = cor[0]; px[i * 4 + 1] = cor[1]; px[i * 4 + 2] = cor[2]; px[i * 4 + 3] = 255;
  }
  return { larg, alt, px };
}

/* ------------------------------------------------------------------ obra */
fs.mkdirSync(SAIDA, { recursive: true });
const original = lerPNG(fs.readFileSync(ENTRADA));
console.log(`  original: ${original.larg}×${original.alt}`);
vazarFundo(original);

/* A marca INTEIRA (símbolo + tipografia), para a imagem de compartilhamento. */
const inteira = cortar(original, caixaDoConteudo(original, 0, original.alt));
console.log(`  marca inteira: ${inteira.larg}×${inteira.alt}`);

/* SÓ O SÍMBOLO, sem a tipografia: o cabeçalho já escreve "Riacho Solar" em
   texto de verdade, que é selecionável, traduzível e não borra. Repetir o nome
   em imagem ao lado do nome em texto é ruído.
   O corte é feito onde a tipografia começa — a linha em que a largura do
   conteúdo estreita depois do sol. Medido no arquivo, não chutado. */
const linhaDaTipografia = (() => {
  const { larg, alt, px } = original;
  const larguras = [];
  for (let y = 0; y < alt; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < larg; x++) if (px[(y * larg + x) * 4 + 3] > 12) { if (a < 0) a = x; b = x; }
    larguras.push(a < 0 ? 0 : b - a + 1);
  }
  /* Procura, na metade de baixo, a primeira faixa de 8 linhas vazias: é o
     respiro entre o desenho e o nome. */
  for (let y = Math.floor(alt * 0.45); y < alt - 8; y++) {
    let vazio = true;
    for (let k = 0; k < 8; k++) if (larguras[y + k] > 0) { vazio = false; break; }
    if (vazio) return y;
  }
  return Math.floor(alt * 0.68);
})();
console.log(`  a tipografia começa depois da linha ${linhaDaTipografia}`);
const simbolo = cortar(original, caixaDoConteudo(original, 0, linhaDaTipografia));
console.log(`  símbolo: ${simbolo.larg}×${simbolo.alt}`);

const grava = (nome, img) => {
  fs.writeFileSync(path.join(SAIDA, nome), escreverPNG(img.larg, img.alt, img.px));
  console.log(`  ✔ ${nome}  ${img.larg}×${img.alt}  ${(fs.statSync(path.join(SAIDA, nome)).size / 1024).toFixed(0)} KB`);
};

/* Símbolo para tela: 2× a maior altura de uso (46px no rodapé) e mais folga
   para telas de alta densidade. */
const escala = (img, altura) => reduzir(img, Math.round(img.larg * altura / img.alt), altura);
grava("simbolo.png", escala(simbolo, 240));
grava("marca.png", escala(inteira, 420));

/* Favicons. O 32 é o que aparece na aba, e é onde a redução por área se paga. */
for (const t of [32, 64, 180, 512]) {
  const q = Math.min(simbolo.larg, simbolo.alt);
  const quadro = tela(t, t, [0, 0, 0]);
  for (let i = 0; i < t * t; i++) quadro.px[i * 4 + 3] = 0;      /* fundo transparente */
  const cabe = Math.round(t * 0.96);
  const s = escala(simbolo, Math.round(cabe * simbolo.alt / Math.max(simbolo.larg, simbolo.alt)));
  sobre(quadro, s, Math.round((t - s.larg) / 2), Math.round((t - s.alt) / 2));
  /* `sobre` opacifica; para o favicon o fundo tem de continuar vazado. */
  for (let i = 0; i < t * t; i++) {
    const d = i * 4;
    if (quadro.px[d] === 0 && quadro.px[d + 1] === 0 && quadro.px[d + 2] === 0) quadro.px[d + 3] = 0;
  }
  grava(`favicon-${t}.png`, quadro);
  void q;
}

/* Imagem de compartilhamento: 1200×630 é o que o WhatsApp, o Facebook e o
   LinkedIn recortam sem cortar nada. Fundo na areia da marca, não branco — no
   feed escuro do WhatsApp o branco puro estoura. */
const og = tela(1200, 630, [0xfb, 0xf8, 0xf2]);
const m = escala(inteira, 470);
sobre(og, m, Math.round((1200 - m.larg) / 2), Math.round((630 - m.alt) / 2));
grava("og.png", og);

console.log("\n  pronto. O fundo branco virou transparência SÓ onde encostava na borda —");
console.log("  as linhas brancas entre as células do painel continuam lá.");
