// Accessibility checklist: Decreto 2.929/2019 art. 8 areas, one row per item
// in the AGU laudo model (item, NBR reference, measurements, Sim/Não/N.A.,
// location, corrective action, deadline in days).
//
// Every threshold below is data with its source. ABNT texts are paywalled, so
// the values come from public documents that cite NBR 9050:2020 item by item
// (see research_notes/.../abnt_checklists.md). Check each one against the
// official ABNT text before relying on it.
import { fmt } from './calc.js';
import { ENQ } from './schema.js';

export const AVISO_FONTES =
  'Limites extraídos de documentos públicos que citam a ABNT NBR 9050:2020 (checklist da AGU, guia Unicamp) e da legislação federal. Confira-os no texto oficial da ABNT.';

export const FONTES = {
  agu: { titulo: 'AGU — Check list de acessibilidade conforme NBR 9050:2020', url: 'https://www.gov.br/agu/pt-br/acesso-a-informacao/acoeseprogramas/acessbilidade-nas-edificacoes-da-agu/rs-laudo-santo-angelo-psf-pdf.pdf' },
  unicamp: { titulo: 'Unicamp DEPI — Interpretação da NBR 9050 (texto de 2015)', url: 'https://depi.unicamp.br/wp-content/uploads/sites/59/2022/01/acessibilidade-nbr9050.pdf' },
  d5296: { titulo: 'Decreto federal 5.296/2004, art. 25', url: 'https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/decreto/d5296.htm' },
  l10741: { titulo: 'Lei federal 10.741/2003 (Estatuto da Pessoa Idosa), art. 41', url: 'https://www.planalto.gov.br/ccivil_03/leis/2003/l10.741.htm' },
};

// Decreto 2.929/2019 art. 8, in the order the decree lists them.
export const AREAS = [
  { key: 'acesso', titulo: 'Acesso' },
  { key: 'circulacao', titulo: 'Circulação' },
  { key: 'sinalizacao', titulo: 'Sinalização' },
  { key: 'sanitario', titulo: 'Sanitário' },
  { key: 'apoio', titulo: 'Acessórios de apoio e direcionamento' },
  { key: 'estacionamento', titulo: 'Estacionamento' },
];

export const STATUS = ['Sim', 'Não', 'N.A.'];

// Step tables: the first row whose `ate` is ≥ x gives the limit.
export const TABELAS = {
  // NBR 9050:2020 Tabela 6 (item 6.6.2): max height per ramp segment by slope i (%).
  rampa: {
    nome: 'Tabela 6',
    fonte: 'agu',
    x: 'i',
    linhas: [
      { ate: 5, valor: 1.5, faixa: 'i ≤ 5% (1:20)' },
      { ate: 100 / 16, valor: 1.0, faixa: '5% < i ≤ 6,25% (1:16)' },
      { ate: 100 / 12, valor: 0.8, faixa: '6,25% < i ≤ 8,33% (1:12)' },
    ],
    fora: 'i acima de 8,33% (1:12): fora da Tabela 6. A Tabela 7 (até 12,5%) só vale em reforma, quando a Tabela 6 for impraticável.',
  },
  // NBR 9050:2020 item 6.11.1.1: common-use corridor width by length.
  corredor: {
    nome: 'item 6.11.1.1',
    fonte: 'agu',
    x: 'comp',
    linhas: [
      { ate: 4, valor: 0.9, faixa: 'extensão até 4,00 m' },
      { ate: 10, valor: 1.2, faixa: 'extensão até 10,00 m' },
      { ate: Infinity, valor: 1.5, faixa: 'extensão acima de 10,00 m' },
    ],
  },
};

// Derived quantities. The formula is code; the limits it is checked against stay data.
const DERIVADAS = {
  i: { label: 'Inclinação i = h × 100 / c', unit: '%', de: ['h', 'c'], f: ({ h, c }) => (c > 0 ? (h * 100) / c : null) },
  blondel: { label: 'p + 2e', unit: 'm', de: ['p', 'e'], f: ({ p, e }) => p + 2 * e },
};

const m = (key, label, unit, extra = {}) => ({ key, label, unit, ...extra });

/**
 * Item catalog. `criterios` compare a measured or derived value `q` with
 * `min`/`max`; a bound is a number, `{ tabela }` (lookup in TABELAS by the
 * table's x) or `{ pct, de, minimo }` (a share of another measurement).
 * Items without criterios are answered Sim/Não/N.A. by the engineer.
 */
export const ITENS = [
  {
    id: 'soleira', area: 'acesso', item: 'Desnível na soleira da porta de acesso', ref: 'NBR 9050:2020 (desníveis)', fonte: 'unicamp',
    medidas: [m('d', 'Desnível', 'mm')],
    criterios: [{ q: 'd', max: 20 }],
    nota: 'Até 5 mm dispensa tratamento; de 5 a 20 mm exige chanfro 1:2; acima de 20 mm é degrau.',
  },
  {
    id: 'rampa', area: 'acesso', item: 'Rampa: inclinação por segmento e largura', ref: 'NBR 9050:2020 6.6.2, Tabela 6', fonte: 'agu',
    medidas: [m('h', 'Desnível do segmento (h)', 'm'), m('c', 'Projeção horizontal (c)', 'm'), m('larg', 'Largura livre', 'm')],
    derivadas: ['i'],
    criterios: [{ q: 'h', max: { tabela: 'rampa' } }, { q: 'larg', min: 1.2 }],
    nota: 'Largura recomendável 1,50 m; patamares ≥ 1,20 m; guia de balizamento ≥ 5 cm.',
  },
  { id: 'rota', area: 'acesso', item: 'Rota acessível desde a calçada, sem obstáculos permanentes', ref: 'NBR 9050:2020 6.2.3', fonte: 'agu', medidas: [], criterios: [] },

  {
    id: 'porta', area: 'circulacao', item: 'Portas: vão livre, altura e maçaneta', ref: 'NBR 9050:2020 6.11.2', fonte: 'agu',
    medidas: [m('larg', 'Vão livre', 'm'), m('alt', 'Altura livre', 'm'), m('mac', 'Altura da maçaneta', 'm', { opcional: true })],
    criterios: [{ q: 'larg', min: 0.8 }, { q: 'alt', min: 2.1 }, { q: 'mac', min: 0.8, max: 1.1 }],
    nota: 'Em porta de duas folhas, ao menos uma folha com vão ≥ 0,80 m.',
  },
  {
    id: 'corredorComum', area: 'circulacao', item: 'Corredor de uso comum', ref: 'NBR 9050:2020 6.11.1.1', fonte: 'agu',
    medidas: [m('larg', 'Largura', 'm'), m('comp', 'Extensão', 'm')],
    criterios: [{ q: 'larg', min: { tabela: 'corredor' } }],
  },
  {
    id: 'corredorPublico', area: 'circulacao', item: 'Corredor de uso público', ref: 'NBR 9050:2020 6.11.1', fonte: 'agu',
    medidas: [m('larg', 'Largura', 'm')],
    criterios: [{ q: 'larg', min: 1.5 }],
  },
  {
    id: 'pisoTransv', area: 'circulacao', item: 'Inclinação transversal do piso interno', ref: 'NBR 9050:2020 (rota acessível, pisos)', fonte: 'unicamp',
    medidas: [m('inc', 'Inclinação transversal', '%')],
    criterios: [{ q: 'inc', max: 2 }],
    nota: 'Áreas externas: até 3%. Inclinação longitudinal ≥ 5% é rampa.',
  },
  {
    id: 'escada', area: 'circulacao', item: 'Escada: piso (p), espelho (e) e largura', ref: 'NBR 9050:2020 6.8.2', fonte: 'agu',
    medidas: [m('p', 'Piso (p)', 'm'), m('e', 'Espelho (e)', 'm'), m('larg', 'Largura', 'm', { opcional: true })],
    derivadas: ['blondel'],
    criterios: [{ q: 'p', min: 0.28, max: 0.32 }, { q: 'e', min: 0.16, max: 0.18 }, { q: 'blondel', min: 0.63, max: 0.65 }, { q: 'larg', min: 1.2 }],
  },
  {
    id: 'balcao', area: 'circulacao', item: 'Balcão de atendimento (trecho acessível)', ref: 'NBR 9050:2020 9.2.1', fonte: 'agu',
    medidas: [m('larg', 'Largura do trecho', 'm'), m('alt', 'Altura do tampo', 'm'), m('livre', 'Altura livre inferior', 'm')],
    criterios: [{ q: 'larg', min: 0.9 }, { q: 'alt', min: 0.75, max: 0.85 }, { q: 'livre', min: 0.73 }],
  },

  { id: 'sia', area: 'sinalizacao', item: 'Entrada acessível sinalizada com o Símbolo Internacional de Acesso', ref: 'NBR 9050:2020 5.3.2.2', fonte: 'agu', medidas: [], criterios: [] },
  { id: 'pisoTatil', area: 'sinalizacao', item: 'Piso tátil de alerta no início e no fim de rampas e escadas', ref: 'NBR 16537:2016 6.4', fonte: 'agu', medidas: [], criterios: [] },
  { id: 'degraus', area: 'sinalizacao', item: 'Faixa contrastante ≥ 3 cm no piso e espelho dos degraus', ref: 'NBR 9050:2020 5.4.4', fonte: 'agu', medidas: [], criterios: [] },

  {
    id: 'sanGiro', area: 'sanitario', item: 'Sanitário: área de giro de 360°', ref: 'NBR 9050:2020 (sanitário acessível)', fonte: 'unicamp',
    medidas: [m('diam', 'Diâmetro livre', 'm')],
    criterios: [{ q: 'diam', min: 1.5 }],
  },
  {
    id: 'sanPorta', area: 'sanitario', item: 'Sanitário: porta abrindo para fora', ref: 'NBR 9050:2020 (sanitário acessível)', fonte: 'agu',
    medidas: [m('larg', 'Vão livre', 'm')],
    criterios: [{ q: 'larg', min: 0.8 }],
    nota: 'A porta abre para fora e tem puxador horizontal interno ≥ 0,40 m.',
  },
  {
    id: 'bacia', area: 'sanitario', item: 'Bacia sanitária: altura da borda', ref: 'NBR 9050:2020 7.7', fonte: 'unicamp',
    medidas: [m('alt', 'Altura sem assento', 'm')],
    criterios: [{ q: 'alt', min: 0.43, max: 0.45 }],
    nota: 'Com assento, até 0,46 m.',
  },
  {
    id: 'barras', area: 'sanitario', item: 'Barras de apoio da bacia', ref: 'NBR 9050:2020 7.7.2.3–7.7.2.4', fonte: 'agu',
    medidas: [m('comp', 'Comprimento', 'm'), m('alt', 'Altura ao eixo', 'm'), m('diam', 'Diâmetro', 'mm')],
    criterios: [{ q: 'comp', min: 0.8 }, { q: 'alt', min: 0.75, max: 0.75 }, { q: 'diam', min: 30, max: 45 }],
    nota: 'Com caixa acoplada, a barra de fundo pode ficar até 0,89 m.',
  },
  {
    id: 'lavatorio', area: 'sanitario', item: 'Lavatório: altura do tampo e altura livre', ref: 'NBR 9050:2020 7.8', fonte: 'agu',
    medidas: [m('alt', 'Altura do tampo', 'm'), m('livre', 'Altura livre inferior', 'm')],
    criterios: [{ q: 'alt', min: 0.78, max: 0.8 }, { q: 'livre', min: 0.73 }],
  },
  { id: 'alarme', area: 'sanitario', item: 'Alarme de emergência junto à bacia, a 0,40 m do piso', ref: 'NBR 9050:2020 (sanitário acessível)', fonte: 'unicamp', medidas: [], criterios: [] },

  {
    id: 'corrimao', area: 'apoio', item: 'Corrimãos duplos em rampas e escadas', ref: 'NBR 9050:2020 6.9.3.2', fonte: 'agu',
    medidas: [m('sup', 'Altura superior', 'm'), m('inf', 'Altura inferior', 'm'), m('diam', 'Diâmetro', 'mm', { opcional: true })],
    criterios: [{ q: 'sup', min: 0.92, max: 0.92 }, { q: 'inf', min: 0.7, max: 0.7 }, { q: 'diam', min: 30, max: 45 }],
    nota: 'Nos dois lados, contínuos, com prolongamento ≥ 0,30 m nas extremidades.',
  },
  {
    id: 'guardaCorpo', area: 'apoio', item: 'Guarda-corpo onde o desnível passa de 1 m', ref: 'NBR 14718:2019 4.4.1.1', fonte: 'agu',
    medidas: [m('alt', 'Altura', 'm')],
    criterios: [{ q: 'alt', min: 1.1 }],
    nota: 'A IT 42/2025 do Corpo de Bombeiros-SP pede ≥ 1,05 m interno e ≥ 1,30 m externo.',
  },

  {
    id: 'vagas', area: 'estacionamento', item: 'Vagas reservadas: PcD e pessoa idosa', ref: 'Decreto 5.296/2004 art. 25; Lei 10.741/2003 art. 41', fonte: 'd5296',
    medidas: [m('total', 'Total de vagas', 'vagas'), m('pcd', 'Vagas PcD', 'vagas'), m('idoso', 'Vagas pessoa idosa', 'vagas')],
    criterios: [
      { q: 'pcd', min: { pct: 2, de: 'total', minimo: 1 }, fonte: 'd5296' },
      { q: 'idoso', min: { pct: 5, de: 'total', minimo: 1 }, fonte: 'l10741' },
    ],
  },
  {
    id: 'vagaDist', area: 'estacionamento', item: 'Vaga PcD a até 50 m da entrada acessível', ref: 'NBR 9050:2020 6.14.1.2', fonte: 'agu',
    medidas: [m('dist', 'Distância', 'm')],
    criterios: [{ q: 'dist', max: 50 }],
  },
];

export const ITEM = Object.fromEntries(ITENS.map((it) => [it.id, it]));

const EPS = 1e-9;
const round4 = (n) => Math.round(n * 1e4) / 1e4;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

const reserva = ({ pct, minimo }, total) => (total > 0 ? Math.max(minimo, Math.ceil((total * pct) / 100)) : 0);

/** Resolves a bound to { valor, texto } or { fora } when x is past the table; null when an input is missing. */
function limite(bound, vals) {
  if (bound == null) return undefined;
  if (typeof bound === 'number') return { valor: bound };
  if (bound.tabela) {
    const t = TABELAS[bound.tabela];
    const x = vals[t.x];
    if (!isNum(x)) return null;
    const row = t.linhas.find((r) => x <= r.ate + EPS);
    return row ? { valor: row.valor, texto: `${t.nome}, ${row.faixa}` } : { fora: t.fora ?? `fora da ${t.nome}` };
  }
  const base = vals[bound.de];
  if (!isNum(base)) return null;
  return { valor: reserva(bound, base), texto: `${fmt(bound.pct)}% de ${fmt(base)}, mín. ${bound.minimo}` };
}

const unidade = (item, q) => item.medidas.find((x) => x.key === q)?.unit ?? DERIVADAS[q]?.unit ?? '';
/** Metres print with at least 2 decimals (0,80 m), as on a tape reading. */
export const numero = (n, unit) =>
  unit === 'm' ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : fmt(n, 2);
export const comUnidade = (n, unit) => `${numero(n, unit)}${unit === 'vagas' ? '' : unit === '%' ? '%' : ` ${unit}`}`;

/** Human threshold text for a criterion, e.g. "0,43 a 0,45 m" or "≥ 0,80 m". */
export function textoLimite(item, c, vals = {}) {
  const u = unidade(item, c.q);
  const lo = limite(c.min, vals), hi = limite(c.max, vals);
  if (lo?.fora || hi?.fora) return (lo ?? hi).fora;
  const side = (b, sym, raw) => {
    if (b === undefined) return '';
    if (b === null) return raw.tabela ? `${sym} ${TABELAS[raw.tabela].nome}` : `${sym} ${fmt(raw.pct)}% (mín. ${raw.minimo})`;
    return `${sym} ${comUnidade(b.valor, u)}${b.texto ? ` (${b.texto})` : ''}`;
  };
  if (lo && hi && lo.valor === hi.valor) return `= ${comUnidade(lo.valor, u)}`;
  if (lo && hi && !lo.texto && !hi.texto) return `${numero(lo.valor, u)} a ${comUnidade(hi.valor, u)}`;
  return [side(lo, '≥', c.min), side(hi, '≤', c.max)].filter(Boolean).join(' e ');
}

/** Measured values plus derived ones (i, p + 2e), rounded to 4 decimals. */
export function valores(item, medidas = {}) {
  const vals = {};
  for (const x of item.medidas) if (isNum(medidas[x.key])) vals[x.key] = medidas[x.key];
  for (const k of item.derivadas ?? []) {
    const d = DERIVADAS[k];
    if (d.de.every((q) => isNum(vals[q]))) {
      const r = d.f(vals);
      if (isNum(r)) vals[k] = round4(r);
    }
  }
  return vals;
}

/**
 * Evaluates one row's measurements against the item's criteria.
 * ok: true when every required measurement is present and every check passes,
 * false when any check fails, null when the measurement is incomplete.
 */
export function avaliar(item, medidas = {}) {
  const vals = valores(item, medidas);
  const checks = item.criterios.map((c) => {
    const x = vals[c.q];
    const lo = limite(c.min, vals), hi = limite(c.max, vals);
    const base = { q: c.q, label: item.medidas.find((y) => y.key === c.q)?.label ?? DERIVADAS[c.q].label, unit: unidade(item, c.q), valor: x, limite: textoLimite(item, c, vals) };
    if (!isNum(x) || lo === null || hi === null) return { ...base, ok: null };
    if (lo?.fora || hi?.fora) return { ...base, ok: false };
    const ok = (lo === undefined || x >= lo.valor - EPS) && (hi === undefined || x <= hi.valor + EPS);
    return { ...base, ok };
  });
  const derivadas = (item.derivadas ?? []).filter((k) => isNum(vals[k])).map((k) => ({ q: k, label: DERIVADAS[k].label, unit: DERIVADAS[k].unit, valor: vals[k] }));
  const completa = item.medidas.every((x) => x.opcional || isNum(vals[x.key]));
  // A check with a value but an unresolved bound (e.g. corridor length missing) is still open.
  const aberto = checks.some((c) => c.ok === null && isNum(c.valor));
  const ok = checks.some((c) => c.ok === false) ? false : completa && !aberto ? true : null;
  return { ok, checks, derivadas };
}

export const temMedida = (linha = {}) => Object.values(linha.medidas ?? {}).some(isNum);

/**
 * The status printed on the demonstrativo. N.A. is the engineer's call. For a
 * measured item the measurement decides; without a complete measurement only
 * "Não" may be set by hand, so every "Sim" traces to a number.
 */
export function statusEfetivo(item, linha = {}) {
  if (linha.status === 'N.A.') return 'N.A.';
  if (!item.criterios.length) return STATUS.includes(linha.status) ? linha.status : '';
  const { ok } = avaliar(item, linha.medidas);
  if (ok === true) return 'Sim';
  if (ok === false) return 'Não';
  return linha.status === 'Não' ? 'Não' : '';
}

export const linhaPreenchida = (linha = {}) =>
  Boolean(linha.status || temMedida(linha) || linha.local?.trim() || linha.acao?.trim() || isNum(linha.prazo));

/** Rows with any data, in catalog order, grouped by art. 8 area. */
export function linhasPorArea(checklist = {}) {
  return AREAS.map((a) => ({
    ...a,
    linhas: ITENS.filter((it) => it.area === a.key && linhaPreenchida(checklist[it.id])).map((it) => ({ item: it, linha: checklist[it.id], status: statusEfetivo(it, checklist[it.id]) })),
  })).filter((a) => a.linhas.length);
}

/** Counts over the whole catalog and a non-binding enquadramento suggestion. */
export function resumoChecklist(checklist = {}) {
  const r = { sim: 0, nao: 0, na: 0, pendentes: 0, naoAtende: [] };
  for (const it of ITENS) {
    const s = statusEfetivo(it, checklist[it.id]);
    if (s === 'Sim') r.sim++;
    else if (s === 'Não') { r.nao++; r.naoAtende.push(it); }
    else if (s === 'N.A.') r.na++;
    else r.pendentes++;
  }
  if (r.nao) r.sugestao = { universal: 'Não', atendeLc754: 'Não' };
  else if (r.sim && !r.pendentes) r.sugestao = { universal: 'Sim', atendeLc754: 'Sim', enquadramento: ENQ.universal };
  return r;
}

/** Leaf paths a row may hold, for the contract tests. */
export const linhaPaths = (it) => [
  `acc.checklist.${it.id}.status`,
  ...it.medidas.map((x) => `acc.checklist.${it.id}.medidas.${x.key}`),
  `acc.checklist.${it.id}.local`,
  `acc.checklist.${it.id}.acao`,
  `acc.checklist.${it.id}.prazo`,
];

/** Backup boundary: rebuilds acc.checklist from catalog keys only. Throws via `fail`. */
export function parseChecklist(raw, fail) {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail('checklist de acessibilidade inválido.');
  const out = {};
  for (const it of ITENS) {
    const l = raw[it.id];
    if (l === undefined) continue;
    if (typeof l !== 'object' || l === null) fail(`checklist “${it.item}” inválido.`);
    const row = {};
    if (l.status !== undefined && l.status !== '') {
      if (!STATUS.includes(l.status)) fail(`checklist “${it.item}”: situação inválida.`);
      row.status = l.status;
    }
    if (l.medidas !== undefined) {
      if (typeof l.medidas !== 'object' || l.medidas === null) fail(`checklist “${it.item}”: medidas inválidas.`);
      const med = {};
      for (const x of it.medidas) {
        const val = l.medidas[x.key];
        if (val === undefined || val === '') continue;
        if (!isNum(val)) fail(`checklist “${it.item}”: ${x.label} inválido.`);
        med[x.key] = val;
      }
      row.medidas = med;
    }
    for (const k of ['local', 'acao']) {
      if (l[k] === undefined) continue;
      if (typeof l[k] !== 'string') fail(`checklist “${it.item}”: texto inválido.`);
      row[k] = l[k];
    }
    if (l.prazo !== undefined && l.prazo !== '') {
      if (!isNum(l.prazo) || l.prazo < 0) fail(`checklist “${it.item}”: prazo inválido.`);
      row.prazo = l.prazo;
    }
    out[it.id] = row;
  }
  return out;
}
