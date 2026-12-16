import {useQuery} from '@tanstack/react-query';
import {useAuth} from '@/contexts/AuthContext';
import {uploadCapacity,LEGACY_UPLOAD_BYTES} from '@/lib/videoStorage';
export function useUploadCapacity(){
  const {user}=useAuth();
  const query=useQuery({queryKey:['upload-capacity',user?.id],queryFn:uploadCapacity,enabled:!!user?.id,staleTime:30000});
  return {...query,maxFileBytes:query.data?.maxFileBytes??LEGACY_UPLOAD_BYTES,maxFileMB:Math.floor((query.data?.maxFileBytes??LEGACY_UPLOAD_BYTES)/1024/1024)};
}
