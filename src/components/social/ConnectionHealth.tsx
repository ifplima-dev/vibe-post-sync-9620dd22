import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {supabase} from '@/integrations/supabase/client';

type Check={platform:string;verified:boolean;name?:string;error?:string;accessExpiresAt?:string};
export function ConnectionHealth() {
  const [checking,setChecking]=useState(false),[results,setResults]=useState<Check[]>([]),[error,setError]=useState('');
  const check=async()=>{
    setChecking(true);setError('');
    try {
      const {data,error}=await supabase.functions.invoke('social-health',{body:{}});
      if(error||!Array.isArray(data?.results))throw new Error('Não foi possível verificar as conexões agora.');
      setResults(data.results);
    } catch(error) {setError(error instanceof Error?error.message:'Falha na verificação.');}
    finally {setChecking(false);}
  };
  return <section className="space-y-3" aria-label="Verificação das conexões">
    <Button variant="outline" onClick={check} disabled={checking}>{checking?'Verificando conexões...':'Verificar conexões'}</Button>
    <p className="text-xs text-muted-foreground">Confere as contas selecionadas e renova o acesso do YouTube quando necessário. Não envia conteúdo.</p>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <ul aria-live="polite" className="space-y-2 text-sm">{results.map(result=><li key={result.platform}>
      <span className="capitalize font-medium">{result.platform}</span>: {result.verified?`${result.name} — conexão verificada`:(result.error||'Reconexão necessária')}
    </li>)}</ul>
  </section>;
}
