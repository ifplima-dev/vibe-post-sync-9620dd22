import type { YouTubePrivacy } from '@/lib/publicationApi';

export function YouTubeOptions({privacy,madeForKids,onChange,disabled=false}: {
  privacy: YouTubePrivacy; madeForKids: boolean|undefined;
  onChange: (value: {youtubePrivacy?: YouTubePrivacy;youtubeMadeForKids?: boolean})=>void; disabled?: boolean;
}) {
  return <fieldset disabled={disabled} className="rounded-xl border border-border p-4 space-y-3">
    <legend className="px-1 text-sm font-medium">Publicação no YouTube</legend>
    <label className="block space-y-1 text-sm"> <span>Visibilidade</span>
      <select aria-label="Visibilidade no YouTube" className="w-full rounded-md border border-input bg-background p-2" value={privacy}
        onChange={event=>onChange({youtubePrivacy:event.target.value as YouTubePrivacy})}>
        <option value="private">Privado</option><option value="unlisted">Não listado</option><option value="public">Público</option>
      </select>
    </label>
    <label className="block space-y-1 text-sm"> <span>Este conteúdo é feito para crianças?</span>
      <select aria-label="Público infantil do YouTube" className="w-full rounded-md border border-input bg-background p-2"
        value={madeForKids===undefined?'':madeForKids?'yes':'no'} onChange={event=>onChange({youtubeMadeForKids:event.target.value==='yes'})}>
        <option value="" disabled>Selecione uma opção</option><option value="yes">Sim, é feito para crianças</option><option value="no">Não é feito para crianças</option>
      </select>
    </label>
    <p className="text-xs text-muted-foreground">A rede pode aplicar restrições ao envio. O resultado informa a visibilidade efetivamente retornada pelo YouTube.</p>
  </fieldset>;
}
