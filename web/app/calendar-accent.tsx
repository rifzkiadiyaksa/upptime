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
  const start = fitri.get(Number(parts.year));
  if(start){
    const delta = Date.parse(parts.year+"-"+md)-Date.parse(parts.year+"-"+start);
    if(delta===0||delta===86400000)return "eid";
  } else {
    try {
      const lunar = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura",{month:"numeric",day:"numeric",timeZone:"Asia/Jakarta"});
      const h = Object.fromEntries(lunar.formatToParts(now).map(x=>[x.type,x.value]));
      if(lunar.resolvedOptions().calendar==="islamic-umalqura" && h.month==="10" && ["1","2"].includes(h.day))return "eid";
    } catch {}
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
