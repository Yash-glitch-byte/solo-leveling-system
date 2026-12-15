import React, {useState} from 'react';
import {Sprite} from './Expedition';
import {configured,signIn,resendConfirmation,requestReset,changeRecoveredPassword} from './cloud';
let recoveryToken:string|null=null;
function confirmationMessage() {
  const fields=new URLSearchParams(window.location.hash.slice(1));
  if(!fields.has('access_token') && !fields.has('error')) return '';
  history.replaceState(null,'',location.pathname+location.search);
  if(fields.get('type')==='recovery' && fields.has('access_token')){
    recoveryToken=fields.get('access_token'); return 'Choose a new password for Reawaken.';
  }
  return fields.has('error') ? 'This confirmation link could not be used. Try signing in or request a fresh email.' : 'Email confirmation received. Sign in to open your workspace.';
}
const initialMessage=confirmationMessage();
export const authLinkOpened=Boolean(initialMessage);
export function Login({enter}:{enter:()=>void}) {
  const [signup, setSignup]=useState(false);
  const [reset,setReset]=useState(Boolean(recoveryToken));
  const [practice,setPractice]=useState<'closed'|'ready'|'done'>('closed');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(initialMessage);
  return <main className="welcome">
    <section className="welcome-art"><div className="pixel-field" aria-hidden="true"><Sprite kind="beacon"/><Sprite kind="ranger"/></div>
      <div className="welcome-copy"><h1>Your next<br/>expedition.</h1><p>Complete a real task. Equip your ranger. Take on the Copper Warden with your crew.</p></div>
    </section>
    <section className="login-card"><h2>{reset?'Reset password':signup?'Create your account':'Welcome back'}</h2>
      <p>Your plans and sessions stay in your cloud account.</p>
      <form onSubmit={async e=>{e.preventDefault();if(busy)return; const fields=new FormData(e.currentTarget);
        setBusy(true); setMessage('');
        try {if(reset&&recoveryToken){
          await changeRecoveredPassword(recoveryToken,String(fields.get('password'))); recoveryToken=null;setReset(false);setMessage('Password updated. Sign in with your new password.');return;
        }if(await signIn(String(fields.get('email')).trim(),String(fields.get('password')),signup,fields.has('rememberDevice')))enter();
          else {setSignup(false);setMessage('Check your email to confirm your account, then sign in.');}}
        catch(err){setMessage(err instanceof Error?err.message:'Could not connect.');}finally{setBusy(false);}
      }}>
        {!reset&&<label>Email<input name="email" type="email" required autoComplete="email"/></label>}
        <label>Password<input name="password" type="password" required minLength={signup||reset?8:1} autoComplete={signup||reset?'new-password':'current-password'}/></label>
        {!reset&&<label className="check"><input name="rememberDevice" type="checkbox" defaultChecked/>Keep me signed in on this device</label>}
        <button className="primary" disabled={!configured||busy}>{busy?'Connecting…':reset?'Save new password':signup?'Create account':'Sign in'}</button>
        {!reset&&!signup && <button type="button" className="link" disabled={busy||!configured} onClick={async e=>{
          const email=e.currentTarget.form?.elements.namedItem('email') as HTMLInputElement;
          if(!email.reportValidity())return;
          setBusy(true);
          try{await resendConfirmation(email.value.trim());setMessage('If your account still needs confirmation, check your inbox for the newest email.');}
          catch(err){setMessage(err instanceof Error?err.message:'Could not send confirmation.');}
          finally{setBusy(false);}
        }}>Resend confirmation email</button>}
        {!reset&&!signup&&<button type="button" className="link" disabled={busy||!configured} onClick={async e=>{
          const email=e.currentTarget.form?.elements.namedItem('email') as HTMLInputElement;
          if(!email.reportValidity())return;
          setBusy(true);
          try{await requestReset(email.value.trim());setMessage('Check your registered inbox for a password reset link.');}
          catch(err){setMessage(err instanceof Error?err.message:'Request failed.');}finally{setBusy(false);}
        }}>Forgot password?</button>}
      </form>
      {!configured && <p role="status">Cloud sign-in is awaiting project configuration.</p>}
      {message && <p role="status">{message}</p>}
      <button className="link" onClick={()=>{recoveryToken=null;setReset(false);setSignup(reset?false:!signup);setMessage('');}}>{signup||reset?'Already registered? Sign in':'New here? Create an account'}</button>
      <details onToggle={e=>{if(!e.currentTarget.open)setPractice('closed');else setPractice('ready');}}><summary>Try a practice battle</summary>
        <div className="practice"><Sprite kind="warden"/><h3>Copper Warden</h3><p>{practice==='done'?'54 / 60 HP · +18 XP · +3 gold':'60 / 60 HP · Practice a standard task completion.'}</p>
        <button onClick={()=>setPractice(practice==='done'?'ready':'done')}>{practice==='done'?'Reset preview':'Complete practice task'}</button><small>Preview only. Your cloud progress starts after sign-in.</small></div></details>
    </section>
  </main>
}
