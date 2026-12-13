import React,{useEffect,useState} from 'react';
type Offer=Event & {prompt:()=>Promise<void>; userChoice:Promise<{outcome:string}>};
export function Install(){
  const [offer,setOffer]=useState<Offer|null>(null);
  const [help,setHelp]=useState(false);
  const [installed,setInstalled]=useState(()=>window.matchMedia('(display-mode: standalone)').matches);
  useEffect(()=>{
    const capture=(e:Event)=>{e.preventDefault();setOffer(e as Offer);};
    const finish=()=>{setOffer(null);setInstalled(true);setHelp(false);};
    window.addEventListener('beforeinstallprompt',capture);window.addEventListener('appinstalled',finish);
    return()=>{window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',finish);};
  },[]);
  if(installed)return null;
  return <div className="install"><button aria-expanded={help} onClick={async()=>{
    if(!offer){setHelp(!help);return;}
    try{await offer.prompt();await offer.userChoice;}catch{setHelp(true);}finally{setOffer(null);}
  }}>Install app</button>{help&&<p>In Chrome, use the browser menu and choose Install app. On iPhone, open Safari, tap Share, then Add to Home Screen.</p>}</div>
}
