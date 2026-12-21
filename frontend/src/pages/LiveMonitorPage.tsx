import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Play, Square, WifiOff } from 'lucide-react';
import { ChartCard, DataTableContainer, EmptyState, ErrorState, MetricCard, PageHeader } from '../components/ui';
import { useNoc } from '../context/NocContext';
import { ApiRequestError, scannerApi, type InventoryDevice, type MonitoringObservation, type MonitoringSession, type MonitoringTarget } from '../api/client';
import { monitoringSessionDefaults } from './settingsData.mjs';

const fmt=(value:string|null|undefined)=>value?new Date(value).toLocaleString():'Never';

export function LiveMonitorPage() {
  const { setSelectedDeviceIp, navigate, settings }=useNoc();
  const [sessions,setSessions]=useState<MonitoringSession[]>([]);
  const [sessionId,setSessionId]=useState('');
  const [targets,setTargets]=useState<MonitoringTarget[]>([]);
  const [observations,setObservations]=useState<MonitoringObservation[]>([]);
  const [latestObservations,setLatestObservations]=useState<MonitoringObservation[]>([]);
  const [devices,setDevices]=useState<InventoryDevice[]>([]);
  const [selectedDevice,setSelectedDevice]=useState('');
  const [name,setName]=useState('Live Monitor');
  const [interval,setInterval]=useState(settings.pingIntervalSec);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [connected,setConnected]=useState(false);
  const refreshSequence=useRef(0);
  const selected=sessions.find(s=>s.session_id===sessionId);

  const refresh=useCallback(async (chosenId=sessionId)=>{
    const sequence=++refreshSequence.current;
    let healthOk=false;
    try {
      await scannerApi.health();
      healthOk=true;
      if(sequence!==refreshSequence.current)return;
      const [ss,dd]=await Promise.all([scannerApi.listMonitoringSessions(),scannerApi.listDevices({limit:100})]);
      const id=chosenId&&ss.items.some(s=>s.session_id===chosenId)?chosenId:ss.items[0]?.session_id||'';
      let tt:MonitoringTarget[]=[];
      let oo:MonitoringObservation[]=[];
      let latest:MonitoringObservation[]=[];
      if(id){
        const [targetResponse,observationResponse,statusResponse]=await Promise.all([
          scannerApi.listMonitoringTargets(id),scannerApi.monitoringObservations(id,50),scannerApi.monitoringStatus(),
        ]);
        tt=targetResponse.items;
        oo=observationResponse.items;
        latest=statusResponse.latest_observations.filter(o=>o.session_id===id);
      }
      if(sequence!==refreshSequence.current)return;
      setConnected(true); setError(''); setSessions(ss.items); setDevices(dd.items); setSessionId(id);
      setTargets(tt); setObservations(oo); setLatestObservations(latest);
    } catch(e) {
      if(sequence!==refreshSequence.current)return;
      setConnected(healthOk); setError(e instanceof ApiRequestError?e.message:'Unable to load monitoring data.');
      setSessions([]); setDevices([]); setSessionId(''); setTargets([]); setObservations([]); setLatestObservations([]);
    } finally {if(sequence===refreshSequence.current)setLoading(false);}
  },[sessionId]);

  useEffect(()=>{ void refresh(''); },[]); // Initial connection and data load.
  useEffect(()=>{
    let active=true; let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{ if(!active)return; await refresh(sessionId); if(active) timer=setTimeout(poll,5000); };
    timer=setTimeout(poll,5000);
    return ()=>{active=false;clearTimeout(timer);};
  },[refresh,sessionId]);

  const act=async(action:()=>Promise<unknown>)=>{
    setBusy(true);setError('');
    try {
      const result=await action();
      const createdSession=result&&typeof result==='object'&&'session_id' in result?String(result.session_id):'';
      if(createdSession)setSessionId(createdSession);
      await refresh(createdSession||sessionId);
    } catch(e) {
      const message=e instanceof Error?e.message:'Monitoring request failed.';
      await refresh(sessionId);
      setError(message);
    } finally {setBusy(false);}
  };
  const create=async()=>{
    await act(()=>scannerApi.createMonitoringSession({name:name.trim()||'Live Monitor',...monitoringSessionDefaults({...settings,pingIntervalSec:interval})}));
  };
  const latestByTarget=useMemo(()=>{
    const map=new Map<string,MonitoringObservation>();
    for(const o of latestObservations)if(o.target_id&&!map.has(o.target_id))map.set(o.target_id,o);
    return map;
  },[latestObservations]);
  const responseCount=[...latestByTarget.values()].filter(o=>o.outcome==='response').length;
  const noResponseCount=[...latestByTarget.values()].filter(o=>o.outcome==='no_response').length;
  const successfulObservations=observations.filter(o=>o.outcome==='response'&&o.response_time_ms!==null);
  const latency=successfulObservations.slice(0,11).reverse();
  const latestSuccessful=successfulObservations[0];
  const points=latency.map((o,i)=>({x:44+(latency.length>1?576*i/(latency.length-1):0),y:152-Math.min(45,o.response_time_ms||0)/45*134,ms:o.response_time_ms||0}));
  const path=points.map((p,i)=>`${i?'L':'M'} ${p.x} ${p.y}`).join(' ');

  return <div className="flex flex-col gap-6">
    <PageHeader title="Continuous Live Monitor" subtitle="Backend-managed ICMP checks and recorded observations" badge={<span role="status" className={`px-2.5 py-1 rounded-[6px] border text-[11px] ${connected?'text-noc-success':'text-noc-critical'}`}>{connected?'Backend Connected':'Backend Disconnected'}</span>} actions={<button type="button" onClick={()=>void refresh(sessionId)} className="noc-input px-3 py-1.5 text-[12px]">Retry</button>} />
    {!connected&&<ErrorState icon={<WifiOff className="w-5 h-5"/>} title="Local FastAPI Backend Disconnected" description={error||'Connect to the configured local backend to view real monitoring data.'} action={<button type="button" onClick={()=>void refresh(sessionId)} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground">Retry connection</button>}/>}
    {connected&&error&&<div role="alert" className="noc-card p-3 text-noc-critical">{error}</div>}
    <section className="noc-card p-5 flex flex-wrap items-end gap-4">
      <label className="flex flex-col gap-1.5 min-w-[220px]"><span className="text-[12.5px] font-medium">Monitoring session</span><select aria-label="Monitoring session" disabled={busy} value={sessionId} onChange={e=>{const id=e.target.value;setSessionId(id);setTargets([]);setObservations([]);setLatestObservations([]);setLoading(true);void refresh(id);}} className="noc-input h-9 px-3"><option value="">Select a session</option>{sessions.map(s=><option key={s.session_id} value={s.session_id}>{s.name} · {s.status}</option>)}</select></label>
      <label className="flex flex-col gap-1.5"><span className="text-[12.5px] font-medium">New session name</span><input value={name} onChange={e=>setName(e.target.value)} className="noc-input h-9 px-3" maxLength={120}/></label>
      <label className="flex flex-col gap-1.5"><span className="text-[12.5px] font-medium">Interval (seconds)</span><input type="number" min={5} max={300} value={interval} onChange={e=>setInterval(Number(e.target.value))} className="noc-input h-9 px-3" /></label>
      <button disabled={!connected||busy||!Number.isInteger(interval)||interval<5||interval>300} onClick={()=>void create()} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground disabled:opacity-50">Create session</button>
      <button disabled={!selected||selected.status==='running'||busy} onClick={()=>void act(()=>scannerApi.startMonitoring(sessionId))} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground disabled:opacity-50 inline-flex items-center gap-2"><Play className="w-4 h-4"/>Start</button>
      <button disabled={!selected||selected.status!=='running'||busy} onClick={()=>void act(()=>scannerApi.stopMonitoring(sessionId))} className="h-9 px-4 rounded border border-noc-border disabled:opacity-50 inline-flex items-center gap-2"><Square className="w-4 h-4"/>Stop</button>
      <span className="text-[12px] text-noc-text-secondary">{selected?`Session ${selected.status} · ${selected.interval_seconds}s interval`: `New sessions use Settings timeout ${settings.defaultTimeoutMs} ms and concurrency ${settings.defaultConcurrency}. Settings apply only to new sessions.`}</span>
    </section>
    {selected&&<section className="noc-card p-4 flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1.5 min-w-[260px]"><span className="text-[12px] font-medium">Inventory device</span><select value={selectedDevice} onChange={e=>setSelectedDevice(e.target.value)} className="noc-input h-9 px-3"><option value="">Select a device</option>{devices.map(d=><option key={d.device_id} value={d.device_id}>{d.ip_address}{d.name?` · ${d.name}`:''}</option>)}</select></label>
      <button disabled={!selectedDevice||busy} onClick={()=>void act(()=>scannerApi.addMonitoringTargets(sessionId,[selectedDevice]))} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground disabled:opacity-50">Add target</button>
      <span className="text-xs text-noc-text-secondary">Only selected inventory devices are probed. Interval is the pause after each completed cycle.</span>
    </section>}
    <section aria-label="Live monitoring summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <MetricCard label="Configured Targets" value={String(targets.length)} supporting="Selected devices" icon={<Activity className="w-4 h-4"/>} tone="accent"/>
      <MetricCard label="Latest Responses" value={String(responseCount)} supporting="Last recorded outcome" icon={<Activity className="w-4 h-4"/>} tone="success"/>
      <MetricCard label="No Response" value={String(noResponseCount)} supporting="Does not prove offline" icon={<WifiOff className="w-4 h-4"/>} tone="critical"/>
      <MetricCard label="Latest RTT" value={latestSuccessful?.response_time_ms?.toFixed(1)||'—'} unit={latestSuccessful?'ms':undefined} supporting={fmt(latestSuccessful?.observed_at)} icon={<Activity className="w-4 h-4"/>} tone="info"/>
    </section>
    {loading?<div role="status" className="noc-card p-6">Loading monitoring data…</div>:!selected?<div className="noc-card"><EmptyState icon={<Activity className="w-6 h-6 text-noc-accent"/>} title="No Monitoring Session" description="Create a session and add inventory devices to begin recording backend observations." action={<button onClick={()=>navigate('devices')} className="h-9 px-4 rounded bg-noc-accent text-primary-foreground">Open Devices</button>}/></div>:<div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-8 flex flex-col gap-5"><ChartCard title="Recorded ICMP Response Times" subtitle="Recent successful observations from the backend"><svg viewBox="0 0 640 176" className="w-full h-[180px]" role="img" aria-label="Recorded response time chart"><line x1="44" y1="152" x2="620" y2="152" stroke="var(--noc-border)"/><line x1="44" y1="18" x2="620" y2="18" stroke="var(--noc-border)" strokeDasharray="3 4"/>{points.length>1&&<path d={path} fill="none" stroke="hsl(var(--chart-5))" strokeWidth="2.4"/>}{points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="3.5" fill="hsl(var(--chart-5))"><title>{p.ms} ms</title></circle>)}</svg></ChartCard>
      <DataTableContainer title="Monitored Devices" subtitle={`${targets.length} configured targets`}><table className="w-full text-left"><thead><tr className="border-b border-noc-border text-xs text-noc-text-muted"><th className="p-3">IP Address</th><th className="p-3">Outcome</th><th className="p-3">Response time</th><th className="p-3">Last observed</th><th className="p-3">Actions</th></tr></thead><tbody className="divide-y divide-noc-border-subtle">{targets.map(t=>{const o=latestByTarget.get(t.target_id);return <tr key={t.target_id}><td className="p-3 font-mono">{t.ip_address}{!t.enabled?' · disabled':''}</td><td className="p-3">{o?.outcome||'No observation'}</td><td className="p-3">{o?.response_time_ms!=null?`${o.response_time_ms} ms`:'—'}</td><td className="p-3">{fmt(o?.observed_at)}</td><td className="p-3 flex gap-2"><button onClick={()=>void act(()=>scannerApi.setMonitoringTarget(sessionId,t.target_id,!t.enabled))} className="text-noc-accent">{t.enabled?'Disable':'Enable'}</button><button onClick={()=>void act(()=>scannerApi.deleteMonitoringTarget(sessionId,t.target_id))} className="text-noc-critical">Remove</button>{t.device_id&&<button onClick={()=>{setSelectedDeviceIp(t.ip_address);navigate('devices');}} className="text-noc-accent">Inspect</button>}</td></tr>;})}</tbody></table></DataTableContainer></div>
      <section className="xl:col-span-4 noc-card overflow-hidden"><header className="px-5 py-4 border-b border-noc-border"><h3 className="text-[16px] font-semibold">Monitoring Observations</h3><p className="text-[12px] text-noc-text-secondary">Newest backend records · no inferred offline state</p></header><div className="divide-y divide-noc-border-subtle">{observations.length?observations.slice(0,20).map(o=><div key={o.observation_id} className="px-5 py-3"><div className="flex justify-between gap-2 font-mono text-xs"><span>{o.ip_address} · {o.outcome}</span><time>{fmt(o.observed_at)}</time></div><p className="text-xs text-noc-text-secondary">{o.response_time_ms==null?'No response time':`${o.response_time_ms} ms`}{o.error_code?` · ${o.error_code}`:''}</p></div>):<p className="p-5 text-sm text-noc-text-secondary">No observations recorded yet.</p>}</div></section>
    </div>}
  </div>;
}
