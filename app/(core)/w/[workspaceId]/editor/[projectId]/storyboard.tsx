"use client";
import { useState,useTransition } from "react";
import type { EditorState,Shot } from "@/lib/editor-state";
import { saveStoryboard } from "./actions";
export function Storyboard({workspaceId,projectId,initial,revision,readOnly}:{workspaceId:string,projectId:string,initial:EditorState,revision:string,readOnly:boolean}){
 const [state,setState]=useState(initial),[stamp,setStamp]=useState(revision),[dirty,setDirty]=useState(false),[notice,setNotice]=useState(""),[id,setId]=useState(initial.shots[0]?.id),[pending,start]=useTransition();
 const idx=state.shots.findIndex(s=>s.id===id), shot=state.shots[idx];
 const disabled=readOnly||pending;
 const change=(next:EditorState)=>{setState(next);setDirty(true);setNotice("");};
 const update=(data:Partial<Shot>)=>change({...state,shots:state.shots.map(s=>s.id===id?{...s,...data}:s)});
 const move=(amount:number)=>{const next=idx+amount;if(idx<0||next<0||next>=state.shots.length)return;const shots=[...state.shots];[shots[idx],shots[next]]=[shots[next],shots[idx]];change({...state,shots});};
 const remove=()=>{const shots=state.shots.filter(s=>s.id!==id);setId(shots[Math.max(0,idx-1)]?.id);change({...state,shots});};
 const add=()=>{const newId=crypto.randomUUID();setId(newId);change({...state,shots:[...state.shots,{id:newId,title:"Adegan "+(state.shots.length+1),duration:5,note:""}]});};
 const save=()=>start(async()=>{try{const result=await saveStoryboard(workspaceId,projectId,stamp,state);if(result.revision){setStamp(result.revision);setDirty(false);setNotice("Storyboard tersimpan.");}else setNotice(result.error??"Penyimpanan gagal.");}catch{setNotice("Koneksi terputus. Perubahan belum tersimpan.");}});
 return <>
  <div className="core-card core-between"><span>{readOnly?"Mode lihat saja":dirty?"Perubahan belum tersimpan":"Tidak ada perubahan"} · {state.shots.length} adegan · {state.shots.reduce((n,s)=>n+s.duration,0)} detik</span>{!readOnly&&<button type="button" className="core-btn core-btn-primary" onClick={save} disabled={disabled||!dirty}>{pending?"Menyimpan…":"Simpan storyboard"}</button>}</div>
  {notice&&<p className="core-notice" role="status">{notice}</p>}
  <div className="core-editor"><section className="core-card core-stack"><h2>Pratinjau adegan</h2><div className="editor-monitor"><div><small>{state.ratio}{shot?" • "+shot.duration+" dtk":""}</small><div><strong>{shot?.title||"Belum ada adegan"}</strong></div><p>{shot?.note}</p></div></div>
   <div className="core-between"><h2>Linimasa</h2>{!readOnly&&<button type="button" className="core-btn" disabled={disabled||state.shots.length>=60} onClick={add}>+ Tambah adegan</button>}</div>
   <div className="editor-timeline">{state.shots.map((s,i)=><button className="core-btn" key={s.id} type="button" onClick={()=>setId(s.id)} aria-pressed={s.id===id}>{i+1}. {s.title}</button>)}</div>
  </section>
  <section className="core-card core-stack"><h2>Properti produksi</h2>
  <label className="core-field">Rasio<select disabled={disabled} value={state.ratio} onChange={e=>change({...state,ratio:e.target.value as EditorState["ratio"]})}><option>16:9</option><option>9:16</option><option>1:1</option></select></label>
  {shot&&<><label className="core-field">Judul adegan<input disabled={disabled} maxLength={120} value={shot.title} onChange={e=>update({title:e.target.value})}/></label>
  <label className="core-field">Durasi (detik)<input disabled={disabled} type="number" min={1} max={300} value={shot.duration} onChange={e=>update({duration:Number(e.target.value)})}/></label>
  <label className="core-field">Catatan<textarea disabled={disabled} maxLength={1000} value={shot.note} onChange={e=>update({note:e.target.value})}/></label>
  {!readOnly&&<div className="core-actions"><button className="core-btn" type="button" disabled={disabled||idx===0} onClick={()=>move(-1)}>Geser kiri</button><button className="core-btn" type="button" disabled={disabled||idx===state.shots.length-1} onClick={()=>move(1)}>Geser kanan</button><button className="core-btn" type="button" disabled={disabled} onClick={remove}>Hapus adegan</button></div>}</>}
  </section></div>
 </>;
}
