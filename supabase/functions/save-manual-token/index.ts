import {secureHandler,jsonResponse} from '../_shared/security.ts';

// Token imports bypass account selection and do not provide a reliable renewal flow.
// Existing connections are preserved. Reconnect through the platform's OAuth dialog.
Deno.serve(secureHandler(async()=>jsonResponse({success:false,code:'oauth_required',
  error:'Reconecte pelo login oficial da plataforma para selecionar a conta e autorizar o SocialHub.'},410)));
