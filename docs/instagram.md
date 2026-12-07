# Instagram no Kupuassu

O painel **Instagram** vincula contas profissionais Business e Creator por Instagram Login. A API NestJS lê o perfil e as mídias na Meta, cifra os tokens no SQLite e mantém a curadoria do site separada dos metadados sincronizados. O frontend Angular usa Bootstrap e exibe a galeria na página inicial quando o feed tem publicações disponíveis. A aplicação consome a API oficial diretamente com `fetch` e usa um temporizador do processo NestJS.

## Configuração na Meta

1. Crie ou abra o aplicativo no Meta for Developers e configure **Instagram API with Instagram Login**. Copie o ID e o segredo do aplicativo Instagram apresentados no produto.
2. Cadastre como URL de redirecionamento a URL pública HTTPS exata de `/api/instagram/oauth/callback`. A mesma origem deve servir o painel em `/admin/instagram`. Em desenvolvimento use um domínio HTTPS autorizado pela Meta que encaminhe para o frontend e para a API.
3. Habilite `instagram_business_basic`. O Kupuassu usa essa permissão para ler perfil e publicações. Em desenvolvimento, atribua os papéis de teste necessários e aceite os convites nos perfis profissionais. Para conectar contas externas aos papéis do aplicativo, verifique no painel a necessidade de Advanced Access, App Review e verificações da Meta. O número de contas conectadas por si só não determina o nível de acesso.
4. Configure as URLs de política de privacidade e instruções de exclusão de dados exigidas no painel da Meta. A política precisa informar o canal para solicitar a exclusão. No Kupuassu, desvincular a conta elimina a credencial e as publicações locais da integração em cascata. Para revogar também a autorização na Meta, remova o aplicativo nas configurações do Instagram.
5. Teste o primeiro vínculo, o retorno OAuth, a sincronização e a curadoria com um perfil de teste. Repita com outro perfil profissional autorizado antes de liberar a funcionalidade.

[Instagram API with Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login) · [Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)

## Variáveis do backend

| Variável                  | Uso                                                                  |
| ------------------------- | -------------------------------------------------------------------- |
| `INSTAGRAM_APP_ID`        | ID do aplicativo Instagram.                                          |
| `INSTAGRAM_APP_SECRET`    | Segredo apresentado no produto Instagram.                            |
| `INSTAGRAM_REDIRECT_URI`  | Callback absoluto cadastrado na Meta.                                |
| `INSTAGRAM_GRAPH_VERSION` | Versão das chamadas de perfil e publicações. Padrão `v27.0`.         |
| `INSTAGRAM_TOKEN_KEY`     | Chave de 32 bytes em hexadecimal, gerada com `openssl rand -hex 32`. |

Configure a chave no ambiente do backend e faça backup protegido junto com a base persistente. Uma alteração da chave invalida a leitura dos tokens anteriores e requer reconectar as contas. A migration `CreateInstagram1796486800000` cria as tabelas de contas, publicações, configurações e estados OAuth. O mecanismo de migrations do aplicativo a executa ao iniciar.

## Uso no painel

- **Contas vinculadas** permite vincular, sincronizar, ativar, desativar, reconectar e desvincular. A reconexão exige o mesmo perfil. A desativação oculta o conteúdo público e preserva a curadoria local.
- **Publicações** reúne os perfis em uma galeria filtrável. Use **Exibir no site** para uma publicação ou marque vários cartões para alterar a seleção em lote. A prévia usa a mídia que a Meta disponibiliza. Para abrir todas as páginas de um carrossel, siga o link para o original. **Destacar** prioriza um cartão. **Ordenar seleção** permite mover cartões e salvar a sequência manual.
- **Configurações** liga a seção pública e define título, subtítulo, formato, colunas, limite, metadados visíveis, sincronização e ordenação. A ordenação cronológica prioriza os mais recentes dentro de cada grupo de destaque.

O servidor verifica as contas elegíveis a cada minuto e sincroniza cada uma no intervalo configurado, de 30 minutos por padrão. A rotina pagina as mídias, renova URLs, reconcilia remoções após percorrer todas as páginas e preserva seleção, destaque e ordem. Em falhas temporárias mantém os últimos dados válidos. As URLs de mídia podem expirar entre rodadas. A aplicação guarda somente metadados e URLs fornecidos pela Meta.

O estado OAuth expira em dez minutos, é consumido uma única vez e precisa corresponder ao cookie HttpOnly do navegador que iniciou o vínculo. A API troca a credencial curta pela longa e tenta renová-la nos sete dias anteriores ao vencimento. Se a Meta rejeitar a autorização, o painel sinaliza a necessidade de reconectar. O temporizador é local ao processo backend e deve rodar em uma única instância da aplicação com este banco SQLite.

## API

Rotas administrativas sob `/api/admin/instagram`, todas autenticadas com JWT e papel `ADMIN`.

| Método e caminho                                                | Operação                                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| GET `/accounts`, GET `/accounts/:id`                            | Consulta de contas e situação da integração.                                                        |
| POST `/accounts/connect`, POST `/accounts/:id/reconnect`        | Início de OAuth. Retorna a URL de autorização e grava o cookie.                                     |
| PATCH `/accounts/:id`                                           | Ativação ou desativação.                                                                            |
| POST `/accounts/:id/sync`                                       | Sincronização manual.                                                                               |
| DELETE `/accounts/:id`                                          | Desvinculação.                                                                                      |
| GET `/posts`, GET `/posts/:id`                                  | Galeria paginada e detalhe. Filtros `accountId`, `type`, `from`, `to`, `selected`, `text` e `page`. |
| GET `/posts/selection`                                          | Publicações selecionadas em ordem manual.                                                           |
| PATCH `/posts/:id`, PATCH `/posts/bulk`, PATCH `/posts/reorder` | Seleção e destaque individual, seleção em lote e ordem manual.                                      |
| GET/PATCH `/settings`                                           | Configuração de apresentação e sincronização.                                                       |

`GET /api/instagram/oauth/callback` conclui a autorização e redireciona para o painel. `GET /api/public/instagram/feed` retorna somente a configuração de apresentação e os cartões autorizados. Consulte também a área Instagram no Swagger da API.

## Diagnóstico

- **Autorização recusada**. Confira a URL exata do callback, as credenciais específicas do produto Instagram, o papel do perfil e os acessos aprovados. Conclua a autorização no mesmo navegador que iniciou o vínculo.
- **Reconexão necessária**. Reconecte o perfil original. Se o aplicativo foi removido nas configurações do Instagram, autorize-o novamente.
- **Limite de requisições**. Aguarde a próxima sincronização agendada. A rotina aplica uma espera de pelo menos uma hora às contas limitadas pela Meta.
- **A galeria não aparece**. Confirme a ativação da seção, se há uma conta ativa e autorizada e se ao menos uma publicação disponível foi selecionada.
