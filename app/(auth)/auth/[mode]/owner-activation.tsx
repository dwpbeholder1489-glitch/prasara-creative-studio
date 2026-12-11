"use client";
import {useEffect,useState} from "react";
export function OwnerActivation(){
 const [activation,setActivation]=useState("");
 useEffect(()=>{
  const fragment=location.hash.slice(1);
  if(/^[A-Za-z0-9_-]{43}$/.test(fragment)){
    setActivation(fragment);
    history.replaceState(history.state,"",location.pathname+location.search);
  }
 },[]);
 return <><input name="activation" type="hidden" value={activation} />{!activation&&<p className="core-subtle">Buka tautan aktivasi pribadi terlebih dahulu.</p>}</>;
}
