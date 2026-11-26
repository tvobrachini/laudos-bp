import { STEPS, ENQ, LAUDOS, appliesTo } from './schema.js';
import { adaptacaoRazoavel } from './calc.js';
import { addYears, get, isEmpty, localISODate, uid } from './util.js';
import { ITENS, resumoChecklist, statusEfetivo } from './nbr9050.js';
import { SISTEMAS_ACHADO } from './achados.js';
import { legacyIssues } from './migrate.js';

export const VALIDADE_MAX_ANOS = 5;

/** A fresh inspection, optionally copying the property data of `base`. */
export function novaVistoria(base = {}) {
  const data = localISODate();
  return {
    ...structuredClone(base),
    id: uid(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    laudos: base.laudos ?? Object.keys(LAUDOS),
    vistoria: { ...base.vistoria, data, validade: addYears(data, VALIDADE_MAX_ANOS), art: '', artData: '' },
    fotos: [],
    visited: { vistoria: true },
    lastStep: 'vistoria',
  };
}

export const visibleSteps = (v) => STEPS.filter((s) => appliesTo(s, v.laudos ?? []));
export const visibleFields = (step, v) => step.fields.filter((f) => appliesTo(f, v.laudos ?? []));

const isRequired = (f, v) => f.required || f.requiredWhen?.(v);

export function missingFields(step, v) {
  return visibleFields(step, v).filter((f) => f.path && isRequired(f, v) && isEmpty(get(v, f.path)));
}

export const isStepDone = (step, v) => Boolean(v.visited?.[step.key]) && missingFields(step, v).length === 0;

const CHECKS = [
  (v) =>
    v.laudos?.includes('estabilidade') && v.vistoria?.data && v.vistoria?.validade > addYears(v.vistoria.data, VALIDADE_MAX_ANOS) && {
      step: 'vistoria', nivel: 'alerta', label: 'Validade acima de 5 anos — a Prefeitura aceita laudo de estabilidade com validade de até 5 anos',
    },
  (v) =>
    v.vistoria?.data && v.vistoria?.validade && v.vistoria.validade <= v.vistoria.data && {
      step: 'vistoria', nivel: 'erro', label: 'Validade igual ou anterior à data da vistoria',
    },
  (v) =>
    v.vistoria?.artData && v.vistoria?.data && v.vistoria.artData > v.vistoria.data && {
      step: 'vistoria', nivel: 'alerta', label: 'ART registrada depois da vistoria — a ART deve ser registrada antes do início da atividade (Res. CONFEA 1.137/2023)',
    },
  (v) =>
    v.acc?.enquadramento === ENQ.razoavel && v.acc?.edificacao === 'Nova' && {
      step: 'acessibilidade', nivel: 'erro', label: 'Adaptação razoável só se aplica a edificação existente (Decreto 2.929/2019, art. 11 §2º)',
    },
  (v) => {
    const ar = v.acc?.enquadramento === ENQ.razoavel && adaptacaoRazoavel(v.acc);
    return ar?.dentroDoTeto === false && {
      step: 'acessibilidade', nivel: 'alerta', label: 'Custo de adaptação acima do teto do art. 11 — revise o enquadramento',
    };
  },
  (v) =>
    v.acc?.enquadramento === ENQ.razoavel && adaptacaoRazoavel(v.acc)?.alt && {
      step: 'acessibilidade', nivel: 'alerta', label: 'Decreto 2.929/2019 lista MEI/autônomo em 2,5% e em 3,5% — confirme o percentual com a Prefeitura',
    },
  (v) =>
    v.acc?.enquadramento === ENQ.semPrazo && {
      step: 'acessibilidade', nivel: 'alerta', label: 'Os prazos de adequação do Decreto 2.929/2019 (art. 10) venceram em 02/04/2024 — confirme com a Prefeitura se ainda há prazo',
    },
  (v) =>
    (v.ident?.sobreposicoes ?? []).some((s) => s === 'Imóvel tombado' || s === 'Área de APP') && {
      step: 'identificacao', nivel: 'alerta', label: 'Imóvel tombado ou em APP — exige aprovação prévia do CONDEPHAC ou órgão ambiental antes de adaptações (Decreto 2.929/2019, art. 6º §§1–2)',
    },
  (v) => {
    const h = v.docs?.dataHabitese, d = v.vistoria?.data;
    return h && d && !v.laudos?.includes('estabilidade') && addYears(h, VALIDADE_MAX_ANOS) < d && {
      step: 'documentos', nivel: 'alerta', label: 'Habite-se com mais de 5 anos — a Prefeitura exige Laudo de Estabilidade',
    };
  },
];

// Row-level checks on the structured checklist and the findings list.
function structuredIssues(v) {
  const out = [];
  const checklist = v.acc?.checklist ?? {};
  for (const it of ITENS) {
    if (statusEfetivo(it, checklist[it.id]) === 'Não' && !checklist[it.id]?.acao?.trim()) {
      out.push({ step: 'acessibilidade', path: `acc.checklist.${it.id}.acao`, nivel: 'erro', label: `Acessibilidade: “${it.item}” não atende — informe a ação corretiva` });
    }
  }
  const r = resumoChecklist(checklist);
  const declaraAtende = v.acc?.enquadramento === ENQ.universal || v.acc?.universal === 'Sim' || v.acc?.atendeLc754 === 'Sim';
  if (r.nao && declaraAtende) {
    out.push({ step: 'acessibilidade', path: 'acc.enquadramento', nivel: 'alerta', label: `O checklist tem ${r.nao} item(ns) que não atende(m), mas o laudo declara acessibilidade universal ou atendimento às normas` });
  }
  if (v.laudos?.includes('estabilidade')) {
    (v.sis?.achados ?? []).forEach((a, i) => {
      if (a.prioridade === '1' && !a.recomendacao?.trim()) {
        out.push({ step: 'sistemas', path: `sis.achados.${i}.recomendacao`, nivel: 'erro', label: `Sistemas: achado ${i + 1} (${SISTEMAS_ACHADO[a.sistema] ?? 'Outros'}) é Prioridade 1 e não tem recomendação` });
      }
    });
    const p1 = (v.sis?.achados ?? []).findIndex((a) => a.prioridade === '1');
    if (v.conc?.satisfatorio === 'Sim' && p1 >= 0) {
      out.push({ step: 'conclusao', path: 'conc.satisfatorio', nivel: 'alerta', label: `O laudo declara condições satisfatórias “sem riscos aos ocupantes”, mas o achado ${p1 + 1} é Prioridade 1 (risco à saúde, segurança ou funcionalidade) — revise a conclusão` });
    }
  }
  return out;
}

export function issues(v, perfil) {
  if (!v.laudos?.length) return [{ step: 'vistoria', path: 'laudos', nivel: 'erro', label: 'Escolha ao menos um documento a emitir' }];
  const out = visibleSteps(v).flatMap((step) =>
    missingFields(step, v).map((f) => ({ step: step.key, path: f.path, nivel: 'erro', label: `${step.titulo}: ${f.label}` }))
  );
  if (!perfil.nome || !perfil.crea) out.push({ step: 'perfil', path: !perfil.nome ? 'nome' : 'crea', nivel: 'erro', label: 'Perfil: nome e CREA/CAU do responsável técnico' });
  return out.concat(CHECKS.map((check) => check(v)).filter(Boolean), structuredIssues(v), legacyIssues(v));
}
