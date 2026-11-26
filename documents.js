// Print-ready HTML for each municipal document, following the templates in
// the LAUDOS BP Drive folder (Prefeitura de Bragança Paulista).
import { adaptacaoRazoavel, fmt, indices } from './calc.js';
import { LEGAL_CONFIG, citacoesLegais } from './legal-config.js';
import { ENQ, SISTEMAS_LIST } from './schema.js';
import { dataHora, esc } from './util.js';
import { avaliar, comUnidade, linhasPorArea } from './nbr9050.js';
import { FONTE_NBR16747, ORIGENS, PRIORIDADES, PRIORIDADE_LABEL, SISTEMAS_ACHADO, alertasFissura, fotoTag, ordenarAchados, temFissura } from './achados.js';

const blank = (s, w = 'long') => (s ? esc(s) : `<span class="blank ${w}"></span>`);
const blankNum = (n, unit = '') => {
  const txt = fmt(n);
  return `${txt ? esc(txt) : '<span class="blank short"></span>'}${unit ? ` ${unit}` : ''}`;
};
const date = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR') : '____/____/______');
const longDate = (iso) => {
  if (!iso) return 'Bragança Paulista, ____ de ______________ de ______';
  const d = new Date(`${iso}T12:00:00`);
  return `Bragança Paulista, ${d.getDate()} de ${d.toLocaleDateString('pt-BR', { month: 'long' })} de ${d.getFullYear()}`;
};
const box = (checked) => `<span class="cb${checked ? ' on' : ''}" aria-label="${checked ? 'marcado' : 'desmarcado'}"></span>`;
const simNao = (v) => `SIM ${box(v === 'Sim')} &nbsp; NÃO ${box(v === 'Não')}`;
const enderecoCompleto = (id = {}) => [id.logradouro, id.numero && `nº ${id.numero}`, id.bairro].filter(Boolean).join(', ');

function assinaturas(v, perfil, proprietarioDoc) {
  return `
    <table class="sig">
      <tr><td>Nome do profissional: <b>${blank(perfil.nome)}</b></td></tr>
      <tr><td>Qualificação técnica: ${blank(perfil.qualificacao)}</td></tr>
      <tr><td>Nº de registro no CREA/CAU: ${blank(perfil.crea, 'short')} &nbsp;&nbsp; Nº da ART/RRT: ${blank(v.vistoria?.art, 'short')}</td></tr>
      <tr><td>${longDate(v.vistoria?.data)}</td></tr>
      <tr><td class="line">Responsável técnico</td></tr>
    </table>
    ${proprietarioDoc}`;
}

export function laudoEstabilidade(v, perfil) {
  const id = v.ident ?? {}, im = v.im ?? {}, d = v.docs ?? {}, sis = v.sis ?? {}, c = v.conc ?? {}, acc = v.acc ?? {};
  const ix = indices(im);
  const urb = (label, atende, area) =>
    `<tr><td>${label}</td><td>${simNao(atende)}</td><td>Área em desacordo: ${blank(fmt(area), 'short')} m²</td></tr>`;

  return `
  <section class="doc">
    <header class="doc-head">
      <div>Prefeitura do Município de Bragança Paulista<br><small>Divisão de Projetos e Posturas – SMO</small></div>
    </header>
    <h1>ANEXO I — LAUDO DE ESTABILIDADE E SEGURANÇA DO IMÓVEL</h1>
    <p class="right">VÁLIDO ATÉ ${date(v.vistoria?.validade)}</p>

    <h2>Identificação</h2>
    <table>
      <tr><td colspan="4">Proprietário do imóvel: <b>${blank(id.proprietario)}</b></td></tr>
      <tr><td colspan="4">Endereço do imóvel: ${blank(enderecoCompleto(id))}</td></tr>
      <tr><th>Nº</th><th>Lote</th><th>Quadra</th><th>Inscrição municipal</th></tr>
      <tr><td>${esc(id.numero)}</td><td>${esc(id.lote)}</td><td>${esc(id.quadra)}</td><td>${esc(id.inscricao)}</td></tr>
      <tr><td colspan="4">Zoneamento: ${blank(id.zoneamento || v.legado?.['ident.zoneamento'])}${id.classeVia ? ` · Via: ${esc(id.classeVia)}` : ''}${id.sobreposicoes?.length ? ` · Sobreposições: ${id.sobreposicoes.map(esc).join(', ')}` : ''}</td></tr>
    </table>

    <h2>Dados característicos do imóvel</h2>
    <table>
      <tr><th colspan="3">Área do terreno (m²)</th><th colspan="2">Área construída total (m²)</th></tr>
      <tr><th>Real</th><th>Escritura</th><th>Cadastrada</th><th>Real</th><th>Cadastrada</th></tr>
      <tr><td>${fmt(im.terrenoReal)}</td><td>${fmt(im.terrenoEscritura)}</td><td>${fmt(im.terrenoCadastrada)}</td><td>${fmt(im.construidaReal)}</td><td>${fmt(im.construidaCadastrada)}</td></tr>
    </table>
    <table>
      <tr><th>Edícula</th><th>Constr. principal</th><th>Telheiros</th><th>Pavimentos e pés-direitos</th></tr>
      <tr><td>${fmt(im.edicula)}</td><td>${fmt(im.principal)}</td><td>${fmt(im.telheiros)}</td><td class="pre">${esc(im.pavimentos)}</td></tr>
    </table>
    <table>
      <tr><th colspan="2">Recuo frontal</th><th colspan="2">Recuo fundos</th><th colspan="2">Tx. ocup. (%)</th><th colspan="2">Coef. aprov.</th></tr>
      <tr><th>De lei</th><th>Exist.</th><th>De lei</th><th>Exist.</th><th>De lei</th><th>Efetiva</th><th>De lei</th><th>Efetiva</th></tr>
      <tr><td>${fmt(im.recuoFrontalLei)}</td><td>${fmt(im.recuoFrontalExist)}</td><td>${fmt(im.recuoFundosLei)}</td><td>${fmt(im.recuoFundosExist)}</td>
          <td>${fmt(im.txOcupLei)}</td><td>${fmt(ix.txEfetiva)}</td><td>${fmt(im.coefLei)}</td><td>${fmt(ix.coefEfetivo)}</td></tr>
    </table>
    <table>
      <tr><th>Nº vagas estacionamento</th><th>Recuo lat. dir.</th><th>Recuo lat. esq.</th></tr>
      <tr><td>Exigidas por lei: ${fmt(im.vagasLei)}</td><td>Exigido por lei: ${fmt(im.recuoDirLei)}</td><td>Exigido por lei: ${fmt(im.recuoEsqLei)}</td></tr>
      <tr><td>Existentes: ${fmt(im.vagasExist)}</td><td>Existente: ${fmt(im.recuoDirExist)}</td><td>Existente: ${fmt(im.recuoEsqExist)}</td></tr>
    </table>
    <table>
      <tr><td>Data da última averbação da construção no Reg. Imóveis: ${date(d.dataAverbacao)}</td><td>Área construída total averbada: ${blankNum(d.areaAverbada, 'm²')}</td></tr>
      <tr><td colspan="2">Data do Habite-se: ${date(d.dataHabitese)} &nbsp; Área constante do Habite-se: ${blankNum(d.areaHabitese, 'm²')}</td></tr>
      <tr><td colspan="2">OBSERVAÇÕES: Croquis em anexo em escala adequada e cortes.${acompanhante(v)}${d.apresentados?.length ? ` Documentos apresentados: ${d.apresentados.map(esc).join(', ')}.` : ''} ${esc(d.obs)}</td></tr>
    </table>

    ${SISTEMAS_LIST.map(
      (s) => `
      <table class="sis">
        <tr><th>DESCRIÇÃO — ${s.titulo.toUpperCase()}</th></tr><tr><td class="pre">${esc(sis[s.key]?.descricao)}</td></tr>
        <tr><th>PARECER — ${s.titulo.toUpperCase()}</th></tr><tr><td class="pre">${esc(sis[s.key]?.parecer)}</td></tr>
      </table>`
    ).join('')}
    <table><tr><th>OUTRAS OBSERVAÇÕES: escadas, corrimãos, corredores, acessos, guarda-corpos, rotas de fuga, iluminação de emergência, etc.</th></tr>
      <tr><td class="pre">${esc(sis.outras)}</td></tr></table>

    <table>
      <tr><td>AS CONDIÇÕES SÃO SATISFATÓRIAS PARA O ATENDIMENTO DAS NECESSIDADES DO PRÉDIO SEM RISCOS AOS SEUS OCUPANTES? ${simNao(c.satisfatorio)}</td></tr>
      <tr><td>O IMÓVEL POSSUI ACESSIBILIDADE UNIVERSAL? ${simNao(acc.universal)}<br>
        AS INSTALAÇÕES ATENDEM EXIGÊNCIAS DISPOSTAS NA ${esc(citacoesLegais())} QUE ESTABELECE NORMAS GERAIS E CRITÉRIOS BÁSICOS PARA A PROMOÇÃO DA ACESSIBILIDADE DAS PESSOAS COM DEFICIÊNCIA OU COM MOBILIDADE REDUZIDA E NORMAS DA ABNT? ${simNao(acc.atendeLc754)}${LEGAL_CONFIG.prazoAdequacaoDias != null ? `<br>SE NÃO, O PROPRIETÁRIO TEM CIÊNCIA DE QUE TEM O PRAZO DE ${LEGAL_CONFIG.prazoAdequacaoDias} DIAS PARA ADEQUAR-SE, APRESENTANDO NOVO LAUDO DE ESTABILIDADE E PLANTAS QUE COMPROVEM O ATENDIMENTO DAS EXIGÊNCIAS.` : ''}</td></tr>
    </table>

    <h2>Cargas máximas admissíveis</h2>
    <table>
      <tr><th>Rede elétrica</th><td>Tensão: ${blank(c.tensao || v.legado?.['conc.tensao'], 'short')}</td><td>Potência contratada: ${blank(c.potencia, 'short')}</td></tr>
      <tr><th>Rede de água</th><td>Reservatório p/ consumo: ${blankNum(c.reservConsumo, 'L')}</td><td>Reservatório combate a incêndio: ${blankNum(c.reservIncendio, 'L')}</td></tr>
      <tr><th>Lotação</th><td>Nº pessoas: ${blankNum(c.lotacao)}</td><td>Vagas estac.: ${blankNum(c.vagas)}</td></tr>
    </table>

    <h2>As construções atendem às exigências urbanísticas de:</h2>
    <table>
      ${urb('1) Recuos', c.recuos, c.recuosDesacordo)}
      ${urb('2) Taxa de ocupação', c.txOcup, c.txOcupDesacordo)}
      ${urb('3) Coeficiente de aproveitamento', c.coef, c.coefDesacordo)}
    </table>
    ${c.obs ? `<p class="pre">${esc(c.obs)}</p>` : ''}

    <div class="sig-keep">
      <p class="decl"><b>DECLARAÇÃO:</b> O PRESENTE LAUDO, ELABORADO EM DUAS VIAS IGUAIS, APRESENTA AS REAIS CONDIÇÕES DO EDIFÍCIO, CONFORME VISTORIA EFETUADA POR MIM, RESPONSÁVEL TÉCNICO, ABAIXO ASSINADO, E DECLARO ESTAR CIENTE DAS PENALIDADES ADMINISTRATIVAS, CIVIS E CRIMINAIS QUE ME PODEM SER IMPOSTAS EM CASO DE FALSAS DECLARAÇÕES.</p>
      ${assinaturas(
        v,
        perfil,
        `<p class="decl"><b>DECLARAÇÃO:</b> DECLARO, SOB AS PENAS DA LEI, QUE ESTOU CIENTE DO LAUDO ACIMA E DAS LIMITAÇÕES FÍSICAS DO MEU EDIFÍCIO, QUE OBSERVAREI ESSES LIMITES, BEM COMO DAREI CIÊNCIA DELES AOS EVENTUAIS LOCATÁRIOS E USUÁRIOS.</p>
         <table class="sig"><tr><td class="line">Nome do proprietário: ${blank(id.proprietario)} &nbsp; RG: ${blank(id.proprietarioRg, 'short')}</td></tr></table>`
      )}
    </div>
  </section>${anexoAchados(v)}`;
}

export function laudoAcessibilidade(v, perfil) {
  const id = v.ident ?? {}, acc = v.acc ?? {};
  const enq = Object.values(ENQ);
  return `
  <section class="doc">
    <h1>LAUDO DE ACESSIBILIDADE</h1>
    <table>
      <tr><td>Endereço do estabelecimento: ${blank(enderecoCompleto(id))}</td></tr>
      <tr><td>Razão social: <b>${blank(id.razaoSocial)}</b></td></tr>
      <tr><td>CNPJ: ${blank(id.cnpj)}</td></tr>
      <tr><td>Atividades desempenhadas (conf. contrato social, estatuto ou req. de empresário):<div class="pre">${esc(id.atividades)}</div></td></tr>
      <tr><td>Uso restrito: ${simNao(acc.usoRestrito)}</td></tr>
      <tr><td>Enquadramento:<br>${enq.map((e) => `${box(acc.enquadramento === e)} ${e}`).join('<br>')}</td></tr>
    </table>
    ${acc.justificativa ? `<p><b>Demonstrativo do enquadramento:</b> <span class="pre">${esc(acc.justificativa)}</span></p>` : ''}
    ${demonstrativoAdaptacao(acc)}
    ${acc.itens?.length ? `<p><b>Itens verificados:</b> ${acc.itens.map(esc).join('; ')}.</p>` : ''}
    ${acc.obs ? `<p class="pre">${esc(acc.obs)}</p>` : ''}
    <div class="sig-keep">
      <p class="decl"><b>Fundamento legal:</b> ${esc(citacoesLegais())} e normas técnicas da ABNT vigentes.</p>
      <p class="decl">Para os casos em que o enquadramento seja razoável, o profissional habilitado e o proprietário da empresa atestam que houve adequação de acordo com o percentual da receita bruta do exercício contábil anterior, conforme definido em legislação vigente.</p>
      <p class="decl">O presente Laudo apresenta as reais condições do imóvel, conforme vistoria efetuada por mim, responsável técnico abaixo assinado, e declaro estar ciente das penalidades administrativas, civis e criminais que me podem ser impostas em caso de falsas declarações.</p>
      ${assinaturas(
        v,
        perfil,
        `<p class="decl">Declaro sob as penas da Lei, que estou ciente do Laudo acima e das penalidades administrativas, civis e criminais que me podem ser impostas em caso de falsas declarações.</p>
         <table class="sig"><tr><td>Nome do proprietário: ${blank(id.proprietario)}</td></tr><tr><td>CPF: ${blank(id.proprietarioCpf, 'short')}</td></tr>
         <tr><td>${longDate(v.vistoria?.data)}</td></tr><tr><td class="line">Proprietário</td></tr></table>`
      )}
    </div>
  </section>${demonstrativoAcessibilidade(v)}`;
}

export function declaracaoAcessibilidade(v, perfil) {
  const id = v.ident ?? {}, acc = v.acc ?? {};
  return `
  <section class="doc">
    <h1>DECLARAÇÃO</h1>
    <p class="body">Declaro para fins de obtenção/renovação de Alvará/Licença de Funcionamento da empresa <b>${blank(id.razaoSocial)}</b>, CNPJ nº ${blank(id.cnpj)}, estabelecida no endereço ${blank(id.logradouro)}, nº ${blank(id.numero, 'short')}, bairro ${blank(id.bairro)}, nesta cidade de Bragança Paulista, que o imóvel onde a empresa encontra-se ${box(acc.universal === 'Sim')} possui / ${box(acc.universal === 'Não')} não possui acessibilidade universal.</p>
    <p class="body">Declaro que as instalações ${box(acc.atendeLc754 === 'Sim')} atendem / ${box(acc.atendeLc754 === 'Não')} não atendem às exigências dispostas nas normas da ABNT e na legislação municipal vigente (${esc(citacoesLegais())}), que estabelece normas e critérios básicos para promoção da acessibilidade das pessoas com deficiência ou com mobilidade reduzida.</p>
    ${LEGAL_CONFIG.prazoAdequacaoDias != null ? `<p class="body">Caso o imóvel não atenda ao disposto nas normas e leis acima descritas, o proprietário do imóvel e o responsável pela atividade têm a ciência que possuem o prazo de ${LEGAL_CONFIG.prazoAdequacaoDias} dias para promoverem as adequações, apresentando novo laudo e plantas que comprovem o atendimento das exigências.</p>` : ''}
    <div class="sig-keep">
      <p class="body">Bragança Paulista, ${date(v.vistoria?.data)}.</p>
      <table class="sig"><tr><td class="line">${esc(perfil.nome) || ''}<br>RESPONSÁVEL TÉCNICO PELO LAUDO DE ESTABILIDADE${LEGAL_CONFIG.reconhecerFirma ? '<br><small>(RECONHECER FIRMA)</small>' : ''}</td></tr></table>
    </div>
  </section>`;
}

const identAnexo = (v, nome) =>
  `<p>${nome ? `<b>${esc(nome)}</b> — ` : ''}${esc(enderecoCompleto(v.ident))} — vistoria em ${date(v.vistoria?.data)}.</p>`;

// Decreto 2.929/2019 art. 9º §2º demonstrativo: one row per checked item, by art. 8 area.
function demonstrativoAcessibilidade(v) {
  const areas = linhasPorArea(v.acc?.checklist);
  if (!areas.length) return '';
  const linha = ({ item, linha: l = {}, status }) => {
    const r = avaliar(item, l.medidas);
    const medidas = [...item.medidas.filter((x) => Number.isFinite(l.medidas?.[x.key])).map((x) => ({ ...x, valor: l.medidas[x.key] })), ...r.derivadas]
      .map((x) => `${esc(x.label)}: ${esc(comUnidade(x.valor, x.unit))}`);
    const limites = r.checks
      .filter((c) => Number.isFinite(c.valor))
      .map((c) => `${esc(c.label)}: ${esc(c.limite)}${c.ok === false ? ' <b>(não atende)</b>' : ''}`);
    return `<tr>
      <td>${esc(item.item)}</td><td>${esc(item.ref)}</td>
      <td>${medidas.join('<br>') || '—'}</td><td>${limites.join('<br>') || '—'}</td>
      <td class="st"><b>${esc(status || '—')}</b></td>
      <td class="pre">${esc(l.local)}</td><td class="pre">${esc(l.acao)}</td><td>${fmt(l.prazo)}</td>
    </tr>`;
  };
  return `
  <section class="doc annex">
    <h1>DEMONSTRATIVO DE ACESSIBILIDADE</h1>
    <p class="center">Anexo ao Laudo de Acessibilidade (Decreto 2.929/2019, art. 9º, §2º). Itens agrupados conforme o art. 8º.</p>
    ${identAnexo(v, v.ident?.razaoSocial)}
    <table class="demo">
      <tr><th>Item</th><th>Referência</th><th>Medição</th><th>Limite</th><th>Atende</th><th>Localização</th><th>Ação corretiva</th><th>Prazo (dias)</th></tr>
      ${areas.map((a, i) => `<tr><th colspan="8">${i + 1}. ${esc(a.titulo.toUpperCase())}</th></tr>${a.linhas.map(linha).join('')}`).join('')}
    </table>
    <p class="decl">Atende: SIM quando a medição cumpre todos os limites; NÃO quando algum limite não é cumprido ou o item não existe; N.A. quando o item não se aplica ao estabelecimento. Limites conforme ABNT NBR 9050:2020, ABNT NBR 16537:2016 e ABNT NBR 14718:2019; vagas reservadas conforme Decreto federal 5.296/2004, art. 25, e Lei federal 10.741/2003, art. 41.</p>
  </section>`;
}

// NBR 16747 item 5.9 (h)–(k): anomalies and failures with origin, recommendation and priority.
function anexoAchados(v) {
  const achados = v.sis?.achados ?? [];
  if (!achados.length) return '';
  const fotoNum = new Map((v.fotos ?? []).map((f, i) => [f.id, i + 1]));
  const fotosDe = (a) => (v.fotos ?? []).filter((f) => f.tag === fotoTag(a)).map((f) => fotoNum.get(f.id));
  const fissura = (f) => {
    if (!temFissura(f)) return '';
    const partes = [
      f.elemento && `elemento ${esc(f.elemento)}`,
      f.orientacao && `orientação ${esc(f.orientacao)}`,
      Number.isFinite(f.aberturaMm) && `abertura ${fmt(f.aberturaMm)} mm`,
      Number.isFinite(f.comprimentoM) && `comprimento ${fmt(f.comprimentoM)} m`,
      f.atividade && esc(f.atividade.toLowerCase()),
      f.progressiva && `progressiva: ${esc(f.progressiva.toLowerCase())}`,
    ].filter(Boolean);
    const alertas = alertasFissura(f).map((x) => `<br><i>${esc(x)}</i>`).join('');
    return `<br><b>Fissura:</b> ${partes.join('; ')}.${alertas}`;
  };
  return `
  <section class="doc annex">
    <h1>ANEXO — ANOMALIAS E FALHAS CONSTATADAS</h1>
    <p class="center">Anexo ao Laudo de Estabilidade e Segurança. Classificação por origem e prioridade conforme ${esc(FONTE_NBR16747)}, ordenada por prioridade.</p>
    ${identAnexo(v, v.ident?.proprietario)}
    <table class="achados">
      <tr><th>Nº</th><th>Prioridade</th><th>Sistema e local</th><th>Descrição</th><th>Origem</th><th>Recomendação</th><th>Fotos</th></tr>
      ${ordenarAchados(achados).map((a, i) => {
        const fotos = fotosDe(a);
        return `<tr>
          <td>${i + 1}</td><td><b>${esc(PRIORIDADE_LABEL[a.prioridade] ?? '—')}</b></td>
          <td>${esc(SISTEMAS_ACHADO[a.sistema] ?? 'Outros')}${a.local ? `<br>${esc(a.local)}` : ''}</td>
          <td><span class="pre">${esc(a.descricao)}</span>${fissura(a.fissura)}</td>
          <td>${esc(a.origem || '—')}</td><td class="pre">${esc(a.recomendacao)}</td>
          <td>${fotos.length ? `Foto${fotos.length > 1 ? 's' : ''} ${fotos.join(', ')}` : '—'}</td>
        </tr>`;
      }).join('')}
    </table>
    <table class="legenda">
      ${Object.entries(PRIORIDADES).map(([k, d]) => `<tr><th>${esc(PRIORIDADE_LABEL[k])}</th><td>${esc(d)}</td></tr>`).join('')}
      ${Object.entries(ORIGENS).map(([k, d]) => `<tr><th>${esc(k)}</th><td>${esc(d)}</td></tr>`).join('')}
    </table>
    <p class="decl">As fotos citadas estão no Relatório Fotográfico desta vistoria, com data, coordenadas e resumo SHA-256 de cada arquivo.</p>
  </section>`;
}

function demonstrativoAdaptacao(acc) {
  const ar = acc.enquadramento === ENQ.razoavel && adaptacaoRazoavel(acc);
  if (!ar) return '';
  const teto = `${fmt(ar.pct, 1)}% = R$ ${fmt(ar.teto)}${ar.alt ? ` (ou ${fmt(ar.alt.pct, 1)}% = R$ ${fmt(ar.alt.teto)}, conforme a leitura do art. 11 para este porte)` : ''}`;
  return `<p><b>Adaptação razoável (Decreto 2.929/2019, art. 11):</b> porte ${esc(acc.porte)}; receita bruta do exercício anterior R$ ${fmt(acc.receitaBruta)};
    teto de ${teto}${ar.custo != null ? `; custo das adaptações R$ ${fmt(ar.custo)}` : ''}.</p>`;
}

function acompanhante(v) {
  const { acompanhante: nome, acompanhanteTipo: tipo } = v.vistoria ?? {};
  return nome ? ` Vistoria acompanhada por ${esc(nome)}${tipo ? ` (${esc(tipo)})` : ''}.` : '';
}

const ORIGEM = { camera: 'câmera', galeria: 'arquivo da galeria' };
const quando = (f) => `${dataHora(f.takenAt)} (${ORIGEM[f.origem] ?? 'arquivo'})`;
const gps = (f) => (f.lat != null ? `${f.lat.toFixed(6)}, ${f.lng.toFixed(6)} (±${Math.round(f.accuracy)} m)` : 'sem GPS');

export function relatorioFotografico(v, perfil, { photoUrl }) {
  const fotos = v.fotos ?? [];
  if (!fotos.length) return '';
  const numbered = fotos.map((f, i) => ({ ...f, num: i + 1 }));
  const groups = new Map();
  for (const f of numbered) {
    const key = f.ambiente || 'Outro';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return `
  <section class="doc">
    <h1>RELATÓRIO FOTOGRÁFICO</h1>
    <p>${esc(enderecoCompleto(v.ident))} — vistoria em ${date(v.vistoria?.data)} — ${esc(perfil.nome)}.${acompanhante(v)}</p>
    ${[...groups]
      .map(
        ([amb, list]) => `
        <h3 class="room-head">${esc(amb)} (${list.length})</h3>
        <div class="photo-grid">
          ${list
            .map(
              (f) => `<figure><img src="${esc(photoUrl(f.id))}" alt="">
                <figcaption>Foto ${f.num} · ${esc(f.ambiente)} · ${dataHora(f.takenAt)}${f.legenda ? `<br>${esc(f.legenda)}` : ''}</figcaption></figure>`
            )
            .join('')}
        </div>`
      )
      .join('')}
    <h2>Integridade das fotografias</h2>
    <p class="decl">Resumo SHA-256 calculado sobre o arquivo original de cada fotografia ao ser incluída no aplicativo. Qualquer alteração no arquivo altera o resumo. Para fotos da câmera, data/hora e coordenadas são as do momento da captura; para arquivos da galeria, a data é a da última modificação do arquivo e não há coordenadas.</p>
    <table class="hashes">
      <tr><th>Foto</th><th>Ambiente</th><th>Data/hora</th><th>Coordenadas</th><th>SHA-256 do original</th></tr>
      ${numbered.map((f) => `<tr><td>${f.num}</td><td>${esc(f.ambiente)}</td><td>${quando(f)}</td><td>${gps(f)}</td><td class="mono">${esc(f.sha256)}</td></tr>`).join('')}
    </table>
  </section>`;
}

export const GENERATORS = {
  estabilidade: laudoEstabilidade,
  acessibilidade: laudoAcessibilidade,
  declaracao: declaracaoAcessibilidade,
  fotos: relatorioFotografico,
};
