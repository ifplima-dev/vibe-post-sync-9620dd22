export function LegalLinks() {
  return (
    <nav aria-label="Documentos legais" className="flex flex-wrap justify-center gap-x-5 gap-y-2 py-4 text-xs text-muted-foreground">
      <a href="/termos.html" className="hover:text-foreground underline underline-offset-4">Termos de Uso</a>
      <a href="/privacidade.html" className="hover:text-foreground underline underline-offset-4">Política de Privacidade</a>
    </nav>
  );
}
