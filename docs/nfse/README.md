# Emissão de NFS-e Nacional

O menu **Notas fiscais** fica em `/admin/notas-fiscais`. O backend transmite à SEFIN Nacional via mTLS e usa o ADN para consultar a adesão do município. O DANFSe é gerado localmente pela API já prevista no Dev Container.

## Configuração e primeira transmissão em homologação

1. Gere a chave com `openssl rand -hex 32` e salve-a como `NFSE_ENCRYPTION_KEY` no gerenciador de segredos ou no ambiente do backend. Preserve a chave junto com o procedimento seguro de restauração do banco. Ela é necessária para abrir certificados armazenados.
2. Inicie o backend. A migração `CreateNfse1796486700000` roda na inicialização. Para gerar o DANFSe, configure `RTC_DANFSE_URL` com o endereço do gerador interno. Veja o [guia das APIs RTC](../devcontainer-rtc.md).
3. Como administrador, selecione uma empresa ativa. Em **Configurações fiscais**, informe o código IBGE, a inscrição municipal quando aplicável, o regime, a opção pelo Simples e uma série de DPS ainda sem uso pelo emissor no ambiente. O sistema inicia uma sequência por empresa, ambiente e série.
4. Em **Certificados digitais**, vincule o A1 do CNPJ exato da empresa e teste a conexão em homologação. O teste consulta parâmetros do ADN e não emite nota.
5. Abra **Simulador de NFS-e**. Preencha os códigos, valores e dados do tomador aplicáveis. **Validar DPS localmente** mostra o XML de prévia com número ilustrativo. **Transmitir em homologação** reserva uma DPS, assina e envia ao serviço oficial de produção restrita.
6. Confira a situação e baixe o XML ou DANFSe. Se o resultado ficar indefinido, use **Consultar situação na SEFIN**. A aplicação consulta a mesma DPS no ambiente original e não dispara outra emissão automaticamente.

## Produção e permissões

Produção começa desativada. Depois dos testes autorizados em homologação e da conferência da série, selecione **Habilitar produção** e confirme na configuração fiscal da empresa. A operação exige certificado válido e consulta ao convênio municipal. A transmissão de uma nota real exige confirmação separada. Simulações de administradores sempre usam produção restrita, inclusive para empresas habilitadas em produção.

| Papel efetivo                  | Acesso fiscal                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Administrador da plataforma    | Consolidado, configuração, certificados, simulação, transmissões e operações em empresas autorizadas |
| Administrador do vínculo ativo | Consulta, rascunho, emissão, cancelamento e substituição para a própria empresa                      |
| Membro do vínculo ativo        | Consulta e download da própria empresa                                                               |

O backend reaproveita a autorização do cadastro de empresas em cada operação. O modo de emissão, a identidade do prestador, a sequência e o ambiente efetivo são definidos no servidor. Cancelamento, recuperação e substituição usam o ambiente original. Os indicadores financeiros excluem ambientes de teste, estados pendentes, cancelamentos e substituições.

## Persistência e recuperação

`nfse_config` guarda o perfil por empresa. `nfse_certificados` mantém metadados e a versão ativa do A1, cifrada com AES-256-GCM e vinculada criptograficamente ao ID da empresa. Substituir ou desativar remove o envelope da versão anterior, preservando seu histórico. A senha e a chave privada não saem da API.

`nfse_documentos` guarda os campos fiscais, DPS assinada e XML autorizado. `nfse_sequencias` reserva numeração em transação. `nfse_auditoria` mantém ator, operação, situação, documento, HTTP e duração quando disponíveis. A chave idempotente de uma tentativa é a UUID `operacao` no corpo da solicitação. Reutilize a mesma UUID ao consultar ou repetir a chamada após uma falha de rede. Solicitações concorrentes com essa UUID compartilham uma única reserva e não repetem o POST fiscal. Para resultado indeterminado, mantenha a tentativa e consulte a DPS antes de abrir outra.

```mermaid
stateDiagram-v2
    [*] --> RASCUNHO
    RASCUNHO --> TRANSMITINDO: DPS assinada e persistida
    TRANSMITINDO --> AUTORIZADA: SEFIN devolve XML
    TRANSMITINDO --> REJEITADA: rejeição explícita
    TRANSMITINDO --> AGUARDANDO_CONFIRMACAO: resposta inconclusiva
    AGUARDANDO_CONFIRMACAO --> AUTORIZADA: consulta por DPS
    AUTORIZADA --> CANCELAMENTO_PENDENTE: envio de evento
    CANCELAMENTO_PENDENTE --> CANCELADA: evento confirmado
    CANCELAMENTO_PENDENTE --> AUTORIZADA: evento rejeitado
    AUTORIZADA --> SUBSTITUIDA: nova DPS autorizada
```

## REST e Swagger

```mermaid
sequenceDiagram
    actor U as Usuário autorizado
    participant B as API Cupuaçu
    participant S as SQLite
    participant N as SEFIN Nacional
    U->>B: Enviar dados e UUID
    B->>S: Reservar número e gravar DPS assinada em transação
    B->>N: Transmitir DPS por mTLS
    alt Autorização
        N-->>B: XML autorizado
        B->>S: Gravar XML e chave no mesmo ambiente
    else Resultado incerto
        B->>S: Registrar confirmação pendente
        U->>B: Consultar situação
        B->>N: Consultar pelo identificador da DPS
    end
```

Todos os caminhos usam `/api/nfse`. Consulte o Swagger do projeto em `/api/docs`.

| Operação                           | Rotas                                                                                                                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empresas, indicadores e documentos | `GET /empresas`, `GET /:empresa/dashboard`, `GET /:empresa/documentos`                                                                                                            |
| Leitura e cópia da nota            | `GET /:empresa/documentos/:id`, `GET /:empresa/documentos/:id/xml`, `GET /:empresa/documentos/:id/pdf`                                                                            |
| DPS e emissão                      | `POST /:empresa/rascunhos`, `POST /:empresa/validar`, `POST /:empresa/emitir`, `POST /:empresa/simular`                                                                           |
| Controle de situação               | `POST /:empresa/documentos/:id/consultar`, `POST /:empresa/documentos/:id/cancelar`, `POST /:empresa/documentos/:id/substituir`                                                   |
| Configuração e administração       | `GET/PATCH /:empresa/configuracoes`, `GET/POST /:empresa/certificados`, `POST /:empresa/certificados/testar`, `DELETE /:empresa/certificados/ativo`, `GET /:empresa/transmissoes` |

O valor `0` representa todas as empresas exclusivamente para o administrador nas rotas de indicadores e lista. A lista pagina de 25 em 25 e aceita ambiente, situação, busca textual, períodos de emissão e competência e identificador do usuário emissor. O upload do A1 aceita multipart com `arquivo` e `senha`, com limite de 256 KiB para o arquivo.

`GET/POST /:empresa/referencias/:tipo` mantém os cadastros reutilizáveis de `tomadores` e `servicos`. `DELETE /:empresa/referencias/:tipo/:id` remove um cadastro reutilizável. O XML autorizado, o DANFSe e o histórico fiscal de notas emitidas permanecem disponíveis.

`GET /:empresa/documentos/:id/eventos` lista os eventos registrados. `POST /:empresa/documentos/:id/enviar-email` envia manualmente XML e PDF somente para o endereço do tomador contido no XML autorizado em produção, usando o SMTP do Cupuaçu. `GET /:empresa/avisos` lista avisos fiscais internos e sinaliza certificado vencido ou com até 30 dias de vigência.

O administrador pode solicitar o próximo lote em `POST /:empresa/adn/sincronizar` e listar os metadados armazenados em `GET /:empresa/adn`. `homologacao=true` seleciona produção restrita. A sincronização armazena o cursor por empresa e ambiente e conserva apenas documentos vinculados ao CNPJ do certificado. Os documentos distribuídos ficam fora do faturamento da emissão própria.

## Leiautes e dependências

```mermaid
erDiagram
    empresas ||--o| nfse_config : configura
    empresas ||--o{ nfse_certificados : vincula
    empresas ||--o{ nfse_documentos : emite
    empresas ||--o{ nfse_sequencias : numera
    empresas ||--o{ nfse_referencias : cadastra
    empresas ||--o{ nfse_adn_cursor : sincroniza
    empresas ||--o{ nfse_adn_documentos : recebe
    users ||--o{ nfse_documentos : opera
    users ||--o{ nfse_avisos : recebe
    nfse_documentos ||--o{ nfse_auditoria : gera
```

- O SDK MIT [useinvio/nfse-sdk](https://github.com/useinvio/nfse-sdk) está fixado em 3.3.1 para geração base da DPS, XMLDSIG, GZIP/Base64, mTLS, eventos e consultas. Seu XSD embutido é anterior ao publicado em novembro para homologação. O Cupuaçu valida localmente os XSD por ambiente com `libxml2-wasm` e configura a finalidade regular e o indicador de destinatário no XML de produção restrita.
- Os XSD originais ficam em `backend/src/assets/nfse`. Fontes: [Produção, pacote de 09/02/2026](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/esquemas-xsd-v1.01-20260209.zip) e [Produção restrita, pacote de 24/11/2026](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/producao-restrita/esquemas-xsd-producao-restrita-20261124.zip). SHA-256 dos pacotes, respectivamente, `e7935cbd9470527c6cc32984c1b2263e614183bf0139ce2733eaaed2de9a8072` e `1ca83c1a7929f6d5684c9a17700fe3d3a375e4ea12b7ccb832bfc369768902c0`. Para atualizar, substitua o conjunto do ambiente correspondente, confira as mudanças nos DTOs e rode os testes HTTP antes da implantação. `NFSE_XSD_PRODUCAO_DIR` e `NFSE_XSD_RESTRITA_DIR` permitem apontar para cópias oficiais mantidas pelo operador.
- Foram consultados também o [manual da SEFIN](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-emissor-publico-api-sistema-nacional-nfs-e-v1-2-out2025.pdf/view), o [guia do ADN](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-api-adn-snnfse-v1.1-20261103.pdf/view), o [catálogo de APIs](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao), a [FAQ oficial](https://www.gov.br/nfse/pt-br/perguntas-frequentes/teste-do-perguntas), o [nfse-php](https://github.com/nfse-nacional/nfse-php) e o [nfse-node](https://github.com/invoyx/nfse-node). Para PDF, o projeto reaproveita o gerador local da [Receita Federal](https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse), conforme a [NT 008](https://www.gov.br/nfse/pt-br/noticias/danfse-novos-ajustes-de-leiaute-e-prorrogacao).
- O upload usa o interceptor existente no Nest. O adaptador `@nestjs/platform-express` 11.2.11 inclui Multer 2.5.0, posterior às versões afetadas pelo [aviso de segurança](https://github.com/advisories/GHSA-q7qp-rjg7-q26m).

## Validação e cobertura da entrega

O fluxo de instalação do repositório usa `npm ci` na raiz. Se a implantação consumir apenas `dist/backend`, a versão do Nx deste projeto pode omitir uma entrada transitiva de `content-type` no lockfile reduzido. Nesse caso, dentro do artefato execute `npm install --package-lock-only --ignore-scripts --no-audit` antes de `npm ci`. Isso preserva o lockfile versionado na raiz.

`npx nx test backend --runInBand --testPathPatterns=nfse.spec.ts` usa banco isolado, A1 fictício, assinatura, GZIP e XSD reais e transporte SEFIN isolado. A migração é aplicada na inicialização de cada base de teste. Transmissão real depende de certificado e empresa elegíveis e só deve ser testada em produção restrita.

O fluxo atual cobre a emissão regular e a declaração básica de IBS/CBS. O formulário aceita identificação e endereço do tomador estrangeiro. Operações especiais de comércio exterior e cálculos completos via APIs RTC ainda exigem implementação adicional. A entrega automática de notificações por SMTP e Web Push permanece pendente. A configuração do certificado exige CNPJ exato. A representação por matriz, filial ou procuração precisa de validação separada. Os hosts da SEFIN e do ADN seguem os endereços fixos do SDK e a validação TLS permanece ativa.
