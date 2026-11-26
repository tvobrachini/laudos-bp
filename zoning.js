// Verified zoning parameters from Bragança Paulista LC 893/2020 (Plano Diretor),
// Anexo II, Quadro 01. Source: research_notes/Zoning/zoning.json.
// Never turn "-" (null) into 0: deferred parameters stay null.

export const VIAS = [
  { id: 'localSemSaida', nome: 'Vias locais sem saída' },
  { id: 'local', nome: 'Vias locais (urbana/rural)' },
  { id: 'coletora', nome: 'Vias coletoras (urbana/rural)' },
  { id: 'arterial', nome: 'Vias arteriais' },
  { id: 'regional', nome: 'Vias regionais' },
];

export const SOBREPOSICOES = ['ZEPAM', 'ZEPEC', 'ZEIS', 'Imóvel tombado', 'Área de APP'];

export const ZONAS = {
  'ZDU 1': {
    nome: 'Zona de Desenvolvimento Urbano 1',
    loteMin: null,
    testadaMin: null,
    to: null,
    permeabilidade: null,
    ca: { basico: 1.5, maximo: null, maximoNota: 'Outorga onerosa' },
    recuos: { frontal: null, lateralDir: null, lateralEsq: null, fundos: null },
    gabaritoPorVia: { localSemSaida: null, local: null, coletora: null, arterial: null, regional: null },
    usosPorVia: null,
    notas: ['Lote, T.O., permeabilidade, gabarito, testada e recuos: conforme Código de Urbanismo (LC 556/2007).'],
  },
  'ZDU 2': {
    nome: 'Zona de Desenvolvimento Urbano 2',
    loteMin: 250,
    testadaMin: 10,
    to: 70,
    permeabilidade: 15,
    ca: { basico: 1.5, maximo: null, maximoNota: 'Outorga onerosa' },
    recuos: { frontal: 1.5, lateralDir: null, lateralEsq: null, fundos: null },
    gabaritoPorVia: { localSemSaida: 2, local: 2, coletora: 4, arterial: 8, regional: 8 },
    usosPorVia: {
      localSemSaida: 'Z.R. 1 + Z.C. 1',
      local: 'Z.R 2 + Z.C 2',
      coletora: 'Z.R 3 + Z.C 3 + Z.I 1',
      arterial: 'Z.R 3 + Z.C 4 + Z.I 2',
      regional: 'Z.R 3 + Z.C 4 + Z.I 3',
    },
    notas: ['Recuos laterais: conforme Código Sanitário Estadual. Fundos: "-" (sem exigência numérica no Quadro 01).'],
  },
  'ZDU 3': {
    nome: 'Zona de Desenvolvimento Urbano 3',
    loteMin: 420,
    testadaMin: 14,
    to: 60,
    permeabilidade: 20,
    ca: { basico: 1.5, maximo: null, maximoNota: 'Outorga onerosa' },
    recuos: { frontal: 1.5, lateralDir: 1.5, lateralEsq: 1.5, fundos: null },
    gabaritoPorVia: { localSemSaida: 2, local: 2, coletora: 2, arterial: 4, regional: 4 },
    usosPorVia: {
      localSemSaida: 'Z.R. 1 + Z.C. 1',
      local: 'Z.R 1 + Z.C 2',
      coletora: 'Z.R 1 + Z.C 3 + Z.I 1',
      arterial: 'Z.R 1 + Z.C 4 + Z.I 2',
      regional: 'Z.R 1 + Z.C 4 + Z.I 3',
    },
    notas: ['Fundos: "-" (sem exigência numérica no Quadro 01).'],
  },
  'ZDE 1': {
    nome: 'Zona de Desenvolvimento Econômico 1',
    loteMin: 1000,
    testadaMin: 20,
    to: 60,
    permeabilidade: 20,
    ca: { basico: 1.5, maximo: null, maximoNota: 'Outorga onerosa' },
    recuos: { frontal: 5, lateralDir: 3, lateralEsq: 3, fundos: 5 },
    gabaritoPorVia: { localSemSaida: 2, local: 2, coletora: 4, arterial: 6, regional: 8 },
    usosPorVia: {
      localSemSaida: 'Z.R. 1 + Z.C.3',
      local: 'Z.R. 1 + Z.C 4 + Z.I 1',
      coletora: 'Z.R. 1 + Z.C 4 + Z.I 4',
      arterial: 'Z.R. 1 + Z.C 4 + Z.I 5',
      regional: 'Z.R. 1 + Z.C 4 + Z.I 6',
    },
    notas: ['Vedado o loteamento para fins residenciais (nota **).'],
  },
  'ZDE 2': {
    nome: 'Zona de Desenvolvimento Econômico 2',
    loteMin: 500,
    testadaMin: 14,
    to: 60,
    permeabilidade: 20,
    ca: { basico: 1.5, maximo: null, maximoNota: 'Outorga onerosa' },
    recuos: { frontal: 3, lateralDir: 1.5, lateralEsq: 1.5, fundos: 3 },
    gabaritoPorVia: { localSemSaida: 2, local: 2, coletora: 4, arterial: 4, regional: 6 },
    usosPorVia: {
      localSemSaida: 'Z.R. 1 + Z.C.2',
      local: 'Z.R. 1 + Z.C 2 + Z.I 3',
      coletora: 'Z.R. 1 + Z.C 3 + Z.I 4',
      arterial: 'Z.R. 1 + Z.C 3 + Z.I 4',
      regional: 'Z.R. 1 + Z.C 4 + Z.I 5',
    },
    notas: ['Vedado o loteamento para fins residenciais (nota **).'],
  },
  ZEU: {
    nome: 'Zona de Estruturação Urbana',
    loteMin: null,
    testadaMin: null,
    to: null,
    permeabilidade: null,
    ca: { basico: null, maximo: null, maximoNota: null },
    recuos: { frontal: null, lateralDir: null, lateralEsq: null, fundos: null },
    gabaritoPorVia: { localSemSaida: null, local: null, coletora: null, arterial: null, regional: null },
    usosPorVia: null,
    notas: ['Parâmetros conforme Termo Propositivo da Zona Norte (LC 893/2020, Anexo IV).'],
  },
  MZR: {
    nome: 'Macrozona Rural',
    loteMin: null,
    loteMinNota: 'Módulo rural',
    testadaMin: null,
    to: 60,
    permeabilidade: 30,
    ca: { basico: null, maximo: 1, maximoNota: null },
    recuos: { frontal: 10, lateralDir: 3, lateralEsq: 3, fundos: 3 },
    gabaritoPorVia: { localSemSaida: 4, local: 4, coletora: 4, arterial: 4, regional: 4 },
    usosPorVia: {
      todas: 'Z.R 1 + Z.C 2 + Z.I 1 (indústrias com características rurais ou ligadas à produção agrícola)',
    },
    notas: ['Vedado o parcelamento do solo para fins urbanos (nota ***). CA máximo = 1.'],
  },
};

const viaId = (via) => VIAS.find((x) => x.id === via || x.nome === via)?.id ?? null;

/** Returns Quadro 01 parameters for `zona` and optional road class `via`, preserving nulls. */
export function zoneInfo(zona, via) {
  const z = ZONAS[zona];
  if (!z) return null;
  const vId = viaId(via);
  return {
    zona,
    nome: z.nome,
    txOcupLei: z.to,
    coefLei: z.ca.basico ?? z.ca.maximo ?? null,
    caNota: z.ca.maximoNota,
    permeabilidade: z.permeabilidade,
    loteMin: z.loteMin,
    loteMinNota: z.loteMinNota ?? null,
    testadaMin: z.testadaMin,
    recuoFrontalLei: z.recuos.frontal,
    recuoDirLei: z.recuos.lateralDir,
    recuoEsqLei: z.recuos.lateralEsq,
    recuoFundosLei: z.recuos.fundos,
    gabarito: vId ? z.gabaritoPorVia[vId] : null,
    usos: z.usosPorVia ? (z.usosPorVia.todas ?? (vId ? z.usosPorVia[vId] : null)) : null,
    notas: z.notas,
  };
}

const IM_FIELDS = ['txOcupLei', 'coefLei', 'recuoFrontalLei', 'recuoDirLei', 'recuoEsqLei', 'recuoFundosLei'];

/**
 * Sets every Quadro 01 limit in `v.im` from the selected zone. A limit the zone
 * defers (null) becomes blank, so no value from a previous zone survives.
 */
export function applyZoneLimits(v) {
  const info = zoneInfo(v.ident?.zoneamento, v.ident?.classeVia);
  if (!info) return false;
  v.im ??= {};
  for (const key of IM_FIELDS) v.im[key] = info[key] ?? '';
  return true;
}
