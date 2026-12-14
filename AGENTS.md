# SocialHub — regras de migração

- Evoluir este React/Vite/TypeScript existente; manter o projeto original e trabalhar em branch separada.
- Escopo exclusivo do SocialHub. Não acessar nem alterar recursos do Seasonal Apply.
- Não publicar conteúdos reais, habilitar cron de publicação, contratar serviços ou consumir APIs pagas sem autorização explícita.
- Usar desenvolvimento local ou Supabase independente de homologação. Nunca reutilizar o .env histórico para testes.
- Não registrar tokens, chaves, códigos OAuth ou respostas completas dos provedores. Segredos somente no backend.
- Manter publicação manual/lote independente de IA. Modo padrão: publicação real bloqueada.
- Validar JWT no servidor, proprietário do recurso, state OAuth de uso único e assinatura dos webhooks.
- Não marcar integração como funcional sem teste correspondente. Distinguir auditoria estática, simulação e teste real.
- Registrar evidências, limitações e próximos passos em MIGRATION_STATUS.md.
- Apresentar proposta visual antes de aplicar a repaginação completa; preservar os componentes existentes.
