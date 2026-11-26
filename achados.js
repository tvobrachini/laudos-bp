// Laudo de Estabilidade findings, in the vocabulary of ABNT NBR 16747:2020 as
// detailed by the IBAPE Nacional 2025 Norma de Inspeção Predial: classification
// by origin (item 5.4) and priority (item 5.6). Fissure fields and the
// 0,3–0,4 mm severity hint follow P. Helene (PhD Engenharia).
import { SISTEMAS_LIST } from './schema.js';
import { UUID_RE, uid } from './util.js';

export const SISTEMAS_ACHADO = Object.fromEntries([...SISTEMAS_LIST.map((s) => [s.key, s.titulo]), ['outros', 'Outros']]);

export const ORIGENS = {
  'Endógena (construtiva)': 'Deficiência de projeto, material ou execução, com perda precoce do desempenho.',
  Exógena: 'Fatores externos à edificação ou provocada por terceiros.',
  Funcional: 'Término da vida útil ou obsolescência.',
  'Falha de uso, operação ou manutenção': 'Uso ou operação inadequados, ou falha no plano de manutenção.',
};

export const PRIORIDADES = {
  1: 'Compromete saúde, segurança ou funcionalidade com risco de paralisação; ou causa perda de vida útil, grande aumento do custo de recuperação ou risco ambiental.',
  2: 'Compromete parcialmente a funcionalidade, sem prejuízo à operação, à saúde ou à segurança.',
  3: 'Pode ser tratada por ações planejadas, sem comprometer vida útil ou durabilidade.',
};
export const PRIORIDADE_LABEL = { 1: 'Prioridade 1', 2: 'Prioridade 2', 3: 'Prioridade 3' };

export const FISSURA = {
  elemento: ['Pilar', 'Viga', 'Laje', 'Alvenaria', 'Fachada', 'Outro'],
  orientacao: ['Vertical', 'Horizontal', 'Diagonal (45°)', 'Mapeada'],
  atividade: ['Passiva', 'Ativa'],
  progressiva: ['Sim', 'Não', 'Não verificado'],
};

// Passive or stationary fissures are serious above wk 0,3–0,4 mm.
export const FISSURA_ABERTURA_MM = { de: 0.3, ate: 0.4, fonte: 'P. Helene, PhD Engenharia — Inspeção de fissuras' };

export const FONTE_NBR16747 = 'ABNT NBR 16747:2020, conforme IBAPE Nacional — Norma de Inspeção Predial (2025)';

export const novoAchado = (sistema) => ({ id: uid(), sistema, local: '', descricao: '', origem: '', prioridade: '', recomendacao: '' });

export const fotoTag = (a) => `achado:${a.id}`;

/** Severity hints for a fissure, shown in the form and printed in the annex. */
export function alertasFissura(f = {}) {
  const out = [];
  if (f.progressiva === 'Sim') out.push('Fissura ativa progressiva: o caso mais grave, em geral recalque ou sobrecarga. Recomenda-se investigação e monitoramento.');
  if (Number.isFinite(f.aberturaMm) && f.aberturaMm >= FISSURA_ABERTURA_MM.de) {
    out.push(`Abertura ${f.aberturaMm.toLocaleString('pt-BR')} mm, na faixa ou acima de 0,3–0,4 mm: grave mesmo se passiva ou estacionária.`);
  }
  return out;
}

export const temFissura = (f) => Boolean(f) && Object.values(f).some((x) => x !== '' && x != null);

const ORDEM_SISTEMA = Object.keys(SISTEMAS_ACHADO);
/** P1 first, then P2, P3, then unranked; system order within a priority. */
export const ordenarAchados = (list = []) =>
  list
    .map((a, i) => ({ ...a, num: i + 1 }))
    .sort((a, b) => (Number(a.prioridade) || 9) - (Number(b.prioridade) || 9) || ORDEM_SISTEMA.indexOf(a.sistema) - ORDEM_SISTEMA.indexOf(b.sistema) || a.num - b.num);

/** Leaf paths of finding `i`, for the contract tests. */
export const achadoPaths = (i) => [
  ...['sistema', 'local', 'descricao', 'origem', 'prioridade', 'recomendacao'].map((k) => `sis.achados.${i}.${k}`),
  ...['elemento', 'orientacao', 'aberturaMm', 'comprimentoM', 'atividade', 'progressiva'].map((k) => `sis.achados.${i}.fissura.${k}`),
];

/** Backup boundary: rebuilds sis.achados from known keys only. Throws via `fail`. */
export function parseAchados(raw, fail) {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) fail('lista de achados inválida.');
  const oneOf = (x, opts, what) => {
    if (x === undefined || x === '') return '';
    if (!opts.includes(x)) fail(`achado: ${what} inválido.`);
    return x;
  };
  const text = (x, what) => {
    if (x === undefined) return '';
    if (typeof x !== 'string') fail(`achado: ${what} inválido.`);
    return x;
  };
  return raw.map((a, i) => {
    if (typeof a !== 'object' || a === null || !UUID_RE.test(a.id ?? '')) fail(`achado ${i + 1}: identificador inválido.`);
    const out = {
      id: a.id,
      sistema: oneOf(a.sistema, ORDEM_SISTEMA, 'sistema') || 'outros',
      local: text(a.local, 'local'),
      descricao: text(a.descricao, 'descrição'),
      origem: oneOf(a.origem, Object.keys(ORIGENS), 'origem'),
      prioridade: oneOf(a.prioridade, Object.keys(PRIORIDADES), 'prioridade'),
      recomendacao: text(a.recomendacao, 'recomendação'),
    };
    if (a.fissura !== undefined) {
      const f = a.fissura;
      if (typeof f !== 'object' || f === null) fail(`achado ${i + 1}: fissura inválida.`);
      const num = (x, what) => {
        if (x === undefined || x === '') return undefined;
        if (!Number.isFinite(x) || x < 0) fail(`achado ${i + 1}: ${what} inválido.`);
        return x;
      };
      out.fissura = {
        elemento: oneOf(f.elemento, FISSURA.elemento, 'elemento'),
        orientacao: oneOf(f.orientacao, FISSURA.orientacao, 'orientação'),
        atividade: oneOf(f.atividade, FISSURA.atividade, 'atividade'),
        progressiva: oneOf(f.progressiva, FISSURA.progressiva, 'progressiva'),
        ...(num(f.aberturaMm, 'abertura') !== undefined && { aberturaMm: f.aberturaMm }),
        ...(num(f.comprimentoM, 'comprimento') !== undefined && { comprimentoM: f.comprimentoM }),
      };
    }
    return out;
  });
}
