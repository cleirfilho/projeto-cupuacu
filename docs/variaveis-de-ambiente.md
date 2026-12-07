# Variáveis de ambiente

O [`.env.example`](../.env.example) serve de modelo para desenvolvimento. Em
homologação e produção, configure `NODE_ENV=production`, a origem HTTPS e dois
segredos JWT distintos. Use o painel de variáveis do serviço no Railway.
Mantenha um volume de dados e segredos próprios em cada ambiente.

## Aplicação, autenticação e dados

| Variável                                   | Consumidor                                                     | Configuração                                                                                                                                                 |
| ------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                                 | NestJS, TypeORM, inicialização unificada e Node                | `development` no Dev Container e `production` no deploy.                                                                                                     |
| `exibir_manutencao`                        | Servidor do frontend                                           | Opcional. Use `true` com `NODE_ENV=production` para substituir as páginas por um aviso com HTTP `503`. Use `false` ou remova a variável para voltar ao site. |
| `PORT`                                     | NestJS e Angular SSR                                           | Railway fornece a porta. Padrão `3000` no backend e no serviço unificado, `4000` no SSR independente. O alvo Nx do frontend usa `4200`.                      |
| `APP_PUBLIC_ORIGIN`                        | SSR, CORS de produção, recuperação de senha, convites e avisos | URL HTTPS pública por ambiente. Use a origem, sem caminho.                                                                                                   |
| `APP_TIME_ZONE`                            | Agenda, vencimentos e avisos de tarefas                        | Identificador IANA, padrão `America/Sao_Paulo`.                                                                                                              |
| `CORS_ORIGINS`                             | NestJS                                                         | Opcional, lista de origens separadas por vírgulas. Em produção, a ausência permite a origem de `APP_PUBLIC_ORIGIN`, quando configurada.                      |
| `SWAGGER_ENABLED`, `SWAGGER_PATH`          | NestJS                                                         | Swagger ativo por padrão fora de produção. Use `true` para ativar em produção. O caminho padrão sob `/api` é `docs`.                                         |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`         | Autenticação e validação de tokens                             | Obrigatórios e distintos com `NODE_ENV=production`. Gere cada segredo com `openssl rand -hex 32`.                                                            |
| `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Autenticação                                                   | Opcional. Prazos padrão `15m` para acesso e `7d` para renovação.                                                                                             |
| `ADMIN_INITIAL_PASSWORD`                   | Criação da primeira conta administrativa                       | Defina em banco novo. O modo de desenvolvimento tem uma senha local de teste.                                                                                |
| `STORAGE_PATH`                             | SQLite e mídia do blog                                         | `storage/` por padrão. No Railway, aponte para o caminho do volume montado.                                                                                  |
| `DATABASE_PATH`                            | TypeORM                                                        | Sobrescreve o banco em `storage/database/cupuacu.sqlite`. Mantenha o valor de uma instalação existente até migrar a base.                                    |
| `BLOG_MEDIA_PATH`                          | Serviço de mídia do blog                                       | Sobrescreve `storage/media/blog`. A API reconhece o diretório legado junto ao banco.                                                                         |
| `BLOG_VIEW_SECRET`                         | Assinaturas de mídia e métricas do blog                        | Opcional, usa `JWT_SECRET` por padrão.                                                                                                                       |
| `BLOG_TRUST_PROXY_HOPS`                    | Express no NestJS                                              | Opcional, padrão `0`. Informe o número de proxies confiáveis quando necessário.                                                                              |
| `BLOG_SITE_URL`                            | SSR e fallback de convites e recuperação de senha              | Sobrescrita compatível com instalações existentes. Use `APP_PUBLIC_ORIGIN` para definir a origem comum.                                                      |
| `BLOG_API_ORIGIN`                          | SSR independente                                               | Padrão `http://127.0.0.1:3000`. O serviço unificado calcula o endereço interno pela porta do NestJS.                                                         |

Para alternar o modo de manutenção, ajuste `exibir_manutencao` nas variáveis do
serviço do ambiente desejado e aplique a alteração no Railway. A API continua
atendendo ao healthcheck em `/api/blog/posts`.

## Integrações

As configurações abaixo são necessárias somente para os recursos que usam cada
integração. As credenciais são lidas no servidor.

| Variável                                                                                    | Consumidor                                                         | Configuração                                                                                                                      |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_PORT`                                          | Contato, convites, recuperação, avisos de tarefas e envio de NFS-e | Credenciais do relay SMTP. Porta padrão `587`. Na porta `465`, o cliente usa TLS direto.                                          |
| `CONTACT_FROM`, `CONTACT_TO`, `INVITE_FROM`                                                 | Fluxos de e-mail                                                   | Remetente autorizado, destinatário do formulário e remetente opcional de convites. O último usa `CONTACT_FROM` por padrão.        |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                    | Web Push                                                           | Duas chaves do mesmo par e um contato `mailto:` válido. A API entrega somente a chave pública ao navegador.                       |
| `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_REDIRECT_URI`, `INSTAGRAM_TOKEN_KEY` | Login e sincronização do Instagram                                 | Credenciais da Meta, callback HTTPS exato e chave de criptografia em hexadecimal. Consulte o [guia do Instagram](instagram.md).   |
| `INSTAGRAM_GRAPH_VERSION`                                                                   | Consultas à API do Instagram                                       | Opcional, padrão `v27.0`.                                                                                                         |
| `NFSE_ENCRYPTION_KEY`                                                                       | Certificados digitais A1                                           | Chave de 32 bytes em hexadecimal. Preserve a chave com o procedimento de restauração. Consulte o [guia de NFS-e](nfse/README.md). |
| `RTC_DANFSE_URL`                                                                            | Geração de PDF da NFS-e                                            | URL interna do gerador. O Dev Container fornece a URL pelo Compose.                                                               |
| `NFSE_XSD_PRODUCAO_DIR`, `NFSE_XSD_RESTRITA_DIR`                                            | Validação de leiaute da NFS-e                                      | Sobrescritas opcionais dos esquemas empacotados para cada ambiente fiscal.                                                        |

## Ferramentas e serviços locais

- As opções `RAILPACK_NODE_VERSION`, `RAILPACK_NODE_NPM_INSTALL` e `NX_NO_CLOUD` são usadas no build descrito no [README](../README.md#deploy-no-railway).
- O alvo `serve` do Angular usa `4200`. O `frontend/.env.serve` deixa `PORT` vazia para usar a porta do alvo. Mantenha `PORT` fora do ambiente compartilhado de `start:dev`, pois o Angular dá prioridade a essa variável. O `pm_id` é fornecido pelo PM2 no SSR independente.
- O [Compose](../.devcontainer/docker-compose.yml) define os endereços e os parâmetros de build das imagens RTC/DANFSe. `RTC_REGIME_REGULAR_HOST_PORT` ajusta a publicação da porta do Regime Regular no host. `SERVER_PORT`, `LOG_LEVEL`, `OTEL_SDK_DISABLED` e `SPRING_PROFILES_ACTIVE` pertencem às imagens auxiliares.
- As antigas `RTC_REGIME_REGULAR_URL` e `RTC_SIMPLES_NACIONAL_URL` são dispensáveis na aplicação. O script de verificação resolve os dois serviços pelos nomes do Compose.
- Use arquivos locais ignorados pelo Git ou o gerenciador de segredos do ambiente. O `.env.example` contém valores fictícios.
