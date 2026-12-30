"use client";
import { useEffect, useState } from "react";

// Fixed dates in Jakarta. Published Indonesian holidays override the lunar estimate.
const annual = new Map([
  ["01-01","newyear"],["04-21","kartini"],["05-01","national"],["05-02","national"],
  ["05-20","national"],["06-01","national"],["08-17","national"],["10-01","national"],
  ["10-02","batik"],["10-28","national"],["11-10","national"],["12-25","christmas"]
]);
const fitri = new Map([[2025,"03-31"],[2026,"03-21"],[2027,"03-10"]]);
const jakarta = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"});
function today(){
  const now = new Date();
  const parts = Object.fromEntries(jakarta.formatToParts(now).map(x=>[x.type,x.value]));
  const md = parts.month+"-"+parts.day;
  const year=Number(parts.year);
  if(md>="12-26"||md<="01-03")return "newyear-"+(year+(md>="12-26"?1:0));
  if(md>="12-20"&&md<="12-25")return "christmas";
  // Five days before Eid through the third day after its start.
  const lunar=new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura",{month:"numeric",day:"numeric",timeZone:"Asia/Jakarta"});
  const date=Date.UTC(year,Number(parts.month)-1,Number(parts.day),5);
  for(let offset=-3;offset<=5;offset++){
    const candidate=new Date(date+offset*86400000);
    const known=fitri.get(candidate.getUTCFullYear());
    if(known){
      if(candidate.toISOString().slice(5,10)===known)return "eid";
    }else if(lunar.resolvedOptions().calendar==="islamic-umalqura"){
      const h=Object.fromEntries(lunar.formatToParts(candidate).map(x=>[x.type,x.value]));
      if(h.month==="10"&&h.day==="1")return "eid";
    }
  }
  return annual.get(md)||"";
}
export default function CalendarAccent(){
  const [day,setDay]=useState("");
  useEffect(()=>{
    let timer=0;
    function update(){
      clearTimeout(timer);
      setDay(today());
      timer=window.setTimeout(update,86400000-(Date.now()+7*3600000)%86400000+50);
    }
    update();
    window.addEventListener("pageshow",update);
    document.addEventListener("visibilitychange",update);
    return ()=>{clearTimeout(timer);window.removeEventListener("pageshow",update);document.removeEventListener("visibilitychange",update)};
  },[]);
  if(!day)return null;
  if(day.startsWith("newyear-")||day==="eid"||day==="christmas"){
    const year=day.split("-")[1];
    const burst=<svg aria-hidden="true" className="rz-burst" viewBox="0 0 98 38" width="98" height="38" fill="currentColor">
      <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
        {Array.from({length:16},(_,i)=><path key={i} transform={"rotate("+i*22.5+" 56 19)"} d={i%2?"M56 14V9":"M56 14V5M56 2v.6"}/>)}
      </g>
      <path d="M56 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM21 15l1.4 5.6L28 22l-5.6 1.4L21 29l-1.4-5.6L14 22l5.6-1.4zM86 6l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>
      <circle cx="34" cy="8" r="1.2"/><circle cx="80" cy="28" r="1.5"/><circle cx="5" cy="13" r="1"/>
    </svg>;
    return <div className="rz-season" data-occasion={year?"newyear":day}>
      {burst}
      <span className="rz-id">{year?"Selamat Tahun Baru":day==="eid"?"Selamat Idulfitri":"Selamat Natal"}</span>
      <span className="rz-en">{year?"Happy New Year":day==="eid"?"Eid Mubarak":"Merry Christmas"}</span>
      {year&&<strong>{year}</strong>}
      {burst}
    </div>;
  }

  return <div aria-hidden="true" className="rz-calendar" data-occasion={day}>
    <svg viewBox="0 0 100 12" fill="currentColor" width="100" height="12">
      <path d="M0 1H36L32 3H0M64 1H100V3H68"/>
      <path d="M36 4l2-2 2 2-2 2zm24 0 2-2 2 2-2 2z"/>
      {day==="eid"?<path d="M52 1a5 5 0 1 0 3 7 4.6 4.6 0 0 1-3-7M55 1l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>:
      day==="christmas"?<path d="M50 0l4 5h-2l4 5H44l4-5h-2zM49 10h2v2h-2z"/>:
      day==="national"?<path d="M43 1h14v5H43zM43 6h14v5H43z" fillRule="evenodd"/>:
      day==="batik"||day==="kartini"?<path d="M50 6Q39 5 44 1Q48 0 50 6Q52 0 56 1Q61 5 50 6Q61 7 56 11Q52 12 50 6Q48 12 44 11Q39 7 50 6"/>:
      <path d="M50 0l1.6 4.4L56 6l-4.4 1.6L50 12l-1.6-4.4L44 6l4.4-1.6z"/>}
      {day==="national"&&<path d="M43 6h14v5H43z" fill="#fff" stroke="#aaa" strokeWidth=".35"/>}
    </svg>
  </div>
}
