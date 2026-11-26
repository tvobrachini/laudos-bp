// Versioned legal configuration derived from municipal and federal sources.
// Keep this in sync with research_notes/Open questions closed/legal-config.json.
export const LEGAL_CONFIG = {
  prazoAdequacaoDias: 90,
  prazoAdequacaoFonte: 'NÃO VERIFICADO: atribuído ao modelo do Anexo I da LC 803/2015, sem cópia do anexo nem citação primária (QA 2026-11-26, research_notes/QA/qa-report.md, Q2). Prazos transitórios do Decreto 2.929/2019 art. 10 §1º venceram em 02/04/2024',
  prazoAdequacaoVerificado: false,
  reconhecerFirma: false,
  assinaturaAceita: 'unknown',
  meiPct: null,
  declaracaoSeparadaExigida: null,
  validadeAcessibilidadeAnos: null,
  portalMaxMb: null,
  portalFormato: null,
  portalFonte: 'NÃO VERIFICADO: nenhuma página pública do Portal Cidadão Bragantino informa formato ou tamanho máximo (QA 2026-11-26, research_notes/QA/qa-report.md, Q11)',
  dispensadoHipoteses: [
    {
      codigo: 'uso_restrito',
      descricao: 'Locais de uso restrito (acesso estrito a pessoas autorizadas)',
      fundamento: 'Decreto 2.929/2019, art. 5º',
    },
    {
      codigo: 'mei_residencia_sem_atendimento',
      descricao: 'MEI estabelecido em residência ou sem atendimento presencial ao público',
      fundamento: 'Decreto 2.929/2019, art. 10 §3º',
    },
  ],
  citacoes: [
    { sigla: 'LC 754/2013', titulo: 'Lei Complementar Municipal nº 754/2013 (alterada pela LC 836/2017)' },
    { sigla: 'Decreto 2.929/2019', titulo: 'Decreto Municipal nº 2.929, de 29/03/2019' },
    { sigla: 'LC 803/2015 (alterada pela LC 861/2019)', titulo: 'Lei Complementar Municipal nº 803/2015, alterada pela LC 861/2019' },
  ],
  artCodigos: [
    {
      atividade: 'Laudo de Estabilidade e Segurança (Vistoria / Laudo Técnico / Patologia da Construção)',
      codigo: null,
      fonte: 'Confea Res. 1.137/2023 e Res. 1.160/2025 (TOS Nacional — consultar CreaNet-SP)',
    },
    {
      atividade: 'Laudo de Acessibilidade (Elaboração / Vistoria de Acessibilidade de Edificação)',
      codigo: null,
      fonte: 'Confea Res. 1.137/2023 e Res. 1.160/2025 (TOS Nacional — consultar CreaNet-SP)',
    },
    {
      atividade: 'RRT — Vistoria, perícia, avaliação, monitoramento, laudo, parecer técnico',
      codigo: null,
      fonte: 'CAU/BR Res. nº 21/2012, art. 2º, VI (SICCAU)',
    },
  ],
};

export const citacoesLegais = (cfg = LEGAL_CONFIG) => cfg.citacoes.map((c) => c.sigla).join(', ');
