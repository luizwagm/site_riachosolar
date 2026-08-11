/* ==========================================================================
   O SIMULADOR DE ECONOMIA

   Também roda nos DOIS LADOS, pelo mesmo motivo do sol: o formulário funciona
   sem JavaScript (o servidor calcula e devolve a página com o resultado) e
   recalcula na hora quando há JavaScript. Duas cópias da fórmula seriam dois
   resultados para divergir — e divergir aqui é o cliente ver um número na tela
   e outro no e-mail que recebe.

   AS TRÊS COISAS QUE ESTE CÁLCULO FAZ E OS CONCORRENTES NÃO FAZEM

   1. Desconta o CUSTO DE DISPONIBILIDADE. A distribuidora cobra um mínimo só
      por manter o poste ligado — 30 kWh no monofásico, 50 no bifásico, 100 no
      trifásico. Nenhuma simulação de site desconta isso, e é por isso que a
      economia prometida nunca bate com a conta que chega.

   2. Considera a DEGRADAÇÃO do painel. Ele perde cerca de 0,5% de geração por
      ano. Em 25 anos são 12% a menos — ignorar isso infla o retorno.

   3. Coloca a TROCA DO INVERSOR na conta, por volta do décimo ano. Quem não
      menciona essa troca está vendendo, não calculando.

   4. Aplica a LEI 14.300 — o "Fio B". Desde 2023, quem conecta um sistema novo
      passa a pagar uma fatia crescente da tarifa de distribuição sobre a
      energia que compensa: 15% em 2023, subindo 15 pontos por ano até 90%. Foi
      a maior mudança do setor na década e a esmagadora maioria dos
      simuladores de site simplesmente não a inclui — por isso a economia
      prometida na tela nunca bate com a conta que chega depois.

      Rodei o cálculo sem ela primeiro e o retorno deu 3,1 anos numa casa de
      R$ 650 de conta. Retorno de três anos em 2026 não existe; era a fórmula
      dizendo o que o cliente quer ouvir.

   O resultado é um número MENOR que o dos concorrentes. É de propósito: um
   orçamento que decepciona na entrega custa o cliente e a indicação dele.
   ========================================================================== */
(function (raiz) {
  "use strict";

  var DISPONIBILIDADE = { monofasico: 30, bifasico: 50, trifasico: 100 };

  /* A escada do Fio B da Lei 14.300, por ano de conexão. Fica em tabela e não
     em fórmula porque é lei, não curva: se mudar, muda aqui. */
  var FIO_B = { 2023: .15, 2024: .30, 2025: .45, 2026: .60, 2027: .75, 2028: .90 };
  /* Quanto do valor do kWh é Fio B. Varia por distribuidora; ~28% é a ordem de
     grandeza da Neoenergia Pernambuco. Ajustável pelo painel. */
  var PESO_FIO_B = 0.28;

  function fatorFioB(ano, peso) {
    var p = peso === undefined ? PESO_FIO_B : Number(peso);
    var e = FIO_B[ano];
    if (e === undefined) e = ano < 2023 ? 0 : 0.90;
    return 1 - e * p;
  }

  function calcular(e) {
    var conta = Number(e.conta) || 0;                  /* R$/mês */
    var tarifa = Number(e.tarifa) || 0.98;             /* R$/kWh */
    var hsp = Number(e.hsp) || 5.4;                    /* kWh/m².dia */
    var ligacao = e.ligacao || "monofasico";
    var perdas = e.perdas === undefined ? 0.20 : Number(e.perdas);

    if (conta <= 0 || tarifa <= 0) return null;

    /* Consumo mensal a partir da conta. A conta traz mais que energia
       (iluminação pública, bandeiras, impostos), por isso a divisão simples
       superestima; o fator de 0,93 aproxima a parcela que é de fato energia. */
    var consumo = (conta * 0.93) / tarifa;             /* kWh/mês */
    var minimo = DISPONIBILIDADE[ligacao] || 30;
    /* O que dá para compensar: tudo menos o mínimo que se paga de qualquer
       jeito. Se a casa consome menos que o mínimo, não há o que compensar. */
    var compensavel = Math.max(0, consumo - minimo);
    if (compensavel <= 0) {
      return { impossivel: true, consumo: consumo, minimo: minimo };
    }

    /* Potência necessária. `hsp × 30 dias × (1 − perdas)` é quanto 1 kWp
       entrega por mês depois de temperatura, cabo, sujeira e inversor. */
    var porKwp = hsp * 30 * (1 - perdas);              /* kWh/mês por kWp */
    var kwp = compensavel / porKwp;
    /* Módulos de 550 W, arredondando para cima: meia placa não existe. */
    var placas = Math.max(2, Math.ceil((kwp * 1000) / 550));
    var kwpReal = (placas * 550) / 1000;
    var geracao = kwpReal * porKwp;

    /* Investimento. R$/kWp cai conforme o sistema cresce — é o efeito de
       escala real do setor: o inversor e a mão de obra diluem. */
    var porKwpRS = kwpReal <= 3 ? 5200 : kwpReal <= 6 ? 4500 : kwpReal <= 12 ? 3900 : 3500;
    var investimento = kwpReal * porKwpRS;

    /* Economia mensal: o que deixa de ser comprado, limitado ao que se gera e
       já descontado o Fio B do ano de conexão. */
    var compensado = Math.min(geracao, compensavel);
    var anoConexao = Number(e.ano) || new Date().getFullYear();
    var fFioB = fatorFioB(anoConexao, e.pesoFioB);
    var economiaMes = compensado * tarifa * fFioB;
    var contaNova = Math.max(minimo * tarifa, conta - economiaMes);

    /* Retorno com degradação de 0,5% ao ano e reajuste de tarifa de 5% ao ano.
       Sem o reajuste o payback sai pessimista; sem a degradação sai otimista.
       Os dois juntos é o que se aproxima do que acontece. */
    var acumulado = 0, ano = 0, payback = null;
    var TROCA_INVERSOR_ANO = 10;
    var custoInversor = investimento * 0.15;
    for (ano = 1; ano <= 25; ano++) {
      var fatorGeracao = Math.pow(0.995, ano - 1);
      var fatorTarifa = Math.pow(1.05, ano - 1);
      /* O Fio B do ANO CORRENTE, não o da conexão: a escada continua subindo
         depois que o sistema está ligado, e a economia do quinto ano é menor
         que a do primeiro mesmo com a tarifa subindo. */
      var fioBdoAno = fatorFioB(anoConexao + ano - 1, e.pesoFioB) / fFioB;
      acumulado += economiaMes * 12 * fatorGeracao * fatorTarifa * fioBdoAno;
      if (ano === TROCA_INVERSOR_ANO) acumulado -= custoInversor;
      if (payback === null && acumulado >= investimento) {
        /* Interpolação dentro do ano, para não dizer "5 anos" quando são 4 e 2
           meses. */
        var faltava = investimento - (acumulado - economiaMes * 12 * fatorGeracao * fatorTarifa);
        var doAno = economiaMes * 12 * fatorGeracao * fatorTarifa;
        payback = (ano - 1) + faltava / doAno;
      }
    }

    return {
      consumo: consumo, minimo: minimo, compensavel: compensavel,
      kwp: kwpReal, placas: placas, geracao: geracao,
      investimento: investimento, economiaMes: economiaMes,
      economiaAno: economiaMes * 12, contaNova: contaNova,
      payback: payback, em25anos: acumulado,
      /* Área de telhado: ~2,3 m² por módulo de 550 W. Serve para a pessoa
         olhar o telhado e ver se cabe — pergunta que sempre vem. */
      area: placas * 2.3,
      /* CO₂ evitado com a conta, não com número inventado: o fator médio do
         Sistema Interligado Nacional gira em torno de 0,0385 tCO₂/MWh. */
      co2Ano: (geracao * 12 / 1000) * 0.0385,
    };
  }

  var api = { calcular: calcular, DISPONIBILIDADE: DISPONIBILIDADE, FIO_B: FIO_B,
    /* A escada em porcentagem, para a página poder DIZER o número do ano em vez
       de deixá-lo escondido só no cálculo. */
    escadaFioB: function (ano) { var v = FIO_B[ano]; return v === undefined ? (ano < 2023 ? 0 : 0.90) : v; } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Simulador = api;
})(typeof self !== "undefined" ? self : this);
