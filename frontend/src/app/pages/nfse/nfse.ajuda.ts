import type { AjudaCampo } from '../../core/ajuda-campo/ajuda-campo.component';

const biblioteca =
  'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/';
const producao = biblioteca + 'documentacao-atual';
const homologacao = biblioteca + 'producao-restrita';
const rtc = biblioteca + 'rtc/rtc';
const guia =
  producao + '/guia-emissor-publico-nacional-web-snnfse-ern-v1.3-20261031.pdf';
const faq =
  'https://www.gov.br/nfse/pt-br/perguntas-frequentes/teste-do-perguntas';

// Referências fiscais: Guia do Emissor e anexos de domínio, DPS e eventos do
// Portal Nacional. Os limites operacionais seguem os DTOs e o serviço do Cupuaçu.
export const AJUDA_NFSE = {
  empresa: {
    titulo: 'empresa prestadora',
    descricao:
      'Selecione o estabelecimento que prestou o serviço. O CNPJ do cadastro identifica quem emite a nota.',
    orientacao:
      'O certificado, o regime e a série da DPS são configurados por empresa.',
  },
  ambienteEmissao: {
    titulo: 'ambiente de emissão',
    descricao:
      'A emissão normal segue a configuração da empresa. Uma nota autorizada em produção tem validade fiscal. Homologação serve para testar o envio.',
    orientacao:
      'O Simulador sempre envia para homologação. Consultas e eventos usam o ambiente original da nota.',
    link: homologacao,
  },
  simulacao: {
    titulo: 'simulação de emissão',
    descricao:
      'A validação local confere o XML da DPS sem enviá-lo. Transmitir em homologação envia a DPS ao ambiente oficial de testes.',
    orientacao:
      'O envio exige um certificado A1 válido. A nota de teste não tem validade fiscal e fica fora do faturamento de produção.',
  },
  ambienteFiltro: {
    titulo: 'filtro por ambiente',
    descricao:
      'Separe documentos de teste dos documentos emitidos em produção.',
  },
  estadoFiltro: {
    titulo: 'filtro por situação',
    descricao:
      'Filtre pela situação atual do documento, como rascunho, autorizado ou cancelado.',
  },
  busca: {
    titulo: 'busca de documentos',
    descricao:
      'Use o CNPJ, o tomador, o código IBGE, o número da nota, a chave de acesso ou o identificador da DPS.',
  },
  ator: {
    titulo: 'usuário emissor',
    descricao: 'Informe o ID da conta do Cupuaçu que registrou a emissão.',
  },
  emissaoDesde: {
    titulo: 'data inicial de emissão',
    descricao: 'Inclui notas autorizadas a partir desta data, inclusive.',
  },
  emissaoAte: {
    titulo: 'data final de emissão',
    descricao: 'Inclui notas autorizadas até esta data, inclusive.',
  },
  competenciaDesde: {
    titulo: 'data inicial de competência',
    descricao: 'Inclui notas com competência a partir desta data, inclusive.',
  },
  competenciaAte: {
    titulo: 'data final de competência',
    descricao: 'Inclui notas com competência até esta data, inclusive.',
  },
  municipio: {
    titulo: 'município de emissão',
    descricao:
      'Informe o código IBGE de sete dígitos do município em que o prestador está autorizado a emitir.',
    exemplo: '3550308 identifica São Paulo (SP).',
    orientacao:
      'O município de emissão, o local da prestação e o município onde o ISS é devido podem ser diferentes.',
    link: producao,
  },
  inscricao: {
    titulo: 'inscrição municipal',
    descricao:
      'Informe a inscrição do prestador no cadastro municipal. Use o número atribuído pela prefeitura ao estabelecimento selecionado.',
    orientacao:
      'Confira com a prefeitura ou com o contador se a inscrição é aplicável à empresa.',
  },
  serie: {
    titulo: 'série da DPS',
    descricao:
      'Identifica a série da Declaração de Prestação de Serviço. Combine com o contador uma série ainda não utilizada por outro emissor da empresa nesse ambiente.',
    orientacao:
      'O Cupuaçu reserva os números da DPS automaticamente. A sequência é própria de cada empresa, ambiente e série.',
    link: guia,
  },
  simples: {
    titulo: 'opção pelo Simples Nacional',
    descricao:
      'Escolha a situação da empresa perante o Simples Nacional. O formulário distingue MEI, ME/EPP optante e não optante.',
    orientacao: 'Confira o enquadramento vigente na competência da nota.',
  },
  apuracao: {
    titulo: 'regime de apuração do Simples',
    descricao:
      'Para ME/EPP optante, o código indica se os tributos federais e o ISS são apurados no Simples ou fora dele.',
    orientacao:
      'Use o código de 1 a 3 correspondente ao regime da empresa. Confirme o enquadramento com o contador.',
    link: producao,
  },
  regime: {
    titulo: 'regime especial de tributação',
    descricao:
      'Identifica um tratamento tributário especial aplicável ao prestador.',
    exemplo: 'Use 0 quando não houver regime especial.',
    orientacao:
      'Para outro código, confira o enquadramento concedido à empresa e as regras municipais.',
  },
  habilitada: {
    titulo: 'habilitação de emissão',
    descricao:
      'Libera a emissão normal para a empresa. Os usuários ainda precisam ter permissão no vínculo com ela.',
  },
  producao: {
    titulo: 'habilitação de produção',
    descricao:
      'Com a emissão habilitada, esta opção direciona as emissões normais ao ambiente que gera documentos com validade fiscal.',
    orientacao:
      'Se a opção estiver desmarcada, a emissão normal usa homologação. O simulador administrativo continua em homologação.',
  },
  confirmar: {
    titulo: 'confirmação da produção',
    descricao:
      'Marque para confirmar que a empresa poderá transmitir notas com validade fiscal.',
  },
  arquivo: {
    titulo: 'certificado digital A1',
    descricao:
      'Envie o arquivo .pfx ou .p12 do estabelecimento. O Cupuaçu usa o certificado para assinar a DPS e autenticar a conexão com o Sistema Nacional.',
    orientacao:
      'Use um certificado vigente com o mesmo CNPJ cadastrado para a empresa no Cupuaçu.',
    link: faq,
  },
  senha: {
    titulo: 'senha do certificado',
    descricao: 'Informe a senha que protege o arquivo .pfx ou .p12.',
  },
  validade: {
    titulo: 'validade do certificado',
    descricao:
      'Indica até quando o certificado pode ser usado. Vincule um certificado vigente para evitar interrupção na emissão.',
  },
  adnHomologacao: {
    titulo: 'ambiente da distribuição pelo ADN',
    descricao:
      'Selecione homologação para consultar documentos de teste. Ao desmarcar, a consulta segue o ambiente configurado para a empresa.',
  },
  tomadorSalvo: {
    titulo: 'tomador salvo',
    descricao:
      'Preencha os dados do cliente usando um cadastro salvo para esta empresa.',
  },
  servicoFavorito: {
    titulo: 'serviço favorito',
    descricao:
      'Reaproveite os dados do serviço e revise se correspondem a esta prestação.',
  },
  nomeReferencia: {
    titulo: 'nome do cadastro reutilizável',
    descricao:
      'Dê um nome que ajude a localizar o tomador ou o serviço na próxima emissão.',
    exemplo: 'Manutenção mensal.',
  },
  motivoSubstituicao: {
    titulo: 'motivo da substituição',
    descricao:
      'Escolha o motivo que se aplica à troca da nota indicada. Quando a substituta é autorizada, ela fica vinculada à nota original.',
    orientacao:
      'A substituição usa o mesmo ambiente da nota original. Confira quais dados podem mudar antes de transmitir.',
    link: faq,
  },
  nif: {
    titulo: 'NIF do tomador',
    descricao:
      'Informe o número de identificação fiscal atribuído ao tomador pela autoridade do país dele.',
    orientacao:
      'Se não houver NIF a informar, use o campo de motivo da ausência. Preencha também o nome e o endereço no exterior.',
  },
  semNif: {
    titulo: 'ausência do NIF',
    descricao:
      'Selecione a razão aplicável quando o tomador estrangeiro não tiver um NIF a informar. Deixe o campo NIF vazio nesse caso.',
  },
  pais: {
    titulo: 'país do endereço do tomador',
    descricao:
      'Informe o código ISO de duas letras do país do endereço estrangeiro, em maiúsculas.',
    exemplo: 'PT identifica Portugal.',
    link: producao,
  },
  cidadeExterior: {
    titulo: 'cidade do tomador no exterior',
    descricao: 'Informe o nome da cidade. Use a grafia do endereço do tomador.',
  },
  estadoExterior: {
    titulo: 'estado ou província do tomador',
    descricao:
      'Informe a divisão administrativa que consta no endereço, como estado, província ou região.',
  },
  codigoPostal: {
    titulo: 'código postal no exterior',
    descricao:
      'Use o código postal correspondente ao endereço, no formato utilizado no país.',
  },
  logradouroExterior: {
    titulo: 'logradouro no exterior',
    descricao: 'Informe o nome da via no endereço fiscal do tomador.',
  },
  numeroExterior: {
    titulo: 'número do endereço no exterior',
    descricao:
      'Informe o número ou a identificação da unidade que consta no endereço fiscal.',
  },
  bairroExterior: {
    titulo: 'bairro ou distrito no exterior',
    descricao:
      'Informe o bairro ou distrito do endereço do tomador, conforme o cadastro fiscal.',
  },
  competencia: {
    titulo: 'data de competência',
    descricao:
      'Informe a data a que a prestação do serviço se refere. Ela é usada para verificar as regras fiscais vigentes naquele período.',
    exemplo:
      'Se o serviço foi prestado em 10/06 e a nota só saiu em 12/06, a competência pode ser 10/06 conforme a operação.',
    orientacao:
      'A data de emissão é registrada na transmissão. Confirme a competência com o contador em serviços recorrentes ou emitidos com atraso.',
    link: guia + '#page=22',
  },
  documentoTomador: {
    titulo: 'CPF ou CNPJ do tomador',
    descricao:
      'Identifica quem contratou o serviço. Informe 11 dígitos para CPF ou 14 para CNPJ, sem pontuação.',
    orientacao:
      'Para tomador estrangeiro, use a seção de endereço no exterior. Deixe os dados do tomador vazios somente se a regra fiscal da operação permitir um tomador não identificado.',
  },
  nomeTomador: {
    titulo: 'nome do tomador',
    descricao:
      'Informe o nome completo da pessoa ou a razão social da empresa que contratou o serviço.',
  },
  emailTomador: {
    titulo: 'e-mail do tomador',
    descricao:
      'Informe o endereço do cliente se precisar registrá-lo na nota ou enviar os arquivos fiscais por e-mail.',
    orientacao:
      'O envio manual usa o endereço registrado no XML autorizado em produção.',
  },
  codigoServico: {
    titulo: 'código nacional do serviço',
    descricao:
      'Classifica o serviço prestado na Lista de Serviços Nacional. Informe os seis dígitos do item correspondente, sem pontos.',
    orientacao:
      'Escolha pelo serviço efetivamente prestado. Confira o enquadramento com o contador se houver mais de um item possível.',
    link: producao,
  },
  nbs: {
    titulo: 'código NBS',
    descricao:
      'Identifica o serviço na Nomenclatura Brasileira de Serviços. Informe nove dígitos quando o enquadramento da operação exigir esse código.',
    orientacao:
      'Confira o vínculo entre a NBS e a Lista de Serviços Nacional no Anexo B.',
    link: producao,
  },
  codigoMunicipal: {
    titulo: 'código municipal do serviço',
    descricao:
      'É o complemento que a prefeitura pode usar para detalhar um serviço da lista nacional.',
    orientacao:
      'Se for aplicável, informe os três dígitos do cadastro municipal. Consulte a tabela da prefeitura.',
  },
  localPrestacao: {
    titulo: 'município da prestação',
    descricao:
      'Informe o código IBGE de sete dígitos do local onde o serviço foi prestado.',
    orientacao:
      'O município em que o ISS é devido é determinado pelas regras de incidência aplicáveis ao serviço.',
  },
  valor: {
    titulo: 'valor do serviço',
    descricao:
      'Informe o valor bruto do serviço em reais, com ponto e duas casas decimais.',
    exemplo: '1500.00',
    orientacao: 'Informe descontos, deduções e retenções nos campos próprios.',
  },
  desconto: {
    titulo: 'desconto incondicionado',
    descricao:
      'É o desconto concedido na operação que já vale no momento da emissão e não depende de condição posterior.',
    exemplo: '50.00 representa R$ 50,00 de desconto.',
  },
  deducao: {
    titulo: 'dedução',
    descricao:
      'Informe em reais o valor que pode ser abatido da base de cálculo do ISS quando a regra aplicável permitir.',
    orientacao:
      'A dedução depende do serviço, do município e da documentação que a comprova. Confirme com o contador.',
  },
  aliquota: {
    titulo: 'alíquota de ISS',
    descricao:
      'Informe o percentual de ISS quando os parâmetros municipais e o regime exigirem uma alíquota declarada na DPS.',
    exemplo: 'Use ponto e duas casas decimais para informar o percentual.',
    orientacao:
      'Confira a alíquota aplicável ao serviço e à competência com a prefeitura ou o contador.',
  },
  totalSimples: {
    titulo: 'percentual total do Simples Nacional',
    descricao:
      'Campo para declarar o percentual aproximado dos tributos quando a forma de informação do Simples se aplicar.',
    orientacao: 'Confirme o percentual adequado à competência com o contador.',
  },
  totalFederal: {
    titulo: 'percentual aproximado federal',
    descricao:
      'Informe a estimativa percentual dos tributos federais quando usar a declaração de totais por esfera.',
  },
  totalEstadual: {
    titulo: 'percentual aproximado estadual',
    descricao:
      'Informe a estimativa percentual dos tributos estaduais quando usar a declaração de totais por esfera.',
  },
  totalMunicipal: {
    titulo: 'percentual aproximado municipal',
    descricao:
      'Informe a estimativa percentual dos tributos municipais na declaração de totais por esfera. Confira a estimativa aplicável com o contador.',
  },
  iss: {
    titulo: 'tributação do ISS',
    descricao:
      'Indique como a operação se enquadra no ISS: tributável, imune, exportação de serviço ou não incidência.',
    orientacao:
      'Cada opção tem condições próprias. Um cliente estrangeiro, por si só, não define o enquadramento como exportação.',
    link: guia,
  },
  retencao: {
    titulo: 'retenção do ISS',
    descricao:
      'Indique se o ISS é retido e por quem. A retenção pode atribuir ao tomador ou ao intermediário a responsabilidade pelo recolhimento.',
    orientacao: 'Confirme a regra do município e do serviço antes de escolher.',
  },
  descricao: {
    titulo: 'descrição do serviço',
    descricao:
      'Descreva o que foi prestado, com detalhes suficientes para identificar o serviço no documento fiscal.',
    exemplo:
      'Manutenção preventiva de equipamentos realizada no período contratado.',
  },
  cstPisCofins: {
    titulo: 'CST de PIS e COFINS',
    descricao:
      'Informe o código de situação tributária de dois dígitos aplicável ao PIS e à COFINS da operação. Confirme o enquadramento com o contador.',
  },
  retencaoInss: {
    titulo: 'INSS retido',
    descricao:
      'Informe em reais o valor da contribuição previdenciária retida quando a operação estiver sujeita à retenção.',
  },
  retencaoIrrf: {
    titulo: 'IRRF retido',
    descricao:
      'Informe em reais o valor do Imposto de Renda Retido na Fonte quando houver retenção nesta operação.',
  },
  retencaoCsll: {
    titulo: 'CSLL retida',
    descricao:
      'Informe em reais o valor da Contribuição Social sobre o Lucro Líquido retido quando aplicável.',
  },
  indicadorOperacao: {
    titulo: 'indicador da operação de IBS e CBS',
    descricao:
      'Informe o código de seis dígitos da tabela nacional que identifica a natureza da operação para IBS e CBS.',
    orientacao:
      'Ao declarar esses tributos no Cupuaçu, preencha também o CST e a classificação tributária. Confira a tabela vigente na competência.',
    link: rtc,
  },
  cstIbsCbs: {
    titulo: 'CST de IBS e CBS',
    descricao:
      'É o código de situação tributária de três dígitos que identifica o tratamento aplicável aos dois tributos.',
    orientacao:
      'Confira se o código é compatível com a classificação tributária da operação.',
    link: rtc,
  },
  classificacaoIbsCbs: {
    titulo: 'classificação tributária de IBS e CBS',
    descricao:
      'O código de seis dígitos detalha o tratamento tributário da operação em conjunto com o CST.',
    orientacao:
      'Use a tabela oficial na competência da nota. Confirme o enquadramento de tratamentos especiais, como redução e diferimento, com o contador.',
    link: rtc,
  },
  consumoPessoal: {
    titulo: 'consumo pessoal',
    descricao:
      'Indica se a operação se enquadra como uso ou consumo pessoal para IBS e CBS. Informe junto com os demais códigos do grupo quando aplicável.',
  },
  confirmarNota: {
    titulo: 'confirmação da emissão em produção',
    descricao:
      'Marque depois de revisar os dados. Ao transmitir, uma autorização da SEFIN gera um documento fiscal real.',
  },
  chave: {
    titulo: 'chave de acesso',
    descricao:
      'É o identificador da NFS-e autorizada. Use a chave para consultar a autenticidade do documento no Portal Nacional.',
    link: 'https://www.nfse.gov.br/consultapublica',
  },
  motivo: {
    titulo: 'motivo do cancelamento',
    descricao:
      'Escolha a opção que corresponde ao fato, como erro na emissão ou serviço não prestado.',
    orientacao:
      'O cancelamento é um evento fiscal sujeito à validação da SEFIN e às regras municipais.',
    link: producao,
  },
  justificativa: {
    titulo: 'justificativa do cancelamento',
    descricao:
      'Explique por que a nota deve ser cancelada, com o detalhe necessário para a análise do evento.',
    orientacao: 'Preencha de 15 a 255 caracteres.',
  },
} satisfies Record<string, AjudaCampo>;
