/* ==========================================================================
   O POUCO DE JAVASCRIPT DOS PAINÉIS

   Tudo aqui é conforto. Os painéis são formulários HTML de verdade: salvam,
   apagam e filtram por POST e GET. Sem este arquivo, o único que se perde é a
   confirmação antes de apagar — e a confirmação existe justamente porque o
   resto funciona sem ela.
   ========================================================================== */
(function () {
  "use strict";

  /* Confirmação antes do que não volta. `data-confirma` no botão. */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-confirma]");
    if (b && !window.confirm(b.getAttribute("data-confirma"))) e.preventDefault();
  });

  /* Copiar o caminho da imagem. `navigator.clipboard` só existe em contexto
     seguro; no HTTP simples do ambiente de teste ele não está lá, e por isso
     há o caminho antigo com `execCommand`. */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copiar]");
    if (!b) return;
    var txt = b.getAttribute("data-copiar");
    var avisar = function () {
      var antes = b.textContent;
      b.textContent = "copiado!";
      setTimeout(function () { b.textContent = antes; }, 1400);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(txt).then(avisar);
    } else {
      var c = document.createElement("textarea");
      c.value = txt; c.style.position = "fixed"; c.style.left = "-9999px";
      document.body.appendChild(c); c.select();
      try { document.execCommand("copy"); avisar(); } catch (x) { window.prompt("Copie:", txt); }
      document.body.removeChild(c);
    }
  });

  /* Máscara de dinheiro nos campos de preço. */
  document.querySelectorAll("[data-moeda]").forEach(function (el) {
    function formatar() {
      var n = String(el.value).replace(/\D/g, "");
      el.value = n ? (Number(n) / 100).toLocaleString("pt-BR",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
    }
    el.addEventListener("input", formatar);
    if (el.value) formatar();
  });

  /* AVISO DE SAÍDA COM ALTERAÇÃO PENDENTE.
     A tela de textos tem dezenas de campos e a barra de salvar é fixa; ainda
     assim dá para clicar numa aba e perder tudo. Isto é o que impede. */
  var formularios = document.querySelectorAll("form[method='post']");
  var sujo = false;
  formularios.forEach(function (f) {
    f.addEventListener("input", function () { sujo = true; });
    f.addEventListener("submit", function () { sujo = false; });
  });
  window.addEventListener("beforeunload", function (e) {
    if (!sujo) return;
    e.preventDefault();
    e.returnValue = "";
  });

  /* Prévia da imagem enquanto se digita o caminho. */
  document.querySelectorAll("[data-imagem]").forEach(function (el) {
    el.addEventListener("change", function () {
      var campo = el.closest(".campo");
      var img = campo.querySelector(".previa");
      if (!el.value) { if (img) img.remove(); return; }
      if (!img) { img = document.createElement("img"); img.className = "previa"; campo.appendChild(img); }
      img.src = el.value;
    });
  });
})();
