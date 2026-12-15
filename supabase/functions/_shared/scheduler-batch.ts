export async function runSchedulerBatch<T>(items:T[],step:(item:T)=>Promise<unknown>,now=Date.now){
  const started=now();let cursor=0,processed=0,failed=0;
  const worker=async()=>{
    // A YouTube step can contain three 18-second network operations.
    // Start no more work after 15 seconds, keeping the tick within its 90-second lease.
    while(cursor<items.length&&now()-started<15000){
      const item=items[cursor++];
      try {await step(item);processed++;}catch {failed++;}
    }
  };
  await Promise.all(Array.from({length:Math.min(3,items.length)},worker));
  return {processed,failed,deferred:items.length-cursor};
}
