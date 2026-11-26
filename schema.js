// Declarative definition of the inspection wizard.
// Each field writes to a dotted path inside the inspection record; the
// document generators in documents.js read the same paths.
import { PORTES } from './calc.js';
import { ZONAS, VIAS, SOBREPOSICOES } from './zoning.js';

export const LAUDOS = {
  estabilidade: 'Laudo de Estabilidade e Segurança (Anexo I)',
  acessibilidade: 'Laudo de Acessibilidade',
  declaracao: 'Declaração de Acessibilidade',
};

export const LAUDO_HELP = {
  estabilidade: 'Exigido quando o Habite-se tem mais de 5 anos, ou em imóveis com mais de 25 anos / ITR.',
  acessibilidade: 'Obrigatório para obtenção e renovação de alvará de funcionamento (LC 861/2019).',
  declaracao: 'Declaração complementar de atendimento à LC 754/2013 e normas ABNT.',
};

const SIM_NAO = ['Sim', 'Não'];

export const ENQ = {
  universal: 'Acessibilidade Universal',
  razoavel: 'Adaptação Razoável',
  dispensado: 'Dispensado',
  semPrazo: 'Não adaptado, solicita prazo',
};

export const ENQ_HELP = {
  [ENQ.universal]: 'Atende integralmente ao desenho universal e à ABNT NBR 9050.',
  [ENQ.razoavel]: 'Edificação existente com inviabilidade técnica/econômica; limitado pelo teto do art. 11.',
  [ENQ.dispensado]: 'Uso restrito a pessoas autorizadas (art. 5º) ou MEI em residência / sem atendimento presencial (art. 10 §3º).',
  [ENQ.semPrazo]: 'Atenção: os prazos transitórios do Decreto 2.929/2019 venceram em 02/04/2024.',
};

const SISTEMAS = [
  {
    key: 'estruturas',
    titulo: 'Estruturas',
    descSugestoes: ['Estrutura em concreto armado com vedações em alvenaria de blocos.'],
    parecerExclusivo: [
      'Não foram observadas fissuras, trincas, deformações ou recalques que comprometam a estabilidade da edificação.',
      'Foram observadas fissuras superficiais sem caráter estrutural; recomenda-se monitoramento.',
    ],
  },
  {
    key: 'eletrica',
    titulo: 'Instalações elétricas',
    descSugestoes: ['Instalações embutidas, quadro de distribuição com disjuntores termomagnéticos e DR.'],
    parecerExclusivo: [
      'Instalações em bom estado de conservação, sem pontos aparentes de aquecimento ou fiação exposta.',
    ],
  },
  {
    key: 'sanitaria',
    titulo: 'Instalações sanitárias',
    descSugestoes: ['Instalações hidrossanitárias embutidas, ligadas à rede pública de água e esgoto.'],
    parecerExclusivo: ['Não foram observados vazamentos ou infiltrações aparentes.'],
  },
  {
    key: 'incendio',
    titulo: 'Equipamentos de proteção contra incêndio',
    descSugestoes: ['Extintores portáteis dentro do prazo de validade, sinalizados e desobstruídos.'],
    parecerExclusivo: ['Iluminação de emergência e sinalização de rotas de fuga em funcionamento.'],
  },
  {
    key: 'transporte',
    titulo: 'Equipamentos de transporte',
    descSugestoes: ['Não possui equipamentos de transporte vertical.'],
    parecerExclusivo: ['Elevador com manutenção em dia conforme contrato vigente.'],
  },
];

export const STEPS = [
  {
    key: 'vistoria',
    titulo: 'Vistoria',
    descricao: 'O que será emitido e quem acompanha.',
    fields: [
      { path: 'laudos', label: 'Documentos a emitir', type: 'multi', options: Object.keys(LAUDOS), optionLabels: LAUDOS, optionHelp: LAUDO_HELP, required: true, checklist: true },
      { path: 'vistoria.data', label: 'Data da vistoria', type: 'date', required: true },
      { path: 'vistoria.validade', label: 'Laudo de estabilidade válido até (máx. 5 anos)', type: 'date', for: ['estabilidade'], required: true },
      { path: 'vistoria.art', label: 'Nº da ART/RRT', type: 'text', required: true, inputmode: 'numeric', autocapitalize: 'off', enterkeyhint: 'next' },
      { path: 'vistoria.artData', label: 'Data de registro da ART/RRT', type: 'date', help: 'Deve ser anterior ou igual à data da vistoria (Res. CONFEA 1.137/2023).' },
      { path: 'vistoria.acompanhante', label: 'Acompanhante da vistoria', type: 'text', autocapitalize: 'words', enterkeyhint: 'next' },
      { path: 'vistoria.acompanhanteTipo', label: 'Tipo de acompanhante', type: 'choice', options: ['Proprietário', 'Locatário', 'Responsável pela empresa', 'Outro'] },
      { path: 'vistoria.telefone', label: 'Telefone', type: 'tel', mask: 'tel', autocomplete: 'tel', inputmode: 'tel', enterkeyhint: 'done' },
    ],
  },
  {
    key: 'identificacao',
    titulo: 'Identificação',
    descricao: 'Proprietário, empresa e endereço do imóvel.',
    fields: [
      { path: 'ident.proprietario', label: 'Proprietário do imóvel', type: 'text', required: true, autocapitalize: 'words', enterkeyhint: 'next' },
      { path: 'ident.proprietarioRg', label: 'RG do proprietário', type: 'text', for: ['estabilidade'], inputmode: 'numeric', enterkeyhint: 'next' },
      { path: 'ident.proprietarioCpf', label: 'CPF do proprietário', type: 'text', for: ['acessibilidade'], mask: 'cpf', inputmode: 'numeric', enterkeyhint: 'next' },
      { heading: 'Empresa', for: ['acessibilidade', 'declaracao'] },
      { path: 'ident.razaoSocial', label: 'Razão social', type: 'text', for: ['acessibilidade', 'declaracao'], required: true, autocapitalize: 'words', enterkeyhint: 'next' },
      { path: 'ident.cnpj', label: 'CNPJ', type: 'text', for: ['acessibilidade', 'declaracao'], required: true, mask: 'cnpj', autocapitalize: 'characters', enterkeyhint: 'next' },
      { path: 'ident.atividades', label: 'Atividades (conf. contrato social)', type: 'textarea', for: ['acessibilidade'] },
      { heading: 'Endereço' },
      { path: 'ident.logradouro', label: 'Logradouro', type: 'text', required: true, autocapitalize: 'words', enterkeyhint: 'next' },
      { path: 'ident.numero', label: 'Número', type: 'text', required: true, half: true, inputmode: 'numeric', enterkeyhint: 'next' },
      { path: 'ident.bairro', label: 'Bairro', type: 'text', required: true, half: true, autocapitalize: 'words', enterkeyhint: 'next' },
      { path: 'ident.lote', label: 'Lote', type: 'text', half: true, for: ['estabilidade'], inputmode: 'numeric', enterkeyhint: 'next' },
      { path: 'ident.quadra', label: 'Quadra', type: 'text', half: true, for: ['estabilidade'], enterkeyhint: 'next' },
      { path: 'ident.inscricao', label: 'Inscrição municipal', type: 'text', for: ['estabilidade'], inputmode: 'numeric', enterkeyhint: 'done' },
      {
        path: 'ident.zoneamento',
        label: 'Zoneamento (LC 893/2020)',
        type: 'choice',
        options: Object.keys(ZONAS),
        optionLabels: Object.fromEntries(Object.entries(ZONAS).map(([k, z]) => [k, `${k} — ${z.nome}`])),
        for: ['estabilidade'],
      },
      { path: 'ident.classeVia', label: 'Classificação da via', type: 'choice', options: VIAS.map((v) => v.nome), for: ['estabilidade'] },
      { path: 'ident.sobreposicoes', label: 'Sobreposições e restrições', type: 'multi', options: SOBREPOSICOES, for: ['estabilidade'] },
      { computed: 'zoneamento', for: ['estabilidade'] },
    ],
  },
  {
    key: 'documentos',
    titulo: 'Documentos',
    descricao: 'Marque os documentos apresentados no local.',
    fields: [
      {
        path: 'docs.apresentados',
        label: 'Documentos apresentados',
        type: 'multi',
        checklist: true,
        options: ['IPTU', 'Matrícula atualizada', 'Escritura / Contrato', 'Habite-se', 'Averbação da construção', 'Planta aprovada', 'Contrato social', 'AVCB / CLCB'],
      },
      { path: 'docs.dataAverbacao', label: 'Data da última averbação', type: 'date', half: true, for: ['estabilidade'] },
      { path: 'docs.areaAverbada', label: 'Área construída averbada', type: 'number', unit: 'm²', half: true, for: ['estabilidade'] },
      { path: 'docs.dataHabitese', label: 'Data do Habite-se', type: 'date', half: true, for: ['estabilidade'] },
      { path: 'docs.areaHabitese', label: 'Área do Habite-se', type: 'number', unit: 'm²', half: true, for: ['estabilidade'] },
      { path: 'docs.obs', label: 'Observações', type: 'textarea' },
    ],
  },
  {
    key: 'imovel',
    titulo: 'Imóvel',
    descricao: 'Áreas, recuos e índices urbanísticos.',
    for: ['estabilidade'],
    fields: [
      { heading: 'Área do terreno (m²)' },
      { path: 'im.terrenoReal', label: 'Real', type: 'number', unit: 'm²', third: true, required: true, enterkeyhint: 'next' },
      { path: 'im.terrenoEscritura', label: 'Escritura', type: 'number', unit: 'm²', third: true, enterkeyhint: 'next' },
      { path: 'im.terrenoCadastrada', label: 'Cadastrada', type: 'number', unit: 'm²', third: true, enterkeyhint: 'next' },
      { heading: 'Área construída total (m²)' },
      { path: 'im.construidaReal', label: 'Real', type: 'number', unit: 'm²', half: true, required: true, enterkeyhint: 'next' },
      { path: 'im.construidaCadastrada', label: 'Cadastrada', type: 'number', unit: 'm²', half: true, enterkeyhint: 'next' },
      { path: 'im.principal', label: 'Constr. principal', type: 'number', unit: 'm²', third: true, enterkeyhint: 'next' },
      { path: 'im.edicula', label: 'Edícula', type: 'number', unit: 'm²', third: true, enterkeyhint: 'next' },
      { path: 'im.telheiros', label: 'Telheiros', type: 'number', unit: 'm²', third: true, enterkeyhint: 'next' },
      { path: 'im.projecao', label: 'Área de projeção (para taxa de ocupação)', type: 'number', unit: 'm²', enterkeyhint: 'next' },
      { path: 'im.pavimentos', label: 'Pavimentos e pés-direitos', type: 'textarea', placeholder: 'Ex.: Térreo – 2,80 m; Superior – 2,70 m' },
      { heading: 'Recuos (m) — de lei / existente' },
      { path: 'im.recuoFrontalLei', label: 'Frontal (lei)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Frontal', recuoCol: 'lei' },
      { path: 'im.recuoFrontalExist', label: 'Frontal (exist.)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Frontal', recuoCol: 'exist' },
      { path: 'im.recuoFundosLei', label: 'Fundos (lei)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Fundos', recuoCol: 'lei' },
      { path: 'im.recuoFundosExist', label: 'Fundos (exist.)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Fundos', recuoCol: 'exist' },
      { path: 'im.recuoDirLei', label: 'Lateral dir. (lei)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Lateral dir.', recuoCol: 'lei' },
      { path: 'im.recuoDirExist', label: 'Lateral dir. (exist.)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Lateral dir.', recuoCol: 'exist' },
      { path: 'im.recuoEsqLei', label: 'Lateral esq. (lei)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Lateral esq.', recuoCol: 'lei' },
      { path: 'im.recuoEsqExist', label: 'Lateral esq. (exist.)', type: 'number', unit: 'm', group: 'recuos', recuoRow: 'Lateral esq.', recuoCol: 'exist' },
      { heading: 'Índices — de lei' },
      { computed: 'zoneamento' },
      { path: 'im.txOcupLei', label: 'Taxa de ocupação (lei)', type: 'number', unit: '%', half: true, enterkeyhint: 'next' },
      { path: 'im.coefLei', label: 'Coef. aproveitamento (lei)', type: 'number', half: true, enterkeyhint: 'next' },
      { path: 'im.vagasLei', label: 'Vagas exigidas', type: 'number', half: true, enterkeyhint: 'next' },
      { path: 'im.vagasExist', label: 'Vagas existentes', type: 'number', half: true, enterkeyhint: 'done' },
      { computed: 'indices' },
    ],
  },
  {
    key: 'sistemas',
    titulo: 'Sistemas',
    descricao: 'Descrição, parecer e achados de cada sistema (NBR 16747). Toque numa sugestão para inseri-la.',
    for: ['estabilidade'],
    fields: SISTEMAS.flatMap((s) => [
      { heading: s.titulo, photoTag: s.key, sysKey: s.key },
      { path: `sis.${s.key}.descricao`, label: 'Descrição', type: 'textarea', sugestoes: s.descSugestoes, sysKey: s.key },
      { path: `sis.${s.key}.parecer`, label: 'Parecer', type: 'textarea', sugestoes: s.parecerExclusivo, exclusiveSugestoes: s.parecerExclusivo.length > 1, sysKey: s.key },
    ]).concat([
      { heading: 'Achados em outros sistemas' },
      { computed: 'achadosOutros' },
      { heading: 'Outras observações' },
      { path: 'sis.outras', label: 'Escadas, corrimãos, corredores, acessos, guarda-corpos, rotas de fuga, iluminação de emergência…', type: 'textarea' },
    ]),
  },
  {
    key: 'acessibilidade',
    titulo: 'Acessibilidade',
    descricao: 'Checklist por área do Decreto 2.929/2019, art. 8º, com medições conferidas pela ABNT NBR 9050. Itens medidos são avaliados automaticamente.',
    fields: [
      { computed: 'checklistAcc' },
      {
        // Pre-checklist records only: kept so their data stays visible and printed.
        path: 'acc.itens',
        label: 'Itens verificados (versão anterior do checklist)',
        type: 'multi',
        checklist: true,
        showWhen: (v) => v.acc?.itens?.length > 0,
        options: ['Rota acessível desde a calçada', 'Rampa com inclinação adequada', 'Portas com vão livre ≥ 80 cm', 'Sanitário acessível', 'Corrimãos e guarda-corpos', 'Piso tátil', 'Vaga reservada PcD', 'Balcão de atendimento acessível', 'Sinalização acessível'],
      },
      { heading: 'Conclusão' },
      { computed: 'sugestaoEnq' },
      { path: 'acc.universal', label: 'O imóvel possui acessibilidade universal?', type: 'choice', options: SIM_NAO, required: true, segmented: true },
      { path: 'acc.atendeLc754', label: 'As instalações atendem à LC 754/2013 (Decreto 2.929/2019) e normas ABNT?', type: 'choice', options: SIM_NAO, required: true, segmented: true },
      { path: 'acc.usoRestrito', label: 'Uso restrito?', type: 'choice', options: SIM_NAO, for: ['acessibilidade'], segmented: true, help: 'Locais disponíveis estritamente a pessoas autorizadas (Decreto 2.929/2019, art. 5º).' },
      {
        path: 'acc.enquadramento',
        label: 'Enquadramento',
        type: 'choice',
        options: Object.values(ENQ),
        optionHelp: ENQ_HELP,
        checklist: true,
        for: ['acessibilidade'],
        required: true,
      },
      { path: 'acc.edificacao', label: 'Edificação', type: 'choice', options: ['Existente', 'Nova'], for: ['acessibilidade'], segmented: true, showWhen: (v) => v.acc?.enquadramento === ENQ.razoavel, requiredWhen: (v) => v.acc?.enquadramento === ENQ.razoavel },
      {
        path: 'acc.justificativa',
        label: 'Demonstrativo / justificativa do enquadramento',
        type: 'textarea',
        for: ['acessibilidade'],
        showWhen: (v) => [ENQ.dispensado, ENQ.razoavel, ENQ.semPrazo].includes(v.acc?.enquadramento),
        requiredWhen: (v) => [ENQ.dispensado, ENQ.razoavel].includes(v.acc?.enquadramento),
        placeholder: 'Ex.: uso restrito a pessoas autorizadas (art. 5º); MEI sem atendimento presencial (art. 10 §3º); inviabilidade técnica…',
      },
      { heading: 'Adaptação razoável (Decreto 2.929/2019, art. 11)', for: ['acessibilidade'], showWhen: (v) => v.acc?.enquadramento === ENQ.razoavel },
      { path: 'acc.porte', label: 'Porte da empresa', type: 'choice', options: Object.keys(PORTES), for: ['acessibilidade'], showWhen: (v) => v.acc?.enquadramento === ENQ.razoavel, requiredWhen: (v) => v.acc?.enquadramento === ENQ.razoavel },
      { path: 'acc.receitaBruta', label: 'Receita bruta do exercício anterior', type: 'number', unit: 'R$', half: true, for: ['acessibilidade'], showWhen: (v) => v.acc?.enquadramento === ENQ.razoavel, requiredWhen: (v) => v.acc?.enquadramento === ENQ.razoavel },
      { path: 'acc.custoAdaptacao', label: 'Custo das adaptações', type: 'number', unit: 'R$', half: true, for: ['acessibilidade'], showWhen: (v) => v.acc?.enquadramento === ENQ.razoavel },
      { computed: 'adaptacao', for: ['acessibilidade'], showWhen: (v) => v.acc?.enquadramento === ENQ.razoavel },
      { path: 'acc.obs', label: 'Observações', type: 'textarea' },
    ],
    photoTag: 'acessibilidade',
    photoTop: true,
  },
  {
    key: 'conclusao',
    titulo: 'Conclusão',
    descricao: 'Cargas máximas, lotação e atendimento urbanístico.',
    for: ['estabilidade'],
    fields: [
      { path: 'conc.satisfatorio', label: 'As condições são satisfatórias, sem riscos aos ocupantes?', type: 'choice', options: SIM_NAO, required: true, segmented: true },
      { heading: 'Cargas máximas admissíveis' },
      { path: 'conc.tensao', label: 'Tensão (V)', type: 'choice', options: ['127/220 V', '220/380 V', 'Outro'], segmented: true },
      { path: 'conc.potencia', label: 'Potência contratada', type: 'text', unit: 'kW', inputmode: 'decimal', half: true, enterkeyhint: 'next' },
      { path: 'conc.reservConsumo', label: 'Reservatório consumo', type: 'number', unit: 'L', half: true, enterkeyhint: 'next' },
      { path: 'conc.reservIncendio', label: 'Reservatório incêndio', type: 'number', unit: 'L', half: true, enterkeyhint: 'next' },
      { path: 'conc.lotacao', label: 'Lotação (nº pessoas)', type: 'number', half: true, enterkeyhint: 'next' },
      { path: 'conc.vagas', label: 'Vagas de estacionamento', type: 'number', half: true, enterkeyhint: 'done' },
      { heading: 'Exigências urbanísticas' },
      { computed: 'urbanisticas' },
      { path: 'conc.recuos', label: 'Atende recuos?', type: 'choice', options: SIM_NAO, segmented: true },
      { path: 'conc.recuosDesacordo', label: 'Área em desacordo (recuos)', type: 'number', unit: 'm²', showWhen: (v) => v.conc?.recuos === 'Não', requiredWhen: (v) => v.conc?.recuos === 'Não' },
      { path: 'conc.txOcup', label: 'Atende taxa de ocupação?', type: 'choice', options: SIM_NAO, segmented: true },
      { path: 'conc.txOcupDesacordo', label: 'Área em desacordo (taxa de ocupação)', type: 'number', unit: 'm²', showWhen: (v) => v.conc?.txOcup === 'Não', requiredWhen: (v) => v.conc?.txOcup === 'Não' },
      { path: 'conc.coef', label: 'Atende coef. de aproveitamento?', type: 'choice', options: SIM_NAO, segmented: true },
      { path: 'conc.coefDesacordo', label: 'Área em desacordo (coef. aproveitamento)', type: 'number', unit: 'm²', showWhen: (v) => v.conc?.coef === 'Não', requiredWhen: (v) => v.conc?.coef === 'Não' },
      { path: 'conc.obs', label: 'Observações gerais', type: 'textarea' },
    ],
  },
  {
    key: 'fotos',
    titulo: 'Fotos',
    descricao: 'Organize as fotografias por ambiente.',
    fields: [{ computed: 'fotos' }],
  },
  {
    key: 'revisao',
    titulo: 'Revisão',
    descricao: 'Resumo, pendências e emissão dos documentos.',
    fields: [{ computed: 'revisao' }],
  },
];

export const AMBIENTES = ['Fachada', 'Placa da rua', 'Acesso / calçada', 'Croqui de situação', 'Planta', 'Sala', 'Cozinha', 'Banheiro', 'Dormitório', 'Área de serviço', 'Garagem', 'Escada', 'Quadro elétrico', 'Extintores', 'Rampa', 'Sanitário PcD', 'Telhado / cobertura', 'Outro'];

export const SISTEMAS_LIST = SISTEMAS;

export const appliesTo = (item, laudos) => !item.for || item.for.some((l) => laudos.includes(l));
