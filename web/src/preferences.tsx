"use client";
import {useEffect,useState,useRef} from 'react';
import './preferences.css';
type Mode='light'|'system'|'dark';
type Lang='en'|'id';
export function Preferences({onMode,onLang,initial='id',legacy=''}:{onMode?:(mode:Mode,dark:boolean)=>void;onLang?:(l:Lang)=>void;initial?:Lang;legacy?:string}){
 const [mode,setMode]=useState<Mode>('system'),[lang,setLang]=useState<Lang>(initial);
 const callbacks=useRef({onMode,onLang});callbacks.current={onMode,onLang};
 useEffect(()=>{
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  function sync(){
   let m='system',l:string=initial;
   try{m=localStorage.getItem('rifzki.appearance')||localStorage.getItem(legacy)||'system';l=localStorage.getItem('rifzki.language')||initial}catch{}
   const chosen=m==='dark'||m==='light'?m:'system',language=l==='en'?'en':'id';
   const dark=chosen==='system'?media.matches:chosen==='dark';
   setMode(chosen);setLang(language);
   document.documentElement.lang=language;
   document.documentElement.classList.toggle('dark',dark);
   document.documentElement.dataset.theme=dark?'dark':'light';
   callbacks.current.onMode?.(chosen,dark);
   callbacks.current.onLang?.(language);
  }
  sync();media.addEventListener('change',sync);window.addEventListener('rifzki-preference',sync);window.addEventListener('storage',sync);
  return ()=>{media.removeEventListener('change',sync);window.removeEventListener('rifzki-preference',sync);window.removeEventListener('storage',sync)}
 },[initial,legacy]);
 function choose(key:string,value:string){
  try{localStorage.setItem('rifzki.'+key,value)}catch{
   if(key==='language'){const l=value==='en'?'en':'id';setLang(l);document.documentElement.lang=l;onLang?.(l)}
   else{const m=value as Mode,dark=m==='dark'||(m==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);setMode(m);document.documentElement.classList.toggle('dark',dark);document.documentElement.dataset.theme=dark?'dark':'light';onMode?.(m,dark)}
   return
  }
  window.dispatchEvent(new Event('rifzki-preference'));
 }
 const en=lang==='en';
 return <div className="rz-prefs" translate="no">
  <div role="group" aria-label={en?'Language':'Bahasa'}>{(['en','id'] as const).map(l=><button type="button" key={l} lang={l} title={l==='en'?'English':'Bahasa Indonesia'} aria-label={l==='en'?'English':'Bahasa Indonesia'} aria-pressed={lang===l} onClick={()=>choose('language',l)}>{l.toUpperCase()}</button>)}</div>
  <div role="group" aria-label={en?'Appearance':'Tampilan'}>{(['light','system','dark'] as const).map((m,i)=>{
   const title=(en?['Light','System','Dark']:['Terang','Ikuti sistem','Gelap'])[i];
   return <button key={m} type="button" title={title} aria-label={title} aria-pressed={mode===m} onClick={()=>choose('appearance',m)}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
   {i===0?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></>:i===1?<><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/></>:<path d="M21 13A9 9 0 0 1 11 3a7 7 0 0 0 10 10Z"/>}
   </svg></button>
  })}</div>
 </div>
}
