# SocialHub — estado da migração

Atualizado em 14/12/2026. Auditoria local concluída; nove migrações e 14 funções implantadas no Supabase independente, com publicações reais bloqueadas. **Não está pronto para produção.**

Projeto: `vdlqirqbwlyydpqncysd`, URL `https://vdlqirqbwlyydpqncysd.supabase.co`. O repositório `ifplima-dev/vibe-post-sync-9620dd22` foi vinculado pelo navegador interno em 14/12. A integração está ativa, com diretório de trabalho `.` e `Deploy to production` desativado; automatic branching permanece desativado/indisponível no Free. A implantação do banco/funções foi feita diretamente pelo painel. A branch `codex/socialhub-migration-audit` reúne as correções para revisão, preservando a main original.

### Conexão Supabase em 14/12

A integração Supabase foi instalada. Inicialmente as consultas ao projeto autorizado retornaram falta de permissão; após reconexão passaram a retornar `Unknown tool` (-32001). Por isso a implantação usou o painel autenticado, sem consultar outro projeto.

Não foi solicitada chave privilegiada nem nova ampliação de permissões para contornar a indisponibilidade das ferramentas. O navegador interno ficou autenticado e permitiu continuar sem controlar o mouse/teclado do Chrome do usuário.

### Verificação posterior pelo navegador em 14/12

Após a reconexão, as ferramentas `get_project` e `list_tables` passaram a falhar com `Unknown tool` (-32001), antes de consultar o projeto. A conexão registrada chama-se `Ismael Org`, com scopes de banco/funções e configuração do app `Allow all actions`; esses registros não comprovam que as ferramentas estão operacionais. Não foi solicitada nova ampliação de permissões nem alteração das proteções.

Na pré-validação administrativa, antes da implantação, foi confirmado:

- Organização exibida: `Socialhub`, ID `ydqdcmqahiqnjbcisvhd`; projeto `ifplima-dev's Project`, ref `vdlqirqbwlyydpqncysd`.
- Visão geral: status `Healthy`, plano da organização `Free`, compute `Nano`, região `us-west-2` (Oregon).
- A visão geral informa `GITHUB No repository connected` e `LAST MIGRATION No migrations`. A conexão GitHub relatada pelo usuário ainda não aparece como vínculo de repositório deste projeto.
- Página Database Migrations: estado `Run your first migration`, sem histórico exibido.
- Página Database Tables, schema `public`: `No tables created yet`, `0 tables`.
- Página Edge Functions: `DEPLOY YOUR FIRST EDGE FUNCTION`, sem funções implantadas.

Esses estados vazios são a evidência anterior à implantação, não o estado atual.

### Implantação e verificações em 14/12

- Pré-validação SQL: zero tabelas públicas, bucket `videos` ausente e histórico de migrações ausente. As oito primeiras migrações passaram primeiro em transação com rollback (`DRY_RUN_PASSED_8_MIGRATIONS`, zero tabelas restantes).
- Aplicação atômica das oito migrações e histórico: oito tabelas públicas, oito com RLS, oito versões registradas, um bucket `videos` e leitura de `access_token` pelo papel `authenticated` igual a `false`. O SQL foi conferido por SHA-256 após normalizar apenas espaços nas extremidades das linhas: `9cf21196db68f5e2330b9db7f7417d663d4365bf1aabfc14e1084361dd31e7a0`.
- O teste de privilégios encontrou `UPDATE` herdado em `video_stats`. A nona migração, `20261214000000_explicit_authenticated_grants.sql`, revogou os grants herdados do cliente antes de conceder somente os previstos. Resultado confirmado: nove versões, estatísticas com SELECT permitido e UPDATE negado; TRUNCATE de vídeos negado.
- Teste SQL com dois usuários sintéticos e rollback passou: trigger criou dois perfis/oito contas; visibilidade por dono, bloqueios de leitura/escrita de tokens e estados OAuth, tentativa de escrita em outro usuário e agendamento de vídeo alheio. Resultado `RLS_TWO_USERS_PASSED`, zero usuários temporários e zero linhas em perfis/vídeos/agendamentos ao final. Não houve cadastro por e-mail ou upload de arquivo.
- As 14 funções existentes foram implantadas como bundles individuais produzidos pelo esbuild já instalado, preservando as fontes editáveis e incluindo os módulos compartilhados. Imports externos fixados em `@supabase/supabase-js@2.86.1` e, nas funções de IA, `zod@3.25.76`. Conteúdo colado no editor conferido contra o bundle antes do envio.
- `verify_jwt=false` salvo e verificado após reabrir as configurações. A autenticação continua no código: JWT validado no servidor, segredo dedicado para cron e HMAC no webhook. Uma primeira gravação do painel não persistiu em algumas funções; foi corrigida e confirmada antes dos testes remotos.
- Foram executadas 28 chamadas POST vazias, sem credenciais e com token fictício: 25 respostas 401, uma 403 no cron e duas 403 no webhook sem assinatura. Todas vieram dos handlers corrigidos; nenhum erro de inicialização. Isso não comprova fluxos autenticados nem integração com provedores sociais.
- Variáveis salvas: `SOCIALHUB_ALLOW_REAL_PUBLISH=false`, `SOCIALHUB_AI_ENABLED=false`, `SOCIALHUB_IMAGE_AI_ENABLED=false`; digest das três igual ao SHA-256 de `false`. `SOCIALHUB_APP_ORIGINS` limitado a `http://localhost:8080,http://127.0.0.1:8080`. Nenhum secret de provedor social/IA ou cron foi cadastrado, nenhum cron foi criado e nenhuma publicação executada.

Evidências e artefatos de implantação: `C:\Users\Ifplima\.codex\visualizations\2026\12\13\01a26f8a-da97-7662-bc5f-8cf36d9cabd7\socialhub-deploy\`: `manifest.json` associa as fontes aos bundles por SHA-256; `deployment-receipt.json` registra o resultado; `endpoint-validation.json` contém os 28 testes; `rls-validation.sql` e `rls-validation-result.txt` preservam a validação do banco. O histórico foi registrado na mesma transação do SQL aplicado, pois o conector e a CLI não estavam disponíveis. Não reaplicar o bootstrap em banco existente.

## Decisões do usuário e escopo

### Frontend e vínculo GitHub em 14/12

- Vínculo confirmado pelo painel: repositório selecionado, opção `Disable integration` disponível e deploy automático desativado. Evidência: `github-link-result.txt` na pasta de artefatos acima.
- `.env.local` permanece ignorado pelo Git e agora aponta ao projeto independente. `.env.staging` contém somente URL, chave **publishable** pública e `VITE_SOCIALHUB_ALLOW_REAL_PUBLISH=false`; foi feita uma exceção explícita no ignore para versionar essa configuração pública. Nenhuma chave privilegiada foi aberta ou incluída.
- `npm run build:staging` prepara o pacote estático de homologação. Build concluído em 44,06 s; continua o aviso de chunk principal ~875 KB. Verificação do pacote confirmou projeto/chave pública corretos, ausência do placeholder e de padrão de chave secreta, aviso de homologação, `_headers` e `_redirects`.
- Frontend aberto no navegador interno em `http://127.0.0.1:8080/auth`, sem controlar o Chrome do usuário. Teste de login com identidade fictícia em `example.invalid` retornou `Email ou senha incorretos.`; acesso sem sessão a `/upload` retornou a `/auth`. Não foi criada conta nem enviada mensagem.
- O frontend exibe `Homologação — publicações reais bloqueadas.`. Upload imediato, lote imediato, publicação de agendamento e alterações em comentários têm bloqueio no cliente, além do bloqueio independente já existente no backend. A fila de lote recusa envio imediato antes de transferir a mídia.
- Cadastro passa a informar necessidade de confirmação de e-mail quando o Supabase não retorna sessão, sem afirmar login concluído. Esse fluxo completo de confirmação ainda depende de teste com o usuário.
- Supabase Auth: Site URL `https://socialhub-staging.pages.dev`; redirects exatos `https://socialhub-staging.pages.dev/`, `http://127.0.0.1:8080/` e `http://localhost:8080/`. Painel confirmou três URLs salvas. `SOCIALHUB_APP_ORIGINS` inclui somente esses três origins, sem curingas. Evidências: `hosted-auth-url-result.txt` e `hosted-origins-result.txt`. A confirmação de e-mail não foi desativada.
- TypeScript passou após os ajustes. A aparência da aplicação existente foi preservada; a proposta visual completa ainda aguarda avaliação.
- O Dashboard Cloudflare exigia login, mas o conector instalado posteriormente já estava autenticado. A homologação foi implantada por ele em **https://socialhub-staging.pages.dev**, projeto `socialhub-staging`, deployment `2dea280d-fa84-4faf-b54c-293858f8789f`, com status `deploy: success`. Fonte do build: commit `995637d51714b6c24a36acc40ecf14225c928d74` da branch de migração. Foram enviados sete assets estáticos e os dois arquivos de headers/redirects, sem Functions, domínio personalizado, R2 ou contratação de produto pago.
- Testes no domínio hospedado: tela com aviso de homologação; login fictício recusado; `/upload` sem sessão redirecionado a `/auth`; HTML, JavaScript e `/auth/callback` com HTTP 200; callback com `Cache-Control: no-store`; headers `nosniff` e `X-Frame-Options: DENY`; preflight de Edge Function com HTTP 204 e origem exata da homologação permitida. Não se declarou validado cadastro/login real, e-mail, upload de mídia ou reconexão social.
- Evidências adicionais na pasta de artefatos: `cloudflare-deployment-receipt.json` com IDs e hashes SHA-256, `hosted-login-result.txt` e as configurações do Supabase mencionadas acima. As três flags de publicação/IA continuam com digest correspondente a `false`.
- Método Pages Direct Upload, sem integração Git automática. Para atualizações: `npm ci --ignore-scripts`, build `npm run build:staging`, saída `dist`, Node 24 e deploy explícito do resultado validado. Automação por CI pode enviar assets depois da validação completa; trocar para a integração Git nativa do Pages exige outro projeto, conforme a [documentação oficial](https://developers.cloudflare.com/pages/get-started/direct-upload/).

- Migrar o código existente, mantendo SocialHub / SocialHub Studio.
- O usuário autorizou começar com banco vazio e reconectar as contas sociais; em 14/12 informou ter criado o Supabase independente acima.
- Não é necessário transportar dados/tokens para o novo banco. O projeto original continuará intacto como referência e possibilidade de recuperação.
- Nenhum recurso do Seasonal Apply foi consultado, reutilizado ou alterado.
- O usuário autorizou a implantação das migrações/funções pelo navegador; ela foi concluída somente no projeto independente. Não foram executados cron, publicação social, contratação ou chamada paga de IA.
- A repaginação completa ainda não foi aplicada. A proposta está em `design/socialhub-studio.html`.

## Repositório e ambiente

### Preparação do cadastro e da reconexão social

O usuário concluiu pessoalmente o cadastro, a confirmação por e-mail e o login em 14/12. O painel Auth confirmou os três eventos; uma consulta somente de leitura confirmou um perfil, quatro linhas de contas (Facebook, Instagram, TikTok e YouTube) e zero conexões ativas. A senha e o link de confirmação não foram acessados. SMTP próprio está desativado. O envio padrão só atende membros da equipe e tem limite reduzido; para atender outros destinatários será necessário SMTP próprio, conforme a [documentação do Supabase](https://supabase.com/docs/guides/auth/auth-smtp). Não foram alteradas a equipe, a confirmação obrigatória ou as proteções para contornar esse limite. Recuperação de senha ainda não foi testada.

Cinco funções atualizadas pelo painel em 14/12: `meta-auth-url`, `meta-oauth`, `meta-comments`, `youtube-auth-url` e `tiktok-auth-url`. As três entradas OAuth agora recusam configuração incompleta com 503/`oauth_not_configured` antes de persistir state; o frontend explica a pendência. OAuth e comentários Meta usam `v25.0`; os publicadores antigos continuam bloqueados e ainda precisam de revisão de versão. Autenticação própria e `verify_jwt=false` preservados. Bundles e hashes estão em `oauth-update-manifest.json`, separados da implantação anterior. O primeiro envio de `meta-auth-url` falhou por rede; a repetição foi salva e a fonte foi conferida novamente no editor.

O perfil deixa de anunciar TikTok/YouTube como indisponíveis para conexão e remove a afirmação antiga de IA integrada/fallback pago. A opção de IA está desativada pela configuração do ambiente e o padrão de novas preferências é desligado. Nenhuma preferência existente foi regravada automaticamente. Publicações e IA permanecem bloqueadas.

Homologação atualizada pelo Pages Direct Upload, deployment `1b0bb00d-0a08-4478-8d68-b6afbf9176f3`, fonte `3cc04b446578fa3131da788366d45caed4bd8e9f`, status `deploy: success`. As quatro entradas sociais foram acionadas na sessão autenticada real e exibiram a mensagem de configuração pendente, sem navegação para provedores. Antes e depois: zero conexões ativas e zero states OAuth. Controle de IA desabilitado/desmarcado e aviso de publicações bloqueadas conferidos. Artefatos: `oauth-readiness-deployment.json`, `oauth-authenticated-readiness-result.txt` e `confirmed-signup-result.txt`. Esses testes não comprovam consentimento/troca de tokens reais.

Na revisão do diálogo TikTok foi corrigida uma promessa antiga: conexão não significa publicação disponível. A publicação TikTok continua pendente de implementação e validação, além das aprovações da plataforma. Typecheck e build de homologação passaram; permanece o warning conhecido de chunk principal ~875 KB.

O aplicativo Meta `3819208201543029` foi confirmado no painel autenticado: nome anterior **Biblia Explorada**, agora **SocialHub**, vinculado ao portfólio exibido no painel, com casos de uso Instagram e Páginas. O nome foi salvo e conferido após reload. Seu estado já era **Publicado**; isso não habilita a publicação do SocialHub, que continua bloqueada no backend/cliente. O usuário confirmou que também foi reaproveitado e pode atender ao SocialHub. O login foi concluído pessoalmente pelo usuário no navegador interno; nenhuma sessão/cookie foi extraída. TikTok ainda aguarda criação do aplicativo.

O número Google posteriormente informado, `185889480565`, foi confirmado no console: nome do projeto **Social Hub**, ID imutável `melhores-da-casa`, YouTube Data API v3 já habilitada. Portanto, a cota que impediu criar outro projeto não impede o uso deste projeto existente. O usuário confirmou que ele foi reaproveitado e pode ser dedicado ao SocialHub. Não foram excluídos recursos nem alteradas permissões IAM.

A configuração herdada tinha cliente Web **Flamengo News**, consentimento **Melhores da Casa**, domínio `vid-craft-station.lovable.app` e redirect `https://vid-craft-station.lovable.app/api/public/youtube/callback`. O cliente público é `185889480565-g83i1imc98914rb8snc09t80fmaf234k.apps.googleusercontent.com`. Seu secret não foi exibido/copiado. A audiência estava **Em produção** e foi restringida a **Testando** para a homologação. Após confirmação específica do usuário, foram salvos o nome **SocialHub — homologação**, o redirect exato `https://socialhub-staging.pages.dev/auth/callback` e um usuário de teste, o endereço escolhido pelo próprio usuário. Nome/redirect conferidos após reabrir o cliente; lista confirmou um usuário de teste. O nome exibido no consentimento também foi atualizado para **SocialHub** e conferido após reload; domínio da homologação entrou na lista autorizada ao salvar o cliente, mantendo o domínio legado. Homepage/política de privacidade/termos ainda não preenchidos; não foram inventadas URLs legais nem enviado app para verificação/publicação.

Meta: após confirmação específica, o mesmo callback de homologação foi incluído e salvo em Facebook Login para Empresas. Persistência conferida após reload, validador exibiu **Este é um URI de redirecionamento válido para este aplicativo**. HTTPS obrigatório e modo estrito continuam ativos; login incorporado e SDK JavaScript continuam desligados. Os dois redirects antigos do Lovable foram preservados para não interromper o original; planejar retirada separadamente depois da reconexão validada. Naquela etapa de configuração não foi concedida permissão de conta social nem alterado o status de publicação do app Meta; o consentimento real foi concluído posteriormente, conforme abaixo. O fluxo atual usa autorização por código com escopos explícitos; a [documentação oficial de Login for Business](https://developers.facebook.com/documentation/facebook-login/facebook-login-for-business) admite `config_id` opcional no fluxo manual. Não foi criada configuração de system user.

Supabase: os valores privados `GOOGLE_CLIENT_SECRET` e `META_APP_SECRET` foram salvos pessoalmente pelo usuário. A conferência encontrou os dois IDs públicos ainda pendentes no formulário; foram salvos `GOOGLE_CLIENT_ID` e `META_APP_ID`, sem regravar os segredos. As quatro entradas constam na lista de secrets. Os digests das três flags continuam correspondentes a `false`. Nenhum segredo privado foi exibido, copiado ou registrado; a presença na lista não comprova a validade das credenciais. Evidências sanitizadas: `provider-oauth-configuration-result.json` (preparação anterior) e `provider-credentials-presence-result.json` (presença posterior).

Ao iniciar o teste YouTube, a revisão automática de segurança bloqueou o botão **Conectar com YouTube**, antes de executar a ação, porque o fluxo solicita acesso ao canal e permissão de upload/publicação e a autorização registrada cobria preparação, não o consentimento dessas permissões. Foi solicitada confirmação específica para OAuth Google/Meta, mantendo publicações, escrita em comentários e cron bloqueados. Nenhum caminho alternativo foi usado para contornar o bloqueio; a limitação foi resolvida pela autorização explícita registrada a seguir.

**Consentimento OAuth autorizado e YouTube conectado:** o usuário respondeu explicitamente **Sim, autorizo as conexões OAuth** e escolheu o canal **Você sabe como?**, além da Página Facebook de mesmo nome e seu Instagram vinculado. O seletor Google mostrava **Bolso Inteligente**: conferência em YouTube/Conta e nos detalhes da Conta de marca confirmou que esse é o nome da Conta de marca associada ao canal pedido. Não foi usada outra identidade por aproximação. Após consentimento para o perfil, `youtube.upload` e `youtube.readonly`, o callback retornou sucesso. Consulta SQL somente de metadados confirmou `youtube` conectado, nome **Você sabe como?**, canal `UCyUoMirhFC5Fff775TfuuIg`, token de acesso e refresh presentes. Seus valores não foram lidos. Evidência `youtube-oauth-real-verification.txt`. Não houve upload, publicação ou teste de renovação do token.

**Correção de destino Meta:** o callback usava a primeira Página retornada. Foi substituído por resolução explícita em `_shared/meta-page.ts`: quando `SOCIALHUB_META_TEST_PAGE_ID` está definido, consulta diretamente `/{page-id}?fields=id,name,access_token`, com Bearer no header e sem enumerar outros ativos; confere ID e dados necessários. Sem destino configurado, só aceita uma Página inequívoca e rejeita zero/múltiplas, sem escolher a primeira. Esta homologação foi fixada na Página aprovada `1527136853810267` (**Você Sabe Como?**), cujo ID foi conferido somente no controle específico dessa Página. O parâmetro é de homologação e global ao ambiente; antes de uso por vários usuários, substituir por seleção de destino por proprietário. A leitura de `instagram_business_account` usa token de usuário conforme a [referência oficial Page](https://developers.facebook.com/docs/graph-api/reference/page/). Erros de troca de tokens não registram mais o payload do provedor. O novo bundle `meta-oauth-chosen-page.txt` e `meta-page-update-manifest.json` preservam fontes/hashes; fonte implantada e reaberta conferida, `verify_jwt=false` mantido com a autenticação própria. Trinta e oito testes locais passaram, incluindo consulta direta, ID divergente/inválido, falhas do provedor, token ausente e rejeição de escolha ambígua.

A leitura genérica de todos os controles Meta foi recusada pela revisão automática, pois a lista inclui um ativo Seasonal Apply fora do escopo. Não se tentou contornar a recusa: apenas o controle da Página explicitamente escolhida foi lido/alterado. O consentimento Facebook chegou à revisão, que mostrou **duas Páginas selecionadas**, por manter uma seleção anterior além da Página solicitada. Esse consentimento não foi salvo pelo agente; a seleção final foi entregue ao próprio usuário, sem ler/remover o outro ativo. Não houve acesso por API a recursos do Seasonal Apply nem alteração de sua seleção/credenciais pelo agente.

**Facebook e Instagram concluídos pelo usuário e verificados:** o usuário informou ter selecionado somente **Você Sabe Como?**, salvo o consentimento Facebook e conectado também o Instagram. Perfil recarregado confirmou os três estados conectados. Consulta SQL somente de metadados confirmou Facebook **Você Sabe Como?** e Instagram **@vocesabecomo00**, ambos vinculados à Página exata `1527136853810267`, com tokens presentes; o Instagram tem identificador externo preenchido. YouTube continua conectado ao canal correto, com refresh presente. Os valores dos tokens não foram lidos nem copiados. TikTok permanece desconectado. A lista de secrets confirmou novamente `SOCIALHUB_ALLOW_REAL_PUBLISH` com digest de `false`; o aviso de homologação continua visível. Evidência local sanitizada: `provider-oauth-real-verification.txt`. Foram validados consentimento, troca de código e gravação da conexão; publicação, renovação dos tokens, upload e operações de comentários não foram testados. Nenhum conteúdo foi publicado.

Último frontend: deployment `e7e8fe4c-5392-4851-9191-6c5c5a0424b8`, fonte `2b0dcd61c37ad539ecdd62ce04a6b736b4769e7d`, status `deploy: success`; aviso TikTok atualizado e conferido no app. Evidência `oauth-readiness-final-deployment.json`. Após atualizar as cinco funções, dez chamadas sem JWT/com JWT fictício retornaram 401. Não houve concessão de acesso a conta social, troca de tokens ou publicação real.

Valores de homologação conferidos no código e no ambiente:

- Origem do aplicativo: `https://socialhub-staging.pages.dev`.
- Callback social comum, sem query ou barra final: `https://socialhub-staging.pages.dev/auth/callback`.
- Confirmação de cadastro Supabase retorna à raiz `https://socialhub-staging.pages.dev/`, já autorizada no painel. Esse fluxo é separado do callback social.
- Webhook Meta, se futuramente configurado: `https://vdlqirqbwlyydpqncysd.supabase.co/functions/v1/meta-webhook`; exige assinatura HMAC e token de verificação próprios. Nenhuma assinatura foi cadastrada nos provedores.

| Rede | Preparação necessária no aplicativo oficial | Configuração somente no backend | Estado atual |
|---|---|---|---|
| YouTube | Projeto `melhores-da-casa` / `185889480565` confirmado; API v3 habilitada, audiência Testando, cliente/callback salvos e um usuário de teste; documentos legais ainda pendentes | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Consentimento/troca de tokens reais passaram; conectado **Você sabe como?**, ID `UCyUoMirhFC5Fff775TfuuIg`. Publicação e renovação não testadas |
| Facebook / Instagram | App `3819208201543029` confirmado/reaproveitado; callback salvo; Facebook **Você Sabe Como?** e Instagram **@vocesabecomo00** conectados à Página autorizada | `META_APP_ID`, `META_APP_SECRET`; para webhook, `META_WEBHOOK_VERIFY_TOKEN` | OAuth real passou nas duas redes, tokens presentes no backend. Webhook e operações sociais ainda não testados. OAuth/comentários em `v25.0`; publicadores bloqueados ainda usam `v21.0`, que expira em 21/01/2027 |
| TikTok | Aplicativo e Login Kit Web, callback HTTPS exato e usuário de sandbox autorizado; aprovações separadas para escopos de conteúdo | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | Ausentes. Conexão não testada e `tiktok-publish` continua inexistente; manter o impedimento de publicação documentado |

As seis credenciais de aplicativos sociais não estão cadastradas nas secrets do projeto; somente as flags de bloqueio e origins foram configuradas. Nenhuma conta foi reconectada, permissão de provedor concedida, token importado ou publicação executada. As credenciais devem ser preenchidas diretamente no backend quando os aplicativos oficiais estiverem identificados, sem trânsito pelo chat.

Referências para a próxima execução: [Google OAuth Web Server](https://developers.google.com/identity/protocols/oauth2/web-server), [versões Meta](https://developers.facebook.com/docs/graph-api/changelog/versions), [TikTok Login Kit Web](https://developers.tiktok.com/docs/en/login-kit-web).

### Preparação TikTok: conexão somente de perfil

O usuário solicitou conectar **@vocesabecomo00** e entrou pessoalmente no TikTok for Developers. Foi criada a organização privada **SocialHub**, ID `7719305771456054293`, tendo a conta do usuário como proprietária, sem convidados. O usuário escolheu reaproveitar o aplicativo individual **Social Midia**, ID `7581855221291419660`. Dentro dele foi criado o sandbox **SocialHub homologação**, ID `7719313839388542977`, sem transferir sua propriedade nem alterar a configuração de produção.

O fluxo foi limitado ao escopo `user.info.basic`, sem `video.upload`/`video.publish`. O callback consulta somente `open_id,display_name`, campos permitidos pelo escopo básico; `username` exigiria `user.info.profile`, conforme a [referência TikTok](https://developers.tiktok.com/docs/en/tiktok-api-v2-get-user-info). A leitura de perfil deve retornar sucesso e o mesmo `open_id` do token. Perfil indisponível, sujeito divergente, token/refresh ausentes, validade inválida e escopo básico negado agora impedem marcar a conta conectada. Foi removido o fallback que usava `open_id` como nome após falha do perfil, assim como o log da resposta completa do token. A gravação confirma uma linha do usuário/plataforma atualizada.

As ferramentas Supabase voltaram a responder nesta etapa: `tiktok-auth-url` implantada como versão 10 e `tiktok-oauth` como versão 9, ambas `ACTIVE` e `verify_jwt=false`, preservando a autenticação própria. Evidência das fontes/bundles: `tiktok-profile-update-manifest.json`. Os 46 testes locais passaram, incluindo oito casos de contrato/identidade TikTok com transporte simulado; typecheck e build de staging passaram. O aviso conhecido do chunk principal ~875 KB permanece.

O frontend foi implantado em Cloudflare Pages, deployment `9ed6d6dc-9a27-46ac-a2d1-fe7a8d291596`, a partir do commit `e6d70e032229d91516d5f336273e8366f9524685`. O diálogo publicado foi conferido no navegador: informa somente acesso básico ao perfil e nome; continua declarando publicação TikTok indisponível e publicações reais bloqueadas. Facebook, Instagram e YouTube continuam exibidos como conectados; TikTok aparece desconectado.

No formulário do sandbox foram preparados nome **SocialHub**, descrição, categoria **Productivity**, plataforma Web, site `https://socialhub-staging.pages.dev/`, Login Kit e callback `https://socialhub-staging.pages.dev/auth/callback`, com `user.info.basic` incluído pelo Login Kit. O usuário confirmou especificamente salvar esse destino OAuth. A tentativa de **Apply changes** foi recusada pela validação do TikTok: faltam **App icon**, **Terms of Service URL** e **Privacy Policy URL**. Os demais erros técnicos foram corrigidos; a configuração permanece **não salva**, e não deve ser apresentada como aplicada. Não foram inventadas URLs legais nem reutilizadas políticas antigas de outros aplicativos. Foi solicitado ao usuário informar os materiais existentes ou pedir sua preparação para revisão.

O usuário pediu preparar os três materiais ausentes para revisão e informou o responsável e o contato público. Foram preparados `design/legal/termos.md`, `privacidade.md`, suas versões HTML e a página local `design/legal/index.html`. Os textos são **rascunhos não publicados**, descrevendo a homologação, os tokens no backend, os escopos de cada rede, infraestrutura, armazenamento de mídia em URLs públicas, revogação e solicitação de exclusão por e-mail. Não se presume botão de exclusão integral nem limpeza automática já implementados. A proposta de ícone foi gerada pela ferramenta integrada de imagens, com origem e prompt em `design/legal/logo-provenance.md`; a exportação `socialhub-icon-proposta.png` tem 1024 × 1024 pixels e 598385 bytes. Não houve troca do layout/favicons do app nem upload do ícone ao TikTok.

A revisão dos documentos consultou a [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), os [requisitos de cadastro TikTok](https://developers.tiktok.com/docs/en/getting-started-create-an-app) e as [políticas YouTube](https://developers.google.com/youtube/terms/developer-policies). Os compromissos YouTube de exclusão sob solicitação em até 7 dias e atualização/remoção de dados sujeitos ao limite de 30 dias exigem execução operacional pelo responsável; a automação de revogação/renovação/retenção continua pendente. Os documentos não certificam conformidade jurídica nem aprovação de provedor. A solicitação de aprovação deverá apresentar os materiais concretos antes de sua publicação como páginas oficiais.

Após a apresentação dos materiais, o usuário mandou continuar a configuração. As páginas oficiais de homologação foram preparadas em `public/termos.html` e `public/privacidade.html`, com links nas telas de acesso e no layout do aplicativo. O slogan da tela de acesso foi ajustado para não prometer publicação disponível. Typecheck, build de staging e `git diff --check` passaram; permanece o warning conhecido do chunk principal. A revisão automática inicialmente rejeitou o push dos documentos por conter nome/e-mail pessoais em um repositório público. O usuário autorizou explicitamente esse destino e a exposição desses dados no histórico; o push posterior foi concluído na branch de migração, commit `6542af0`, preservando a main.

Cloudflare Pages recebeu o deployment `07ba17a8-a430-4c54-936e-e53b9cec0977`, com 10 assets. As URLs públicas `https://socialhub-staging.pages.dev/termos` e `https://socialhub-staging.pages.dev/privacidade` foram abertas e conferidas no navegador sem login. O Pages normaliza os arquivos `.html` para as URLs sem extensão. A proposta local em `design/legal/` permanece identificada como rascunho histórico; os arquivos públicos são a versão de homologação publicada.

No portal TikTok, o ícone foi enviado e as URLs legais públicas foram preenchidas. **Apply changes retornou “Saved”**; os campos persistiram após a reconstrução do formulário. Sandbox `7719313839388542977`: nome SocialHub, categoria Productivity, plataforma Web, site da homologação, Login Kit, callback exato e somente `user.info.basic`. Produção não alterada; Content Posting API não adicionada. O primeiro fluxo de seleção de arquivo foi interrompido e retomado após conferir a página; o segundo upload foi aceito e o salvamento confirmado.

O painel Supabase confirmou o digest de `SOCIALHUB_ALLOW_REAL_PUBLISH` correspondente a `false`; ambas as flags de IA também seguem `false`. As credenciais TikTok ainda não constavam da lista. Foi preparado o formulário com os nomes `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET`, deixando ambos os valores vazios para preenchimento e salvamento pessoais pelo usuário. Nenhum secret TikTok foi lido, copiado ou salvo pelo agente.

Após o usuário concluir a etapa pessoal, o sandbox foi reaberto em uma aba separada para preservar o formulário de produção em que ele estava. A tabela **Target Users** confirmou **vocesabecomo00**, total **1 item**. No Supabase, os dois valores pendentes estavam vazios; após recarregar a lista, `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET` continuavam ausentes. Portanto, a inclusão da conta de teste foi concluída, mas a configuração de credenciais ainda não. O digest da flag de publicação permanece correspondente a `false`. Não foram lidos segredos nem tentado um OAuth destinado a falhar por falta de configuração.

Na conferência seguinte, a lista confirmou dois segredos novos com os nomes literais **Client key** e **Client secret A**. Portanto, os valores foram salvos pelo usuário, porém não nos identificadores que o backend consulta. A opção **Edit secret** mostra o nome como somente leitura e informa que o valor não pode ser recuperado, exigindo um novo valor para sobrescrever. Não há renomeação disponível nesse formulário. Nenhum valor foi exibido ou copiado, e nenhum dos segredos existentes foi removido. O formulário superior já contém os nomes corretos `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET`, ambos com os valores ainda vazios; falta o usuário preencher esses dois campos e salvá-los.

Na nova verificação, ambos os segredos passaram a constar com os nomes corretos. O fluxo real iniciado pelo SocialHub chegou à autorização TikTok, mas o provedor recusou **client_key** antes de apresentar consentimento. Foi comparado somente o identificador público do pedido com o **Client key** exibido no sandbox: são diferentes. O digest SHA-256 do segredo `TIKTOK_CLIENT_KEY` no painel corresponde à chave usada no pedido e não à chave do sandbox, descartando uma simples lista desatualizada. Nenhum Client secret, token, código OAuth ou URL completa com state foi registrado. A chave pública correta foi preenchida no formulário superior do Supabase, mantendo o nome `TIKTOK_CLIENT_KEY`; a linha `TIKTOK_CLIENT_SECRET` permanece vazia para preenchimento pessoal com o segredo do mesmo sandbox. Nenhuma alteração desse par foi salva pelo agente. A sessão do SocialHub foi devolvida ao perfil, para gerar um state novo no próximo teste.

O usuário informou ter salvo o Client secret correto. Na conferência, esse segredo constava da lista, mas o identificador público correto ainda estava no formulário, sem salvar. Foi removida somente a linha vazia e não salva de `TIKTOK_CLIENT_SECRET` do formulário superior; o segredo persistido não foi removido ou alterado pelo agente. O agente salvou apenas o identificador público `TIKTOK_CLIENT_KEY` do sandbox e confirmou sua igualdade pelo digest. A nova tentativa chegou à tela **SocialHub (Sandbox)** para **Você sabe como?**, solicitando somente avatar e nome de exibição. Foi pedida confirmação específica para o botão **Continuar**, que concede o acesso básico e aceita os termos apresentados. A consulta prévia ao banco confirmou TikTok ainda desconectado, sem access/refresh token; as outras três conexões seguem presentes. A flag de publicação permanece `false`.

O usuário confirmou especificamente continuar com o acesso básico e os termos apresentados. O TikTok retornou ao callback, mas a função respondeu 400. A consulta ao banco mostrou que o state novo foi consumido e não havia tokens nem conexão TikTok gravados. Logs de requisição confirmaram a chamada autenticada e o 400; não foram consultados cabeçalhos de autorização, corpos de requisição ou URLs com códigos/state.

Para distinguir a causa sem expor respostas sensíveis, o callback recebeu diagnóstico limitado a etapas fixas (`request`, `state`, `token`, `profile`, `save`), códigos internos e uma lista permitida de códigos públicos do provedor. Mensagens arbitrárias, corpos, códigos OAuth, tokens e credenciais não entram no log. Os **47 testes passaram**, incluindo teste específico de que detalhes e códigos arbitrários do provedor não são incluídos no diagnóstico. Bundle `tiktok-oauth` SHA-256 `0bc36e3c82cc98bbdfad10d812ed06b0992806e2916647c9d64255d633adad83`; callback implantado `ACTIVE`, versão **18**, mantendo `verify_jwt=false` e a autenticação própria. A função `tiktok-auth-url`, sem alterações, não foi reimplantada.

O novo teste do mesmo acesso básico já autorizado retornou novamente 400. O log sanitizado identificou **stage=token**, **code=token_exchange_rejected**, **providerCode=invalid_client**. A chave pública do sandbox já estava confirmada por digest; o par de credenciais usado na troca de tokens não foi aceito pelo TikTok. O perfil não foi consultado nem a conta marcada como conectada. Foi solicitado ao usuário atualizar pessoalmente somente `TIKTOK_CLIENT_SECRET`, copiando o valor completo da seção Credentials do sandbox correto e concluindo todas as confirmações de salvamento. A [referência oficial do endpoint](https://developers.tiktok.com/docs/en/oauth-get-a-user-access-token) confirma o contrato POST, corpo form-urlencoded, chave/segredo e callback exato usados pelo código.

Os checks do Supabase terminaram com os avisos já conhecidos de proteção de senhas vazadas desativada e avaliação de `auth.uid()` por linha em políticas. Não são a causa do erro TikTok e não foram alterados neste diagnóstico. Referências: [senhas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select).

Plano restante: atualizar pessoalmente o Client secret do sandbox correto, repetir OAuth e verificar identidade e presença de tokens no backend. Não contratar produto, adicionar Content Posting API, solicitar escopos de publicação ou submeter produção nesta etapa. O consentimento básico foi concedido, mas a troca por tokens falhou; a conta no aplicativo segue desconectada. Publicações seguem bloqueadas. [Referência Sandbox](https://developers.tiktok.com/docs/en/add-a-sandbox).

| Item | Evidência / estado |
|---|---|
| Origem | `ifplima-dev/vibe-post-sync-9620dd22`, público na consulta ao GitHub |
| Base auditada | `f87bbb89175231b3bc8e08c986c843521511e2dc` |
| Branch local | `codex/socialhub-migration-audit` |
| Checkout ligado ao chat | `C:\Users\Ifplima\.codex\worktrees\socialhub-migration\vibe-post-sync-9620dd22` |
| Clone de origem, sem alteração da main | `C:\Users\Ifplima\Desktop\EDITOR_AUTOMATICO\socialhub` |
| Ferramentas verificadas | Git 2.55, Node 24.19, npm 11.17; dependências locais instaladas com `--ignore-scripts` |
| Backend local | Não iniciado: Deno, Docker e Supabase CLI não encontrados no PATH; nenhuma ferramenta global instalada |
| Configuração frontend | `.env.local` ignorado e `.env.staging` público com URL/chave publishable do projeto independente; publicação bloqueada |
| Publicação | Bloqueada por padrão no backend; nenhuma integração declarada operacional |

## Arquitetura auditada

React 18 + Vite 5 + TypeScript, SPA com React Router 6; TanStack Query para cache, Tailwind/shadcn/Radix e ícones Lucide. O frontend fala diretamente com Auth, PostgREST, Storage, Realtime e Edge Functions do Supabase. Não há servidor Node de aplicação, worker durável ou suite de testes na base original.

As rotas existentes cobrem autenticação/callback, dashboard, upload, upload em massa, geração, agendamentos, analytics, perfil e teste OAuth do YouTube. Contas e histórico estão embutidos no perfil; comentários em painel. Calendário editorial completo e notificações persistentes ainda não existem. O diretório `src/components/ui` é principalmente infraestrutura de componentes.

O banco originalmente possui sete tabelas de domínio: `profiles`, `connected_accounts`, `videos`, `scheduled_posts`, `video_stats`, `comments`, `ai_caption_settings`; autenticação usa `auth.users`. Há RLS por usuário, mas isso não protege funções que usam `service_role` e aceitam o proprietário informado pelo cliente. O trigger de cadastro cria perfil e quatro linhas de conexão, uma por plataforma.

### As sete migrações originais

| Prefixo do arquivo | Conteúdo |
|---|---|
| `20251204134404` | Perfis, contas, vídeos, agendamentos, estatísticas, RLS, bucket público `videos`, triggers de cadastro e timestamps |
| `20251205224159` | IDs Meta/Instagram, expiração dos tokens, tabela e políticas de comentários |
| `20251206000702` | Unicidade de comentário por plataforma e ativação de Realtime |
| `20251206110207` | URLs múltiplas e tipo de mídia para carrosséis |
| `20260630123856` | Remove SELECT público em objetos; revoga função privilegiada; tentativa de revogar leitura de tokens; nega escrita em estatísticas |
| `20260821135544` | Mensagem de erro no agendamento |
| `20260822190253` | Preferências individuais de legenda/IA e RLS |

Foi aplicada a **oitava migração**, `20261213000000_security_preparation.sql`: estados OAuth privados, recibos por plataforma, privilégios de conexão somente no servidor, conferência de dono do vídeo e proteção contra exclusão de mídia vinculada à fila. A **nona**, `20261214000000_explicit_authenticated_grants.sql`, remove grants herdados antes de conceder os privilégios esperados ao cliente. As migrações já aplicadas foram preservadas.

As migrações reconstruíram o esquema vazio e passaram nos testes descritos acima. Não contêm dados, objetos binários do Storage, credenciais dos aplicativos sociais, secrets do backend, configuração de e-mails/URLs Auth, aprovações OAuth ou configuração do cron. Nenhum reset remoto foi executado.

### Edge Functions: 14 presentes, não 15

| Função | Implementação observada / situação |
|---|---|
| `meta-auth-url` | Escopos para páginas/Instagram; passou a exigir usuário e gerar state vinculado ao backend |
| `meta-oauth` | Troca e prolonga token, escolhe a primeira página e salva conexão; state de uso único preparado; seleção de página e renovação ainda precisam evoluir |
| `meta-publish` | Publicação Meta de vídeo/imagem/carrossel; Facebook Reels via upload; autenticação e bloqueio de publicação preparados |
| `meta-comments` | Busca, responde, oculta e apaga via Graph; autenticação preparada, escrita bloqueada em homologação; endpoints por plataforma e propriedade do comentário precisam de testes |
| `meta-webhook` | Recebe comentários; passou a exigir assinatura HMAC do corpo original e não registrar payload completo/token de verificação |
| `save-manual-token` | Inspeciona permissões e resolve token de página; passou a exigir dono autenticado; conferir app emissor e logs antes de produção |
| `process-scheduled-posts` | Invoca provedores e atualiza fila; secret dedicado do cron, bloqueio padrão, claim condicional, recibos e sucesso total preparados |
| `tiktok-auth-url` | Solicita somente `user.info.basic`; configuração validada antes de persistir state, origem restrita |
| `tiktok-oauth` | Só salva após validar token, escopo básico, validade e identidade correspondente; sem renovação automática completa nem publicação implementada |
| `youtube-auth-url` | `youtube.upload`, `youtube.readonly`, perfil; removido callback fixo do Lovable |
| `youtube-oauth` | Troca código, lê canal e persiste conexão; callback configurável e state preparado |
| `youtube-publish` | Renova token e usa upload resumível, mas ainda carrega todo o vídeo em memória; autenticação, bloqueio e restrição de origem da mídia preparados |
| `generate-post` | Dependia obrigatoriamente de `LOVABLE_API_KEY`, até para modo simples; agora funciona sem chave com rascunho determinístico e IA independente opcional |
| `generate-image` | Gateway Lovable com fallback OpenAI automático; removido gateway e desabilitado por padrão, com provedor independente opt-in |

**`tiktok-publish` está ausente**: é chamada pelo agendador e pelo upload individual. Não foi criada uma implementação fictícia. A documentação oficial considera inadequado Direct Post para um utilitário limitado às contas do usuário/equipe; clientes sem auditoria têm restrições adicionais. Avaliar um fluxo oficial permitido e sua aprovação antes de prometer publicação em escala no TikTok. [Diretrizes oficiais](https://developers.tiktok.com/doc/content-sharing-guidelines/).

## Segurança: achados e ajustes

| Prioridade | Achado na base | Tratamento / pendência |
|---|---|---|
| Crítica | Agendador público, sem validação, opera com service role | Wrapper exige secret exclusivo de pelo menos 32 caracteres; chave pública, JWT comum e service role não substituem esse secret |
| Crítica | OAuth, token manual, comentários e publishers confiam no `userId` do JSON | Wrapper consulta Auth `/user`, rejeita divergência e injeta o ID autenticado; chamadas administrativas internas aceitas somente nos publishers apropriados |
| Alta | State Meta era só o nome da plataforma; TikTok/YouTube geravam valor sem consumo no servidor | Nonce com hash, dono, plataforma, URI e expiração de 10 min; DELETE RETURNING para uso único; comparação adicional no navegador |
| Alta | Webhook POST sem assinatura e logs contendo eventos/token | Validação `x-hub-signature-256` sobre bytes originais; logs sensíveis diretos removidos |
| Alta | Revogação por coluna não anulava eventual SELECT na tabela; frontend usava `select('*')` | Migração revoga privilégios amplos e libera só metadados; frontend usa projeção explícita; hook de escrita direta sem consumidores removido |
| Alta | URL arbitrária no download do YouTube / pull da Meta | Restrição ao storage e caminho do proprietário neste ambiente; download YouTube recusa redirecionamentos; R2 não é liberado implicitamente |
| Alta | Publicações reais podiam acontecer durante testes | Publicação, cron publicador e ações de escrita de comentários exigem opt-in explícito; padrão bloqueado |
| Alta | Corrida entre execuções do cron e sucesso parcial apresentado como publicado | Claim `scheduled -> publishing` condicional e recibos incrementais preparados; só todos os destinos bem-sucedidos produzem `published` |
| Alta | Mídia pode ser apagada mesmo vinculada a pendência | Política preparada protege referências públicas atuais em agendados, processamento e falhas recuperáveis; não há limpeza automática |
| Média | Bucket público e tokens em texto no banco | Preservado contrato atual para não quebrar pulls; tokens agora server-only no SQL proposto. Migrar para armazenamento privado/URLs assinadas e Vault/criptografia em etapa posterior |

`verify_jwt=false` sozinho não é evidência de falha: callbacks/webhooks/cron podem exigir outras formas de autenticação. Na base original, 12 funções tinham esse ajuste explícito e não validavam usuário no código. Agora 13 handlers passam pelo wrapper e o webhook usa HMAC; os 14 estão explícitos no config. É essencial implantar **código + migração + secrets** juntos em homologação. Não copiar apenas o config para o ambiente antigo.

Ainda faltam: rate limiting persistente, validação integral dos schemas de entrada, saneamento dos demais logs/erros dos provedores, isolamento/criptografia dos tokens, permissões de todos os tipos de comentário e testes negativos reais de RLS. O wrapper não torna automaticamente os adaptadores legados prontos para produção.

### Exposição de credenciais

Foi verificado o `.env` atual e os blobs únicos alcançáveis pelas referências locais do clone: **209 commits, 338 blobs**. Nos padrões pesquisados de JWT, chaves privadas e tokens GitHub/OpenAI/Google/AWS, o único achado foi um JWT com papel `anon` em `.env`. Os outros campos eram identificadores/URL de projeto. Nenhum valor foi impresso nesta entrega.

Uma chave `anon` é pública por projeto; sua proteção depende de RLS e da autenticação das funções. Não foi demonstrada exposição de `service_role` ou de secrets dos provedores. A varredura por padrões não é garantia de ausência de segredos em todo formato, referências apagadas, logs, painéis ou assets fora do Git.

O `.env` foi removido **deste checkout**, os padrões de ignore foram ampliados e foram criados exemplos sem credenciais. A exposição histórica permanece no Git original. Recomenda-se tornar o repositório privado e conferir/rotacionar qualquer segredo privilegiado potencialmente exposto, em especial após revisar o backend. Não foram alteradas visibilidade, chaves ou histórico remoto. Não se deve rotacionar indiscriminadamente a chave de assinatura de JWT apenas por existir uma chave pública anon.

## Publicação em massa: limites reais da implementação

Já existe seleção de até 50 vídeos, upload paralelo com limite de 3, legendas individuais, plataformas por item, agendamento individual e persistência de blobs em IndexedDB. Isso será reaproveitado.

Antes de liberar publicação real, corrigir e testar:

1. `UNIQUE(user_id, platform)` permite uma conta por plataforma. Para várias contas da mesma rede, migrar para destinos por `connected_account_id` e identificador externo, com escolha explícita de página/canal.
2. O imediato do lote e o botão de publicar em Agendamentos usam `meta-publish` para todas as plataformas. Precisam compartilhar roteamento correto, incluindo a indisponibilidade explícita do TikTok.
3. `retryFailed` altera estado React e chama processamento com uma fila antiga. Reupload e retentativa após sucesso parcial podem duplicar conteúdo. Persistir identidade do item, mídia já enviada, destino e recibo; usar chave idempotente e restrição SQL. Não reenviar automaticamente após timeout ambíguo.
4. O AbortController atual não interrompe os uploads/chamadas em andamento, e a fila IndexedDB não é separada por usuário. Tratar cancelamento e isolamento de sessão antes do uso compartilhado.
5. O cron ainda tem loops síncronos de processamento Meta de até 5 min e vários destinos. O plano Free limita workers a 150 s e 256 MB; upload YouTube em blob inteiro também conflita com memória. Mover para pequenas etapas persistidas e uploads por chunks, respeitando `Retry-After`, quotas e consentimento. [Limites oficiais](https://supabase.com/docs/guides/functions/limits).
6. A captura condicional e os recibos introduzidos reduzem riscos no cron, mas não entregam idempotência completa entre todos os caminhos. Um crash após aceite do provedor e antes de salvar o recibo exige reconciliação manual.
7. `src/lib/timezone.ts` tem sinais de conversão invertidos para navegadores fora de Brasília e formatação que pode aplicar o deslocamento duas vezes. Cobrir São Paulo/UTC/outros fusos com testes antes da liberação de agenda.

Ainda não há uma fila durável completa por conta/plataforma, endpoint comum de enfileiramento nem UI de falhas parciais. Esses itens não são apresentados como concluídos.

## Infraestrutura proposta e mídia

| Serviço | Uso proposto | Franquia / limite e decisão |
|---|---|---|
| GitHub | Código e revisão em branch | Original preservado; repositório vinculado ao Supabase, deploy automático desativado |
| Supabase Free exclusivo | Auth, Postgres/RLS, Edge Functions, Realtime e Cron | Projeto `vdlqirqbwlyydpqncysd` informado pelo usuário; verificar plano/quotas e configurações antes de implantar. Franquias consultadas em 13/12: 500 MB de banco por projeto, 1 GB de Storage, 5 GB de egress e 500 mil invocações |
| Cloudflare Pages | SPA estática | Homologação implantada em `socialhub-staging.pages.dev` por Direct Upload; build `npm run build:staging`, saída `dist`, Node 24. Sem integração Git automática |
| Cloudflare R2 Standard | Opção para mídia original maior que o teto do Supabase | 10 GB-mês, 1 milhão de operações A e 10 milhões B na franquia; egress sem cobrança, excedentes e outros componentes podem custar. Não habilitado |

Fontes: [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [limites Pages](https://developers.cloudflare.com/pages/platform/limits/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

O Supabase Free limita arquivo a 50 MB, o que inviabiliza muitos vídeos longos originais. Upload resumível não remove esse teto. [Limites de arquivo](https://supabase.com/docs/guides/storage/uploads/file-limits).

Os vídeos atuais são enviados como `File` sem recompressão. Imagens são comprimidas automaticamente para cerca de 2 MB / 2048 px; oferecer preservação do original como opção no fluxo revisado. Miniaturas via canvas não substituem a mídia original. Não guardar vídeos no pacote da SPA.

Recomendação: testar mídia pequena no Supabase; para vídeos grandes, avaliar R2 antes de contratar/ativar cobrança. A evolução exige upload multipart direto com URLs autorizadas no backend, CORS restrito, metadados de proprietário/tamanho/hash, controle de quotas e URL de leitura com validade suficiente para cada API. URLs públicas permanentes e URLs expiradas antes do pull são riscos distintos. O domínio de pull pode exigir verificação de propriedade na plataforma.

Não configurar regra de retenção cega no bucket. A limpeza precisa verificar todos os destinos pendentes, recibos, período de recuperação e tentativas ambíguas. Nenhuma mídia ou registro foi apagado do projeto remoto.

## Independência do Lovable e IA

Removidos do runtime/config/lockfile: `lovable-tagger`, os dois plugins `@lovable.dev/*`, broker de sessão via postMessage, URLs fixas de callback e chamadas ao AI Gateway. Os documentos históricos `.lovable/` permanecem apenas como proveniência; não são carregados pela aplicação. Busca em `src`, funções, package/lock e Vite não encontrou referências ativas a Lovable após os ajustes.

| Alternativa | Custo e limitação | Estado |
|---|---|---|
| Redação manual / rascunho determinístico | Sem custo de API; não faz inferência nem garante texto final de qualidade | Disponível no código; handler real testado com Auth simulado e sem chave |
| Modelo de texto local com endpoint compatível | Sem tarifa de API no hardware próprio; exige recursos, modelo/licença apropriados e conexão segura entre backend e máquina | Arquitetura configurável; nenhum modelo/servidor instalado |
| Provedor externo OpenAI-compatible | Cobrado conforme provedor/modelo; só ativar com autorização e orçamento | `AI_BASE_URL`, chave e modelo no backend, com opt-in desabilitado por padrão |
| Imagem enviada pelo usuário | Sem custo de geração; depende da mídia disponível | Fluxo existente preservado |
| Geração de imagens independente | Pode ser local com custo de processamento ou API paga; resposta precisa fornecer base64 no contrato atual | Opt-in separado e desativado; retorno 503 testado sem chamada ao provedor |

O gerador de texto já não exige chave Lovable. A indisponibilidade de imagem não impede que o rascunho textual fique editável. Não foram consumidos créditos de IA nem se presume que a assinatura ChatGPT cubra APIs de terceiros.

## Proposta visual para avaliação

Abrir `design/socialhub-studio.html` diretamente no navegador; é um documento de proposta, fora do bundle funcional. Não recebe arquivos nem chama redes/APIs. Contém navegação demonstrativa para dashboard, upload, lote, calendário, analytics, criação, comentários e acesso/perfil.

- Grafite `#101014`, superfícies `#19191f` / `#202027`, destaque roxo `#aa8aff`, bordas discretas e gradiente concentrado na área principal.
- Tipografia de sistema nesta proposta; manter fontes locais ou empacotadas na versão final. Ícones lineares consistentes e navegação lateral no desktop; barra inferior adaptada no celular.
- Fila em destaque, estados vazios honestos, rascunhos e resultados por destino. Analytics sem métricas/curvas fabricadas.
- Perfil, notificações, histórico e contas reaproveitarão os componentes existentes na repaginação completa. A proposta não representa a implementação final de todos esses fluxos.
- Dashboard aberto e inspecionado visualmente no Chrome desktop via arquivo local. O navegador interno não anexou, e localhost não respondeu ao Chrome; não foram alteradas proteções para contornar isso. Navegação completa e viewport móvel não foram inspecionados; o controle detectou entrada manual do usuário e a revisão foi encerrada.

No aplicativo atual foram feitos somente ajustes pontuais: metadados SocialHub, correção da ordem do CSS import, remoção de indicador de notificação sem dados e de ranking de vídeos sem métricas. O tema/layout funcional completo permanece para a próxima etapa.

## Validação local e pendências

| Verificação | Resultado |
|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund` | Concluído; nenhum script de instalação executado |
| `npm run typecheck` | Passou para frontend e configuração Vite |
| `npm test` | 47 testes passaram: auth/dono/cron, bloqueios, assinatura, mídia, redirects/state, IA sem provedor, entradas OAuth simuladas, Página Meta, identidade TikTok e diagnósticos sem dados sensíveis; não equivale a integração TikTok real concluída |
| Sintaxe das fontes Edge via compilador TS | 16 fontes verificadas, zero erros sintáticos; não equivale a `deno check` ou implantação |
| `npm run build` | Passou com Vite 5.4.21; warning de chunk principal ~875 KB, otimização pendente |
| `npm run lint` | Estado final e base original: 24 erros / 12 warnings, sem aumento; base medida em 115 arquivos de HEAD sem alterá-lo. São principalmente `any`, interfaces vazias, import require e warnings de hooks/Fast Refresh |
| `npm audit` antes / após correções compatíveis | 25 avisos (1 crítico, 18 altos, 6 moderados) -> 16 (0 críticos, 3 altos, 13 moderados); sem `--force` |
| Dependências ainda pendentes | React Router/Zod têm avisos altos; tooling de Vite/esbuild, typography e cadeia glob/minimatch têm avisos moderados. Não liberar produção sem avaliar patches/atualizações e seus impactos |
| Migrações e RLS reais | Nove versões aplicadas; isolamento de dois usuários, trigger e privilégios testados em transação com rollback |
| Edge Functions remotas | 14 implantadas; testes negativos de autenticação passaram, incluindo 401 na nova versão Meta. Entradas OAuth autenticadas e callbacks reais YouTube, Facebook e Instagram passaram; outras operações autenticadas ainda pendentes |
| Storage real | Bucket e políticas criados; nenhum teste de upload/download/exclusão de objeto real |
| Cadastro/login/recuperação de senha reais | Cadastro, confirmação e login confirmados no painel/banco e sessão do app; recuperação pendente |
| Upload, reconexão social, cron e publicação reais | YouTube, Facebook e Instagram conectados aos destinos escolhidos e validados no banco; TikTok pendente. Upload, cron e publicação não executados |
| Cloudflare Pages e Git integration | Homologação online por Direct Upload; Supabase vinculado ao repositório; automações de deploy continuam desativadas |
| Integridade do diff | `git diff --check` sem erro na revisão local |

Os testes de publicação são simulações do limite de segurança com função falsa e transporte de Auth simulado. Não comprovam a integração com YouTube/Meta/TikTok. Os testes dos handlers `generate-post` / `generate-image` executam o código real com imports Deno resolvidos localmente e nenhum provedor de IA conectado.

## Próxima execução: banco vazio e homologação

1. Plano Free, migrações/funções e vínculo do repositório confirmados. Manter deploy automático desativado enquanto a main não receber as correções revisadas. Não ativar branching pago nem deixar o código antigo sobrescrever as correções.
2. Histórico, grants, trigger e isolamento de dois usuários verificados. Ainda testar estados OAuth com usuário autenticado, retenção com mídia real e fluxos Auth/Storage completos. Não rodar `db reset` em projetos remotos ou existentes; não reaplicar migrações já registradas.
3. URL/chave pública, homologação hospedada e retornos/origins exatos estão configurados. Cadastro, confirmação e login válidos concluídos; testar recuperação de senha quando necessário; não copiar o `.env` histórico.
4. As 14 funções e flags estão implantadas; manter os bloqueios. JWT ausente/inválido, cron indevido e webhook sem assinatura foram testados remotamente. Testar usuário autenticado tentando outro proprietário e assinatura adulterada com secret de homologação quando os aplicativos sociais forem configurados.
5. Criar/ajustar aplicativos oficiais Meta/Google/TikTok do SocialHub. Cadastrar callbacks exatos de homologação, consentimento/privacidade/domínios, permissões e eventuais revisões. Reconectar contas; não importar tokens antigos.
6. Corrigir fila comum, múltiplas contas, idempotência, cancelamento, fusos e processamento em etapas. Validar publicação **simulada** por destino, inclusive limites, falha parcial e timeout ambíguo. Tokens ausentes devem gerar erro verificável.
7. Após avaliação da proposta visual, repaginar os componentes existentes por fluxo e verificar responsividade/acessibilidade, estados de carregamento/erro e dados reais.
8. Homologação Pages, headers, fallback e preflight verificados no domínio hospedado. Manter deploy explícito e os bloqueios enquanto os fluxos reais de Auth/Storage e as integrações não passarem. Não ativar automação de Git antes da validação completa.
9. Só depois de testes e autorização explícita de publicação real, decidir se habilita cron. Usar Vault para secret dedicado, `pg_cron` + `pg_net`, invocações curtas e frequência compatível com quotas. Nenhum cron automático foi preparado para ativação acidental. [Guia oficial](https://supabase.com/docs/guides/functions/schedule-functions).

## Preparação para produção pessoal — Facebook, Instagram e YouTube — 15/12/2026

Escopo autorizado: revisar e corrigir as três redes para uso pessoal. TikTok ficou fora desta etapa. Publicações reais, cron, IA e serviços pagos permanecem desativados.

- Publicação manual, lote e Agenda usam o mesmo fluxo por destino. YouTube não é mais encaminhado ao publicador Meta. Cada operação tem ID estável, hash do conteúdo, progresso persistido e lease atômico no banco; resultados parciais ficam visíveis. Uma resposta perdida após escrita não inicia outra publicação automaticamente.
- Instagram usa containers persistidos, consultas espaçadas e publicação somente após processamento. Facebook Reels confirma a fase de publicação; imagens e carrosséis têm recibos próprios. YouTube usa sessão resumível, blocos de 8 MiB, consulta de offset após falha e confirmação do processamento/visibilidade efetiva. Privacidade e público infantil são escolhas explícitas; padrão privado.
- Credenciais de Google são renovadas no backend. A reconexão preserva o refresh token anterior somente para o mesmo canal, exige um único canal e verifica a persistência. Importação manual de tokens foi desativada; reconexões devem usar OAuth oficial. Respostas e logs dos callbacks corrigidos não refletem detalhes privados dos provedores.
- O backend exige tanto `SOCIALHUB_ALLOW_REAL_PUBLISH=true` quanto uma lista explícita `SOCIALHUB_PUBLISH_PLATFORMS`. Nenhuma liberação foi feita. A função `social-health` verifica apenas os destinos próprios selecionados e renova o acesso Google existente, sem enviar conteúdo.
- Fila local foi separada por usuário, com proteção contra troca de sessão durante envio. Pausar encerra as próximas etapas do navegador; não apaga operações da Agenda. Exclusão de um agendamento iniciado é impedida no banco e não produz confirmação falsa na interface. Horários Brasília foram corrigidos, incluindo mudanças de dia em outros fusos.
- Uploads de vídeo foram limitados a 50 MiB, compatíveis com o plano Free atual. Imagens PNG/WebP selecionadas para Instagram são convertidas em cópias JPEG; originais permanecem locais.

Validações desta revisão:

| Verificação | Evidência / resultado |
|---|---|
| Migração real | `20261215102516_reliable_publication_jobs`; tipos regenerados a partir do projeto |
| Banco | Transação com rollback passou: lease único, proprietário incorreto recusado, inserção com ID estável, isolamento entre usuários, estado privado inacessível e status publicado não forjável pelo cliente |
| Testes locais | 72 testes da suíte completa passaram; mais quatro testes específicos do callback YouTube passaram, incluindo preservação de refresh, troca de canal, consentimento ausente e sanitização |
| Tipos | Frontend e configuração Vite passaram; oito entrypoints Edge e suas dependências passaram no TypeScript estrito com tipos do SDK instalado |
| Limite local | `deno check` não executado: o download da ferramenta foi bloqueado pela revisão automática. Não foi instalado Deno; validação local TypeScript e execução das funções implantadas são evidências distintas |
| Funções implantadas | `meta-publish`, `youtube-publish`, `process-scheduled-posts`, `publish-scheduled-post`, `social-health`, `youtube-oauth`, `meta-oauth`, `save-manual-token`; nenhuma função TikTok foi implantada nesta etapa |
| Autenticação remota | 16 tentativas sem credencial/com credencial inválida recusadas: 401; endpoint exclusivo do cron retorna 403 com credencial inadequada |
| Dependências | Vite 6.4.6, React Router 7.18.7, Zod 4.6.7 e patches compatíveis; `npm audit` terminou com zero vulnerabilidades conhecidas na árvore npm. Não equivale a auditar módulos Deno externos não presentes nessa árvore |
| Build | Homologação compilada; warnings de chunk principal ~922 KB e comentários de anotação Zod removidos pelo Rollup. Nenhum deles indica falha funcional; divisão do bundle continua pendente |
| Advisors Supabase | Nenhum novo alerta de segurança desta migração. Permanecem proteção contra senha vazada desativada e 19 avisos de desempenho RLS preexistentes; nenhuma contratação/alteração global foi feita |
| Google | URLs públicas de início, privacidade e termos salvas no branding. Após confirmação explícita do usuário, mudança aplicada e status **Em produção** observado no Console. E-mail de suporte atualizado pelo usuário e conferido no branding; contato legal público permanece o autorizado nos documentos |

Frontend implantado no Pages existente em `f0ed0f49-4640-43b8-a765-35c38d8cdca9`, fonte `fcc3c7437d152212ce2d51b4e52172e57b751892`; deploy confirmado como sucesso. O teste autenticado pelo botão Verificar conexões passou ao vivo para a Página Você Sabe Como?, Instagram vocesabecomo00 e canal YouTube Você sabe como?. A renovação Google foi confirmada por nova expiração persistida no banco, preservando refresh token; nenhum token foi extraído pelo navegador. Formulário de upload mostrou privacidade privada por padrão, escolha obrigatória de público infantil, limite de 50 MiB e TikTok indisponível para envio. Navegação Upload/Massa/Agenda e carregamento da fila local vazia passaram na sessão existente após a atualização do roteador.

Lint direcionado aos novos módulos de publicação e handlers corrigidos: passou. Lint completo ainda contém dívida anterior em componentes de UI, comentários e outros fluxos; a revisão anterior mediu 18 erros / 12 warnings antes da remoção do `any` no callback. Não foi declarado lint global aprovado. O teste da fila com arquivos, upload/download/exclusão Storage e escrita real nas redes não foi executado.

Banco após validação: zero publication_jobs, zero scheduled_posts; extensão pg_cron ausente. Nenhum upload social nem publicação real foi executado. Disponibilidade de OAuth/leitura não comprova permissão efetiva de publicação; a primeira publicação exigirá conteúdo e autorização específicos. Cron continua sem ativação.

OAuth Google foi enviado para produção após confirmação do usuário e verificado como **Em produção**. Reconexão iniciada para emitir um consentimento já nesse modo, sem depender da duração de sete dias atribuída durante Testando. A mesma conta Google autenticada foi selecionada; o fluxo parou no aviso Google **O Google não verificou este app**, para revisão e conclusão manual pelo usuário. Nenhum novo consentimento foi concedido pelo agente nem callback novo executado após a mudança; a conexão anterior e seu refresh token funcional permanecem preservados. A tela de confirmação de produção e a etapa de reconexão foram mantidas no navegador interno. Uso pessoal e envio para produção não equivalem a verificação do app pelo Google.

Referências atuais: [limites Free do Storage](https://supabase.com/docs/guides/storage/uploads/file-limits), [Instagram publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing), [upload resumível YouTube](https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol), [quotas e auditoria YouTube](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits?hl=en). A documentação YouTube atualizada em 23/11/2026 informa que projetos não verificados podem enviar vídeos públicos/não listados dentro da quota padrão; a regra histórica de privado obrigatório não foi usada como bloqueio atual.

Revisão após retorno do usuário, 15/12/2026 11:08 UTC: botão Verificar conexões passou ao vivo novamente para Facebook, Instagram e YouTube; modo Google Em produção e alteração do suporte confirmados pela interface. A reconexão nova não foi confirmada no backend: data de conexão YouTube permaneceu anterior à mudança para produção, não houve chamada a youtube-oauth no intervalo do fluxo e o nonce de 10:57 UTC continuou sem consumo até expirar às 11:07 UTC. A autorização anterior segue funcional e com refresh token; não confundir isso com conclusão do novo consentimento. Zero jobs/postagens e pg_cron ausente. Será necessário reiniciar pelo Perfil e concluir o retorno ao app. Nenhum bloqueio de publicação foi removido.

### Upload pessoal: título do arquivo e Reels fixo

Solicitação implementada: ao selecionar ou arrastar um vídeo, o título inicial usa o nome do arquivo sem a extensão, preservando pontos internos, acentos e underscores, limitado aos 100 caracteres aceitos. O título permanece editável; remover a mídia limpa o campo. Upload em massa reutiliza a mesma regra.

A tela de upload agora aceita somente um vídeo e exibe Reels 9:16 como formato fixo, sem alternativas de feed, paisagem ou Stories. O arquivo original não é recortado nem convertido; a prévia usa o enquadramento vertical. Os publicadores Meta de vídeo já usam REELS/video_reels e não foram alterados. Verificações de nomes e build de homologação passaram. Deploy `9cf511b3-bc7e-470a-a5c3-5e9d51c138f8`, fonte `37b325a2822c444d6d1c71771468c2434ca1adfe`, confirmado como sucesso. Interface hospedada conferida: formato fixo Reels 9:16, seleção de um único vídeo (`accept=video/*`, sem multiple), Publicar Agora desabilitado e banner de bloqueio presente. A derivação do título foi conferida com nomes comuns, pontos internos, extensão maiúscula, ausência de extensão e limite de tamanho; não foi feito novo upload de arquivo real no navegador. Flags de publicação permanecem desativadas; nenhum arquivo foi enviado às redes.

## Liberação pessoal de publicações e agendamento — 15/12/2026

O usuário autorizou explicitamente liberar Facebook, Instagram e YouTube, inclusive agendamento, para fazer seu primeiro teste e enviar lotes de até 30 vídeos. Esta autorização substitui o bloqueio anterior somente para essas publicações. TikTok, IA e escrita de comentários continuam desativados. Nenhum conteúdo foi escolhido ou enviado pelo agente.

- Backend configurado com publicação real habilitada, allowlist exclusiva `facebook,instagram,youtube` e restrição ao proprietário na configuração privada. Frontend compilado com liberação correspondente. Moderação de comentários foi separada da flag de publicação; endpoint Meta de comentários agora permite somente leitura de posts com recibo próprio e não contém operações de resposta, ocultação ou exclusão, tokens em URLs nem logs de identificadores.
- Lote limitado a 30 vídeos, com título do arquivo e Reels 9:16. Configuração comum aplica horário inicial, intervalo, privacidade e público infantil do YouTube aos itens ainda não enviados. Cada arquivo é armazenado e salvo na Agenda antes de aguardar o provedor, permitindo subir o lote sem esperar o processamento do primeiro Reel. Status finais vêm do banco; retentativas usam o ID original.
- Storage Free: orçamento conservador de 1.000.000.000 bytes, 50 MiB por arquivo. O total pendente é comparado ao espaço antes do upload; 30 arquivos no tamanho máximo não cabem nesse orçamento. Nada foi contratado e não há exclusão automática de arquivos.
- Migrações `20261215113939_enable_personal_publication_scheduler` e `20261215121006_due_publication_filter`: reservas atômicas de cota por destino, lease único do worker, uso de armazenamento e seleção apenas de posts efetivamente prontos. Esperas por horário/cota não geram chamadas Edge contínuas.
- Worker avança até seis posts por chamada, com até três etapas simultâneas. Novas etapas param de iniciar após 15 segundos, mantendo margem para operações de rede de até 54 segundos e lease de 90 segundos. Cada publicação conserva seu lease individual e prevenção de repetição em resposta ambígua. Uma conexão expirada agora também preserva intenções de escrita ainda não confirmadas.
- Cron ativo a cada dez segundos, condicionado a trabalho pronto e lease livre. Credencial aleatória criada no Vault pelo banco, sem exportar o segredo; Edge recebe somente seu verificador SHA-256. O padrão de fila temporária `pg_net` mantém cabeçalhos legíveis aos papéis com acesso SQL ao schema, conforme advertência oficial; a tentativa de revogar ACL padrão não mudou o grant herdado da plataforma. Não foi alegado isolamento dessa fila contra administradores de banco. A seleção de schemas da Data API mostrou somente `graphql_public` e `public` como opções; nenhuma configuração foi alterada nessa inspeção. Teste autenticado `probe` retornou HTTP 200 com `processed:0`, antes de qualquer leitura de posts ou processamento; código remoto foi comparado ao bundle e fila vazia foi confirmada. Conferência final: cron ativo, 45 execuções bem-sucedidas, zero falhas, zero publication_jobs, zero scheduled_posts e zero objetos Storage.

Limites conferidos:

| Plataforma | Evidência |
|---|---|
| Facebook Reels | Documentação oficial: 30 publicações via API por Página em 24 horas corridas. Reserva local admite 30 e adia a 31ª; uso por outras ferramentas continua sujeito à decisão da Meta |
| Instagram | Consulta de cota da própria conta adicionada à verificação e antes da publicação. A conta conectada retornou 100 de 100 disponíveis na conferência ao vivo. Documentação tem números divergentes (guia 100, referência 50); prevalece o limite retornado pela conta |
| YouTube | Console do projeto confirmou 100 Video Uploads/day, 100/minute e consumo zero no momento da conferência. Canal correto com recursos padrão, intermediários e avançados ativados. O limite diário próprio do canal não é divulgado nessa tela e pode ser menor que a cota da API |

Validação: 85 testes da suíte completa passaram, incluindo os dois da versão de comentários somente leitura e o handler real de diagnóstico do cron; tipos frontend e backend passaram. Build de homologação aprovado, com aviso de tamanho do chunk principal e anotações Zod. Testes reais no banco, em transações com rollback, confirmaram lease exclusivo, limite 30/31, cota Instagram esgotada, exclusão de itens futuros/aguardando cota e isolamento do proprietário. As 16 tentativas remotas com autenticação ausente/inválida foram recusadas novamente após a liberação (401; cron com credencial inválida: 403). Advisors mantêm apenas os avisos anteriores de senha vazada desativada e 19 initPlan RLS. Rejeições iniciais da revisão automática foram resolvidas com alternativa sem escrita de comentários e comprovação do desvio de diagnóstico na versão remota, sem publicar conteúdo.

Frontend publicado no Pages existente, deployment `3729cde4-ab07-44ba-8193-b1e0d681e285`, fonte `c8b89177550db66e0c9c9f841fdaa062401d004a`, confirmado como sucesso em https://socialhub-staging.pages.dev. Na sessão autenticada, o Perfil mostrou envio real habilitado e conexão verificada para Facebook, Instagram e YouTube. Upload exibiu Publicar Agora habilitado e Reels 9:16 fixo; Massa exibiu máximo de 30 vídeos e seletor múltiplo `video/*`. Nenhum arquivo foi selecionado ou enviado durante a conferência. Upload real, lote com arquivos e publicação efetiva continuam para o primeiro teste do usuário; conexões e testes simulados não comprovam publicação de conteúdo nos provedores.

Fontes: [Facebook Reels](https://developers.facebook.com/documentation/video-api/guides/reels-publishing), [cota Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit), [quota YouTube](https://developers.google.com/youtube/v3/determine_quota_cost), [recursos do canal](https://support.google.com/youtube/answer/9890437), [cron com Vault](https://supabase.com/docs/guides/functions/schedule-functions), [armazenamento Free](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size).

## Continuação automática da Agenda — 15/12/2026

O envio em massa distribui os próximos vídeos automaticamente segundo o padrão salvo por usuário, inicialmente quatro vídeos por dia às 17h, 18h, 19h e 20h de Brasília. É possível escolher três horários ou quatro e editá-los. Cada vídeo conta uma vez, mesmo com Facebook, Instagram e YouTube selecionados. Nenhum post existente é reagendado. A sequência continua após o último horário registrado; se um dia já está cheio, passa ao seguinte. Horários já passados são ignorados. Posts com falha também conservam sua vaga, evitando tratar uma escrita ambígua como espaço livre.

A migração `20261215123025_automatic_daily_schedule` adiciona preferências com RLS por proprietário, prévia somente leitura e inserção atômica com lock por usuário. Todas as funções usam SECURITY INVOKER, search_path vazio e execução negada a anônimos. A prévia considera a Agenda e os itens locais ainda não enviados; a data definitiva é recalculada depois do upload e inserida na mesma transação, para serializar lotes automáticos concorrentes. Retentar o mesmo ID devolve a data original quando o conteúdo coincide; conteúdo divergente ou outro proprietário são recusados. Agendamentos manuais continuam disponíveis e não são reescritos pela automação.

Validação no banco real com rollback: dia 16 completo passou para dia 17 às 17h; reserva local preservada; 30 vídeos distribuídos sem exceder quatro por dia; segunda conta com 30 vídeos sem exceder três por dia; idempotência, conflito de conteúdo, isolamento de preferências/posts e negação a anônimos passaram. Nenhum registro de teste, usuário ou mídia foi mantido e nenhuma rede foi chamada nesses testes. Tipos, lint direcionado e build passaram; 89 testes locais aprovados nessa versão. Advisors após a migração não acrescentaram alertas aos anteriores. Frontend implantado no Pages em `e08a2b25-f6e9-4fed-9938-289469223beb`, fonte `9313620c96089be2f6862da0234325b336a383b1`, sucesso confirmado. Na sessão autenticada, o padrão de quatro horários 17h/18h/19h/20h foi salvo pela própria interface e a prévia retornou as próximas quatro vagas para 16/12 em Brasília. O fluxo com upload real de um lote de 30 continua sem execução pelo agente.

### Primeiro envio real do usuário: recuperação Facebook

Após o usuário publicar um vídeo, o banco confirmou recibos publicados de Instagram e YouTube, este com visibilidade pública. Facebook ficou em `fb_processing`, `processing_timeout`, após cinco consultas. Uma consulta GET ao mesmo vídeo no Graph retornou upload completo, processamento não iniciado e publicação não iniciada, sem erro do provedor. A espera do app impedia enviar `upload_phase=finish`, necessário para encerrar a sessão e publicar conforme o [fluxo oficial de Reels](https://developers.facebook.com/documentation/video-api/guides/reels-publishing).

Correção: finalizar o mesmo vídeo após upload completo, reconhecer `complete` e `completed`, confirmar a publicação depois de finalizar e consultar Facebook a cada 15 segundos, tolerando até 60 consultas em vez de parar na quinta. Não há novo upload nem repetição de escrita ambígua; os recibos Instagram/YouTube são preservados. Suíte completa com 91 testes passou, incluindo upload completo com processamento não iniciado, grafia `completed`, finalização única e espera superior a cinco consultas. TypeScript estrito do backend passou. Implantadas `meta-publish` v20, `youtube-publish` v20, `process-scheduled-posts` v21 e `publish-scheduled-post` v4.

O envio Facebook existente foi retomado com guardas de ID, proprietário, fase, vídeo, ausência de intenção pendente e lease livre. O worker avançou ao `fb_confirm` com finalização aceita, sem reenviar a mídia ou republicar nas outras redes. Consulta GET confirmou upload/processamento/publicação completos e publish_status publicado, sem erro. O worker persistiu Facebook publicado às 01:07:22 UTC de 16/12, com o mesmo ID de vídeo; o post ficou publicado e sem mensagem de erro. Recibos Instagram/YouTube e suas datas originais foram preservados; continuou existindo apenas um post e um objeto Storage. As 16 tentativas negativas de autenticação passaram novamente após a correção.

A Agenda agora atualiza enquanto há posts em processamento (5 segundos) ou agendados (30 segundos), somente com a aba ativa, e inclui envios em andamento no contador de pendentes. Isso evita deixar um estado antigo visível após o worker concluir; não acelera o processamento de vídeo feito pelas redes.

Frontend final com essa atualização compilado e publicado no Pages em `6abaaf66-85da-4e72-984e-add56e928dd1`, fonte `b7fc558fd126549bdaf861d15b03cde0191b5945`; sucesso do deploy, typecheck e build confirmados. Agenda conferida na sessão autenticada: um único post com Publicado, zero pendentes, Facebook e Instagram com publicação confirmada e YouTube com publicação confirmada pública, sem erro. Sem upload adicional de mídia nem alteração do limite Free.

O usuário dispensou a investigação de alternativas para arquivos maiores ao saber do limite atual. Permanecem 50 MiB por arquivo e o plano Free. A seleção padrão de Upload e Massa envia o File original, sem compressão, redimensionamento ou conversão de vídeo; a miniatura reduzida é somente uma prévia. A qualidade das versões processadas por cada rede não é uma configuração controlada por este app. Nenhum plano foi contratado.

## Vídeos originais acima de 50 MB — preparação R2, ativação pendente

O usuário retomou a necessidade de arquivos maiores, pois a maioria ultrapassa 50 MB. O teto é do Supabase Free, confirmado na documentação; alterar somente o formulário não resolve. Preparada a alternativa Cloudflare R2 Standard, com 200 MiB por vídeo e reserva interna conservadora de 9 GB, mantendo os originais sem compressão. A franquia do R2 inclui 10 GB-mês, 1 milhão de operações A e 10 milhões B por mês, com transferência de saída gratuita; excedentes são cobrados. A API da conta retornou que R2 ainda deve ser habilitado pelo Dashboard. Não foi criada assinatura, bucket, token R2 nem Worker e nenhum plano foi alterado.

Preparação implementada, ainda sem implantação desta versão:

- Upload direto do File para o endpoint S3 R2, evitando transportar 150–200 MiB pelo limite de requisição de um Worker. Autorização assinada por dez minutos, limitada ao objeto, Content-Length e Content-Type, emitida somente para o proprietário verificado. As chaves R2 ficam apenas no backend. HEAD autenticado confirma tamanho e tipo antes de retornar a URL estável; retentativas usam o mesmo ID e reaproveitam objetos já completos.
- Worker dedicado somente GET/HEAD, com bucket privado, sem listagem ou escrita; encaminha o corpo como stream e oferece HTTP Range para os blocos YouTube. O caminho público opaco segue o modelo de acesso por URL já usado pelo app; o backend aceita somente a origem configurada e o prefixo do proprietário. Links Supabase anteriores continuam aceitos.
- `20261216014212_large_original_video_storage` aplicada: ledger com RLS por proprietário e RPCs service-only. Reserva atômica evita exceder 9 GB em solicitações simultâneas. Reservas incompletas também contam, até limpeza administrativa verificada; o cliente não pode apagar reservas ou forjar capacidade. Nada é removido automaticamente de publicações existentes.
- Upload individual e lote consultam limites/capacidade do servidor. O modo padrão segue Supabase e 50 MiB até ativação explícita de `SOCIALHUB_STORAGE_PROVIDER=r2`. Seleção do arquivo, título, Reels, configuração do lote e agendamento não dependem de compressão.

Validação: 101 testes passaram, incluindo handler real com Auth/HEAD simulados, assinatura vinculada ao tamanho, isolamento de proprietário, reutilização de upload completo, transporte do mesmo objeto File e leitura local de um stream de 150 MiB com SHA-256 idêntico. Typecheck frontend e TypeScript estrito de sete entrypoints backend passaram; lint direcionado e build passaram. Teste no banco real com rollback passou para 30 reservas de 150 MiB, retentativa estável, conflito de conteúdo, teto de 9 GB, RLS e mutações do cliente negadas. Advisor de segurança manteve somente senha vazada desativada, preexistente. Não houve upload real de arquivo grande nem teste nos provedores com R2, pois o serviço ainda não está ativo.

Próxima etapa, após autorização do faturamento por uso: habilitar R2 Standard; bucket exclusivo `socialhub-original-videos`; CORS conforme template; credenciais de objeto restritas a esse bucket nos secrets Supabase; Worker de leitura com binding MEDIA e observabilidade; configurar origem exata e env de storage; implantar handlers e frontend preparados. Validar acesso HEAD/Range e PUT assinado no serviço real antes de anunciar o novo limite como disponível. Não ativar produto pago ou checkout por inferência desta preparação.

Fontes: [limites Supabase](https://supabase.com/docs/guides/storage/uploads/file-limits), [preços e franquia R2](https://developers.cloudflare.com/r2/pricing/), [ativação R2](https://developers.cloudflare.com/r2/get-started/), [URLs assinadas](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [limites R2](https://developers.cloudflare.com/r2/platform/limits/).

## Contrato futuro com o editor (sem integração complexa)

Depois da migração principal: pasta local de saída com MP4 original e manifesto JSON por item contendo versão do contrato, ID estável, nome do arquivo, SHA-256, MIME/tamanho/duração, título, legenda, destinos por ID de conta, data ISO e fuso. Um importador explícito poderá enviar mídia via upload autorizado e criar rascunhos/lotes no mesmo endpoint idempotente da interface.

Não colocar tokens no manifesto, não expor a pasta local à internet e não conectar a saída do editor diretamente aos publishers. O importador deve exigir revisão/consentimento e reportar status por destino. Nenhum watcher, aplicativo paralelo ou integração com o Kdenlive/editor foi desenvolvido nesta etapa.
