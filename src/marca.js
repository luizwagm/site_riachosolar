"use strict";
/* ==========================================================================
   A MARCA

   Usa o ARQUIVO DO CLIENTE, recortado por `ferramentas/recortar-logo.cjs`:

     assets/img/marca/simbolo.png   402×240  o sol + painel + mandacaru, sem a
                                             tipografia e com fundo vazado
     assets/img/marca/marca.png     560×420  a marca inteira, com o nome
     assets/img/marca/favicon-*.png          32, 64, 180 e 512
     assets/img/marca/og.png       1200×630  imagem de compartilhamento

   O ORIGINAL É RGB SEM CANAL ALFA — fundo branco opaco de verdade. Colado no
   cabeçalho creme, apareceria como um quadrado branco em volta da marca. A
   ferramenta vaza o fundo, e a nota de por que isso não é um simples
   "branco vira transparente" está lá dentro.

   NO CABEÇALHO ENTRA SÓ O SÍMBOLO, e o nome vai em texto de verdade ao lado.
   Repetir "Riacho Solar" desenhado numa imagem e escrito em texto seria o
   mesmo nome duas vezes; e texto real é selecionável, achável pelo Ctrl+F e
   não borra em tela nenhuma.

   `width` e `height` explícitos no `<img>`: sem eles o navegador não reserva o
   espaço e o cabeçalho pula quando a imagem chega — é a métrica de
   estabilidade visual que o Google mede, e é chato de verdade em rede fraca.
   ========================================================================== */

const CORES = { sol: "#f9a825", brasa: "#e8721c", noite: "#1b2a5c", cacto: "#6fa83f" };

/* A proporção do símbolo recortado, para calcular a largura a partir da
   altura sem ir ao disco a cada requisição. */
const PROPORCAO = 402 / 240;

function simbolo(altura, opcoes) {
  const o = opcoes || {};
  const a = altura || 42;
  const l = Math.round(a * PROPORCAO);
  return `<img src="/assets/img/marca/simbolo.png" width="${l}" height="${a}" ` +
    `alt="${o.alt || ""}"${o.alt ? "" : ' aria-hidden="true"'} ` +
    `${o.eager ? '' : 'loading="lazy" '}decoding="async" style="height:${a}px;width:auto">`;
}

function marca(opcoes) {
  const o = opcoes || {};
  const alt = o.altura || 42;
  const href = o.href === undefined ? "/" : o.href;
  const dentro =
    /* O do cabeçalho carrega ansioso: ele é a primeira coisa que aparece, e
       `lazy` na imagem que está no topo da tela só atrasa. */
    simbolo(alt, { eager: true }) +
    `<span class="marca__texto">` +
      `<span class="marca__nome">Riacho Solar</span>` +
      `<span class="marca__sub">${o.sub || "Energia do sertão"}</span>` +
    `</span>`;
  return href
    ? `<a class="marca" href="${href}" aria-label="Riacho Solar — página inicial">${dentro}</a>`
    : `<span class="marca">${dentro}</span>`;
}

/* O emblema da LA: três pilares que acendem no acento do site. `currentColor`
   de propósito — herda a cor do link e muda junto no hover, sem uma segunda
   regra de CSS por projeto. */
const EMBLEMA_LA =
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ` +
  `stroke-linecap="round" aria-hidden="true"><path d="M4 20V9M12 20V4M20 20v-7"/></svg>`;

module.exports = { marca, simbolo, CORES, EMBLEMA_LA, PROPORCAO };
