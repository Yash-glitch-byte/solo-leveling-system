declare const REAWAKEN_URL: string;
declare const REAWAKEN_KEY: string;
const url = REAWAKEN_URL.replace(/\/$/, '');
export const configured = !!url && !!REAWAKEN_KEY;
type Auth = {access_token:string; refresh_token:string; expires_in:number};
let auth: Auth | null = null;
let expires = 0;
let renewing: Promise<void> | undefined;
export function clearSession() { auth = null; expires = 0; }
async function request(path:string, init:RequestInit, token?:string) {
  const response = await fetch(url + path, { ...init, cache:'no-store', headers:{
    apikey: REAWAKEN_KEY, 'Content-Type':'application/json',
    ...(token ? {Authorization:'Bearer ' + token} : {}), ...init.headers
  }});
  const body = await response.text();
  const data = body ? JSON.parse(body) : null;
  if (!response.ok) throw new Error(data?.msg || data?.message || data?.error_description || 'Request failed. Please try again.');
  return data;
}
function remember(next:Auth) { auth=next; expires=Date.now()+next.expires_in*1000; }
const confirmationRedirect = '?redirect_to=' + encodeURIComponent(new URL('index.html', document.baseURI).href);
export function resendConfirmation(email:string) {
  return request('/auth/v1/resend' + confirmationRedirect, {method:'POST',body:JSON.stringify({type:'signup',email})});
}
export async function signIn(email:string,password:string,signup:boolean) {
  const next = await request(signup ? '/auth/v1/signup' + confirmationRedirect : '/auth/v1/token?grant_type=password',
    {method:'POST',body:JSON.stringify({email,password})});
  if (!next.access_token) return false;
  remember(next);
  return true;
}
export async function db(path:string, method='GET', body?:unknown) {
  if (!auth) throw new Error('Sign in to continue.');
  if (Date.now() >= expires - 60000) {
    const previous = auth;
    renewing ??= request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:auth.refresh_token})})
      .then(next=>{ if(auth===previous) remember(next); }).finally(()=>{renewing=undefined;});
    await renewing;
  }
  if (!auth) throw new Error('Sign in to continue.');
  return request('/rest/v1/'+path,{method,body:body===undefined?undefined:JSON.stringify(body)},auth.access_token);
}
export async function signOut() {
  try { if(auth) await request('/auth/v1/logout?scope=local',{method:'POST'},auth.access_token); }
  finally { clearSession(); }
}

export function requestReset(email:string) {
  return request('/auth/v1/recover'+confirmationRedirect,{method:'POST',body:JSON.stringify({email})});
}
export function changeRecoveredPassword(token:string,password:string) {
  return request('/auth/v1/user',{method:'PUT',body:JSON.stringify({password})},token);
}
