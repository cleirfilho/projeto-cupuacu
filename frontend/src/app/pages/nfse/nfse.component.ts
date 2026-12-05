import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, afterNextRender, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HotToastService } from '@ngxpert/hot-toast';
import { firstValueFrom } from 'rxjs';
import { AjudaCampoComponent } from '../../core/ajuda-campo/ajuda-campo.component';
import { CadastroService, Empresa } from '../cadastro/cadastro.service';
import { AJUDA_NFSE } from './nfse.ajuda';
import {
  Certificado,
  ConfigNfse,
  Documento,
  Fiscal,
  Indicador,
  NfseApi,
  Nota,
  Transmissao,
  mensagemNfse,
} from './nfse.api';

const fiscalInicial: Fiscal = {
  habilitada: false,
  producao: false,
  municipio: '',
  inscricaoMunicipal: '',
  serie: '',
  simples: '',
  apuracao: '',
  regime: '',
};
type Tela =
  | 'notas'
  | 'emissao'
  | 'simulacao'
  | 'configuracoes'
  | 'certificados'
  | 'transmissoes';
type TipoReferencia = 'tomadores' | 'servicos';
interface Referencia {
  id: number;
  nome: string;
  dados: Partial<Nota>;
}
interface DocumentoAdn {
  nsu: number;
  chave: string;
  tipo: string;
}

@Component({
  selector: 'app-nfse',
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    NgTemplateOutlet,
    AjudaCampoComponent,
  ],
  templateUrl: './nfse.component.html',
})
export class NfseComponent {
  private readonly api = inject(NfseApi);
  private readonly cadastro = inject(CadastroService);
  private readonly toast = inject(HotToastService);
  protected readonly ocupado = signal(false);
  protected readonly empresas = signal<Empresa[]>([]);
  protected readonly config = signal<ConfigNfse | null>(null);
  protected readonly notas = signal<Documento[]>([]);
  protected readonly indicadores = signal<Indicador[]>([]);
  protected readonly certificados = signal<Certificado[]>([]);
  protected readonly transmissoes = signal<Transmissao[]>([]);
  protected readonly avisos = signal<{ id: number; mensagem: string }[]>([]);
  protected readonly documentosAdn = signal<DocumentoAdn[]>([]);
  protected adnHomologacao = true;
  protected readonly detalhe = signal<Documento | null>(null);
  protected readonly tela = signal<Tela>('notas');
  protected readonly erro = signal('');
  protected readonly xmlPrevia = signal('');
  protected readonly referencias = signal<Record<TipoReferencia, Referencia[]>>(
    { tomadores: [], servicos: [] },
  );
  protected nomeReferencia = '';
  protected admin = false;
  protected empresa = 0;
  protected pagina = 1;
  protected filtroAmbiente = '';
  protected filtroEstado = '';
  protected filtros = {
    busca: '',
    emissaoDesde: '',
    emissaoAte: '',
    competenciaDesde: '',
    competenciaAte: '',
    ator: '',
  };
  protected fiscal = { ...fiscalInicial };
  protected confirmarProducao = false;
  protected confirmarNota = false;
  protected senha = '';
  protected nota = this.novaNota();
  protected justificativa = '';
  protected motivo = '1';
  protected substituicao: Documento | null = null;
  protected motivoSubstituicao = '';
  protected readonly ajudas = AJUDA_NFSE;
  protected readonly camposNota: {
    nome: Extract<keyof Nota, keyof typeof AJUDA_NFSE>;
    rotulo: string;
    max: number;
    obrigatorio?: boolean;
  }[] = [
    { nome: 'documentoTomador', rotulo: 'CPF ou CNPJ do tomador', max: 14 },
    { nome: 'nomeTomador', rotulo: 'Nome do tomador', max: 150 },
    { nome: 'emailTomador', rotulo: 'E-mail do tomador', max: 100 },
    {
      nome: 'codigoServico',
      rotulo: 'Código nacional do serviço',
      max: 6,
      obrigatorio: true,
    },
    { nome: 'nbs', rotulo: 'Código NBS', max: 9 },
    { nome: 'codigoMunicipal', rotulo: 'Código municipal do serviço', max: 3 },
    {
      nome: 'localPrestacao',
      rotulo: 'Município da prestação (IBGE)',
      max: 7,
      obrigatorio: true,
    },
    {
      nome: 'valor',
      rotulo: 'Valor do serviço em reais (0.00)',
      max: 15,
      obrigatorio: true,
    },
    { nome: 'desconto', rotulo: 'Desconto incondicionado (0.00)', max: 15 },
    { nome: 'deducao', rotulo: 'Dedução (0.00)', max: 15 },
    { nome: 'aliquota', rotulo: 'Alíquota de ISS (%)', max: 5 },
    { nome: 'totalSimples', rotulo: 'Percentual total do Simples', max: 5 },
    { nome: 'totalFederal', rotulo: 'Percentual total federal', max: 5 },
    { nome: 'totalEstadual', rotulo: 'Percentual total estadual', max: 5 },
    { nome: 'totalMunicipal', rotulo: 'Percentual total municipal', max: 5 },
  ];
  protected readonly camposTributos: typeof this.camposNota = [
    { nome: 'cstPisCofins', rotulo: 'CST PIS/COFINS', max: 2 },
    { nome: 'retencaoInss', rotulo: 'INSS retido (0.00)', max: 15 },
    { nome: 'retencaoIrrf', rotulo: 'IRRF retido (0.00)', max: 15 },
    { nome: 'retencaoCsll', rotulo: 'CSLL retida (0.00)', max: 15 },
    {
      nome: 'indicadorOperacao',
      rotulo: 'Indicador da operação IBS/CBS',
      max: 6,
    },
    { nome: 'cstIbsCbs', rotulo: 'CST IBS/CBS', max: 3 },
    { nome: 'classificacaoIbsCbs', rotulo: 'Classificação IBS/CBS', max: 6 },
  ];

  protected contextoAjuda(campo: keyof typeof AJUDA_NFSE) {
    switch (campo) {
      case 'competencia':
        return this.substituicao
          ? 'Na substituição, confira a competência da nota original e as restrições aplicáveis antes de alterá-la.'
          : '';
      case 'documentoTomador':
        return this.nota.paisTomador
          ? 'Você informou um país na seção de dados no exterior. Use a identificação estrangeira e deixe CPF/CNPJ em branco.'
          : '';
      case 'aliquota':
        return this.nota.retencao === '2' || this.nota.retencao === '3'
          ? 'Há retenção selecionada. Confira se a alíquota deve ser informada nesta operação.'
          : '';
      case 'iss':
        return this.nota.iss === '3'
          ? 'Você selecionou exportação. Confirme se o resultado do serviço ocorre no exterior antes de transmitir.'
          : '';
      case 'retencao':
        return this.nota.retencao === '3'
          ? 'Você selecionou retenção pelo intermediário. Confira se essa responsabilidade se aplica à operação.'
          : '';
      default:
        return '';
    }
  }

  constructor() {
    afterNextRender(
      () =>
        void this.executar(async () => {
          const [empresas, conta] = await Promise.all([
            this.api.pedir<Empresa[]>('empresas'),
            firstValueFrom(this.cadastro.conta()),
          ]);
          this.empresas.set(empresas);
          this.admin = conta.role === 'ADMIN';
          this.empresa = this.admin ? 0 : (empresas[0]?.id ?? 0);
          if (this.empresa || this.admin) await this.carregarEmpresa();
        }),
    );
  }

  private novaNota(): Nota {
    return {
      operacao: '',
      competencia: '',
      codigoServico: '',
      nbs: '',
      descricao: '',
      localPrestacao: '',
      valor: '',
      documentoTomador: '',
      nomeTomador: '',
      emailTomador: '',
      nifTomador: '',
      semNifTomador: '',
      paisTomador: '',
      cidadeTomador: '',
      estadoTomador: '',
      codigoPostalTomador: '',
      logradouroTomador: '',
      numeroTomador: '',
      bairroTomador: '',
      iss: '',
      retencao: '',
      aliquota: '',
      totalSimples: '',
      totalFederal: '',
      totalEstadual: '',
      totalMunicipal: '',
      codigoMunicipal: '',
      indicadorOperacao: '',
      cstIbsCbs: '',
      classificacaoIbsCbs: '',
      consumoPessoal: '',
      desconto: '',
      deducao: '',
      cstPisCofins: '',
      retencaoInss: '',
      retencaoIrrf: '',
      retencaoCsll: '',
    };
  }

  private async executar(acao: () => Promise<unknown>) {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await acao();
    } catch (e) {
      const mensagem = await mensagemNfse(e);
      this.erro.set(mensagem);
      this.toast.error(mensagem);
    } finally {
      this.ocupado.set(false);
    }
  }

  private async carregarEmpresa() {
    this.config.set(null);
    this.notas.set([]);
    this.indicadores.set([]);
    this.certificados.set([]);
    this.transmissoes.set([]);
    this.avisos.set([]);
    this.documentosAdn.set([]);
    this.referencias.set({ tomadores: [], servicos: [] });
    this.detalhe.set(null);
    this.pagina = 1;
    this.config.set(
      this.empresa
        ? await this.api.pedir<ConfigNfse>(this.empresa + '/configuracoes')
        : { ambiente: 'restrita', podeEmitir: false, habilitada: false },
    );
    this.fiscal = { ...fiscalInicial, ...this.config()?.fiscal };
    this.nota = this.novaNota();
    this.tela.set('notas');
    await this.carregarNotas();
  }

  protected trocarEmpresa() {
    void this.executar(() => this.carregarEmpresa());
  }

  protected abrir(tela: Tela) {
    this.tela.set(tela);
    this.detalhe.set(null);
    this.xmlPrevia.set('');
    this.confirmarNota = false;
    this.substituicao = null;
    if (tela === 'emissao' || tela === 'simulacao') {
      this.nota = this.novaNota();
      this.nomeReferencia = '';
      void this.executar(async () => {
        const [tomadores, servicos] = await Promise.all([
          this.api.pedir<Referencia[]>(this.empresa + '/referencias/tomadores'),
          this.api.pedir<Referencia[]>(this.empresa + '/referencias/servicos'),
        ]);
        this.referencias.set({ tomadores, servicos });
      });
    }
    if (tela === 'notas') void this.executar(() => this.carregarNotas());
    if (tela === 'certificados')
      void this.executar(async () =>
        this.certificados.set(
          await this.api.pedir<Certificado[]>(this.empresa + '/certificados'),
        ),
      );
    if (tela === 'transmissoes')
      void this.executar(async () =>
        this.transmissoes.set(
          await this.api.pedir<Transmissao[]>(this.empresa + '/transmissoes'),
        ),
      );
  }

  protected paginar(pagina = 1) {
    this.pagina = pagina;
    void this.executar(() => this.carregarNotas());
  }

  private async carregarNotas() {
    const query = new URLSearchParams({ pagina: String(this.pagina) });
    if (this.filtroAmbiente) query.set('ambiente', this.filtroAmbiente);
    if (this.filtroEstado) query.set('estado', this.filtroEstado);
    for (const [campo, valor] of Object.entries(this.filtros)) {
      if (valor.trim()) query.set(campo, valor.trim());
    }
    const [notas, indicadores, avisos] = await Promise.all([
      this.api.pedir<Documento[]>(this.empresa + '/documentos?' + query),
      this.api.pedir<Indicador[]>(this.empresa + '/dashboard'),
      this.empresa
        ? this.api.pedir<{ id: number; mensagem: string }[]>(
            this.empresa + '/avisos',
          )
        : [],
    ]);
    this.notas.set(notas);
    this.indicadores.set(indicadores);
    this.avisos.set(avisos);
  }

  protected consultarAdn(sincronizar = false) {
    void this.executar(async () => {
      const query = '?homologacao=' + this.adnHomologacao;
      if (sincronizar)
        await this.api.pedir(this.empresa + '/adn/sincronizar' + query, 'POST');
      this.documentosAdn.set(
        await this.api.pedir<DocumentoAdn[]>(this.empresa + '/adn' + query),
      );
      if (sincronizar) this.toast.success('Consulta ao ADN concluída.');
    });
  }

  protected get faturamento() {
    return (
      this.indicadores().reduce(
        (total, linha) => total + linha.faturamentoCentavos,
        0,
      ) / 100
    );
  }

  protected total(estado: string) {
    return this.indicadores()
      .filter((linha) => linha.estado === estado)
      .reduce((total, linha) => total + linha.total, 0);
  }

  protected get meses() {
    const autorizadas = this.indicadores()
      .filter(
        (linha) =>
          linha.ambiente === 'producao' && linha.estado === 'AUTORIZADA',
      )
      .slice(0, 12);
    const teto = Math.max(
      1,
      ...autorizadas.map((linha) => linha.faturamentoCentavos),
    );
    return autorizadas
      .map((linha) => ({
        ...linha,
        proporcao: linha.faturamentoCentavos / teto,
      }))
      .reverse();
  }

  protected vencimento(validade: string) {
    const dias = Math.ceil((Date.parse(validade) - Date.now()) / 86400000);
    if (dias <= 0) return 'Vencido';
    if (dias <= 30) return 'Vence em ' + dias + (dias === 1 ? ' dia' : ' dias');
    return '';
  }

  protected salvarFiscal() {
    void this.executar(async () => {
      const dados = {
        ...this.fiscal,
        confirmarProducao: this.confirmarProducao,
      };
      this.config.set(
        await this.api.pedir<ConfigNfse>(
          this.empresa + '/configuracoes',
          'PATCH',
          this.semVazios(dados),
        ),
      );
      this.confirmarProducao = false;
      this.toast.success('Configurações fiscais salvas.');
    });
  }

  protected salvarCertificado(input: HTMLInputElement) {
    const arquivo = input.files?.[0];
    if (!arquivo) return;
    void this.executar(async () => {
      const form = new FormData();
      form.set('arquivo', arquivo);
      form.set('senha', this.senha);
      this.senha = '';
      this.certificados.set(
        await this.api.pedir<Certificado[]>(
          this.empresa + '/certificados',
          'POST',
          form,
        ),
      );
      input.value = '';
      this.toast.success('Certificado vinculado à empresa.');
    });
  }

  protected acaoCertificado(teste: boolean) {
    void this.executar(async () => {
      await this.api.pedir(
        this.empresa + (teste ? '/certificados/testar' : '/certificados/ativo'),
        teste ? 'POST' : 'DELETE',
      );
      if (!teste)
        this.certificados.set(
          await this.api.pedir<Certificado[]>(this.empresa + '/certificados'),
        );
      this.toast.success(
        teste
          ? 'Conexão com produção restrita confirmada.'
          : 'Certificado desativado.',
      );
    });
  }

  protected submeter(acao: 'rascunhos' | 'validar' | 'transmitir') {
    void this.executar(async () => {
      const simulacao = this.tela() === 'simulacao';
      this.nota.operacao ||= crypto.randomUUID();
      const dados = this.semVazios(
        acao === 'rascunhos'
          ? this.nota
          : { ...this.nota, confirmarProducao: this.confirmarNota },
      );
      if (acao === 'validar') {
        const previa = await this.api.pedir<{ xml: string }>(
          this.empresa + '/validar?simular=' + simulacao,
          'POST',
          dados,
        );
        this.xmlPrevia.set(previa.xml);
        this.toast.success('DPS validada localmente.');
        return;
      }
      const operacao =
        acao === 'transmitir' ? (simulacao ? 'simular' : 'emitir') : acao;
      const resultado = this.substituicao
        ? await this.api.pedir<Documento>(
            this.empresa +
              '/documentos/' +
              this.substituicao.id +
              '/substituir',
            'POST',
            { ...dados, motivoSubstituicao: this.motivoSubstituicao },
          )
        : await this.api.pedir<Documento>(
            this.empresa + '/' + operacao,
            'POST',
            dados,
          );
      this.tela.set('notas');
      this.detalhe.set(resultado);
      this.confirmarNota = false;
      if (
        resultado.estado === 'AUTORIZADA' ||
        resultado.estado === 'RASCUNHO'
      ) {
        this.toast.success(
          resultado.estado === 'AUTORIZADA'
            ? 'NFS-e autorizada pela SEFIN.'
            : 'Rascunho salvo.',
        );
      }
      await this.carregarNotas();
    });
  }

  private semVazios(dados: object) {
    return Object.fromEntries(
      Object.entries(dados).filter(([, valor]) => valor !== ''),
    );
  }

  protected usarReferencia(tipo: TipoReferencia, id: string) {
    const referencia = this.referencias()[tipo].find(
      (item) => String(item.id) === id,
    );
    if (!referencia) return;
    if (tipo === 'tomadores') {
      Object.assign(this.nota, {
        nomeTomador: '',
        emailTomador: '',
        documentoTomador: '',
        nifTomador: '',
        semNifTomador: '',
        paisTomador: '',
        cidadeTomador: '',
        estadoTomador: '',
        codigoPostalTomador: '',
        logradouroTomador: '',
        numeroTomador: '',
        bairroTomador: '',
      });
    } else {
      Object.assign(this.nota, {
        codigoMunicipal: '',
        nbs: '',
        localPrestacao: '',
      });
    }
    this.nota = { ...this.nota, ...referencia.dados };
  }

  protected salvarReferencia(tipo: TipoReferencia) {
    void this.executar(async () => {
      const dados = { ...this.nota, operacao: '' };
      const lista = await this.api.pedir<Referencia[]>(
        this.empresa + '/referencias/' + tipo,
        'POST',
        this.semVazios({ ...dados, nome: this.nomeReferencia.trim() }),
      );
      this.referencias.update((refs) => ({ ...refs, [tipo]: lista }));
      this.nomeReferencia = '';
      this.toast.success('Cadastro salvo para a empresa.');
    });
  }

  protected exibir(nota: Documento) {
    void this.executar(async () =>
      this.detalhe.set(
        await this.api.pedir<Documento>(
          nota.empresa + '/documentos/' + nota.id,
        ),
      ),
    );
  }

  protected editar(dados: Nota) {
    this.abrir('emissao');
    this.nota = { ...this.novaNota(), ...dados };
  }

  protected iniciarSubstituicao(documento: Documento) {
    if (!documento.dados) return;
    this.editar(documento.dados);
    this.nota.operacao = '';
    this.substituicao = documento;
    this.motivoSubstituicao = '';
  }

  protected get ambienteFormulario() {
    return this.tela() === 'simulacao'
      ? 'restrita'
      : (this.substituicao?.ambiente ?? this.config()?.ambiente);
  }

  protected situacao(id: number, cancelar = false) {
    const body = cancelar
      ? { motivo: this.motivo, justificativa: this.justificativa.trim() }
      : undefined;
    void this.executar(async () => {
      this.detalhe.set(
        await this.api.pedir<Documento>(
          this.empresa +
            '/documentos/' +
            id +
            (cancelar ? '/cancelar' : '/consultar'),
          'POST',
          body,
        ),
      );
      this.justificativa = '';
      await this.carregarNotas();
    });
  }

  protected rejeicoes(erro: string) {
    return JSON.parse(erro) as { codigo: string; descricao: string }[];
  }

  protected baixar(nota: Documento, formato: 'xml' | 'pdf' = 'xml') {
    void this.executar(async () => {
      const blob = await this.api.baixar(
        nota.empresa + '/documentos/' + nota.id + '/' + formato,
      );
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = (nota.chave ?? nota.id) + '.' + formato;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    });
  }

  protected enviarEmail(nota: Documento) {
    void this.executar(async () => {
      await this.api.pedir(
        nota.empresa + '/documentos/' + nota.id + '/enviar-email',
        'POST',
      );
      this.toast.success('Nota enviada ao e-mail do tomador.');
    });
  }
}
