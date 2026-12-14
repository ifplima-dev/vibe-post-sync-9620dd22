# SocialHub

Central de produção e gerenciamento social em React, Vite e TypeScript, em preparação para infraestrutura independente. O código existente foi preservado e evoluído em branch separada.

Consulte [MIGRATION_STATUS.md](MIGRATION_STATUS.md) para auditoria, limitações, decisões de banco vazio/reconexão e próximos passos. O ambiente ainda não está pronto para produção; publicações reais ficam bloqueadas por padrão.

## Desenvolvimento

Requer Node 24 e npm. Use somente um Supabase independente do SocialHub, inicialmente de homologação.

```powershell
npm ci --ignore-scripts
Copy-Item .env.example .env.local
# Preencher .env.local SOMENTE com URL e chave pública do Supabase de homologação.
npm run dev
```

Nunca coloque `service_role`, tokens sociais ou chaves de IA em variáveis `VITE_*`. O projeto remoto independente já recebeu o banco e as funções. Este checkout usa sua configuração pública em `.env.local`; `.env.staging` permite builds reproduzíveis de homologação, sem segredos. Docker/Supabase CLI não foram instalados.

```powershell
npm run typecheck
npm test
npm run lint
npm run build
npm run build:staging
```

O lint possui dívida técnica herdada, descrita no status. A suite Node testa limites de segurança e handlers com transportes simulados; não faz publicação real.

## Backend e hospedagem

As sete migrações originais e duas migrações de segurança estão em `supabase/migrations/`. As nove e as 14 funções existentes já foram implantadas no projeto independente `vdlqirqbwlyydpqncysd`; consulte o status antes de qualquer nova aplicação. Não aplicar em outro sistema ou no projeto original. As secrets de exemplo estão em `supabase/functions/.env.example`; mantê-las exclusivamente no backend.

Homologação: [socialhub-staging.pages.dev](https://socialhub-staging.pages.dev), implantada no Cloudflare Pages por Direct Upload. Node 24, instalação `npm ci --ignore-scripts`, build `npm run build:staging`, saída `dist`. A configuração pública está em `.env.staging`; fallback SPA e headers estão em `public/`. Auth e origens do backend incluem o domínio exato. O repositório está vinculado ao Supabase; deploys automáticos continuam desativados.

`SOCIALHUB_ALLOW_REAL_PUBLISH` e flags de IA devem permanecer desativados durante a migração. Não habilitar cron ou publicação enquanto as pendências da fila e os testes de integração não forem concluídos, e sem autorização explícita do usuário para publicar.

## Proposta visual

Abra [design/socialhub-studio.html](design/socialhub-studio.html) diretamente no navegador. É uma proposta navegável separada da aplicação, sem APIs, uploads ou métricas fictícias. A repaginação completa aguarda sua avaliação.

O projeto original e seus documentos históricos permanecem preservados no Git. Esta branch não exige editor, sessão, plugins ou AI Gateway do Lovable.
