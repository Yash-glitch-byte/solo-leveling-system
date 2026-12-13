import React, {useState} from 'react';
import {configured,signIn} from './cloud';
export function Login({enter}:{enter:()=>void}) {
  const [signup, setSignup]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  return <main className="welcome">
    <section className="welcome-art"><div className="landscape" aria-hidden="true"><i/><b/><em/></div>
      <div className="welcome-copy"><h1>A little focus.<br/>A little movement.</h1><p>Plan the day, study with your circle and see the work add up.</p></div>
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
      </form>
      {!configured && <p role="status">Cloud sign-in is awaiting project configuration.</p>}
      {message && <p role="status">{message}</p>}
      <button className="link" onClick={()=>{setSignup(!signup);setMessage('');}}>{signup?'Already registered? Sign in':'New here? Create an account'}</button>
    </section>
  </main>
}
