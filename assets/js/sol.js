/* ==========================================================================
   A POSIÇÃO DO SOL — a conta que sustenta a ideia do site

   ESTE ARQUIVO RODA NOS DOIS LADOS. O servidor faz `require` dele para
   desenhar a curva já correta no HTML (quem está sem JavaScript vê o arco do
   dia de hoje, não um enfeite parado), e o navegador carrega o mesmo arquivo
   para atualizar o sol a cada minuto.

   Uma cópia da fórmula em cada lado seria duas fórmulas para divergir — e a
   divergência apareceria como o sol pulando de lugar no primeiro segundo
   depois que o script carrega.

   As fórmulas são as clássicas de geometria solar (Cooper / Duffie & Beckman),
   com precisão de minutos — mais que suficiente para desenhar um arco. Não
   serve para apontar rastreador de painel, e não é para isso que está aqui.
   ========================================================================== */
(function (raiz) {
  "use strict";

  var GRAU = Math.PI / 180;

  /* Dia do ano, 1 a 366. */
  function diaDoAno(d) {
    return Math.floor((d - new Date(Date.UTC(d.getUTCFullYear(), 0, 0))) / 86400000);
  }

  /* Declinação solar: o quanto o eixo da Terra inclina o sol para o nosso lado
     naquele dia do ano. É ela que faz o dia ser mais longo em dezembro. */
  function declinacao(n) {
    return 23.45 * Math.sin(GRAU * (360 * (284 + n) / 365));
  }

  /* Equação do tempo, em minutos. Corrige o fato de o "meio-dia solar" não
     cair às 12h00 do relógio: a órbita da Terra é elíptica e o dia solar não
     tem sempre 24h exatas. Sem ela, o arco erra até 16 minutos em novembro —
     visível quando se compara o desenho com a janela. */
  function equacaoDoTempo(n) {
    var b = GRAU * (360 * (n - 81) / 364);
    return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  }

  /* A hora NO LUGAR, a partir do UTC — nunca do relógio de quem executa.
     ------------------------------------------------------------------
     Este é o defeito que foi para produção: eu lia `getHours()`, que devolve a
     hora LOCAL DO PROCESSO, e somava um fuso fixo de −3. Funcionava na minha
     máquina, que está em horário de Brasília. No servidor, que roda em UTC, o
     sol da página aparecia três horas adiantado: às 9 da manhã o arco mostrava
     91% do pico, quase meio-dia.

     E o mesmo valeria para o VISITANTE: com `getHours()` no navegador, quem
     abrisse de Portugal veria o sol de Riacho das Almas na hora de Lisboa. O
     arco é sobre o céu DAQUI — ele não pode depender de onde está a máquina
     que o desenha, nem a que serve, nem a que exibe.

     `getUTCHours()` é igual em toda máquina do mundo. Somando o fuso do lugar,
     o resultado é a hora de Riacho das Almas, sempre. */
  function horaDoLugar(data, fuso) {
    var h = data.getUTCHours() + data.getUTCMinutes() / 60 + data.getUTCSeconds() / 3600;
    return ((h + fuso) % 24 + 24) % 24;
  }

  /* Hora solar verdadeira, em horas decimais.
     `fuso` é o deslocamento do fuso em horas (Pernambuco = −3). */
  function horaSolar(data, longitude, fuso) {
    var n = diaDoAno(data);
    var horaLocal = horaDoLugar(data, fuso);
    /* 4 minutos por grau de diferença entre a longitude do lugar e a do
       meridiano central do fuso. Riacho das Almas está a ~35,86°O; o meridiano
       de Brasília é 45°O. A diferença dá quase 37 minutos. */
    var correcao = 4 * (longitude - (fuso * 15)) + equacaoDoTempo(n);
    return horaLocal + correcao / 60;
  }

  /* Ângulo horário: 0 no meio-dia solar, −90° às 6h solares, +90° às 18h. */
  function anguloHorario(horaSol) { return 15 * (horaSol - 12); }

  /* Altura do sol acima do horizonte, em graus. Negativa = sol posto. */
  function altura(latitude, decl, angulo) {
    var la = latitude * GRAU, de = decl * GRAU, an = angulo * GRAU;
    var s = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(an);
    return Math.asin(Math.max(-1, Math.min(1, s))) / GRAU;
  }

  /* Meia-duração do dia, em horas solares. `cos(w0) = -tan(lat)·tan(decl)`.
     Nos círculos polares o valor sai fora de [−1,1] — dia ou noite de 24h. O
     `clamp` evita `NaN` num lugar onde ninguém vai testar. */
  function meioDia(latitude, decl) {
    var c = -Math.tan(latitude * GRAU) * Math.tan(decl * GRAU);
    if (c <= -1) return 12;
    if (c >= 1) return 0;
    return Math.acos(c) / GRAU / 15;
  }

  /* O estado do sol AGORA, no lugar dado. Devolve tudo o que a tela precisa. */
  function agora(opcoes) {
    var o = opcoes || {};
    var data = o.data || new Date();
    var lat = Number(o.latitude);
    var lon = Number(o.longitude);
    var fuso = o.fuso === undefined ? -3 : Number(o.fuso);

    var n = diaDoAno(data);
    var decl = declinacao(n);
    var hSol = horaSolar(data, lon, fuso);
    var ang = anguloHorario(hSol);
    var alt = altura(lat, decl, ang);
    var meia = meioDia(lat, decl);

    /* Nascer e pôr em hora de RELÓGIO, não solar: é o que a pessoa confere
       olhando pela janela. */
    /* A diferença entre a hora SOLAR e a hora do RELÓGIO daqui. Ela converte o
       nascer e o pôr — que saem em hora solar — para a hora que a pessoa lê no
       celular. Também tinha `getHours()` e caiu no mesmo erro. */
    var atraso = hSol - horaDoLugar(data, fuso);
    var nascer = 12 - meia - atraso;
    var poe = 12 + meia - atraso;

    /* Fração do arco já percorrida, de 0 (nascer) a 1 (pôr). */
    var progresso = meia > 0 ? (hSol - (12 - meia)) / (2 * meia) : 0;
    progresso = Math.max(0, Math.min(1, progresso));

    /* Potência relativa: o seno da altura. É a proporção da luz que chega
       perpendicular ao painel — a razão física de a geração ter forma de sino
       e não de retângulo. */
    var potencia = alt > 0 ? Math.sin(alt * GRAU) : 0;

    return {
      data: data, declinacao: decl, horaSolar: hSol, angulo: ang,
      altura: alt, acimaDoHorizonte: alt > 0,
      nascer: nascer, poe: poe, horasDeLuz: meia * 2,
      progresso: progresso, potencia: potencia,
    };
  }

  /* A curva do dia inteiro, em `passos` pontos. Cada ponto é {x, y} com x de 0
     a 1 (nascer a pôr) e y de 0 a 1 (potência relativa ao pico do dia). */
  function curvaDoDia(opcoes, passos) {
    var o = opcoes || {};
    var data = o.data || new Date();
    var lat = Number(o.latitude);
    var n = diaDoAno(data);
    var decl = declinacao(n);
    var meia = meioDia(lat, decl);
    var qtd = passos || 96;
    var pico = Math.sin(Math.max(0, altura(lat, decl, 0)) * GRAU) || 1;
    var pts = [];
    for (var i = 0; i <= qtd; i++) {
      var f = i / qtd;
      var ang = 15 * (2 * meia * f - meia);
      var alt = altura(lat, decl, ang);
      pts.push({ x: f, y: Math.max(0, Math.sin(alt * GRAU)) / pico });
    }
    return pts;
  }

  /* --------------------------------------------------------------------
     A COR DA HORA

     O acento do site percorre a mesma faixa que o sol percorre no céu. Não é
     enfeite: é a única forma de a marca "acontecer" numa página estática.

     A variação é só em matiz e luminosidade, dentro de uma faixa estreita
     (34° a 20° de matiz) — o suficiente para o site de 6h da manhã não ser o
     mesmo de 17h, e pouco o suficiente para nunca deixar de ser a cor da
     marca. Fora da luz do dia ela para no âmbar cheio: um site cor de brasa às
     três da manhã não diz nada, só fica estranho.
     -------------------------------------------------------------------- */
  function corDaHora(estado) {
    if (!estado || !estado.acimaDoHorizonte) {
      return { acento: "#f9a825", forte: "#e8721c", tinta: "#6b3d00" };
    }
    /* `borda` vale 1 no nascer e no pôr, 0 no pico. */
    var borda = Math.abs(estado.progresso - 0.5) * 2;
    var matiz = 40 - borda * 8;              /* 40° no pico → 32° nas pontas */
    var lum = 52 - borda * 6;                /* mais escuro nas pontas */
    var sat = 92 - borda * 6;
    return {
      acento: "hsl(" + matiz.toFixed(1) + " " + sat.toFixed(0) + "% " + lum.toFixed(0) + "%)",
      forte: "hsl(" + (matiz - 14).toFixed(1) + " " + (sat - 4).toFixed(0) + "% " +
             (lum - 12).toFixed(0) + "%)",
      tinta: "hsl(" + (matiz - 14).toFixed(1) + " 95% 18%)",
    };
  }

  var api = {
    diaDoAno: diaDoAno, declinacao: declinacao, equacaoDoTempo: equacaoDoTempo,
    horaSolar: horaSolar, altura: altura, meioDia: meioDia, horaDoLugar: horaDoLugar,
    agora: agora, curvaDoDia: curvaDoDia, corDaHora: corDaHora,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Sol = api;
})(typeof self !== "undefined" ? self : this);
