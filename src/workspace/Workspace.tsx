import React,{useCallback,useEffect,useRef,useState} from 'react';
import {db,signOut,hasSession} from './cloud';
import {Expedition,ExpeditionState} from './Expedition';
import {Install} from './Install';
import {Login,authLinkOpened} from './Login';
import {ReleaseBar} from './ReleaseBar';
import './workspace.css';

type Tab='Quests'|'Avatar'|'Arena'|'Settings'|'Today'|'Focus'|'Circles'|'Progress';
type Action={id:string;title:string;kind:'Task'|'Movement';done:boolean;skipped?:boolean;planned_for:string};
type Group={id:string;name:string;invite:string;can_delete_circle?:boolean};
type Room={id:string;group_id:string|null;ends_at:string};
type Visit={id:string;joined_at:string;finished_at:string|null;study_sessions:Room};
function day(date:Date) {return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
function daysAgo(n:number){const date=new Date();date.setDate(date.getDate()-n);return date;}
function minutes(v:Visit){return v.finished_at?Math.max(0,(Date.parse(v.finished_at)-Date.parse(v.joined_at))/60000):0;}
const tabs:Tab[]=['Today','Focus','Circles','Progress','Quests','Avatar','Arena','Settings'];

const invitedCode = new URLSearchParams(location.search).get('circle')?.slice(0,36) || '';

function FocusMusic(){
  const audio=useRef<AudioContext|null>(null);
  const timer=useRef<number>();
  const [playing,setPlaying]=useState(false);
  const [message,setMessage]=useState('');
  function stop(){
    window.clearInterval(timer.current);
    const ctx=audio.current;
    audio.current=null;
    if(ctx) void ctx.close().catch(()=>{});
  }
  useEffect(()=>stop,[]);
  async function toggle(){
    if(audio.current){stop();setPlaying(false);return;}
    try{
      const ctx=new AudioContext();
      audio.current=ctx;
      await ctx.resume();
      if(audio.current!==ctx)return;
      const notes=[261.63,329.63,392,523.25,440,392,329.63,293.66];
      let beat=0;
      function play(){
        const voice=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
        voice.type='sine';voice.frequency.value=notes[beat++ % notes.length];
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(.07,t+.14);
        gain.gain.exponentialRampToValueAtTime(.0001,t+1.8);
        voice.connect(gain);gain.connect(ctx.destination);
        voice.onended=()=>{voice.disconnect();gain.disconnect();};
        voice.start(t);voice.stop(t+1.85);
      }
      play();timer.current=window.setInterval(play,940);setPlaying(true);setMessage('');
    }catch{stop();setPlaying(false);setMessage('Audio unavailable. Check browser sound permissions.');}
  }
  return <><button className="link" aria-pressed={playing} onClick={toggle}>{playing?'Stop music':'Play focus music'}</button>{message&&<span role="status">{message}</span>}</>;
}

function Desk({logout}:{logout:()=>void}) {
  const [sound,setSound]=useState(true);
  const audio=useRef<AudioContext|null>(null);
  useEffect(()=>()=>{audio.current?.close().catch(()=>{});},[]);
  function completionCue(){
    if(!sound || !window.AudioContext)return ()=>{};
    try {
      const ctx=audio.current??(audio.current=new AudioContext());
      void ctx.resume().catch(()=>{});
      return ()=>{
        if(ctx.state!=='running')return;
        const tone=ctx.createOscillator(), volume=ctx.createGain(), t=ctx.currentTime;
        tone.frequency.setValueAtTime(660,t);
        volume.gain.setValueAtTime(0,t);
        volume.gain.linearRampToValueAtTime(.035,t+.015);
        volume.gain.exponentialRampToValueAtTime(.0001,t+.18);
        tone.connect(volume);volume.connect(ctx.destination);tone.start(t);tone.stop(t+.2);
        tone.onended=()=>{tone.disconnect();volume.disconnect();};
      };
    }catch{return ()=>{};}
  }
  const [guide,setGuide]=useState<number|null>(null);
  const lessons=[
    ['Prepare your ranger','Accept First light in Quests and start a solo expedition in Arena. In Today, enter “Solve one array problem”. Choose Task and tap Add activity. For a walk or workout, choose Movement. Tick the box when you finish.'],
    ['Give one task your attention','In Focus, choose Just me and a duration. Start the timer. Finish early or save at the end. Your week credits the time you actually spent, up to the scheduled end.'],
    ['Study with a partner','In Circles, create a circle and share its invite code privately. Your partner can join with the code. Choose Study together to use the same timer. Each member saves their own time.'],
    ['Read your week','Progress shows completed activities by planned day and focus minutes by finish day. A checked walk adds one movement activity. A saved 15-minute session adds 15 focus minutes. Compare days to see which routines you repeat.']
  ];
  const [tab,setTab]=useState<Tab>(invitedCode?'Circles':'Today');
  const [tasks,setTasks]=useState<Action[]>([]);
  const [groups,setGroups]=useState<Group[]>([]);
  const [visits,setVisits]=useState<Visit[]>([]);
  const [rooms,setRooms]=useState<Room[]>([]);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const sequence=useRef(0);
  const [expedition,setExpedition]=useState<ExpeditionState|null>(null);
  const [effort,setEffort]=useState('standard');
  const [weekMask,setWeekMask]=useState(1<<new Date().getDay());
  const [repeat,setRepeat]=useState('once');
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [kind,setKind]=useState<'Task'|'Movement'>('Task');
  const [duration,setDuration]=useState(25);
  const [room,setRoom]=useState('');
  const [now,setNow]=useState(Date.now);
  const today=day(new Date(now));
  const reload=useCallback(async()=>{
    const request=++sequence.current;
    const since=daysAgo(6);since.setHours(0,0,0,0);
    const game=await db('rpc/trail_command','POST',{command:'state',args:{timezone:zone}});
    const [actions,circles,sessions,live] = await Promise.all([
      db('daily_actions?select=*&or=(done.eq.false,planned_for.gte.'+day(since)+')&order=created_at'),
      db('study_groups?select=*,can_delete_circle&order=name').catch(()=>db('study_groups?select=*&order=name')),
      db('study_visits?select=id,joined_at,finished_at,study_sessions(id,group_id,ends_at)&or=(finished_at.is.null,finished_at.gte.'+encodeURIComponent(since.toISOString())+')'),
      db('study_sessions?select=id,group_id,ends_at&group_id=not.is.null&ends_at=gt.'+encodeURIComponent(new Date().toISOString()))
    ]);
    if(request!==sequence.current)return;
    setExpedition(game);setTasks(actions);setGroups(circles);setVisits(sessions);setRooms(live);setReady(true);setError('');
  },[]);
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden)reload().catch(e=>setError(e.message));};
    refresh();const interval=setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    return()=>{sequence.current++;clearInterval(interval);document.removeEventListener('visibilitychange',refresh);};
  },[reload,today]);
  const active=visits.find(v=>!v.finished_at);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),active?1000:30000);return()=>clearInterval(timer);},[active?.id]);
  async function change(operation:()=>Promise<unknown>,message:string,after?:()=>void){
    if(lock.current)return;
    lock.current=true;setBusy(true);setNotice('');setError('');
    try{await operation();after?.();setNotice(message);await reload();}
    catch(e){setError(e instanceof Error?e.message:'Could not reach the cloud. Refresh before retrying.');}
    finally{lock.current=false;setBusy(false);}
  }
  const send=(command:string,args:Record<string,unknown>={})=>change(()=>db('rpc/trail_command','POST',{command,args:{...args,timezone:zone}}),'Expedition updated.');
  const todays=tasks.filter(t=>!t.skipped && t.planned_for===today);
  const earlier=tasks.filter(t=>!t.skipped&&!t.done && t.planned_for<today);
  const count=todays.filter(t=>t.done).length;
  const focusToday=Math.round(visits.filter(v=>v.finished_at&&day(new Date(v.finished_at))===today).reduce((sum,v)=>sum+minutes(v),0));
  const seconds=active?Math.max(0,Math.ceil((Date.parse(active.study_sessions.ends_at)-now)/1000)):0;
  const clock=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  const start=(group:string)=>change(()=>db('rpc/begin_study','POST',{room:group||null,minutes:duration}),'Session joined.',()=>setTab('Focus'));
  function groupForm(e:React.FormEvent<HTMLFormElement>,join:boolean){
    e.preventDefault();const form=e.currentTarget;const value=String(new FormData(form).get('value')).trim();
    return change(()=>db(join?'rpc/join_study_group':'rpc/create_study_group','POST',join?{invite_code:value}:{group_name:value}),join?'Circle joined.':'Circle created.',()=>form.reset());
  }
  return <div className="desk"><aside><nav aria-label="Workspace">{tabs.map(t=><button key={t} aria-current={tab===t?'page':undefined} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    <button className="link" onClick={()=>{setGuide(0);setTab('Today');}}>Quick tour</button>
    <button className="link" aria-pressed={sound} onClick={()=>setSound(!sound)}>Completion sound {sound?'on':'off'}</button>
    <button className="link signout" onClick={async()=>{try{await signOut();}catch{/* In-memory credentials are cleared even when offline. */}finally{logout();}}}>Sign out</button></aside>
    <main className="content"><div className="eyeline">{new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(now)}</div>
    <h1>{tab==='Today'?'Your day':tab==='Focus'?'Focus studio':tab==='Circles'?'Study circles':tab==='Progress'?'Your week':tab==='Arena'?'Boss arena':tab}</h1>
    {guide!==null && <section className="panel" aria-label="Quick tour"><small>Step {guide+1} of 4</small><h2>{lessons[guide][0]}</h2><p>{lessons[guide][1]}</p><div className="row">
      {guide>0&&<button onClick={()=>{setTab(tabs[guide-1]);setGuide(guide-1);}}>Back</button>}
      <button className="primary" onClick={()=>{if(guide===3){setGuide(null);setTab('Today');}else{setTab(tabs[guide+1]);setGuide(guide+1);}}}>{guide===3?'Return to my day':'Next step'}</button>
      <button onClick={()=>setGuide(null)}>Close tour</button></div></section>}
    {error && <div className="feedback" role="alert">{error} <button onClick={()=>reload().catch(e=>setError(e.message))}>Retry</button></div>}
    {notice && <p role="status">{notice}</p>}
    {!ready ? <p aria-live="polite">Loading your workspace…</p> : <>
    {tab==='Avatar'&&expedition&&<section className="panel"><h2>Your next upgrade</h2><p>{expedition.hero.blade===2?'Both blades unlocked. Equip one and join an expedition to put its attack bonus to work.':expedition.hero.quest_start===null?'Accept your next gear quest before completing activities.':Math.max(0,(expedition.hero.blade===0?3:8)-(expedition.hero.completed-expedition.hero.quest_start))+' more rewarded activities until your next blade.'}</p><button onClick={()=>setTab(expedition.hero.blade===2?'Arena':expedition.hero.quest_start===null?'Quests':'Today')}>{expedition.hero.blade===2?'Open arena':expedition.hero.quest_start===null?'Choose quest':'Open today’s activities'}</button></section>}
    {expedition&&['Today','Arena','Quests','Avatar','Settings'].includes(tab)&&<Expedition state={expedition} view={tab} groups={groups} send={send} busy={busy}/>}
    {tab==='Today' && <>
      <section className="day-hero"><div className="landscape" aria-hidden="true"><i/><b/><em/></div><div className="hero-copy"><span>Today’s plan</span><h2>{count} of {todays.length} complete</h2><progress value={count} max={todays.length||1} aria-label="Today’s completed activities"/></div></section>
      {expedition?.receipt&&<p className="receipt">Last reward · +{expedition.receipt.xp} XP · +{expedition.receipt.hp} HP · +{expedition.receipt.gold} gold · {expedition.receipt.damage} boss damage</p>}
      <div className="paired"><section className="panel"><h2>Daily list</h2>
      <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const title=String(new FormData(form).get('title')).trim();if(title)change(()=>repeat==='once'?db('daily_actions','POST',{title,kind,effort,planned_for:today}):db('rpc/trail_command','POST',{command:'habit',args:{title,kind,effort,timezone:zone,weekdays:repeat==='daily'?127:weekMask}}),'Added to your day.',()=>form.reset());}}>
        <label>Start from a template<select defaultValue="" onChange={e=>{
          const title=e.currentTarget.form?.elements.namedItem('title') as HTMLInputElement|null;
          if(title&&e.target.value){title.value=e.target.value;setKind(e.target.selectedOptions[0].dataset.kind==='Movement'?'Movement':'Task');title.focus();}
        }}><option value="">Custom activity</option>{['Solve one array problem','Review five flashcards','Read ten pages','Walk for 15 minutes','Stretch for five minutes'].map((name,index)=><option key={name} data-kind={index>=3?'Movement':'Task'}>{name}</option>)}</select></label>
        <label>New activity<input name="title" placeholder={kind==='Task'?'e.g. Revise linked lists':'e.g. Walk for 15 minutes'} maxLength={120} required/></label>
        <div className="row"><label>Effort<select value={effort} onChange={e=>setEffort(e.target.value)}><option value="easy">Easy · 8 XP</option><option value="standard">Standard · 18 XP</option><option value="hard">Hard · 32 XP</option></select></label><label>Repeat<select value={repeat} onChange={e=>setRepeat(e.target.value)}><option value="once">Once</option><option value="daily">Daily</option><option value="weekly">Weekly on selected days</option></select></label></div>
        {repeat==='weekly'&&<fieldset><legend>Repeat on</legend><div className="choices">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((name,i)=><button type="button" key={name} aria-pressed={Boolean(weekMask&(1<<i))} onClick={()=>setWeekMask(current=>(current^(1<<i))||current)}>{name}</button>)}</div></fieldset>}
        <div className="row"><select aria-label="Activity type" value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option>Task</option><option>Movement</option></select><button disabled={busy} className="primary">Add activity</button></div>
      </form>
      {!todays.length && <p>Add one thing you want to finish today.</p>}
      <ul>{todays.map(t=><li key={t.id}><label className={'check '+(t.done?'done':'')}><input type="checkbox" checked={t.done} disabled={busy||t.done} onChange={()=>{const cue=t.done?undefined:completionCue();void change(()=>db('daily_actions?id=eq.'+t.id,'PATCH',{done:!t.done}),t.done?'Marked open.':'Completed. Your week is updated.',cue);}}/><span>{t.title}<small>{t.kind}</small></span></label>{!t.done&&<details><summary>Activity options</summary><form onSubmit={e=>{e.preventDefault();send('rename',{id:t.id,title:String(new FormData(e.currentTarget).get('name')).trim()});}}><label>Activity title<input name="name" defaultValue={t.title} required maxLength={120}/></label><button disabled={busy}>Save title</button></form><button disabled={busy} onClick={()=>send('skip',{id:t.id})}>Skip without penalty</button></details>}</li>)}</ul>{earlier.length>0 && <details><summary>Unfinished from earlier ({earlier.length})</summary><ul>{earlier.map(t=><li key={t.id}>{t.title} <button disabled={busy} onClick={()=>change(()=>db('daily_actions?id=eq.'+t.id,'PATCH',{planned_for:today}),'Moved to today.')}>Move to today</button> <button disabled={busy} onClick={()=>send('skip',{id:t.id})}>Skip</button></li>)}</ul></details>}</section>
      <section className="panel focus-tile"><h2>Focus session</h2><strong>{active?clock:focusToday+' min'}</strong><p>{active?'Current session':'Focused today'}</p><button className="primary" onClick={()=>setTab('Focus')}>{active?'Return to session':'Start focusing'}</button></section></div>
    </>}
    {tab==='Focus' && <section className="panel studio"><h2>{active?(groups.find(g=>g.id===active.study_sessions.group_id)?.name||'Solo session'):'Make time to focus'}</h2>
      {active?<><div className="clock" role="timer">{clock}</div><p>{seconds?'Your session is running.':'Session complete. Save your focus time.'}</p><button className="primary" disabled={busy} onClick={()=>{const cue=completionCue();void change(()=>db('rpc/finish_study','POST',{visit:active.id}),'Focus time saved.',cue);}}>{seconds?'Finish early':'Save session'}</button></>:
      <><label>Study with<select value={room} onChange={e=>setRoom(e.target.value)}><option value="">Just me</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div className="choices">{[15,25,50].map(n=><button aria-pressed={duration===n} key={n} onClick={()=>setDuration(n)}>{n} min</button>)}</div>
      <p>{room?'Circle members join the same timer while a session is live.':'Choose a length, then give one task your attention.'}</p>
      <button className="primary" disabled={busy} onClick={()=>start(room)}>Start or join session</button></>}</section>}
    {tab==='Circles' && <><div className="paired">{[false,true].map(join=><form key={String(join)} className="panel" onSubmit={e=>groupForm(e,join)}><h2>{join?'Join a circle':'Create a circle'}</h2><label>{join?'Invite code':'Circle name'}<input name="value" defaultValue={join?invitedCode:undefined} required maxLength={join?36:60} autoComplete="off"/></label><button disabled={busy} className="primary">{join?'Join circle':'Create circle'}</button></form>)}</div>
      <section className="panel"><h2>Your circles</h2>{!groups.length&&<p>Create a circle for your study partners, or join using their invite code.</p>}
      {groups.map(g=><article key={g.id} className="circle"><h3><span aria-hidden="true" className={rooms.some(r=>r.group_id===g.id&&Date.parse(r.ends_at)>now)?'camp-lamp lit':'camp-lamp'}/>{g.name}</h3><p>{rooms.some(r=>r.group_id===g.id&&Date.parse(r.ends_at)>now)?'Study session live':'No session running'}</p>
        <details><summary>Invite someone</summary><p>Send this invitation privately. Your partner signs in, selects Join circle, then chooses Study together.</p><code>{g.invite}</code><button onClick={async()=>{
          const url=new URL('index.html',location.href);url.searchParams.set('circle',g.invite);
          const invitation='Join '+g.name+' for a shared study session. '+url.href;
          try{if(navigator.share)await navigator.share({title:'Reawaken study invitation',text:invitation});
            else {await navigator.clipboard.writeText(invitation);setNotice('Invitation copied. Paste it into a message to your partner.');}}
          catch(e){if(!(e instanceof DOMException && e.name==='AbortError'))setNotice('Copy the invite code above and send it to your partner.');}
        }}>Share invitation</button></details>
        <button disabled={busy||!!active} onClick={()=>start(g.id)}>Study together</button>
        {typeof g.can_delete_circle==='boolean'&&<details><summary>Manage circle</summary><p>{g.can_delete_circle?'Deleting closes this circle and its expeditions for everyone. Saved study minutes and earned rewards stay in each account.':'Leaving removes this circle from your workspace.'}</p><button disabled={busy} onClick={()=>{
          const action=g.can_delete_circle?'delete':'leave';
          if(window.confirm((g.can_delete_circle?'Delete ':'Leave ')+g.name+'?'))void change(()=>db('rpc/manage_circle','POST',{circle_id:g.id,operation:action}),g.can_delete_circle?'Circle deleted.':'Circle left.',()=>setRoom(''));
        }}>{g.can_delete_circle?'Delete circle':'Leave circle'}</button></details>}</article>)}</section></>}
    {tab==='Progress' && <section className="panel"><h2>Last seven days</h2><p>{tasks.filter(t=>t.done).length} completed activities · {Math.round(visits.reduce((sum,v)=>sum+minutes(v),0))} focus minutes in the last seven days.</p><p>Compare the rows below to see when you made time for tasks, movement and study.</p>
      <table><thead><tr><th>Day</th><th>Tasks</th><th>Movement</th><th>Focus</th></tr></thead><tbody>{Array.from({length:7},(_,i)=>{const date=daysAgo(6-i),key=day(date);const done=tasks.filter(t=>t.done&&t.planned_for===key);
        const mins=Math.round(visits.filter(v=>v.finished_at&&day(new Date(v.finished_at))===key).reduce((s,v)=>s+minutes(v),0));
        return <tr key={key}><th>{i===6?'Today':date.toLocaleDateString(undefined,{weekday:'short'})}</th><td>{done.filter(t=>t.kind==='Task').length}</td><td>{done.filter(t=>t.kind==='Movement').length}</td><td>{mins} min</td></tr>;
      })}</tbody></table></section>}
    </>}</main></div>;
}
export function Workspace(){
  const [signed,setSigned]=useState(()=>hasSession()&&!authLinkOpened);
  useEffect(()=>{
    const logout=()=>setSigned(false);
    window.addEventListener('reawaken-signout',logout);
    return ()=>window.removeEventListener('reawaken-signout',logout);
  },[]);
  const [taps,setTaps]=useState(true);
  useEffect(()=>{
    if(!taps)return;
    let audio:AudioContext|undefined;
    function tap(event:MouseEvent){
      if(!(event.target instanceof Element)||!event.target.closest('button:not(:disabled),summary,input[type=checkbox]'))return;
      navigator.vibrate?.(8);
      try{
        audio??=new AudioContext();
        const ctx=audio;
        void ctx.resume().then(()=>{
          if(ctx.state!=='running')return;
          const tone=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
          tone.frequency.setValueAtTime(820,now);tone.frequency.exponentialRampToValueAtTime(400,now+.025);
          gain.gain.setValueAtTime(.025,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.035);
          tone.connect(gain);gain.connect(ctx.destination);tone.start(now);tone.stop(now+.04);
          tone.onended=()=>{tone.disconnect();gain.disconnect();};
        }).catch(()=>{});
      }catch{}
    }
    document.addEventListener('click',tap);
    return ()=>{document.removeEventListener('click',tap);void audio?.close().catch(()=>{});};
  },[taps]);
  return <><header className="brand"><span aria-hidden="true" className="mark">r</span> Reawaken · Waypost<FocusMusic/><button className="link" aria-pressed={taps} onClick={()=>setTaps(!taps)}>Tap feedback {taps?'on':'off'}</button><Install/></header><ReleaseBar/>{invitedCode&&!signed&&<section className="panel"><h2>Your study circle invitation</h2><p>Sign in to join a shared study timer. Your invite code is <code>{invitedCode}</code>.</p></section>}{signed?<Desk logout={()=>setSigned(false)}/>:<Login enter={()=>setSigned(true)}/>}</>;
}
