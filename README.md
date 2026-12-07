# Kupuassu

Monorepo Nx com backend NestJS e frontend Angular para gestão contábil.

## Estrutura

- `backend/`: API NestJS, TypeORM, SQLite, JWT e Swagger
- `frontend/`: aplicação Angular standalone com SCSS
- `nx.json`: configuração do workspace Nx

## Desenvolvimento

Instale as dependências:

```bash
npm ci
```

Inicie backend e frontend juntos:

```bash
npm run start:dev
```

Ou execute separadamente:

```bash
npm run start:backend
npm run start:frontend
```

Serviços disponíveis:

- Frontend Angular: `https://localhost:4200`
- API NestJS: `http://localhost:3000/api`
- Swagger: `http://localhost:3000/api/docs`
- OpenAPI JSON: `http://localhost:3000/api/docs-json`

O servidor Angular usa `frontend/proxy.conf.json` para encaminhar chamadas em
`/api` ao backend durante o desenvolvimento.

## Comandos Nx

```bash
npm run build
npm run lint
npm test
npm run graph
```

Comandos por projeto:

```bash
npx nx build backend
npx nx serve backend
npx nx build frontend
npx nx serve frontend
```

## Deploy no Railway

O deploy usa um serviço Node por ambiente. O NestJS atende `/api` e o handler
SSR do Angular atende as páginas, os arquivos estáticos, `robots.txt` e
`sitemap.xml` na mesma porta. O Angular usa a API local durante a renderização.

Para executar o build e iniciar o serviço localmente com as variáveis do `.env`:

```bash
npm ci
npm run build
npm run start:deploy
```

No Railway, crie um projeto e conecte o repositório do GitHub a um serviço.
Em **Settings**, use a raiz `/` e o builder **Railpack**.

| Configuração | Valor |
| --- | --- |
| Build Command | `npm run build` |
| Start Command | `node tools/serve.mjs` |
| Healthcheck Path | `/api/blog/posts` |

Em **Variables**, configure `RAILPACK_NODE_VERSION=22`, `RAILPACK_NODE_NPM_INSTALL`
com `npm ci --include=dev`, `NX_NO_CLOUD=true` e `NODE_ENV=production` nos dois
ambientes. O serviço usa a variável `PORT` do Railway, com `3000` como padrão local.

Use **Generate Domain** para obter a URL HTTPS do serviço. Defina
`APP_PUBLIC_ORIGIN` com essa URL em cada ambiente. A origem é usada pelo SSR e
como padrão de CORS em produção. Defina `CORS_ORIGINS` apenas para substituir
essa lista, com origens separadas por vírgulas. `BLOG_SITE_URL` permanece como
sobrescrita para o SSR em instalações existentes.

Vincule a branch `main` à produção. No seletor de ambientes do projeto, use
**New Environment → Duplicate Environment** para criar a homologação e altere
a branch do serviço para `homologacao`. Revise as variáveis copiadas antes de
aplicar o deploy. Em instalações novas, monte um volume em `/storage` em cada
ambiente.
[Ambientes do Railway](https://docs.railway.com/environments)

Configure `STORAGE_PATH` para usar o volume em cada ambiente.

```dotenv
STORAGE_PATH=/storage
```

Preencha `JWT_SECRET` e `JWT_REFRESH_SECRET` com segredos distintos em cada
ambiente. Para um banco novo, defina `ADMIN_INITIAL_PASSWORD`. Defina
`BLOG_VIEW_SECRET` se quiser uma chave própria para o blog. Na homologação,
use uma base com dados de teste. Após o deploy, verifique `/login`,
`/api/blog/posts` e `/sitemap.xml` no domínio do serviço.
Para repetir a verificação local depois do build, execute
`node --test tools/serve.test.mjs`.

No Railway Free, Trial e Hobby, use `resend=true` e `RESEND_API_KEY` para enviar
e-mails por HTTPS. O gerador de PDF fiscal requer a configuração do serviço DANFSe.
[Política de SMTP do Railway](https://docs.railway.com/networking/outbound-networking)

## Armazenamento

A raiz padrão é `storage/`, relativa à pasta de execução da API.
`STORAGE_PATH` permite apontar para um volume persistente, como `/storage` no Railway.

- `storage/database/cupuacu.sqlite` guarda os dados da aplicação, incluindo anexos privados de tarefas e certificados A1 cifrados.
- `storage/media/blog/` guarda as imagens geradas pelo blog.

Use um volume privado por ambiente. O Angular serve seus próprios arquivos
estáticos, e o NestJS controla o acesso às mídias e documentos pelas rotas da API.
Inclua o SQLite e as mídias no mesmo backup e preserve a `NFSE_ENCRYPTION_KEY`
separadamente, em um gerenciador de segredos, para restaurar certificados A1.
[Armazenamento de uploads (OWASP)](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
· [Backups de volumes no Railway](https://docs.railway.com/volumes/backups)

### Instalações existentes

`DATABASE_PATH` e `BLOG_MEDIA_PATH` continuam aceitando os caminhos existentes.
Sem configuração explícita e sem um banco no `storage/`, a API reutiliza um
banco legado em `database.sqlite` ou `backend/database.sqlite`. Se os dois
existirem, defina `DATABASE_PATH` para selecionar qual banco abrir. A pasta
legada `<DATABASE_PATH>.blog-media` continua disponível para o banco associado.

Para migrar, mantenha o volume atual montado e pause as gravações. Faça um backup
consistente do SQLite com `.backup` e copie o diretório de mídias. Restaure as
cópias em `database/cupuacu.sqlite` e `media/blog/`, sob a raiz escolhida, e então
ajuste `STORAGE_PATH` e remova os caminhos legados das variáveis. No Railway, um
volume existente em `/data` pode continuar montado nesse caminho com
`STORAGE_PATH=/data`. Confira o login e as imagens existentes antes de descartar
os arquivos antigos. [Backup do SQLite](https://www.sqlite.org/backup.html)

## Banco e autenticação

Após aplicar as migrações, a API insere a conta `admin@cupuacu.local` no SQLite
caso o e-mail ainda esteja livre. Em desenvolvimento (`NODE_ENV=development`),
a senha padrão é `Admin@123`. Defina `ADMIN_INITIAL_PASSWORD` antes de iniciar
a API para usar uma senha própria. Em produção, a criação da conta depende
dessa variável. A senha é armazenada como hash bcrypt e uma conta já cadastrada
com esse e-mail é preservada ao reiniciar a API.

Em produção, a API valida `JWT_SECRET` e `JWT_REFRESH_SECRET` durante a
inicialização e mantém o Swagger desabilitado por padrão. Para ativar a
documentação, use `SWAGGER_ENABLED=true`. O caminho padrão é `docs` sob `/api`
e pode ser alterado com `SWAGGER_PATH`.

O [guia de variáveis](docs/variaveis-de-ambiente.md) descreve os valores padrão,
os campos obrigatórios e as opções de cada integração.

## Dev Container

Abra o projeto no VS Code e execute `Dev Containers: Reopen in Container`.
O container instala as dependências, encaminha as portas 3000 e 4200 e mantém o
UID/GID alinhado ao usuário do WSL.
O Dev Container executa `npm run start:dev` ao iniciar. Reutilize essa instância
para acessar os serviços pelo navegador.

O ambiente também inicia as três APIs da Reforma Tributária. Consulte as portas,
os testes e o procedimento de atualização no [guia das APIs RTC](docs/devcontainer-rtc.md).

O serviço `app` usa um [perfil seccomp](.devcontainer/seccomp-bwrap.json) para
permitir que o Bubblewrap crie o sandbox do Codex dentro do Docker. O perfil
deriva do [Moby seccomp v0.3.0](https://github.com/moby/profiles/blob/4b8214fc4971e06172938a1f1554ccff6647ee80/seccomp/default.json)
e inclui as regras adicionais marcadas como `Cupuacu addition`. Ao atualizar o
perfil base, preserve essas regras e a [licença](.devcontainer/seccomp-bwrap.LICENSE).
Em um ambiente já aberto, execute **Dev Containers: Rebuild Container** e valide
no terminal do contêiner com `codex sandbox linux -- git status --short`.

## Programação agêntica

Consulte o [guia de programação agêntica](docs/programacao-agentica.md) para usar as instruções compartilhadas, as skills do projeto e a integração com o GitHub.

### Envio do formulário de contato

O backend envia e-mails de contato, convites, recuperação de senha, avisos de
tarefas e NFS-e pelo provedor configurado. Para usar o Resend, verifique o domínio
remetente no provedor e configure `resend=true` e `RESEND_API_KEY`. Com
`resend=false` ou ausente, o Nodemailer usa `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`
e `SMTP_PASS`. Use a porta `465` para TLS direto ou `587` para STARTTLS.

Configure um remetente autorizado em `CONTACT_FROM` e a caixa que deve receber
as mensagens do formulário em `CONTACT_TO`. A resposta ao e-mail vai para o
endereço informado no formulário. Aplique as alterações nas variáveis do Railway
ou reinicie o backend após editar o `.env` local.

## Cadastro, convites e documentos legais

O site oferece o autocadastro em `/cadastro` com empresa opcional. Quem ainda
vai abrir uma empresa pode criar a conta sem CNPJ. Administradores da plataforma
podem criar contas pendentes ou associar contas existentes em `/admin/cadastros`.
Em `/admin/empresas`, o papel do vínculo define quem consulta o resumo, edita
o cadastro ou gerencia convites e membros. O papel global `ADMIN` mantém o acesso
administrativo a todas as empresas.

Os convites usam o provedor de e-mail configurado e o remetente `INVITE_FROM`
(com `CONTACT_FROM` como valor alternativo). Configure `APP_PUBLIC_ORIGIN` com
a origem HTTPS do frontend. O link expira em 48 horas. Se o envio falhar, o
vínculo continua pendente e o painel permite reenviar. A nova emissão invalida
o link anterior. Abra a empresa no painel para conferir o status do vínculo.

A migration `CreateCadastro1785801600000` roda ao iniciar a API. Faça backup
da base antes da implantação. Ela aceita a tabela `users` existente e mantém
seus IDs, endereços de e-mail, credenciais e papéis. Caso haja e-mails legados
que coincidam ao remover espaços externos e ignorar maiúsculas, resolva a
titularidade desses registros antes de aplicar a migration. CNPJs presentes
em antigas contas jurídicas ficam reservados no autocadastro, e a administração
da plataforma pode cadastrar a empresa e definir o vínculo após conferência.

As páginas `/termos-de-uso` e `/politica-de-privacidade` exibem as minutas
enquanto não houver versões vigentes. Para completar o texto, preencha a razão
social, o CNPJ, o endereço, os canais de suporte e privacidade e o encarregado quando
aplicável. Identifique os provedores efetivamente usados, local de armazenamento,
transferências, cookies, bases legais e prazos de retenção. Em
`/admin/documentos-legais`, o administrador da plataforma pode editar e
salvar uma minuta privada de cada documento. O sistema atribui a versão
automaticamente. Após a revisão jurídica, confirme a revisão no painel e use
**Publicar**. O texto salvo passa a valer imediatamente, inclusive os marcadores
entre colchetes. A base preserva o conteúdo das versões publicadas.

O autocadastro e a ativação de novas contas aguardam a publicação das duas
versões. Contas existentes continuam entrando normalmente. Depois da publicação,
o painel indica a pendência em **Termos de Uso e Política de Privacidade**, onde cada pessoa pode
revisar e confirmar as versões vigentes. Novas versões voltam a aparecer como
pendentes. Os aceites guardam versão, titular, ação, origem e data. Para contas
com registros legais, a desativação preserva o histórico.

## Blog

O menu **Blog** do painel abre `/admin/blog` para contas com papel `ADMIN`.
Cadastre uma categoria, crie a publicação e escolha o status. O agendamento
usa o horário local informado no painel e grava a data em UTC. Na home, a
seção de novidades aparece quando há publicações públicas e o recurso está
ativo nas configurações do blog.

A migration TypeORM `CreateBlog1770000000000` roda automaticamente ao iniciar
a API. Faça backup do SQLite e do diretório de mídias antes de atualizar um
ambiente com dados. JPG, PNG e WebP estáticos de até 5 MB são convertidos em
WebP. O backend remove arquivos sem vínculo após sete dias.

Para executar o Angular SSR em um processo separado, configure `BLOG_SITE_URL`
com a origem pública HTTPS e `BLOG_API_ORIGIN` com a origem interna do NestJS.
Com as origens definidas no `.env`, inicie a API e o SSR após o build:

```bash
NODE_ENV=production npm run start:prod
# Em outro terminal
PORT=4000 node --env-file-if-exists=.env dist/frontend/server/server.mjs
```

Configure uma senha própria para a conta administrativa e os segredos JWT
antes de expor o painel. Use um `BLOG_VIEW_SECRET` aleatório para as chaves
diárias de visualização e para as sessões curtas de prévia de imagens. Se o
Nest estiver atrás de um proxy controlado, configure `BLOG_TRUST_PROXY_HOPS`
com o número de saltos confiáveis. Com o proxy do Angular diretamente à frente
do Nest, use `1`. O ranking registra no máximo uma visualização por
publicação e combinação de IP e navegador no mesmo dia UTC, com um limite por
IP. As chaves derivadas por HMAC expiram em 30 dias. O banco mantém os totais
de cada publicação.

A prévia do painel exige autenticação e não registra visualizações. A
renderização social usa a imagem Open Graph, a capa ou a imagem institucional.
Configure o domínio público no SSR para que redes sociais e buscadores possam
acessar essas URLs.

## Notas fiscais

Consulte o [guia de NFS-e Nacional](docs/nfse/README.md) para configurar o A1,
emitir em homologação e consultar a situação dos documentos.
