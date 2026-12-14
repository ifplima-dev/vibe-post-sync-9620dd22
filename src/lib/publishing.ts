// This client guard supports the UX. The backend independently enforces its own flag.
export const REAL_PUBLISH_ENABLED =
  import.meta.env.VITE_SOCIALHUB_ALLOW_REAL_PUBLISH === "true";

export const PUBLICATION_BLOCKED_MESSAGE =
  "Publicações reais estão bloqueadas neste ambiente de homologação.";

export function requireRealPublishing() {
  if (!REAL_PUBLISH_ENABLED) throw new Error(PUBLICATION_BLOCKED_MESSAGE);
}
