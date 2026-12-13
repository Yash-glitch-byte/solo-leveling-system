import React, { useEffect, useState } from 'react';
export function ReleaseBar() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let closed = false;
    let reg: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    const update = () => { if (!closed) setWorker(navigator.serviceWorker.controller ? reg?.waiting ?? null : null); };
    const observe = () => {
      installing?.removeEventListener('statechange', update);
      installing = reg?.installing ?? null;
      installing?.addEventListener('statechange', update);
      update();
    };
    const check = () => { if (!document.hidden) reg?.update().catch(()=>{}); };
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{
      if(closed) return;
      reg=r; reg.addEventListener('updatefound', observe); observe();
    }).catch(()=>{});
    document.addEventListener('visibilitychange',check);
    return () => {
      closed=true; document.removeEventListener('visibilitychange',check);
      reg?.removeEventListener('updatefound',observe); installing?.removeEventListener('statechange',update);
    };
  },[]);
  if(!worker) return null;
  return <button className="release" onClick={()=>{
    navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
    worker.postMessage({type:'SKIP_WAITING'});
  }}>Update ready · Restart to apply</button>;
}
