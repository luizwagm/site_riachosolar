/* ==========================================================================
   O COMPORTAMENTO DO SITE

   Quatro coisas, e nenhuma delas é obrigatória para o site funcionar:

     1. o sol do topo anda com a hora;
     2. o acento da página segue a mesma hora;
     3. o menu do telefone abre;
     4. o carrinho conta itens e o simulador calcula.

   TUDO É PROGRESSIVO. O arco já vem desenhado do servidor com a hora certa; o
   acento já vem no âmbar do meio-dia no CSS; o menu, sem JS, aparece porque a
   regra que o esconde depende da classe `.js`; e o simulador tem um caminho de
   servidor. Se este arquivo não carregar, o site continua inteiro — só para de
   se mexer.
   ========================================================================== */
(function () {
  "use strict";
  var raiz = document.documentElement;
  raiz.classList.add("js");

  var dados = document.getElementById("dados-do-sol");
  var CFG = dados ? JSON.parse(dados.textContent) : null;

  /* ---------------------------------------------------------------- menu */
  var btn = document.getElementById("menu-btn");
  var nav = document.getElementById("nav");
  if (btn && nav) {
    btn.addEventListener("click", function () {
      var aberto = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!aberto));
      nav.setAttribute("data-aberto", aberto ? "0" : "1");
    });
    /* Fechar no Esc e ao escolher um item: sem isso o menu fica aberto por
       cima da página que a pessoa acabou de pedir. */
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        btn.setAttribute("aria-expanded", "false");
        nav.setAttribute("data-aberto", "0");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") {
        btn.setAttribute("aria-expanded", "false");
        nav.setAttribute("data-aberto", "0");
        btn.focus();
      }
    });
  }

  /* -------------------------------------------------------------- o arco */
  function desenharArco(svg, estado, curva) {
    var L = 100, A = 62;                    /* coordenadas internas do SVG */
    var margem = 6;
    var x = function (f) { return margem + f * (L - margem * 2); };
    var y = function (v) { return A - 8 - v * (A - 20); };

    var d = "", area = "";
    for (var i = 0; i < curva.length; i++) {
      d += (i ? "L" : "M") + x(curva[i].x).toFixed(2) + " " + y(curva[i].y).toFixed(2);
    }
    /* A área preenchida é só até AGORA: é a energia que o dia já entregou. */
    var ate = estado.progresso;
    area = "M" + x(0).toFixed(2) + " " + y(0).toFixed(2);
    for (var j = 0; j < curva.length; j++) {
      if (curva[j].x > ate) break;
      area += "L" + x(curva[j].x).toFixed(2) + " " + y(curva[j].y).toFixed(2);
    }
    area += "L" + x(Math.min(ate, 1)).toFixed(2) + " " + y(0).toFixed(2) + "Z";

    var alvo = null;
    for (var k = 0; k < curva.length; k++) {
      if (curva[k].x >= ate) { alvo = curva[k]; break; }
    }
    if (!alvo) alvo = curva[curva.length - 1];

    svg.querySelector("[data-linha]").setAttribute("d", d);
    svg.querySelector("[data-area]").setAttribute("d", area);
    var sol = svg.querySelector("[data-sol]");
    sol.setAttribute("cx", x(ate).toFixed(2));
    sol.setAttribute("cy", y(estado.acimaDoHorizonte ? alvo.y : 0).toFixed(2));
    sol.style.opacity = estado.acimaDoHorizonte ? "1" : ".35";
  }

  function hhmm(h) {
    var t = ((h % 24) + 24) % 24;
    var m = Math.round((t % 1) * 60);
    var hora = Math.floor(t) + (m === 60 ? 1 : 0);
    return String(hora % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  }

  function atualizar() {
    if (!CFG || !window.Sol) return;
    var e = window.Sol.agora({ latitude: CFG.lat, longitude: CFG.lon, fuso: CFG.fuso });

    /* A cor da hora. Escrita nas variáveis do CSS, não em `style` de cada
       elemento: uma linha muda o site inteiro, e o que não usa acento não
       precisa saber que existe um relógio. */
    var c = window.Sol.corDaHora(e);
    raiz.style.setProperty("--acento", c.acento);
    raiz.style.setProperty("--acento-forte", c.forte);
    raiz.style.setProperty("--acento-tinta", c.tinta);

    var svg = document.querySelector("[data-arco]");
    if (svg) desenharArco(svg, e, window.Sol.curvaDoDia({ latitude: CFG.lat }, 72));

    var põe = document.querySelector("[data-poe]");
    var nasce = document.querySelector("[data-nasce]");
    var agora = document.querySelector("[data-agora]");
    var luz = document.querySelector("[data-luz]");
    if (nasce) nasce.textContent = hhmm(e.nascer);
    if (põe) põe.textContent = hhmm(e.poe);
    if (luz) luz.textContent = hhmm(e.horasDeLuz).replace(":", "h");
    if (agora) {
      agora.textContent = e.acimaDoHorizonte
        ? Math.round(e.potencia * 100) + "%"
        : "0%";
    }
  }
  atualizar();
  /* Um minuto basta: o sol anda 0,25° por minuto e o desenho tem 100 unidades
     de largura. Atualizar por segundo gastaria bateria para mover meio pixel. */
  setInterval(atualizar, 60000);

  /* ------------------------------------------------------------ aparecer */
  if ("IntersectionObserver" in window) {
    var obs = new IntersectionObserver(function (linhas) {
      linhas.forEach(function (l) {
        if (l.isIntersecting) { l.target.classList.add("dentro"); obs.unobserve(l.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".surge").forEach(function (el) { obs.observe(el); });
  } else {
    document.querySelectorAll(".surge").forEach(function (el) { el.classList.add("dentro"); });
  }

  /* ----------------------------------------------------------- carrinho */
  function contarCarrinho() {
    var alvos = document.querySelectorAll("[data-carrinho-conta]");
    if (!alvos.length) return;
    fetch("/api/carrinho", { headers: { Accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        alvos.forEach(function (a) {
          a.textContent = j.itens || 0;
          a.hidden = !j.itens;
        });
      })
      .catch(function () { /* sem rede, o número simplesmente não aparece */ });
  }
  contarCarrinho();
  window.addEventListener("carrinho:mudou", contarCarrinho);

  /* -------------------------------------------------- quantidade na loja */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-qtd]");
    if (!b) return;
    var campo = b.parentElement.querySelector("input");
    var passo = b.getAttribute("data-qtd") === "+" ? 1 : -1;
    var v = Math.max(1, (parseInt(campo.value, 10) || 1) + passo);
    campo.value = v;
    campo.dispatchEvent(new Event("change", { bubbles: true }));
  });

  /* -------------------------------------------------- máscara de moeda */
  document.querySelectorAll("[data-moeda]").forEach(function (el) {
    function formatar() {
      var n = String(el.value).replace(/\D/g, "");
      el.value = n ? (Number(n) / 100).toLocaleString("pt-BR",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
    }
    el.addEventListener("input", formatar);
    if (el.value) formatar();
  });

  /* -------------------------------------------------- máscara de telefone */
  document.querySelectorAll("[data-fone]").forEach(function (el) {
    el.addEventListener("input", function () {
      var n = String(el.value).replace(/\D/g, "").slice(0, 11);
      if (n.length > 10) el.value = n.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
      else if (n.length > 6) el.value = n.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
      else if (n.length > 2) el.value = n.replace(/(\d{2})(\d{0,5})/, "($1) $2");
      else el.value = n;
    });
  });
})();
