const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

export function indices(im = {}) {
  const terreno = num(im.terrenoReal);
  const construida = num(im.construidaReal);
  const projecao = num(im.projecao);
  const txLei = num(im.txOcupLei);
  const coefLei = num(im.coefLei);

  const txEfetiva = terreno && projecao != null ? (projecao / terreno) * 100 : null;
  const coefEfetivo = terreno && construida != null ? construida / terreno : null;

  const pares = [
    ['Frontal', im.recuoFrontalLei, im.recuoFrontalExist],
    ['Fundos', im.recuoFundosLei, im.recuoFundosExist],
    ['Lateral dir.', im.recuoDirLei, im.recuoDirExist],
    ['Lateral esq.', im.recuoEsqLei, im.recuoEsqExist],
  ]
    .map(([nome, lei, exist]) => ({ nome, lei: num(lei), exist: num(exist) }))
    .filter((p) => p.lei != null && p.exist != null);
  const recuosFalhos = pares.filter((p) => p.exist < p.lei).map((p) => p.nome);

  return {
    txEfetiva,
    coefEfetivo,
    recuos: pares.length ? { atende: recuosFalhos.length === 0, falhos: recuosFalhos } : null,
    txOcup:
      txEfetiva != null && txLei != null
        ? { atende: txEfetiva <= txLei, desacordo: Math.max(0, ((txEfetiva - txLei) / 100) * terreno) }
        : null,
    coef:
      coefEfetivo != null && coefLei != null
        ? { atende: coefEfetivo <= coefLei, desacordo: Math.max(0, construida - coefLei * terreno) }
        : null,
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

export function fillConclusaoFromIndices(v) {
  const ix = indices(v.im);
  const yn = (b) => (b ? 'Sim' : 'Não');
  v.conc ??= {};
  if (ix.recuos) v.conc.recuos = yn(ix.recuos.atende);
  if (ix.txOcup) Object.assign(v.conc, { txOcup: yn(ix.txOcup.atende), txOcupDesacordo: round2(ix.txOcup.desacordo) });
  if (ix.coef) Object.assign(v.conc, { coef: yn(ix.coef.atende), coefDesacordo: round2(ix.coef.desacordo) });
}

// Decreto 2.929/2019 art. 11: cap on adaptation cost as a share of the previous
// fiscal year's receita bruta. The decree lists MEI and autônomo under both
// 2.5% and 3.5%; the app shows the lower figure and flags the ambiguity.
export const PORTES = {
  MEI: { pct: 2.5, pctAlt: 3.5 },
  'Autônomo estabelecido': { pct: 2.5, pctAlt: 3.5 },
  'Entidade sem fins lucrativos': { pct: 2.5 },
  ME: { pct: 3.5 },
  EPP: { pct: 4.5 },
  'Demais empresas': { pct: 5.5 },
};

export function adaptacaoRazoavel(acc = {}) {
  const porte = PORTES[acc.porte];
  const receita = num(acc.receitaBruta);
  if (!porte || receita == null) return null;
  const teto = (receita * porte.pct) / 100;
  const alt = porte.pctAlt ? { pct: porte.pctAlt, teto: (receita * porte.pctAlt) / 100 } : null;
  const custo = num(acc.custoAdaptacao);
  return { pct: porte.pct, teto, alt, custo, dentroDoTeto: custo == null ? null : custo <= teto };
}

export const fmt = (v, digits = 2) =>
  v === '' || v == null || Number.isNaN(Number(v))
    ? ''
    : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits });
