"use strict";
/* ==========================================================================
   O CONTEÚDO DE PARTIDA

   Tudo que está aqui vira linha no banco na primeira subida e passa a ser
   editável pelo /admin. Nada de texto solto dentro do HTML: o pedido foi
   "todas as sessões e telas devem ser atualizadas pelo admin", e a única forma
   de garantir isso é o site NÃO TER de onde ler texto que não seja daqui.

   O `rotulo` é o nome que o cliente lê no painel. Ele importa tanto quanto o
   texto: "home.arco.titulo" não diz nada para quem vende energia solar;
   "Título grande da primeira tela" diz.
   ========================================================================== */

const AJUSTES = {
  empresa: "Riacho Solar",
  cnpj: "53.857.920/0001-97",
  fundacao: "2024",
  telefone: "(81) 90000-0000",
  whatsapp: "5581900000000",
  email: "contato@riachosolar.com.br",
  endereco: "Riacho das Almas — PE",
  endereco_completo: "Riacho das Almas, Pernambuco",
  cidade: "Riacho das Almas",
  uf: "PE",
  cep: "55710-000",
  mapa: "https://www.google.com/maps?q=Riacho+das+Almas+PE&output=embed",
  instagram: "https://www.instagram.com/riachosolar/",
  dominio: "https://riachosolar.com.br",
  horario: "Segunda a sexta, 8h às 18h · Sábado, 8h às 12h",
  /* Latitude usada pelo arco do dia. É a de Riacho das Almas, e é o que faz o
     sol da tela nascer e se pôr na hora em que nasce e se põe aqui. */
  latitude: "-8.1358",
  longitude: "-35.8619",
  /* Tarifa média usada pelo simulador. Fica em AJUSTE, não no código: tarifa
     de energia muda todo ano, e o cliente precisa poder corrigir sem me
     chamar. Valor em centavos por kWh. */
  tarifa_kwh: "98",
  /* Irradiação média do agreste pernambucano, em kWh/m².dia (HSP). */
  hsp: "5.4",
  frete_padrao: "0",
  pix_chave: "53.857.920/0001-97",
  loja_ativa: "1",
  em_construcao: "0",
};

/* -------------------------------------------------------------------------
   TEXTOS. Ordem: a mesma da página, para o painel ler como a tela lê.
   ------------------------------------------------------------------------- */
const T = [];
let ordem = 0;
const t = (chave, grupo, rotulo, valor, tipo) =>
  T.push({ chave, grupo, rotulo, valor, tipo: tipo || "linha", ordem: ordem++ });

/* ---- HOME ---- */
t("home.meta.titulo", "Home", "Título da aba e do Google",
  "Riacho Solar — energia solar em Riacho das Almas e em todo o Brasil");
t("home.meta.descricao", "Home", "Descrição no Google (até 155 caracteres)",
  "Instalação, manutenção e venda de energia solar. Projeto, homologação e loja online. Riacho das Almas/PE, atendendo o Brasil todo.", "texto");

t("home.arco.chapeu", "Home", "Chapéu acima do título", "Energia solar · Riacho das Almas/PE");
t("home.arco.titulo", "Home", "Título grande da primeira tela",
  "O sol nasce de graça aqui. <em>Sua conta de luz é que não.</em>", "rico");
t("home.arco.texto", "Home", "Parágrafo da primeira tela",
  "Projeto, instalação, homologação na concessionária e manutenção. Feito por quem mora no agreste e conhece a poeira, o vento e o sol daqui.", "texto");
t("home.arco.botao1", "Home", "Botão principal", "Simular minha economia");
t("home.arco.botao2", "Home", "Botão secundário", "Falar no WhatsApp");
t("home.arco.rodape", "Home", "Frase abaixo do gráfico do sol",
  "Curva de geração de hoje em Riacho das Almas, calculada em tempo real.");

t("home.numeros.titulo", "Home", "Título da faixa de números", "A conta que interessa");
t("home.numeros.1.valor", "Home", "Número 1", "até 95%", "numero");
t("home.numeros.1.rotulo", "Home", "Legenda do número 1", "de redução na conta de luz");
t("home.numeros.2.valor", "Home", "Número 2", "4 a 6 anos", "numero");
t("home.numeros.2.rotulo", "Home", "Legenda do número 2", "para o sistema se pagar");
t("home.numeros.3.valor", "Home", "Número 3", "25 anos", "numero");
t("home.numeros.3.rotulo", "Home", "Legenda do número 3", "de garantia de geração dos painéis");
t("home.numeros.4.valor", "Home", "Número 4", "+8%", "numero");
t("home.numeros.4.rotulo", "Home", "Legenda do número 4", "de valorização do imóvel");

t("home.servicos.chapeu", "Home", "Chapéu da seção de serviços", "O que fazemos");
t("home.servicos.titulo", "Home", "Título da seção de serviços", "Do projeto ao dia em que a conta chega zerada");
t("home.servicos.texto", "Home", "Texto da seção de serviços",
  "Quatro frentes. Você pode contratar uma ou todas — e a gente fala em português, não em catálogo de fabricante.", "texto");

t("home.como.chapeu", "Home", "Chapéu do passo a passo", "Como funciona");
t("home.como.titulo", "Home", "Título do passo a passo", "Cinco passos, sem letra miúda");
t("home.como.1.titulo", "Home", "Passo 1 — título", "Você manda a conta de luz");
t("home.como.1.texto", "Home", "Passo 1 — texto",
  "Uma foto pelo WhatsApp basta. É dela que sai o consumo médio e o tamanho do sistema — não do chute de vendedor.", "texto");
t("home.como.2.titulo", "Home", "Passo 2 — título", "Projeto e orçamento fechado");
t("home.como.2.texto", "Home", "Passo 2 — texto",
  "Você recebe o dimensionamento, a marca de cada equipamento, o prazo e o preço final. Sem “a partir de”.", "texto");
t("home.como.3.titulo", "Home", "Passo 3 — título", "Homologação na concessionária");
t("home.como.3.texto", "Home", "Passo 3 — texto",
  "A papelada é nossa. O prazo da distribuidora corre em paralelo com a instalação.", "texto");
t("home.como.4.titulo", "Home", "Passo 4 — título", "Instalação");
t("home.como.4.texto", "Home", "Passo 4 — texto",
  "De um a três dias na maioria das casas. Telhado cerâmico, fibrocimento, metálico ou solo.", "texto");
t("home.como.5.titulo", "Home", "Passo 5 — título", "Troca do medidor e ligado");
t("home.como.5.texto", "Home", "Passo 5 — texto",
  "A concessionária troca o relógio, o sistema entra em operação e você acompanha a geração pelo celular.", "texto");

t("home.diferenciais.chapeu", "Home", "Chapéu dos diferenciais", "Por que a Riacho");
t("home.diferenciais.titulo", "Home", "Título dos diferenciais", "O que a gente faz que o catálogo não faz");
t("home.diferenciais.1", "Home", "Diferencial 1",
  "Somos daqui. A poeira do agreste derruba geração e ninguém fora daqui inclui limpeza no plano.", "texto");
t("home.diferenciais.2", "Home", "Diferencial 2",
  "Orçamento com marca e modelo escritos. Você compara maçã com maçã, não “kit 5 kWp” com “kit 5 kWp”.", "texto");
t("home.diferenciais.3", "Home", "Diferencial 3",
  "Intermediação: se você já comprou o equipamento, a gente instala e homologa mesmo assim.", "texto");
t("home.diferenciais.4", "Home", "Diferencial 4",
  "Manutenção de sistema que não foi instalado por nós. Quem sumiu, sumiu — o problema continua seu.", "texto");

t("home.loja.chapeu", "Home", "Chapéu da vitrine", "Loja");
t("home.loja.titulo", "Home", "Título da vitrine", "Equipamento com preço na tela");
t("home.loja.texto", "Home", "Texto da vitrine",
  "Kit, painel avulso, inversor, estrutura e bomba solar. Preço à vista, sem “consulte”.", "texto");

t("home.chamada.titulo", "Home", "Título da chamada final", "Manda a foto da sua conta de luz.");
t("home.chamada.texto", "Home", "Texto da chamada final",
  "A gente devolve, no mesmo dia útil, quanto o sistema custa e em quanto tempo ele se paga na sua casa.", "texto");

/* ---- SERVIÇOS ---- */
t("servicos.meta.titulo", "Serviços", "Título da aba e do Google",
  "Instalação, manutenção e intermediação de energia solar — Riacho Solar");
t("servicos.meta.descricao", "Serviços", "Descrição no Google",
  "Projeto, instalação, homologação, manutenção preventiva e intermediação de equipamento fotovoltaico. Riacho das Almas/PE e Brasil.", "texto");
t("servicos.chapeu", "Serviços", "Chapéu", "Serviços");
t("servicos.titulo", "Serviços", "Título da página", "Quatro serviços, um responsável");
t("servicos.texto", "Serviços", "Texto de abertura",
  "Não terceirizamos a instalação e não sumimos depois da nota fiscal. Quem projetou é quem instala e quem atende quando algo apita.", "texto");

const SERV = [
  ["instalacao", "Instalação completa",
   "Do dimensionamento à troca do medidor",
   "Levantamos o consumo pela sua conta de luz, dimensionamos o sistema, emitimos o projeto, damos entrada na homologação da distribuidora, instalamos e acompanhamos a vistoria. Você recebe o sistema funcionando e gerando — não uma caixa de equipamento no quintal.",
   "Telhado cerâmico, fibrocimento, metálico ou solo|Projeto elétrico e diagrama unifilar|Entrada e acompanhamento da homologação|Monitoramento configurado no seu celular|Garantia de instalação da Riacho Solar"],
  ["manutencao", "Manutenção e limpeza",
   "Aqui a poeira come a sua geração",
   "No agreste, painel sujo perde geração de verdade — e a perda é silenciosa: o sistema continua ligado, só produzindo menos. Fazemos limpeza técnica, reaperto de conexões, termografia dos módulos e leitura do histórico do inversor para achar a placa que está puxando o conjunto para baixo.",
   "Limpeza sem produto abrasivo, com água tratada|Reaperto e inspeção de conectores MC4|Teste de string e leitura de curva do inversor|Laudo com foto do antes e do depois|Atendemos sistema instalado por terceiros"],
  ["intermediacao", "Intermediação",
   "Você compra, a gente resolve o resto",
   "Já achou o equipamento mais barato em outro lugar, ou ganhou um kit de presente? Sem problema. A gente faz o projeto, a homologação e a instalação do que você já tem — cobrando pelo serviço, não pela peça.",
   "Análise do que você comprou antes de instalar|Aviso honesto se o kit não serve para o seu consumo|Projeto e ART em cima do equipamento existente|Homologação na sua distribuidora"],
  ["venda", "Venda de equipamento",
   "Preço na tela, nota fiscal e entrega",
   "Kits fechados, painéis avulsos, inversores, estruturas e bombeamento solar. Preço à vista publicado, sem “consulte o vendedor”. Quem quiser só a peça, compra só a peça.",
   "Kits residenciais fechados, prontos para instalar|Painéis, inversores e estruturas avulsos|Bombeamento solar para poço e sítio|Nota fiscal e garantia do fabricante"],
];
SERV.forEach((s, i) => {
  const n = i + 1;
  t(`servicos.${s[0]}.titulo`, "Serviços", `Serviço ${n} — nome`, s[1]);
  t(`servicos.${s[0]}.chamada`, "Serviços", `Serviço ${n} — frase`, s[2]);
  t(`servicos.${s[0]}.texto`, "Serviços", `Serviço ${n} — texto`, s[3], "texto");
  t(`servicos.${s[0]}.itens`, "Serviços", `Serviço ${n} — lista (um por linha)`, s[4].split("|").join("\n"), "texto");
  t(`servicos.${s[0]}.imagem`, "Serviços", `Serviço ${n} — imagem`, `/assets/img/banco/serv-${s[0]}.jpg`, "imagem");
});

/* ---- SIMULADOR ---- */
t("simulador.meta.titulo", "Simulador", "Título da aba e do Google",
  "Simulador de economia com energia solar — Riacho Solar");
t("simulador.meta.descricao", "Simulador", "Descrição no Google",
  "Descubra em quanto tempo o sistema se paga na sua casa. Conta de luz, tipo de imóvel e irradiação real do agreste pernambucano.", "texto");
t("simulador.chapeu", "Simulador", "Chapéu", "Simulador");
t("simulador.titulo", "Simulador", "Título da página", "Quanto o sol te devolve por mês");
t("simulador.texto", "Simulador", "Texto de abertura",
  "A conta é feita com a irradiação real do agreste pernambucano e a tarifa vigente. É estimativa, não proposta — a proposta sai depois que a gente vê a sua conta de luz.", "texto");
t("simulador.aviso", "Simulador", "Aviso de responsabilidade",
  "Estimativa para fins de comparação. O dimensionamento final depende do seu histórico de consumo, do telhado, do padrão de entrada e das regras da sua distribuidora.", "texto");

/* ---- EMPRESA ---- */
t("empresa.meta.titulo", "Empresa", "Título da aba e do Google",
  "A Riacho Solar — quem somos e de onde viemos");
t("empresa.meta.descricao", "Empresa", "Descrição no Google",
  "Empresa de energia solar de Riacho das Almas/PE, fundada em 2024. Instalação, manutenção, intermediação e venda de equipamento.", "texto");
t("empresa.chapeu", "Empresa", "Chapéu", "A empresa");
t("empresa.titulo", "Empresa", "Título da página", "Nasceu no agreste, e isso muda o serviço");
t("empresa.texto", "Empresa", "Texto principal",
  "<p>A Riacho Solar começou em 2024, em Riacho das Almas, com uma constatação simples: o sol que sobra aqui é o mesmo que falta na conta de luz de todo mundo.</p>" +
  "<p>Quem vende energia solar de longe manda um kit e vai embora. Quem mora aqui sabe que a poeira do período seco cobre a placa em semanas, que o vento de agosto testa toda fixação mal feita, e que a distribuidora tem prazo próprio para trocar o medidor. É por isso que a instalação, a homologação e a manutenção ficam na mesma casa.</p>" +
  "<p>Atendemos Riacho das Almas e as cidades vizinhas com equipe própria, e o Brasil todo na venda de equipamento e no acompanhamento de projeto.</p>", "rico");
t("empresa.missao", "Empresa", "Missão",
  "Trocar conta de luz por geração própria, com projeto honesto e preço escrito.", "texto");
t("empresa.imagem", "Empresa", "Imagem da página", "/assets/img/banco/empresa.jpg", "imagem");

/* ---- CONTATO ---- */
t("contato.meta.titulo", "Contato", "Título da aba e do Google", "Contato e orçamento — Riacho Solar");
t("contato.meta.descricao", "Contato", "Descrição no Google",
  "Peça seu orçamento de energia solar. Riacho das Almas/PE. WhatsApp, e-mail e formulário.", "texto");
t("contato.chapeu", "Contato", "Chapéu", "Contato");
t("contato.titulo", "Contato", "Título da página", "Manda a conta de luz");
t("contato.texto", "Contato", "Texto de abertura",
  "Uma foto da conta já basta para a gente responder com número. Se preferir, preencha aqui embaixo.", "texto");

/* ---- FEED ---- */
t("feed.meta.titulo", "Feed", "Título da aba e do Google", "Feed — Riacho Solar");
t("feed.meta.descricao", "Feed", "Descrição no Google",
  "Conteúdo sobre energia solar no agreste: economia real, manutenção, bombeamento e regras da distribuidora.", "texto");
t("feed.chapeu", "Feed", "Chapéu", "Feed");
t("feed.titulo", "Feed", "Título da página", "O que a gente aprende no telhado");
t("feed.texto", "Feed", "Texto de abertura",
  "Conta em número, sem enrolação de folder.", "texto");

/* ---- LOJA ---- */
t("loja.meta.titulo", "Loja", "Título da aba e do Google", "Loja — kits, painéis e inversores | Riacho Solar");
t("loja.meta.descricao", "Loja", "Descrição no Google",
  "Kits de energia solar, painéis, inversores, estruturas e bombeamento solar com preço à vista e nota fiscal.", "texto");
t("loja.chapeu", "Loja", "Chapéu", "Loja");
t("loja.titulo", "Loja", "Título da página", "Equipamento com preço na tela");
t("loja.texto", "Loja", "Texto de abertura",
  "Preço à vista no PIX. Precisa de instalação junto? Marque na hora de fechar o pedido.", "texto");
t("loja.aviso_frete", "Loja", "Aviso sobre entrega",
  "Frete combinado no fechamento do pedido. Retirada em Riacho das Almas sem custo.", "texto");

/* ---- RODAPÉ ---- */
t("rodape.frase", "Rodapé", "Frase abaixo da marca",
  "Energia solar em Riacho das Almas/PE. Projeto, instalação, homologação e manutenção.", "texto");

/* -------------------------------------------------------------------------
   PRODUTOS DE EXEMPLO — seis, como pedido.
   Preços em CENTAVOS. São valores de referência de mercado para o cliente
   ajustar no painel; não são cotação da Riacho Solar.
   ------------------------------------------------------------------------- */
const PRODUTOS = [
  { slug: "kit-solar-3-3-kwp-residencial", nome: "Kit gerador solar 3,3 kWp",
    categoria: "Kits", preco: 849000, preco_de: 949000, unidade: "kit", estoque: 4, destaque: 1,
    resumo: "6 painéis de 550 W + inversor 3 kW + estrutura. Para conta de luz de até R$ 450/mês.",
    descricao: "Kit fechado para residência pequena e média. Acompanha 6 módulos fotovoltaicos de 550 W, inversor string de 3 kW monofásico 220 V, estrutura de fixação para o seu tipo de telhado, cabos solares, conectores MC4 e string box CC/CA.\n\nGeração média estimada de 430 kWh por mês no agreste pernambucano. Instalação e homologação vendidas à parte — ou contratadas junto, com desconto.",
    imagem: "/assets/img/banco/prod-kit-33.jpg", peso_g: 145000 },

  { slug: "kit-solar-5-5-kwp-residencial", nome: "Kit gerador solar 5,5 kWp",
    categoria: "Kits", preco: 1329000, preco_de: null, unidade: "kit", estoque: 3, destaque: 1,
    resumo: "10 painéis de 550 W + inversor 5 kW + estrutura. Para conta de até R$ 750/mês.",
    descricao: "Kit para residência grande, comércio pequeno ou sítio. 10 módulos de 550 W, inversor string de 5 kW, estrutura, cabeamento e proteções.\n\nGeração média estimada de 715 kWh por mês no agreste. Atende bem casa com ar-condicionado, chuveiro elétrico e piscina.",
    imagem: "/assets/img/banco/prod-kit-55.jpg", peso_g: 235000 },

  { slug: "painel-fotovoltaico-550w", nome: "Painel fotovoltaico 550 W monocristalino",
    categoria: "Componentes", preco: 64900, preco_de: null, unidade: "un", estoque: 40, destaque: 0,
    resumo: "Módulo half-cell, 25 anos de garantia de geração. Venda avulsa.",
    descricao: "Módulo monocristalino half-cell de 550 W, moldura em alumínio anodizado, vidro temperado de 3,2 mm. Garantia de 12 anos contra defeito de fabricação e 25 anos de performance linear.\n\nVendido por unidade para quem está ampliando um sistema existente ou repondo módulo danificado.",
    imagem: "/assets/img/banco/prod-painel.jpg", peso_g: 27000 },

  { slug: "inversor-string-5kw", nome: "Inversor string 5 kW monofásico",
    categoria: "Componentes", preco: 319000, preco_de: 349000, unidade: "un", estoque: 6, destaque: 0,
    resumo: "220 V, 2 MPPT, monitoramento por Wi-Fi. Garantia de 10 anos.",
    descricao: "Inversor string de 5 kW, entrada 220 V monofásica, dois rastreadores MPPT independentes — o que permite dividir os painéis em duas águas do telhado com orientações diferentes sem perder geração.\n\nMonitoramento por Wi-Fi com aplicativo, proteção IP65 para instalação externa e garantia de fábrica de 10 anos.",
    imagem: "/assets/img/banco/prod-inversor.jpg", peso_g: 9500 },

  { slug: "estrutura-telhado-ceramico-4-paineis", nome: "Estrutura para telhado cerâmico — 4 painéis",
    categoria: "Estruturas", preco: 38900, preco_de: null, unidade: "kit", estoque: 25, destaque: 0,
    resumo: "Perfil de alumínio, ganchos em inox e presilhas. Kit para 4 módulos.",
    descricao: "Kit de fixação para telha cerâmica: perfis de alumínio anodizado, ganchos ajustáveis em aço inox 304, presilhas intermediárias e finais, parafusos e terminais de aterramento.\n\nInox e não aço galvanizado: no agreste, gancho galvanizado enferruja na emenda e mancha a telha em poucos anos.",
    imagem: "/assets/img/banco/prod-estrutura.jpg", peso_g: 18000 },

  { slug: "kit-bombeamento-solar-1cv", nome: "Kit bombeamento solar 1 CV",
    categoria: "Bombeamento", preco: 478000, preco_de: null, unidade: "kit", estoque: 2, destaque: 1,
    resumo: "Bomba submersa + 4 painéis + controlador. Água do poço sem conta de luz.",
    descricao: "Sistema de bombeamento solar direto, sem bateria: a bomba trabalha enquanto há sol e enche a caixa durante o dia. Acompanha bomba submersa de 1 CV, 4 módulos de 550 W, controlador com proteção contra funcionamento a seco, cabo submerso e estrutura de solo.\n\nVazão de referência: até 12.000 litros por dia a 40 metros de altura manométrica. É o produto que mais faz sentido para sítio e criação no agreste — e o que ninguém anuncia.",
    imagem: "/assets/img/banco/prod-bomba.jpg", peso_g: 112000 },
];

/* -------------------------------------------------------------------------
   FEED — três matérias.
   ------------------------------------------------------------------------- */
const MATERIAS = [
  { slug: "quanto-custa-sair-da-conta-de-luz-em-riacho-das-almas",
    titulo: "Quanto custa sair da conta de luz em Riacho das Almas",
    resumo: "A conta que ninguém faz na frente do cliente: quanto entra, quanto sai e em que mês o sistema vira lucro.",
    imagem: "/assets/img/banco/feed-conta.jpg",
    corpo:
`<p>Vendedor de energia solar adora falar em "economia de até 95%". O número é verdadeiro e é inútil sozinho, porque ninguém paga a conta com porcentagem. Vamos fazer a conta com dinheiro.</p>
<h2>O ponto de partida é a sua conta de luz</h2>
<p>Pegue a conta e procure o consumo em kWh — não o valor em reais. O valor muda com bandeira tarifária; o consumo é o que você realmente usou. Uma casa comum em Riacho das Almas, com geladeira, chuveiro elétrico e um ar-condicionado, fica entre 250 e 400 kWh por mês.</p>
<h2>Nem tudo vira geração</h2>
<p>Aqui está a parte que costuma ser omitida: você <strong>não</strong> zera a conta. Existe o custo de disponibilidade — o mínimo que a distribuidora cobra só por manter o poste ligado na sua casa. São 30 kWh para ligação monofásica, 50 kWh para bifásica e 100 kWh para trifásica. Esse pedaço você vai pagar todo mês, com ou sem placa.</p>
<p>Some ainda a taxa de iluminação pública, que é do município e não some.</p>
<h2>O que o sol entrega aqui</h2>
<p>O agreste pernambucano tem irradiação média em torno de 5,4 kWh/m² por dia — número bom, acima da média nacional. Na prática, cada 1 kWp instalado entrega perto de 130 kWh por mês, já descontadas perdas de temperatura, cabo e inversor.</p>
<p>Para cobrir 350 kWh de consumo, com 30 kWh de disponibilidade que continuam existindo, você precisa gerar cerca de 320 kWh — algo próximo de 2,5 kWp, ou 5 painéis de 550 W.</p>
<h2>O tempo de retorno</h2>
<p>Um sistema desse porte, instalado e homologado, sai na faixa de R$ 11 a R$ 14 mil. Com a tarifa atual, ele devolve algo entre R$ 280 e R$ 330 por mês. Divida: o sistema se paga entre o quarto e o quinto ano.</p>
<p>Depois disso, ele continua gerando por mais duas décadas — os painéis têm garantia de performance de 25 anos. O inversor é a peça que costuma pedir troca antes, por volta do décimo ano, e isso precisa entrar na conta desde o começo. Quem não menciona a troca do inversor está vendendo, não calculando.</p>
<h2>O que muda a conta para pior</h2>
<ul>
<li><strong>Sombra.</strong> Uma árvore, uma caixa d'água ou o muro do vizinho em cima de um painel derruba a string inteira, não só aquele módulo.</li>
<li><strong>Telhado virado para o sul.</strong> Ainda funciona, mas perde de 15% a 20%.</li>
<li><strong>Padrão de entrada antigo.</strong> Se a distribuidora exigir troca, é custo que aparece depois da assinatura se o orçamento não previu.</li>
</ul>
<p>Manda a foto da sua conta que a gente devolve esses números com o seu consumo, não com o consumo médio de ninguém.</p>` },

  { slug: "poeira-do-agreste-quanto-de-energia-a-sujeira-leva",
    titulo: "Poeira do agreste: quanto de energia a sujeira leva embora",
    resumo: "Placa suja não apaga, não apita e não avisa. Só produz menos — e a conta volta a subir sem explicação.",
    imagem: "/assets/img/banco/feed-limpeza.jpg",
    corpo:
`<p>A falha mais comum em sistema fotovoltaico no sertão e no agreste não é defeito de equipamento. É sujeira.</p>
<h2>Por que aqui é diferente</h2>
<p>Em cidade litorânea, a chuva lava o painel com frequência suficiente. Aqui, entre setembro e fevereiro, pode passar mês sem chuva que preste — e o que cai é chuva de poeira: pinga o bastante para molhar, não o bastante para lavar. O resultado é uma camada fina e uniforme que se agarra ao vidro.</p>
<p>Some a isso a poeira de estrada de barro, o pólen da caatinga na florada e, em quem mora perto de granja ou de área de criação, a fuligem e o dejeto de ave.</p>
<h2>O tamanho da perda</h2>
<p>Camada uniforme de poeira derruba a geração entre 5% e 12% na maioria dos casos. Excremento de ave ou folha grudada é pior, e por um motivo que surpreende: a sombra dura sobre uma única célula faz o módulo inteiro trabalhar como resistência, esquentar naquele ponto e virar um <em>hot spot</em>. O painel não só deixa de produzir — ele começa a se danificar.</p>
<h2>Como se percebe</h2>
<p>Não se percebe olhando. Se percebe no aplicativo do inversor, comparando a geração deste mês com a do mesmo mês do ano passado. Se caiu 10% sem que nada tenha mudado, o problema é sujeira ou uma string com defeito — e as duas coisas se diferenciam pela curva do dia, não pelo olho.</p>
<h2>Como se limpa (e como não se limpa)</h2>
<ul>
<li><strong>Água limpa e escova macia.</strong> De manhã cedo ou no fim da tarde, com o painel frio.</li>
<li><strong>Nunca com o painel quente.</strong> Água fria em vidro a 60 °C trinca.</li>
<li><strong>Nunca com detergente, sabão em pó ou solvente.</strong> Deixa película e a película atrai mais sujeira.</li>
<li><strong>Nunca com lavadora de alta pressão.</strong> O jato força a vedação da moldura e entra água no laminado.</li>
<li><strong>Nunca pisando no módulo.</strong> Microfissura na célula não aparece de imediato; aparece na geração, meses depois.</li>
</ul>
<h2>De quanto em quanto tempo</h2>
<p>No agreste, duas vezes por ano resolve na maioria das casas. Perto de estrada de barro, granja ou obra, três. É por isso que a limpeza entra no nosso plano de manutenção em vez de ser vendida como extra: aqui ela não é luxo, é parte do funcionamento.</p>` },

  { slug: "bombeamento-solar-agua-do-poco-sem-conta-de-luz",
    titulo: "Bombeamento solar: água do poço sem conta de luz",
    resumo: "O sistema que mais faz sentido no sítio do agreste é justamente o que ninguém anuncia.",
    imagem: "/assets/img/banco/feed-bomba.jpg",
    corpo:
`<p>Quem tem poço no sítio conhece a conta: a bomba é o maior consumidor da propriedade, liga na hora mais cara e roda todo dia. Existe uma solução que quase nenhuma empresa oferece porque dá menos margem que um sistema de telhado — e ela é a que melhor resolve o problema.</p>
<h2>Bombeamento direto, sem bateria</h2>
<p>A ideia é simples e velha: os painéis alimentam a bomba diretamente, através de um controlador. Não há bateria, não há inversor caro, não há conexão com a rede da distribuidora. Enquanto há sol, a bomba trabalha e enche a caixa. À noite, você usa a água da caixa.</p>
<p><strong>A caixa d'água é a bateria.</strong> E é a bateria mais barata que existe: não perde carga, não degrada em cinco anos e não precisa de descarte especial.</p>
<h2>Por que isso é melhor no sítio</h2>
<ul>
<li><strong>Não precisa de homologação.</strong> Como não injeta energia na rede, não há projeto na distribuidora nem troca de medidor. Instalou, funciona.</li>
<li><strong>Serve onde não tem rede.</strong> Poço em área sem poste é o caso clássico, e o gerador a diesel que se usa hoje custa mais em combustível por ano do que o sistema inteiro.</li>
<li><strong>Menos peça para quebrar.</strong> Sem bateria e sem inversor de rede, sobram painel, cabo, controlador e bomba.</li>
</ul>
<h2>O que precisa ser medido antes</h2>
<p>Não dá para chutar. Três números decidem o sistema:</p>
<ol>
<li><strong>Profundidade do nível dinâmico</strong> — a que distância fica a água <em>enquanto</em> a bomba puxa, não com o poço parado.</li>
<li><strong>Altura até a caixa</strong> — do nível da água até a boca da caixa, somando o desnível do terreno.</li>
<li><strong>Consumo diário</strong> — quantos litros por dia entre casa, criação e irrigação.</li>
</ol>
<p>Com esses três, sai a vazão necessária e a potência da bomba. Errar para menos é caixa vazia às quatro da tarde; errar para muito é dinheiro parado no painel.</p>
<h2>Uma conta de referência</h2>
<p>Um kit de 1 CV com 4 painéis entrega até 12 mil litros por dia a 40 metros de altura manométrica — o suficiente para uma casa, um pequeno rebanho e uma horta. Comparado a uma bomba elétrica equivalente rodando 5 horas por dia, a economia paga o sistema em torno de três anos, e depois é água de graça.</p>` },
];

module.exports = { AJUSTES, TEXTOS: T, PRODUTOS, MATERIAS, SERVICOS: SERV.map((s) => s[0]) };
