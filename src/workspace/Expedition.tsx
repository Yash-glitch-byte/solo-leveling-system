import React from 'react';

const sprites={
 ranger:['......hhhh......','.....hhhhhh.....','....hhhhaahh....','....haaaaah.....','.....aa.a.......','.....jjjj.......','....jjjjjj..ss..','...jjjjjjj..ss..','...a.jjjjj.sss..','.....ggggg..b...','.....bbbb...a...','.....bb.bb......','....kkk.kkk.....'],
 warden:['...vv......vv...','..vvv......vvv..','..vggvvvvvvggv..','.vggggggggggggv.','vgggkkggggkkgggv','vgggwwggggwwgggv','.vggggvvvvggggv.','..vgggkkkkgggv..','.vvggggggggggvv.','vvvggggvvggggvvv','vv.vggvvvvggv.vv','...vvv....vvv...'],
 beacon:['.......w........','......www.......','.....wgggw......','.....ggwgg......','......ggg.......','.....bbbbb......','......bbb.......','......bbb.......','.....bbbbb......','....kkkkkkk.....']
};
export function Sprite({kind,palette='jade',tier=0}:{kind:keyof typeof sprites;palette?:string;tier?:number}){
 const colors:Record<string,string>={h:'#27364e',a:'#efba87',j:palette==='ember'?'#d4774b':palette==='iris'?'#9581bc':'#32877b',b:'#875b46',g:'#d39659',k:'#27334b',s:'#a4ced3',v:'#684f73',w:'#ffe89b'};
 const rows=[...sprites[kind]];
 if(kind==='ranger'&&tier>0){
   colors.m=tier===1?'#c88a63':'#b5c8d5';
   colors.s=tier===1?'#dc9a70':'#dbe8f0';
   rows[6]='...mmjjjjmm..s..';rows[7]='...mjjjjjjm.ss..';
   if(tier===2){rows[1]='.....hmmmmh.....';rows[5]='....mmjjmm...s..';rows[8]='..jjajjjjj.sss..';rows[9]='..jj.ggggg..b...';}
 }
 return <span className={'sprite '+kind} aria-hidden="true">{rows.flatMap((row,y)=>row.split('').map((c,x)=><i key={y*16+x} style={{background:colors[c]||'transparent'}}/>))}</span>;
}
type Hero={xp:number;hp:number;gold:number;blade:number;durability:number;equipped:boolean;completed:number;quest_start:number|null;damage_from:string|null;palette:string};
type Battle={id:string;state:string;hp:number;maximum:number;name:string;host:boolean;enrolled:boolean;members:number;myDamage:number};
export type ExpeditionState={hero:Hero;clears:number;habits:{id:string;title:string;weekdays:number}[];battles:Battle[];receipt:{xp:number;hp:number;gold:number;damage:number}|null};
export function Expedition({state,view,groups,send,busy}:{state:ExpeditionState;view:string;groups:{id:string;name:string}[];send:(command:string,args?:Record<string,unknown>)=>void;busy:boolean}){
 const h=state.hero;let level=1,left=h.xp,cost=100;
 while(left>=cost){left-=cost;level++;cost+=25;}
 const blade=h.blade===2?'Starsteel blade':h.blade===1?'Copper blade':'Trail blade';
 const enrolled=state.battles.find(b=>b.enrolled);
 if(view==='Today')return <section className="trail-status"><Sprite kind="ranger" palette={h.palette} tier={h.equipped?h.blade:0}/><div><strong>Level {level} ranger</strong><p>{left} / {cost} XP · {h.hp} HP · {h.gold} gold</p><progress aria-label="Level progress" value={left} max={cost}/></div></section>;
 if(view==='Avatar')return <section className="panel"><Sprite kind="ranger" palette={h.palette} tier={h.equipped?h.blade:0}/><h2>Level {level} ranger</h2><p>{cost-left} XP to level {level+1} · {h.hp}/100 HP · {h.gold} gold</p><h3>{blade}</h3><p>{h.blade?`+${h.blade} attack · ${h.durability} durability`:'Basic attack · unlimited durability'}</p>{h.blade>0&&<div className="row"><button disabled={busy} onClick={()=>send('equip',{enabled:!h.equipped})}>{h.equipped?'Unequip':'Equip'}</button><button disabled={busy||h.gold<4||h.durability===(h.blade===1?12:18)} onClick={()=>send('repair')}>Repair · 4 gold</button></div>}<h3>Ranger progression</h3><ol className="ranger-path">{['Trail ranger','Copper ranger','Starsteel ranger'].map((name,tier)=>{
 const next=tier===h.blade+1,goal=tier===1?3:8;
 const count=h.quest_start===null?0:Math.min(goal,Math.max(0,h.completed-h.quest_start));
 return <li key={name} aria-current={tier===h.blade?'step':undefined}><Sprite kind="ranger" palette={h.palette} tier={tier}/><strong>{name}</strong><small>{tier===h.blade?'Current unlock':tier<h.blade?'Unlocked':next&&h.quest_start!==null?count+' / '+goal+' rewarded tasks':tier===1?'First light · 3 tasks':'Beyond the ridge · 8 tasks'}</small>{next&&<progress aria-label={name+' unlock progress'} value={count} max={goal}/>}</li>;
 })}</ol><h3>Expedition trophies</h3><p>{state.clears?rawTrophies(state.clears):'Clear a boss after contributing damage to earn the Warden crest.'}</p></section>;
 if(view==='Settings')return <section className="panel"><h2>Ranger preferences</h2><label>Cloak palette<select disabled={busy} value={h.palette} onChange={e=>send('settings',{palette:e.target.value})}>{['jade','ember','iris'].map(p=><option key={p}>{p}</option>)}</select></label><p>Missed recurring commitments can cost 2 HP each, up to 6 HP per day. Health stays above zero. Pause anytime.</p><button disabled={busy} aria-pressed={!!h.damage_from} onClick={()=>send('settings',{damage:!h.damage_from})}>{h.damage_from?'Pause missed-task damage':'Enable missed-task damage'}</button></section>;
 if(view==='Quests'){const goal=h.blade===0?3:8;return <section className="panel"><Sprite kind="beacon"/><h2>{h.blade===2?'Armory complete':h.blade===0?'First light':'Beyond the ridge'}</h2><p>{h.blade===2?'Both expedition blades unlocked.':`Finish ${goal} rewarded activities after accepting to unlock the ${h.blade===0?'Copper':'Starsteel'} blade.`}</p>{h.blade<2&&(h.quest_start===null?<button className="primary" disabled={busy} onClick={()=>send('quest')}>Accept quest</button>:<p>{h.completed-h.quest_start} / {goal} complete</p>)}<h3>Recurring commitments</h3>{state.habits.length?state.habits.map(t=><div key={t.id}>{t.title} <button disabled={busy} onClick={()=>send('archive',{id:t.id})}>End repeat</button></div>):<p>Choose a repeat schedule when adding an activity in Today.</p>}</section>;}
 return <section className="panel"><Sprite kind="warden"/><h2>The Copper Warden</h2><p>Each rewarded task deals 3, 6 or 10 damage depending on effort. A seven-day expedition starts with 60 HP per ranger.</p>
 {!enrolled&&<><button disabled={busy} className="primary" onClick={()=>send('create')}>Start solo expedition</button>{groups.map(g=><button key={g.id} disabled={busy} onClick={()=>send('create',{room:g.id})}>Recruit in {g.name}</button>)}</>}
 {state.battles.map(b=><article className="circle" key={b.id}><h3>{b.name}</h3><p>{b.members} ranger(s) · {b.state==='active'?b.hp+' / '+b.maximum+' boss HP':'Recruiting · 2–5 rangers'} · Your damage {b.myDamage}</p>{b.state==='active'&&<progress aria-label="Boss health" value={b.hp} max={b.maximum}/>}
 {b.state==='recruiting'&&!enrolled&&<button disabled={busy||b.members>=5} onClick={()=>send('join',{id:b.id})}>Join expedition</button>}
 {b.host&&b.state==='recruiting'&&<button disabled={busy||b.members<2} onClick={()=>send('start',{id:b.id})}>Start team battle</button>}
 {b.enrolled&&<button disabled={busy} onClick={()=>send('leave',{id:b.id})}>Leave expedition</button>}</article>)}</section>;
}
function rawTrophies(count:number){return 'Warden crest · '+count+' expedition'+(count===1?'':'s')+' cleared';}
