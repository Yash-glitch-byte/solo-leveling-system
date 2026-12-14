import React, {useState} from 'react';
import {Sprite} from './Expedition';
import {configured,signIn,resendConfirmation} from './cloud';
function confirmationMessage() {
  const fields=new URLSearchParams(window.location.hash.slice(1));
  if(!fields.has('access_token') && !fields.has('error')) return '';
  history.replaceState(null,'',location.pathname+location.search);
  return fields.has('error') ? 'This confirmation link could not be used. Try signing in or request a fresh email.' : 'Email confirmation received. Sign in to open your workspace.';
}
const initialMessage=confirmationMessage();
export function Login({enter}:{enter:()=>void}) {
  const [signup, setSignup]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(initialMessage);
  return <main className="welcome">
    <section className="welcome-art"><div className="pixel-field" aria-hidden="true"><Sprite kind="beacon"/><Sprite kind="ranger"/></div>
      <div className="welcome-copy"><h1>Your next<br/>expedition.</h1><p>Complete a real task. Equip your ranger. Take on the Copper Warden with your crew.</p></div>
    </section>
    <section className="login-card"><h2>{signup?'Create your account':'Welcome back'}</h2>
      <p>Your plans and sessions stay in your cloud account.</p>
      <form onSubmit={async e=>{e.preventDefault();if(busy)return; const fields=new FormData(e.currentTarget);
        setBusy(true); setMessage('');
        try {if(await signIn(String(fields.get('email')).trim(),String(fields.get('password')),signup))enter();
          else {setSignup(false);setMessage('Check your email to confirm your account, then sign in.');}}
        catch(err){setMessage(err instanceof Error?err.message:'Could not connect.');}finally{setBusy(false);}
      }}>
        <label>Email<input name="email" type="email" required autoComplete="email"/></label>
        <label>Password<input name="password" type="password" required minLength={signup?8:1} autoComplete={signup?'new-password':'current-password'}/></label>
        <button className="primary" disabled={!configured||busy}>{busy?'Connecting…':signup?'Create account':'Sign in'}</button>
        {!signup && <button type="button" className="link" disabled={busy||!configured} onClick={async e=>{
          const email=e.currentTarget.form?.elements.namedItem('email') as HTMLInputElement;
          if(!email.reportValidity())return;
          setBusy(true);
          try{await resendConfirmation(email.value.trim());setMessage('If your account still needs confirmation, check your inbox for the newest email.');}
          catch(err){setMessage(err instanceof Error?err.message:'Could not send confirmation.');}
          finally{setBusy(false);}
        }}>Resend confirmation email</button>}
      </form>
      {!configured && <p role="status">Cloud sign-in is awaiting project configuration.</p>}
      {message && <p role="status">{message}</p>}
      <button className="link" onClick={()=>{setSignup(!signup);setMessage('');}}>{signup?'Already registered? Sign in':'New here? Create an account'}</button>
    </section>
  </main>
}
