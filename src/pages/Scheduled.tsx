import {publishSavedPost} from '@/lib/publicationApi';
import {publicationSummary} from '@/lib/publicationClient';
import { useState } from "react";
import { CalendarClock, Filter, Plus, Loader2, Calendar } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { ScheduledPostCard } from "@/components/scheduler/ScheduledPostCard";
import { useScheduledPosts, useDeleteScheduledPost } from "@/hooks/useScheduledPosts";
import { useToast } from "@/hooks/use-toast";
import { REAL_PUBLISH_ENABLED, PUBLICATION_BLOCKED_MESSAGE } from "@/lib/publishing";

type FilterStatus = "all" | "scheduled" | "published" | "failed";

export default function Scheduled() {
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [publishing, setPublishing] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: posts, isLoading, refetch } = useScheduledPosts();

  const deletePost = useDeleteScheduledPost();

  const filteredPosts = posts?.filter((post) => {
    if (filter === "all") return true;
    return post.status === filter;
  }) || [];

  const pendingCount = posts?.filter((p) => p.status === "scheduled" || p.status === "publishing").length || 0;

  const handlePublishNow=async(id:string)=>{
    if(!REAL_PUBLISH_ENABLED){toast({title:'Publicação bloqueada',description:PUBLICATION_BLOCKED_MESSAGE});return;}
    setPublishing(id);
    try {
      const result=await publishSavedPost(id,{retry:true,onProgress:()=>{void refetch();}});
      toast({title:result.success?'Publicação confirmada':result.pending?'Processamento em andamento':'Confira os resultados por plataforma',
        description:publicationSummary(result),variant:result.success||result.pending?'default':'destructive'});
    } catch(error) {toast({title:'Envio preservado',description:error instanceof Error?error.message:'Consulte o andamento antes de reenviar.',variant:'destructive'});}
    finally {setPublishing(null);void refetch();}
  };

  const handleCancel = async (id: string) => {
    try {
      await deletePost.mutateAsync(id);
      toast({ title: "Cancelado", description: "O agendamento foi removido." });
    } catch {
      toast({title:'Agendamento preservado',description:'O envio pode já ter começado. Atualize a Agenda e confira os resultados.',variant:'destructive'});
    }
  };

  return (
    <AppLayout>
      <div className="px-4 pt-6 space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              <span className="gradient-text">Agendamentos</span>
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              {pendingCount} {pendingCount === 1 ? "post pendente" : "posts pendentes"}
            </p>
          </div>
          <Button variant="gradient" size="sm" onClick={() => navigate("/upload")}>
            <Plus className="w-4 h-4" />
            Novo
          </Button>
        </header>

        <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4">
          {(["all", "scheduled", "published", "failed"] as FilterStatus[]).map((status) => (
            <Button
              key={status}
              variant={filter === status ? "default" : "ghost"}
              size="sm"
              onClick={() => setFilter(status)}
              className="shrink-0"
            >
              <Filter className="w-4 h-4 mr-1" />
              {status === "all" ? "Todos" : status === "scheduled" ? "Agendados" : status === "published" ? "Publicados" : "Falhou"}
            </Button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : filteredPosts.length > 0 ? (
          <div className="space-y-4 pb-24">
            {filteredPosts.map((post) => (
              <ScheduledPostCard
                key={post.id}
                post={{
                  id: post.id,
                  videoFile: post.video_file_url,
                  videoName: post.video_name,
                  title: post.title,
                  description: post.description || "",
                  platforms: post.platforms,
                  scheduledDate: new Date(post.scheduled_date),
                  status: publishing === post.id ? "publishing" : post.status as "scheduled" | "publishing" | "published" | "failed",
                  createdAt: new Date(post.created_at),
                  mediaUrls: post.media_urls || undefined,
                  mediaType: (post.media_type as "video" | "image") || undefined,
                  errorMessage: post.error_message || undefined,
                  platformResults: post.platform_results,
                }}
                onPublishNow={handlePublishNow}
                onCancel={handleCancel}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="p-4 rounded-full bg-primary/10 mb-4">
              <Calendar className="w-12 h-12 text-primary" />
            </div>
            <h2 className="text-xl font-semibold text-foreground mb-2">Nenhum agendamento</h2>
            <p className="text-muted-foreground mb-6 max-w-xs">
              Prepare seus vídeos e acompanhe cada destino pela Agenda
            </p>
            <Button variant="gradient" onClick={() => navigate("/upload")}>
              <CalendarClock className="w-4 h-4" />
              Agendar Primeiro Vídeo
            </Button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
