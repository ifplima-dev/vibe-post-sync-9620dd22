import {titleFromFileName} from '@/lib/fileTitle';
import {useUploadCapacity} from '@/hooks/useUploadCapacity';
import {originalVideoUploadId} from '@/lib/videoStorage';
import {YouTubeOptions} from '@/components/social/YouTubeOptions';
import {savePublicationDraft,publishSavedPost,ensureUploadCapacity,SUPPORTED_PUBLICATION_PLATFORMS,type YouTubePrivacy,type PostDraft} from '@/lib/publicationApi';
import {publicationSummary} from '@/lib/publicationClient';
import { useState, useRef, useEffect } from "react";
import { Upload as UploadIcon, X, Play, Scissors, Type, Share2, CalendarClock, Loader2, ChevronLeft, ChevronRight, Images, Smartphone } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useConnectedAccounts } from "@/hooks/useConnectedAccounts";
import { useUploadVideo, useCreateVideo } from "@/hooks/useVideos";
import { DateTimePicker } from "@/components/scheduler/DateTimePicker";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  InstagramIcon,
  TikTokIcon,
  YouTubeIcon,
  FacebookIcon,
} from "@/components/icons/SocialIcons";
import { cn } from "@/lib/utils";
import { brasiliaToUTC } from "@/lib/timezone";
import { REAL_PUBLISH_ENABLED, PUBLICATION_BLOCKED_MESSAGE } from "@/lib/publishing";

const platformIcons: Record<string, typeof InstagramIcon> = {
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
  youtube: YouTubeIcon,
  facebook: FacebookIcon,
};

// Uploads use the fixed vertical Reels preview.
type AspectRatioKey = "9:16";

const ASPECT_RATIOS: Record<AspectRatioKey, { 
  label: string; 
  width: number; 
  height: number; 
  icon: typeof Smartphone;
  description: string;
  tailwindClass: string;
}> = {
  "9:16": { label: "Reels", width: 1080, height: 1920, icon: Smartphone, description: "Reels", tailwindClass: "aspect-[9/16]" },
};

// Caption limits for Instagram
const MAX_CAPTION_LENGTH = 2200;

// The current Supabase Free storage limit applies before a provider receives the video.

export default function Upload() {
  const {maxFileBytes:MAX_VIDEO_SIZE_BYTES,maxFileMB:MAX_VIDEO_SIZE_MB}=useUploadCapacity();
  const [youtubePrivacy,setYouTubePrivacy]=useState<YouTubePrivacy>('private');
  const [youtubeMadeForKids,setYouTubeMadeForKids]=useState<boolean|undefined>();
  const pendingDraft=useRef<PostDraft|null>(null);

  // Support for multiple files (carousel)
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [mediaPreviews, setMediaPreviews] = useState<string[]>([]);
  const [mediaType, setMediaType] = useState<"video" | "image" | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const isCompressing = false;
  const selectedRatio: AspectRatioKey = "9:16";
  
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDate, setScheduledDate] = useState<Date | undefined>();
  const [autoPostAll, setAutoPostAll] = useState(() => {
    return localStorage.getItem('autoPostAll') === 'true';
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calculate total caption length
  const captionLength = title.length + (description ? 2 + description.length : 0); // +2 for "\n\n"
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  // Prefill from the post generator (theme -> image + caption)
  useEffect(() => {
    const generated = (location.state as { generated?: { file?: File; title?: string; description?: string; ratio?: AspectRatioKey } } | null)?.generated;
    if (!generated?.file) return;

    if (!generated.file.type.startsWith('video/')) {
      navigate('/upload', {replace:true,state:null});
      return;
    }
    setMediaFiles([generated.file]);
    setMediaPreviews([URL.createObjectURL(generated.file)]);
    setMediaType("video");
    setCarouselIndex(0);
    setTitle(titleFromFileName(generated.file.name));
    if (generated.description) setDescription(generated.description);


    // Clear the state so a refresh does not re-apply it
    navigate("/upload", { replace: true, state: null });
  }, [location.state, navigate]);

  const { data: accounts, isLoading: accountsLoading } = useConnectedAccounts();
  const { user } = useAuth();
  const uploadVideo = useUploadVideo();
  const createVideo = useCreateVideo();

  // Get connected accounts
  const connectedAccounts = accounts?.filter(a => a.is_connected && SUPPORTED_PUBLICATION_PLATFORMS.includes(a.platform)) || [];
  const connectedCount = connectedAccounts.length;

  // Auto-select all connected platforms when autoPostAll is enabled
  useEffect(() => {
    if (autoPostAll) {
      const connectedPlatforms = (accounts || []).filter(a => a.is_connected && SUPPORTED_PUBLICATION_PLATFORMS.includes(a.platform) && (mediaType !== 'image' || a.platform !== 'youtube')).map(a => a.platform);
      setSelectedPlatforms(connectedPlatforms);
    }
  }, [autoPostAll, accounts, mediaType]);

  // Handle auto-post toggle change with persistence
  const handleAutoPostChange = (value: boolean) => {
    setAutoPostAll(value);
    localStorage.setItem('autoPostAll', String(value));
    if (!value) {
      setSelectedPlatforms([]);
    }
  };

  const selectVideo = (files: File[]) => {
    if (!files.length) return;
    if (files.length !== 1 || !files[0].type.startsWith('video/')) {
      toast({title:'Selecione um vídeo',description:'Este upload é exclusivo para Reels. Use um vídeo por vez.',variant:'destructive'});
      return;
    }
    const file=files[0];
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      toast({title:'Arquivo muito grande',description:`Use um vídeo de até ${MAX_VIDEO_SIZE_MB} MB.`,variant:'destructive'});
      return;
    }
    pendingDraft.current=null;
    mediaPreviews.forEach(preview=>URL.revokeObjectURL(preview));
    setMediaFiles([file]);
    setMediaPreviews([URL.createObjectURL(file)]);
    setMediaType('video');
    setCarouselIndex(0);
    setTitle(titleFromFileName(file.name));
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    selectVideo(Array.from(event.target.files || []));
    event.target.value='';
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    selectVideo(Array.from(event.dataTransfer.files || []));
  };

  const handlePlatformToggle = (platformId: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platformId)
        ? prev.filter((id) => id !== platformId)
        : [...prev, platformId]
    );
  };

  const handleCutVideo = () => {
    toast({
      title: "Em desenvolvimento",
      description: "A funcionalidade de corte será implementada em breve.",
    });
  };

  const handlePreview = () => {
    toast({
      title: "Em desenvolvimento",
      description: "A funcionalidade de preview será implementada em breve.",
    });
  };

  const removeImage = (index: number) => {
    setMediaFiles(prev => prev.filter((_, i) => i !== index));
    setMediaPreviews(prev => prev.filter((_, i) => i !== index));
    if (carouselIndex >= mediaFiles.length - 1) {
      setCarouselIndex(Math.max(0, mediaFiles.length - 2));
    }
    if (mediaFiles.length === 1) {
      setMediaType(null);
    }
  };

  const validateForm = () => {
    if (mediaFiles.length === 0) {
      toast({
        title: "Nenhuma mídia selecionada",
        description: "Faça upload de um vídeo ou imagem para continuar.",
        variant: "destructive",
      });
      return false;
    }

    if (!title.trim()) {
      toast({
        title: "Título obrigatório",
        description: "Adicione um título ao seu conteúdo.",
        variant: "destructive",
      });
      return false;
    }

    if (selectedPlatforms.length === 0) {
      toast({
        title: "Selecione uma plataforma",
        description: "Escolha pelo menos uma rede social.",
        variant: "destructive",
      });
      return false;
    }

    if (isScheduled && !scheduledDate) {
      toast({
        title: "Data obrigatória",
        description: "Selecione uma data e hora para agendar.",
        variant: "destructive",
      });
      return false;
    }

    if (isScheduled && scheduledDate) {
      const minDate = new Date();
      minDate.setMinutes(minDate.getMinutes() + 5);
      if (brasiliaToUTC(scheduledDate) < minDate) {
        toast({
          title: "Data inválida",
          description: "A data deve ser pelo menos 5 minutos no futuro.",
          variant: "destructive",
        });
        return false;
      }
    }

    return true;
  };

  const handlePublish = async () => {
    if(!isScheduled&&!REAL_PUBLISH_ENABLED){toast({title:'Publicação bloqueada',description:PUBLICATION_BLOCKED_MESSAGE});return;}
    if(!validateForm()||!user||mediaType!=="video")return;
    if(selectedPlatforms.some(platform=>!SUPPORTED_PUBLICATION_PLATFORMS.includes(platform))){
      toast({title:'Destino incompatível',description:'Escolha Facebook, Instagram ou YouTube.',variant:'destructive'});return;
    }
    if(selectedPlatforms.includes('youtube')&&youtubeMadeForKids===undefined){
      toast({title:'Público do YouTube',description:'Informe se o conteúdo é feito para crianças.',variant:'destructive'});return;
    }
    setIsUploading(true);
    try {
      let draft=pendingDraft.current;
      if(!draft){
        await ensureUploadCapacity(mediaFiles.map(file=>({size:file.size,id:originalVideoUploadId(file,user.id)})));
        const urls:string[]=[];
        for(const original of mediaFiles){
          const file=original;
          urls.push(await uploadVideo.mutateAsync(file));
        }
        const video=await createVideo.mutateAsync({file_url:urls[0],title,description:description||null,thumbnail_url:null,duration:null,status:'draft'});
        draft={id:crypto.randomUUID(),user_id:user.id,video_file_url:urls[0],video_name:mediaFiles[0].name,title,
          description:description||null,platforms:selectedPlatforms,scheduled_date:(isScheduled?brasiliaToUTC(scheduledDate!):new Date()).toISOString(),
          video_id:video.id,media_urls:urls.length>1?urls:null,media_type:mediaType,youtube_privacy:youtubePrivacy,youtube_made_for_kids:youtubeMadeForKids??null};
        pendingDraft.current=draft;
      }
      await savePublicationDraft(draft);
      if(isScheduled){
        toast({title:'Salvo na Agenda',description:REAL_PUBLISH_ENABLED?'Agendamento salvo. Confira o acompanhamento na Agenda.':'As publicações reais permanecem bloqueadas.'});
      } else {
        const result=await publishSavedPost(draft.id,{retry:true});
        toast({title:result.success?'Publicação confirmada':result.pending?'Processamento em andamento':'Confira os resultados por plataforma',
          description:publicationSummary(result),variant:result.success||result.pending?'default':'destructive'});
      }
      resetForm();navigate('/scheduled');
    } catch(error) {
      toast({title:'Envio não concluído',description:(error instanceof Error?error.message:'Falha ao processar o envio.')+
        (pendingDraft.current?' O andamento permanece na Agenda.':''),variant:'destructive'});
      if(pendingDraft.current)navigate('/scheduled');
    } finally {setIsUploading(false);}
  };

  const resetForm = () => {
    pendingDraft.current=null;
    setMediaFiles([]);
    setMediaPreviews([]);
    setMediaType(null);
    setCarouselIndex(0);

    setTitle("");
    setDescription("");
    setSelectedPlatforms([]);
    setIsScheduled(false);
    setScheduledDate(undefined);
    // Don't reset autoPostAll - keep user preference
  };

  const clearMedia = () => {
    pendingDraft.current=null;
    setTitle("");
    setMediaFiles([]);
    setMediaPreviews([]);
    setMediaType(null);
    setCarouselIndex(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  useEffect(()=>{if(mediaType==='image')setSelectedPlatforms(previous=>previous.filter(platform=>platform!=='youtube'));},[mediaType]);
  const isCarousel = mediaPreviews.length > 1;

  return (
    <AppLayout>
      <div className="px-4 pt-6 space-y-6">
        {/* Header */}
        <header>
          <h1 className="text-2xl font-bold text-foreground">
            <span className="gradient-text">Upload</span> de Mídia
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Selecione um vídeo vertical para publicar como Reels
          </p>
        </header>

        {/* Upload Area */}
        <div
          className={cn(
            "relative rounded-2xl border-2 border-dashed transition-all duration-300 overflow-hidden",
            mediaPreviews.length > 0
              ? "border-primary bg-card"
              : "border-border hover:border-primary/50 bg-secondary/30"
          )}
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
        >
          {mediaPreviews.length > 0 ? (
            <div className="flex justify-center p-4">
              <div 
                className={cn(
                  "relative w-full rounded-xl overflow-hidden bg-black/50 transition-all duration-300",
                  selectedRatio === "9:16" ? "max-w-[200px]" : "max-w-sm",
                  ASPECT_RATIOS[selectedRatio].tailwindClass
                )}
                style={{ maxHeight: selectedRatio === "9:16" ? "400px" : "350px" }}
              >
                {mediaType === "video" ? (
                  <video
                    src={mediaPreviews[0]}
                    className="w-full h-full object-contain"
                    controls
                  />
                ) : (
                  <img
                    src={mediaPreviews[carouselIndex]}
                    className="w-full h-full object-cover"
                    alt="Preview"
                  />
                )}

    {/* Safe zone indicator for Reels (9:16) */}
                {selectedRatio === "9:16" && (
                  <>
                    <div className="absolute inset-x-0 top-0 h-[12%] bg-black/40 pointer-events-none flex items-center justify-center">
                      <span className="text-[10px] text-white/60">Zona de corte</span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-[15%] bg-black/40 pointer-events-none flex items-center justify-center">
                      <span className="text-[10px] text-white/60">Zona de corte</span>
                    </div>
                  </>
                )}
                
                {/* Close button */}
                <button
                  onClick={clearMedia}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm hover:bg-destructive transition-colors z-10"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* Carousel navigation */}
                {isCarousel && (
                  <>
                    <button
                      onClick={() => setCarouselIndex(i => Math.max(0, i - 1))}
                      disabled={carouselIndex === 0}
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm hover:bg-background disabled:opacity-50 transition-all z-10"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setCarouselIndex(i => Math.min(mediaPreviews.length - 1, i + 1))}
                      disabled={carouselIndex === mediaPreviews.length - 1}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm hover:bg-background disabled:opacity-50 transition-all z-10"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    
                    {/* Carousel counter */}
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded-full bg-background/80 backdrop-blur-sm flex items-center gap-1.5 text-xs z-10">
                      <Images className="w-3 h-3" />
                      <span className="font-medium">{carouselIndex + 1}/{mediaPreviews.length}</span>
                    </div>

                    {/* Remove current image */}
                    <button
                      onClick={() => removeImage(carouselIndex)}
                      className="absolute top-2 left-2 p-1.5 rounded-full bg-background/80 backdrop-blur-sm hover:bg-destructive transition-colors z-10"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                )}
                
                {/* Quick actions - only for videos */}
                {mediaType === "video" && (
                  <div className="absolute bottom-2 left-2 right-2 flex gap-2 z-10">
                    <Button variant="glass" size="sm" className="flex-1 h-8 text-xs" onClick={handleCutVideo}>
                      <Scissors className="w-3 h-3" />
                      Cortar
                    </Button>
                    <Button variant="glass" size="sm" className="flex-1 h-8 text-xs" onClick={handlePreview}>
                      <Play className="w-3 h-3" />
                      Preview
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div 
              className="flex flex-col items-center justify-center py-10 cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              {isCompressing ? (
                <>
                  <div className="p-4 rounded-full bg-primary/10 mb-4">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                  </div>
                  <p className="font-semibold text-foreground mb-1">
                    Comprimindo imagens...
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Aguarde um momento
                  </p>
                </>
              ) : (
                <>
                  <div className="p-4 rounded-full bg-primary/10 mb-4 animate-pulse-glow">
                    <UploadIcon className="w-8 h-8 text-primary" />
                  </div>
                  <p className="font-semibold text-foreground mb-1">
                    Arraste sua mídia aqui
                  </p>
                  <p className="text-sm text-muted-foreground mb-2">
                    ou clique para selecionar
                  </p>
                  <p className="text-xs text-muted-foreground mb-4">
                    Reels • 9:16 • Vídeo de até {MAX_VIDEO_SIZE_MB} MB
                  </p>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                  >
                    Escolher arquivo
                  </Button>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>
          )}
        </div>

        {/* Carousel thumbnail strip */}
        {isCarousel && (
          <div className="flex gap-1.5 justify-center overflow-x-auto pb-2">
            {mediaPreviews.map((preview, index) => (
              <button
                key={index}
                onClick={() => setCarouselIndex(index)}
                className={cn(
                  "relative w-12 h-12 rounded-md overflow-hidden flex-shrink-0 border-2 transition-all",
                  carouselIndex === index ? "border-primary" : "border-transparent opacity-60 hover:opacity-100"
                )}
              >
                <img src={preview} alt={`Imagem ${index + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-primary/50 bg-primary/10 p-4" aria-label="Formato da postagem">
          <div className="flex items-center gap-2 text-primary font-medium">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
            <span>Reels • 9:16</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Formato fixo. Use um vídeo vertical; o arquivo é enviado no formato original. Facebook: público.</p>
        </div>

        {/* Video Details */}
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-foreground flex items-center gap-2 mb-2">
              <Type className="w-4 h-4" />
              Título
            </label>
            <Input
              placeholder="Adicione um título chamativo..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground mb-2 block">
              Descrição (opcional)
            </label>
            <Textarea
              placeholder="Descreva seu conteúdo, adicione hashtags..."
              value={description}
              onChange={(e) => {
                const newDesc = e.target.value;
                const newTotal = title.length + (newDesc ? 2 + newDesc.length : 0);
                if (newTotal <= MAX_CAPTION_LENGTH) {
                  setDescription(newDesc);
                }
              }}
              rows={3}
            />
            <div className="flex justify-between items-center mt-1">
              <p className="text-xs text-muted-foreground">
                Título + Descrição
              </p>
              <p className={cn(
                "text-xs",
                captionLength > MAX_CAPTION_LENGTH - 200 
                  ? captionLength > MAX_CAPTION_LENGTH - 50 
                    ? "text-destructive font-medium" 
                    : "text-yellow-500"
                  : "text-muted-foreground"
              )}>
                {captionLength.toLocaleString()} / {MAX_CAPTION_LENGTH.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Platform Selection */}
        <div>
          <label className="text-sm font-medium text-foreground flex items-center gap-2 mb-3">
            <Share2 className="w-4 h-4" />
            Publicar em
          </label>
          
          {/* Auto-Post All Toggle */}
          {!accountsLoading && connectedCount > 0 && (
            <div className="flex items-center justify-between p-3 mb-3 rounded-xl bg-primary/10 border border-primary/20">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-primary" />
                <div>
                  <span className="text-sm font-medium text-foreground">Publicar em todas</span>
                  <span className="text-xs text-muted-foreground ml-2">
                    ({connectedCount} {connectedCount === 1 ? 'conectada' : 'conectadas'})
                  </span>
                </div>
              </div>
              <Switch 
                checked={autoPostAll} 
                onCheckedChange={handleAutoPostChange} 
              />
            </div>
          )}

          {accountsLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {accounts?.map((account) => {
                const Icon = platformIcons[account.platform];
                const isSelected = selectedPlatforms.includes(account.platform);
                const isDisabled = !account.is_connected || !SUPPORTED_PUBLICATION_PLATFORMS.includes(account.platform) || (mediaType === "image" && account.platform === "youtube");
                
                const handleClick = () => {
                  if (isDisabled) return;
                  if (autoPostAll) {
                    setAutoPostAll(false);
                    localStorage.setItem('autoPostAll', 'false');
                    setSelectedPlatforms([account.platform]);
                  } else {
                    handlePlatformToggle(account.platform);
                  }
                };

                return (
                  <div
                    key={account.id}
                    onClick={handleClick}
                    role="button"
                    tabIndex={!isDisabled ? 0 : -1}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        handleClick();
                      }
                    }}
                    className={cn(
                      "card-elevated p-4 flex items-center gap-3 transition-all duration-300",
                      isSelected && "border-primary glow",
                      !account.is_connected && "opacity-50 cursor-not-allowed",
                      account.is_connected && "cursor-pointer",
                    )}
                  >
                    <Checkbox
                      checked={isSelected}
                      onClick={(event) => event.stopPropagation()}
                      disabled={isDisabled}
                      onCheckedChange={handleClick}
                    />
                    <Icon className="w-5 h-5" />
                    <span className="text-sm font-medium capitalize">{account.platform}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selectedPlatforms.includes('youtube')&&<YouTubeOptions privacy={youtubePrivacy} madeForKids={youtubeMadeForKids} disabled={isUploading}
          onChange={value=>{if(value.youtubePrivacy)setYouTubePrivacy(value.youtubePrivacy);if(value.youtubeMadeForKids!==undefined)setYouTubeMadeForKids(value.youtubeMadeForKids);}}/>}
        <p className="text-xs text-muted-foreground">Armazenamento atual: vídeos de até {MAX_VIDEO_SIZE_MB} MB. O vídeo original é enviado sem compressão e usa um link público.</p>
        {/* Schedule Toggle */}
        <div className="card-elevated p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CalendarClock className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium text-foreground">Agendar publicação</p>
                <p className="text-sm text-muted-foreground">
                  Escolha quando publicar
                </p>
              </div>
            </div>
            <Switch checked={isScheduled} onCheckedChange={setIsScheduled} />
          </div>

          {isScheduled && (
            <DateTimePicker
              value={scheduledDate}
              onChange={setScheduledDate}
              minDate={new Date()}
            />
          )}
        </div>

        {/* Publish Button */}
        <Button
          variant="gradient"
          size="xl"
          className="w-full"
          onClick={handlePublish}
          disabled={isUploading || isCompressing || (!isScheduled && !REAL_PUBLISH_ENABLED)}
        >
          {isUploading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              {isScheduled ? "Agendando..." : "Publicando..."}
            </>
          ) : (
            <>
              {isScheduled ? (
                <>
                  <CalendarClock className="w-5 h-5" />
                  Agendar
                </>
              ) : (
                <>
                  <Share2 className="w-5 h-5" />
                  Publicar Agora
                </>
              )}
            </>
          )}
        </Button>

        {/* Spacing for bottom nav */}
        <div className="h-4" />
      </div>
    </AppLayout>
  );
}
