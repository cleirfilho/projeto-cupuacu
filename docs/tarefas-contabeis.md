# Tarefas contábeis e solicitações

O dashboard da Área do Cliente (`/admin/dashboard`) resume os registros pessoais e os das empresas vinculadas à conta. No menu **Tarefas** (`/admin/tarefas`), selecione uma empresa para consultar tarefas e abrir solicitações em nome dela. Em **Minhas tarefas e chamados pessoais**, a solicitação fica vinculada à sua conta e também pode ser aberta quando você não tem empresa cadastrada. Abrir o detalhe marca os avisos daquele item como lidos para o usuário da sessão.

O papel global `ADMIN` gerencia as três filas em **Tarefas publicadas**, **Modelos recorrentes** e **Chamados recebidos**. Ao criar uma tarefa ou modelo, escolha **Empresa** para compartilhar uma ocorrência com todos os usuários ativos vinculados à empresa. Qualquer um deles pode enviar a resposta pela empresa. Escolha **Usuário** para entregar a tarefa a uma única conta ativa, mesmo sem vínculo empresarial. Ela aparece em **Minhas tarefas** para o destinatário. A equipe acompanha a análise nos dois casos. Histórico, anexos, avisos e lembretes seguem o destino da ocorrência.

## Banco e execução

A migração `DestinatarioTarefa1796486500000` preserva os IDs, os vínculos e o histórico das tarefas existentes. Para recorrências individuais, o banco garante uma ocorrência por modelo, usuário e período.

O Nest aplica a migração TypeORM `TarefasContabeis1796486400000` na inicialização. Ela cria tabelas para modelos, itens por empresa, eventos, anexos, avisos, dispositivos e confirmações de push por dispositivo. Os arquivos ficam no SQLite privado, com download autenticado. Cada interação admite até três arquivos PDF, PNG ou JPEG de 1 MiB cada. Inclua o SQLite nos backups do escritório.

Defina `APP_TIME_ZONE` com um nome IANA. O padrão é `America/Sao_Paulo`. A prévia, a publicação e o cálculo de atraso usam esse fuso. Cada data de vencimento pertence a um período semanal, mensal ou anual. O último dia válido substitui datas inexistentes. Cada ocorrência recebe uma cópia das orientações, das regras e dos anexos de referência vigentes na publicação.

Mantenha ao menos uma instância da API em execução com acesso de escrita ao mesmo banco persistente. A cada 30 segundos, a API gera ocorrências vencidas para publicação e libera lembretes. O cursor do modelo e a ocorrência são gravados na mesma transação. A unicidade por modelo, empresa e período permite retomar a agenda após reinício. Pausar e arquivar interrompem as novas gerações. Ao reativar, a geração recomeça pelos vencimentos atuais e futuros.

## Entregas externas

- **E-mail.** Use `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` e `CONTACT_FROM` do projeto. A porta 465 usa TLS imediato e as demais usam STARTTLS obrigatório. Configure `APP_PUBLIC_ORIGIN` com a origem HTTPS do frontend. Nodemailer 10 já atende ao SMTP usado no projeto e tem licença MIT-0. O provedor define as cotas, o custo e a política de aceitação de mensagens. [Documentação do transporte SMTP](https://nodemailer.com/smtp)
- **Web Push.** Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` no backend. Use um par estável por implantação. O comando local `npx --no-install web-push generate-vapid-keys` gera o par. Guarde a chave privada como segredo e use um contato válido no campo de assunto VAPID. O Angular recebe apenas a chave pública. A integração usa a biblioteca aberta web-push 4 (MPL-2.0) e os serviços de push dos navegadores. [Projeto, requisitos e licença](https://github.com/web-push-libs/web-push)
- **Dispositivo.** Abra a central em HTTPS e selecione **Ativar notificações neste dispositivo**. Cada navegador mantém sua inscrição. No iPhone e iPad, use o aplicativo web adicionado à Tela de Início, com iOS ou iPadOS 16.4 ou superior. No Android e no desktop, o módulo verifica Service Worker, Push e Notifications antes de solicitar permissão. O usuário pode revogar o dispositivo na central. Os canais do site e de e-mail continuam disponíveis quando o push está indisponível. [WebKit para iOS e iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- **Service worker.** O frontend Angular 22 com SSR registra um worker nativo com escopo de tarefas após interação no navegador. O worker exibe o aviso e abre a rota autenticada. Ele não intercepta requisições nem armazena páginas ou anexos. O serviço de push do Angular também exige um service worker ativo. O worker específico atende aos dois eventos necessários e dispensa a instalação de um segundo mecanismo de cache. [Web Push no Angular](https://angular.dev/ecosystem/service-workers/push-notifications)

Os avisos externos contêm uma mensagem genérica e um identificador aleatório de notificação. O servidor verifica o destinatário autenticado e o acesso atual ao item antes de abri-lo. O e-mail vai ao endereço cadastrado e o push aos dispositivos inscritos.

A fila registra o evento uma vez por destinatário e canal, com até cinco tentativas e intervalo crescente. Uma resposta 404 ou 410 do provedor remove a inscrição. Uma confirmação significa que o transporte aceitou a mensagem. Se a API cair entre o aceite externo e a confirmação no banco, o provedor poderá receber uma repetição. O site conserva o aviso independentemente da entrega externa.

## Validação

Execute `npx nx test backend` e `npx nx test frontend`. A suíte HTTP em `backend/src/tarefas/tarefas.spec.ts` usa migração real em SQLite temporário, login, duas empresas e relógio controlado. Os transportes externos dos testes são simulados. A confirmação em uma caixa postal ou aparelho exige SMTP e VAPID operacionais, HTTPS público e permissão concedida no navegador do destinatário.
