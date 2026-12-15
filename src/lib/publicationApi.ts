import { supabase } from '@/integrations/supabase/client';
import { requireRealPublishing } from './publishing';
import { runPublication, type PublicationResult } from './publicationClient';

export const SUPPORTED_PUBLICATION_PLATFORMS=['facebook','instagram','youtube'];
export type YouTubePrivacy='private'|'unlisted'|'public';
export type PostDraft={
  id: string; user_id: string; video_file_url: string; video_name: string;
  title: string; description: string|null; platforms: string[]; scheduled_date: string;
  media_urls: string[]|null; media_type: string; video_id?: string|null;
  youtube_privacy: YouTubePrivacy; youtube_made_for_kids: boolean|null;
};
export async function savePublicationDraft(draft: PostDraft) {
  const {data,error}=await supabase.from('scheduled_posts').insert(draft).select('id').single();
  if(!error&&data)return data.id;
  // A lost insert response must not create a second operation.
  if(error?.code==='23505') {
    const {data:existing,error:readError}=await supabase.from('scheduled_posts').select('id,video_file_url,title,description,platforms,media_urls,media_type,youtube_privacy,youtube_made_for_kids,scheduled_date')
      .eq('id',draft.id).eq('user_id',draft.user_id).single();
    if(!readError&&existing&&existing.video_file_url===draft.video_file_url&&existing.title===draft.title&&
      JSON.stringify(existing.platforms)===JSON.stringify(draft.platforms)&&existing.description===draft.description&&
      JSON.stringify(existing.media_urls)===JSON.stringify(draft.media_urls)&&existing.media_type===draft.media_type&&
      existing.youtube_privacy===draft.youtube_privacy&&existing.youtube_made_for_kids===draft.youtube_made_for_kids&&
      new Date(existing.scheduled_date).getTime()===new Date(draft.scheduled_date).getTime())return existing.id;
  }
  throw new Error('Não foi possível salvar o envio. Confira a Agenda antes de tentar novamente.');
}
export async function publishSavedPost(postId: string,options: {
  signal?: AbortSignal; retry?: boolean; onProgress?: (result: PublicationResult)=>void;
}={}) {
  requireRealPublishing();
  return runPublication(postId,body=>supabase.functions.invoke('publish-scheduled-post',{body}),options);
}
