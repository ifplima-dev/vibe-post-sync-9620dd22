# Política de Privacidade — SocialHub

**Rascunho para revisão do responsável. Ainda não publicado nem em vigor.**

Versão preparada em 14 de dezembro de 2026. Aplicável à homologação em https://socialhub-staging.pages.dev/.

## 1. Responsável e contato

O responsável pelo SocialHub e pelas decisões sobre os dados tratados pelo aplicativo é **Ismael Filipe Pereira Lima**. Para dúvidas, solicitações de privacidade, revogação ou exclusão de dados, escreva para **ifplima@hotmail.com**.

O SocialHub permite organizar contas sociais, arquivos, textos e rascunhos. A versão de homologação mantém publicações reais e rotinas automáticas de publicação bloqueadas. A conexão de uma rede não libera publicação nessa rede.

## 2. Dados usados e finalidades

- **Cadastro e sessão:** e-mail, nome informado, identificador da conta e dados técnicos de autenticação, usados para criar a conta, confirmar o e-mail, manter a sessão e controlar o acesso. A senha do SocialHub é tratada pelo serviço de autenticação Supabase; não pedimos senhas das redes sociais dentro do SocialHub.
- **Conexões sociais:** identificadores de conta, Página ou canal, nome exibido, data e estado da conexão, validade e tokens OAuth de acesso e renovação. São usados para identificar o destino autorizado e realizar as operações que você solicitar e que estiverem disponíveis. Os tokens ficam no backend e não são disponibilizados pela consulta normal do perfil.
- **Conteúdo fornecido:** vídeos, imagens, nomes de arquivos, títulos, legendas, hashtags, preferências de legenda, destinos e horários escolhidos. São usados para guardar e organizar seu conteúdo e seus rascunhos.
- **Comentários e métricas:** quando uma função disponível for acionada com autorização, pode tratar identificadores, texto de comentários, nomes de autores e métricas retornadas pela rede para exibir ou gerenciar o conteúdo correspondente. A existência dessa interface não significa que todas as integrações estejam disponíveis na homologação.
- **Operação e suporte:** endereço IP, características de requisições, horários, erros e mensagens de suporte podem ser tratados pela infraestrutura e pelo responsável para funcionamento, segurança e atendimento. Não envie senhas, tokens ou documentos desnecessários ao suporte.

As finalidades de cadastro e prestação do serviço se relacionam à execução do serviço solicitado; integrações opcionais dependem da autorização concedida no provedor. Segurança, atendimento e obrigações legais serão tratados conforme a base aplicável a cada caso. A autorização OAuth pode ser recusada ou revogada.

## 3. O que cada conexão faz nesta versão

**TikTok:** a integração em preparação pede apenas `user.info.basic`. O callback consulta `open_id` e `display_name` para identificar a conta e guarda os tokens e sua validade. Não consulta a lista de vídeos, mensagens, contatos ou nome de usuário por esse fluxo. Não pede `video.upload` ou `video.publish`. A publicação TikTok está indisponível.

**Facebook e Instagram:** as permissões apresentadas pela Meta podem abranger identificação de Páginas e conta Instagram vinculada, leitura de conteúdo e engajamento, comentários e gerenciamento de publicações. A conexão da homologação identifica o destino escolhido; o bloqueio de publicação continua ativo mesmo se a Meta conceder uma permissão de escrita.

**YouTube:** o SocialHub usa os Serviços de API do YouTube. A conexão solicita leitura do canal, informações básicas de perfil e permissão de envio de vídeos; nesta homologação são usados a identificação e o nome do canal e são guardadas as credenciais OAuth. Envios reais continuam bloqueados. Consulte também a [Política de Privacidade do Google](https://policies.google.com/privacy).

Cada provedor também trata dados segundo suas próprias políticas: [TikTok](https://www.tiktok.com/legal/page/row/privacy-policy/pt-BR), [Meta](https://www.facebook.com/privacy/policy/) e Google. Uma nova finalidade ou ampliação de permissões exige informação e autorização correspondentes.

## 4. Compartilhamento e infraestrutura

O frontend é hospedado pela **Cloudflare Pages**. **Supabase** fornece autenticação, banco de dados, armazenamento e funções de backend. As redes sociais recebem as requisições necessárias ao login e às operações autorizadas. O processamento pode ocorrer fora do Brasil; o projeto de banco da homologação está nos Estados Unidos.

Não vendemos dados pessoais. O SocialHub não utiliza os dados obtidos das redes para publicidade, criação de perfis comerciais ou treinamento de modelos de inteligência artificial. As integrações de IA estão desativadas nesta homologação; não há envio de conteúdo a provedor de IA por esses recursos. Eventual ativação dependerá de informação e configuração próprias.

**Arquivos enviados ao armazenamento atual recebem URLs públicas. Quem tiver o link poderá acessar o arquivo, mesmo sem conta no SocialHub.** Use somente material que você pode disponibilizar dessa forma; não envie documentos privados ou conteúdo sensível. O controle de acesso aos registros da conta não torna essas URLs privadas.

## 5. Armazenamento no navegador e segurança

O navegador guarda informações necessárias à sessão e preferências locais. Durante o retorno OAuth, usa armazenamento temporário para conferir a solicitação de conexão. Não há ferramenta de publicidade ou analytics comportamental adicionada ao aplicativo nesta versão.

O sistema usa HTTPS, autenticação, regras de acesso por proprietário e validações de retorno OAuth. Essas medidas reduzem riscos, mas nenhum sistema elimina todos eles. Proteja sua conta e encerre a sessão em dispositivos compartilhados.

## 6. Conservação e exclusão

Os dados de conta e conteúdo são mantidos enquanto necessários ao uso solicitado, à investigação de problemas ou ao cumprimento de obrigação aplicável. Nesta homologação, não existe rotina automática de exclusão por inatividade nem botão de exclusão integral da conta. Os pedidos são atendidos pelo contato acima, com verificação proporcional de identidade.

Para pedir exclusão, envie um e-mail com o assunto **“SocialHub — exclusão de dados”**, informe o e-mail cadastrado e se deseja excluir uma conexão, seu conteúdo ou a conta inteira. Não envie senha ou token. O responsável confirmará o alcance e removerá os dados correspondentes dos sistemas ativos, ressalvadas retenções legais justificadas. A exclusão de cópias de segurança, quando existentes, segue o ciclo do serviço de infraestrutura; eventual limitação será informada no atendimento.

Para dados recebidos das APIs do YouTube, a solicitação de exclusão será atendida o quanto antes, em até **7 dias corridos**. Dados de API sujeitos ao limite de 30 dias devem ser atualizados ou removidos nesse intervalo. Esses procedimentos exigem acompanhamento do responsável nesta homologação; não representam automação já implantada. Excluir dados no SocialHub não exclui vídeos, comentários ou a conta no YouTube ou em outra rede.

## 7. Revogar uma conexão e exercer seus direitos

Você pode revogar o acesso diretamente nas configurações de aplicativos autorizados de cada rede. Para Google/YouTube, utilize [as permissões da Conta Google](https://security.google.com/settings/security/permissions). Para Meta e TikTok, procure as conexões ou permissões de aplicativos nas configurações da conta. Depois, solicite pelo contato a remoção dos dados guardados no SocialHub. Revogar no provedor interrompe a autorização, mas não equivale, por si só, à exclusão imediata dos registros já armazenados no SocialHub.

Pelo mesmo contato, você pode pedir confirmação de tratamento, acesso, correção, informações de compartilhamento, portabilidade quando aplicável, revogação de consentimento e anonimização, bloqueio ou eliminação nas hipóteses previstas na LGPD. Você também pode apresentar reclamação à autoridade competente. A verificação da sua identidade será limitada ao necessário para proteger seus dados.

## 8. Público e alterações

A homologação é destinada a testes autorizados por pessoas capazes de administrar as contas conectadas. Não é um serviço direcionado a crianças. Se identificar dados de criança ou uso indevido, comunique o responsável.

Mudanças relevantes de finalidade, integração ou compartilhamento serão informadas antes de sua aplicação e exigirão nova autorização quando necessária. A versão vigente e sua data serão indicadas nesta página após a aprovação e publicação deste documento.
