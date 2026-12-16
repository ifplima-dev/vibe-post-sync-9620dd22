export const LEGACY_VIDEO_BYTES=50*1024*1024;
export const LARGE_VIDEO_BYTES=200*1024*1024;
export const R2_BUDGET_BYTES=9_000_000_000;
export function storageConfig(env:(name:string)=>string|undefined){
  if(env('SOCIALHUB_STORAGE_PROVIDER')!=='r2')return {provider:'supabase' as const,maxFileBytes:LEGACY_VIDEO_BYTES,budgetBytes:1_000_000_000,mediaOrigin:''};
  const origin=env('SOCIALHUB_MEDIA_ORIGIN')||'';
  const parsed=new URL(origin);
  if(parsed.protocol!=='https:'||parsed.origin!==origin||parsed.username||parsed.password)throw Error('Storage not configured');
  return {provider:'r2' as const,maxFileBytes:LARGE_VIDEO_BYTES,budgetBytes:R2_BUDGET_BYTES,mediaOrigin:origin};
}
