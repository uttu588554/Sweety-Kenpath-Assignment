import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { request } from './api';
import './styles.css';

const publicDemo = import.meta.env.VITE_PUBLIC_DEMO === 'true';

const slots = [
  { id: 'morning', name: 'Morning (fasting)', icon: '☀', note: 'Before breakfast' },
  { id: 'breakfast', name: 'After breakfast', icon: '◷', note: 'Breakfast' },
  { id: 'lunch', name: 'After lunch', icon: '◔', note: 'Lunch' },
  { id: 'dinner', name: 'After dinner', icon: '☾', note: 'Dinner' }
];

function displayDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
}
function Brand() {
  return <div className="brand"><span className="brand-mark" aria-hidden="true">✳</span><span>Sweety<small>Glucose journal</small></span></div>;
}
function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [form, setForm] = useState({name:'', email:'', password:''});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const change = e => setForm({...form, [e.target.name]:e.target.value});
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setSuccess('');
    try {
      const data = await request(register ? '/auth/register' : '/auth/login', { method:'POST', body:form });
      if (register) { setRegister(false); setForm({...form, password:''}); setSuccess(data.message); }
      else onLogin(data);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="auth-layout">
    <section className="auth-intro"><Brand/><div className="intro-copy"><div className="eyebrow">YOUR DAILY JOURNAL</div><h1>Small entries.<br/>A clearer picture.</h1><p>Keep your blood glucose readings in one place and review your progress, one day at a time.</p><div className="sample-card"><span>Daily journal</span><strong>4 <small>reading slots</small></strong><div className="sample-bars"><i/><i/><i/><i/></div><small>Morning · Breakfast · Lunch · Dinner</small></div></div><small>Private to your account.</small></section>
    <section className="auth-main"><div className="auth-card"><h1>{register ? 'Create your account' : 'Welcome back'}</h1><p>{register ? 'Start keeping your glucose journal.' : 'Log in to your glucose journal.'}</p>
    <form onSubmit={submit}>
      {register && <label>Your name<input name="name" value={form.name} onChange={change} autoComplete="name" required maxLength={100} placeholder="Full name"/></label>}
      <label>Email address<input type="email" name="email" value={form.email} onChange={change} autoComplete="email" required placeholder="you@example.com"/></label>
      <label>Password<input type="password" name="password" value={form.password} onChange={change} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register?8:undefined} placeholder={register?'At least 8 characters':'Enter password'}/></label>
      {error && <div className="error" role="alert">{error}</div>}{success && <div className="notice" role="status">{success}</div>}
      <button className="primary full" disabled={busy}>{busy?'Please wait…':register?'Create account':'Log in'}</button>
    </form><p className="switch-auth">{register?'Already have an account?':'New to Sweety?'} <button className="link" onClick={()=>{setRegister(!register);setError('');setSuccess('');}}>{register?'Log in':'Sign up'}</button></p>
    {!register && <div className="demo"><div><strong>Trying the demo?</strong><small>Use the seeded demo account.</small></div><button className="secondary" onClick={()=>setForm({name:'',email:'demo@sweety.test',password:'SweetyDemo123!'})}>Fill credentials</button></div>}
    {publicDemo && <p className="demo-warning">Public assessment demo. Use sample readings and fictional account details only. The demo account is shared.</p>}
    </div></section></main>;
}
function ReadingForm({ current, date, today, token, onClose, onSaved, onUnauthorized }) {
  const [form, setForm] = useState(current ? {date:current.date,slot:current.slot,value:String(current.value)} : {date, slot:'', value:''});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault(); setError('');
    if (!form.date) return setError('Please select a valid date.');
    if (form.date > today) return setError('Date cannot be in the future.');
    if (!form.slot) return setError('Please select a time slot.');
    if (!form.value.trim()) return setError('Please enter a glucose value.');
    if (!/^\d+$/.test(form.value.trim()) || +form.value < 40 || +form.value > 600) {
      return setError('Value must be a whole number between 40 and 600 mg/dl.');
    }
    setBusy(true);
    try {
      await request(current?.id ? '/readings/'+current.id : '/readings', {
        token, method:current?.id?'PUT':'POST',body:{...form,value:Number(form.value)}
      });
      onSaved(form.date, current?.id ? 'Reading updated.' : 'Reading saved.');
    } catch (err) { if (err.status===401) onUnauthorized(); else setError(err.message); }
    finally {setBusy(false);}
  }
  useEffect(()=>{
    const handler=e=>{if(e.key==='Escape'&&!busy)onClose();};
    window.addEventListener('keydown',handler); return()=>window.removeEventListener('keydown',handler);
  },[onClose,busy]);
  return <div className="overlay" onClick={e=>e.target===e.currentTarget&&!busy&&onClose()}>
    <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="form-title">
      <div className="section-heading"><div><h2 id="form-title">{current?.id?'Edit reading':'Add reading'}</h2><p>Enter your blood glucose measurement.</p></div><button className="icon-btn" aria-label="Close" onClick={onClose} disabled={busy}>×</button></div>
      <form onSubmit={save} noValidate>
        <label>Date<input autoFocus type="date" max={today} min="1900-01-01" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label>
        <label>Time slot<select value={form.slot} onChange={e=>setForm({...form,slot:e.target.value})}><option value="">Choose a slot</option>{slots.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Glucose value (mg/dl)<input type="number" inputMode="numeric" min="40" max="600" step="1" placeholder="e.g. 125" value={form.value} onChange={e=>setForm({...form,value:e.target.value})}/></label>
        {error&&<div role="alert" className="error">{error}</div>}
        <div className="actions"><button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="primary" disabled={busy}>{busy?'Saving…':'Save reading'}</button></div>
      </form>
    </section></div>;
}
function Report({ title, data }) {
  const range = data.start===data.end ? displayDate(data.start) : displayDate(data.start)+' – '+displayDate(data.end);
  return <article className="reportCard"><h3>{title}</h3><p className="range">{range}</p>{!data.count ?
    <div className="empty-small">No readings for this period yet.</div> :
    <div className="stats">
      <div><span>Average</span><strong>{data.average.toFixed(1)}</strong><small>mg/dl</small></div>
      <div><span>Highest</span><strong>{data.highest}</strong><small>mg/dl</small></div>
      <div><span>Lowest</span><strong>{data.lowest}</strong><small>mg/dl</small></div>
      <div><span>Readings</span><strong>{data.count}</strong><small>entries</small></div>
    </div>}</article>;
}
function Trend({ points }) {
  if (!points.length) return <div className="empty-small">Add a reading to see your month-to-date trend.</div>;
  // Calendar days are positioned proportionally, including days without recorded values.
  const min = Math.max(0, Math.floor((Math.min(...points.map(p=>p.average))-10)/20)*20);
  const max = Math.max(min+20, Math.ceil((Math.max(...points.map(p=>p.average))+10)/20)*20);
  const day = s => Date.parse(s+'T00:00:00Z')/86400000;
  const first=day(points[0].date), last=day(points.at(-1).date);
  const x = p => first===last?330:60+(day(p.date)-first)/(last-first)*585;
  const y = value => 150-(value-min)/(max-min)*115;
  const values = Array.from({length:4},(_,i)=>min+(max-min)*i/3);
  const tickIndexes = [...new Set([0, Math.floor((points.length-1)/2),points.length-1])];
  return <div className="chart-wrap"><svg className="chart" viewBox="0 0 680 188" role="img" aria-label="Line chart of daily average glucose for month-to-date">
    {values.map(v=><g key={v}><line x1="60" x2="645" y1={y(v)} y2={y(v)} stroke="#dce5de" strokeDasharray="4 5"/><text x="48" y={y(v)+4} textAnchor="end" fill="#63786d" fontSize="11">{Math.round(v)}</text></g>)}
    <polyline points={points.map(p=>x(p)+','+y(p.average)).join(' ')} fill="none" stroke="#277a59" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
    {points.map(p=><circle key={p.date} cx={x(p)} cy={y(p.average)} r="4" fill="#277a59" stroke="white" strokeWidth="2"><title>{displayDate(p.date)}: {p.average.toFixed(1)} mg/dl</title></circle>)}
    {tickIndexes.map(i=><text key={i} x={x(points[i])} y="177" fontSize="11" fill="#63786d" textAnchor="middle">{displayDate(points[i].date,{day:'numeric',month:'short'})}</text>)}
    <text x="60" y="18" fontSize="11" fill="#63786d">mg/dl</text>
  </svg></div>;
}
function Dashboard({session,onLogout}) {
  const [date,setDate]=useState(session.today);
  const [data,setData]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [form,setForm]=useState(null);
  const [version,setVersion]=useState(0);
  const [loading,setLoading]=useState(true);
  const [deleting,setDeleting]=useState(null);
  const [deleteBusy,setDeleteBusy]=useState(false);
  const [deleteError,setDeleteError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true); setError(''); setData(null);
    request('/reports?date='+encodeURIComponent(date),{token:session.token,signal:controller.signal})
      .then(setData).catch(err=>{if(err.name==='AbortError')return;if(err.status===401)onLogout();else setError(err.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[date,version,session.token]);
  const refresh=(newDate,message)=>{setForm(null);setDate(newDate);setNotice(message);setVersion(v=>v+1);};
  async function remove(){
    setDeleteError('');setDeleteBusy(true);
    try{await request('/readings/'+deleting.id,{token:session.token,method:'DELETE'});setDeleting(null);refresh(date,'Reading deleted.');}
    catch(err){if(err.status===401)onLogout();else setDeleteError(err.message);}
    finally{setDeleteBusy(false);}
  }
  const readings=data?.daily.readings||[];
  return <div className="shell">
    <header className="topbar"><Brand/><div className="account"><span className="avatar">{session.user.name[0].toUpperCase()}</span><div className="user-name"><strong>{session.user.name}</strong><small>My journal</small></div><button className="secondary" onClick={onLogout}>Log out</button></div></header>
    <main className="content">
      <div className="welcome"><div><p className="eyebrow">GLUCOSE JOURNAL</p><h1>Hello, {session.user.name.split(' ')[0]}.</h1><p>Track your readings and review your numbers in one place.</p></div><button className="primary" onClick={()=>setForm({date,slot:'',value:''})}>＋ Add reading</button></div>
      <section className="date-strip"><div><span className="date-icon">▦</span><div><strong>{displayDate(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</strong><small>Selected date</small></div></div><div className="date-controls"><button className="secondary" onClick={()=>{setDate(session.today);setNotice('');}}>Today</button><input aria-label="Select report date" type="date" min="1900-01-01" max={session.today} value={date} onChange={e=>{if(e.target.value&&e.target.value<=session.today){setDate(e.target.value);setNotice('');}}}/></div></section>
      {publicDemo && <p className="demo-warning">Public assessment demo — please use sample data only. The demo account is shared.</p>}
      {notice&&<div role="status" className="notice">{notice}<button className="link" onClick={()=>setNotice('')} aria-label="Dismiss message">×</button></div>}
      {error&&<div className="error" role="alert">{error} <button className="link" onClick={()=>setVersion(v=>v+1)}>Retry</button></div>}
      {loading?<div className="loading" role="status">Loading your journal…</div>:data&&<>
        <section className="journal"><div className="section-heading"><div><h2>Daily readings</h2><p>One measurement per time slot.</p></div><span className="count-pill">{readings.length} / 4 recorded</span></div>
          <div className="slot-grid">{slots.map(s=>{const reading=readings.find(r=>r.slot===s.id);return <article className={'slot-card '+(reading?'filled':'')} key={s.id}><div className="slot-top"><span className="slot-icon">{s.icon}</span><span className="slot-status">{reading?'Recorded':'Not recorded'}</span></div><h3>{s.name}</h3><div className="reading-val">{reading?reading.value:'—'} <small>mg/dl</small></div>{reading?<div className="slot-actions"><button className="link" onClick={()=>setForm(reading)}>Edit</button><button className="link danger" onClick={()=>{setDeleting(reading);setDeleteError('');}}>Delete</button></div>:<button className="link" onClick={()=>setForm({date,slot:s.id,value:''})}>＋ Add reading</button>}</article>})}</div>
        </section>
        <section><div className="section-heading"><div><h2>Reports</h2><p>Summary of readings for the selected date and related periods.</p></div></div><div className="report-grid"><Report title="Daily" data={data.daily}/><Report title="Month to date" data={data.monthToDate}/><Report title="Previous month" data={data.monthly}/></div></section>
        <section className="trend-card"><div className="section-heading"><div><h2>Month-to-date trend</h2><p>Daily average of recorded readings (mg/dl).</p></div><span className="legend"><i/> Daily average</span></div><Trend points={data.trend}/></section>
      </>}
      <footer>Sweety · A personal record of measurements, not medical advice.</footer>
    </main>
    {form&&<ReadingForm current={form} date={date} today={session.today} token={session.token} onClose={()=>setForm(null)} onSaved={refresh} onUnauthorized={onLogout}/>}
    {deleting&&<div className="overlay"><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">Delete reading?</h2><p>This will remove the {slots.find(s=>s.id===deleting.slot)?.name} reading of {deleting.value} mg/dl. This cannot be undone.</p>{deleteError&&<p className="error" role="alert">{deleteError}</p>}<div className="actions"><button className="secondary" onClick={()=>setDeleting(null)} disabled={deleteBusy}>Cancel</button><button autoFocus className="destructive" onClick={remove} disabled={deleteBusy}>{deleteBusy?'Deleting…':'Delete reading'}</button></div></section></div>}
  </div>;
}
function App(){
  const [session,setSession]=useState(null);
  const [checking,setChecking]=useState(!!sessionStorage.getItem('sweety_token'));
  const logout=()=>{sessionStorage.removeItem('sweety_token');setSession(null);};
  useEffect(()=>{
    const token=sessionStorage.getItem('sweety_token');
    if(!token)return;
    request('/auth/me',{token}).then(data=>setSession({...data,token})).catch(logout).finally(()=>setChecking(false));
  },[]);
  function login(data){sessionStorage.setItem('sweety_token',data.token);setSession(data);}
  if(checking)return <main className="loading">Opening your journal…</main>;
  return session?<Dashboard session={session} onLogout={logout}/>:<Auth onLogin={login}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
