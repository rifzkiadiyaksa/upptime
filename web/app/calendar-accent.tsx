"use client";
import { useId, useEffect, useState } from "react";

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
  const uid=useId();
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
  if(!day||window.self!==window.top)return null;
  const kind=day.split("-")[0];
  return <span className="rz-art" data-event={kind} aria-hidden="true">
    <svg viewBox="0 0 380 160" fill="none">
      <defs>
        <linearGradient id={uid+"graphite"} x2=".6" y2="1"><stop stopColor="#626269"/><stop offset="1" stopColor="#18181b"/></linearGradient>
        <linearGradient id={uid+"silver"} x2=".3" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#bcbcc4"/></linearGradient>
        <linearGradient id={uid+"ember"} x2=".75" y2="1"><stop stopColor="#ffbe66"/><stop offset="1" stopColor="#f5650b"/></linearGradient>
      </defs>
      <ellipse cx="190" cy="143" rx="73" ry="6" fill="currentColor" opacity=".09"/>
      <g stroke="currentColor" opacity=".24">
       <ellipse cx="190" cy="82" rx="138" ry="43" transform="rotate(-12 190 82)"/>
       <ellipse cx="190" cy="82" rx="168" ry="54" strokeDasharray="2 6" transform="rotate(-12 190 82)"/>
      </g>
      {[[41,109],[138,23],[295,112],[346,54],[112,110],[263,24]].map(([x,y],i)=><path key={x} transform={`translate(${x} ${y}) scale(${i%2?.64:1})`} fill={i%2?"currentColor":"#ff8523"} d="M0 -8Q1 -1 8 0Q1 1 0 8Q-1 1 -8 0Q-1 -1 0 -8"/>)}
      {kind==="newyear"?[[82,48,32],[301,62,23]].map(([x,y,r])=><g key={x} transform={`translate(${x} ${y})`}>{Array.from({length:14},(_,i)=><g key={i} transform={"rotate("+i*360/14+")"} fill={i%3?"#ff8424":"currentColor"}><path d={`M0 -5Q-2 -12 0 -${i%2?r*.7:r}Q2 -12 0 -5`}/><circle cy={-r-3} r="1.5"/></g>)}</g>):
      kind==="eid"?<g><path fill={"url(#"+uid+"ember)"} d="M91 18A35 35 0 1 0 121 70A36 36 0 0 1 91 18"/>{[281,324].map((x,i)=><g key={x} transform={`translate(${x} ${40+i*22})`}><path d="M0 -40V0M-12 13L0 0L12 13V38L0 46L-12 38Z" stroke="currentColor" strokeWidth="2"/><rect x="-7" y="15" width="14" height="21" rx="4" fill={"url(#"+uid+"ember)"}/></g>)}</g>:
      kind==="christmas"?[80,301].map((x,i)=><g key={x} transform={`translate(${x} ${i?92:66})`}><path d="M0 -59L-20 -22H-12L-30 8H-19L-36 35H36L19 8H30L12 -22H20Z" fill="#46806e"/><path d="M-18 -20L0 -28L18 -20M-26 8L0 -2L26 8" stroke="#fff" strokeWidth="4"/><circle cy="-57" r="6" fill="#ff9226"/></g>):
      <g><path d="M74 103V18" stroke="currentColor" strokeWidth="3"/><path d="M76 20q18 -9 34 0t26 0v38q-12 9 -26 0t-34 0" fill="white" stroke="#ccc"/><path d="M76 20q18 -9 34 0t26 0v19q-12 9 -26 0t-34 0" fill="#ea3939"/></g>}
      <circle cx="190" cy="80" r="65" fill={"url(#"+uid+"graphite)"}/><g stroke="#98989f" strokeWidth="1.5" fill="none"><ellipse cx="190" cy="80" rx="33" ry="65"/><ellipse cx="190" cy="80" rx="65" ry="29"/><path d="M190 15V145M125 80H255"/></g><path d="M80 82H151L169 50L192 111L212 73L227 82H300" fill="none" stroke="#ff8424" strokeWidth="7" strokeLinejoin="round"/><circle cx="300" cy="82" r="9" fill="#ff8424"/>
      <path d="M48 119Q104 170 318 76" stroke="#ff8124" strokeWidth="1.6" strokeDasharray="70 5 3 6"/>
      <circle cx="99" cy="134" r="5" fill="#ff8124"/>
    </svg>
    {kind==="newyear"&&<span>{day.split("-")[1]}</span>}
  </span>;
}
