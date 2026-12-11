export type Shot={id:string,title:string,duration:number,note:string};
export type EditorState={version:1,ratio:"16:9"|"9:16"|"1:1",shots:Shot[]};
const ratios=["16:9","9:16","1:1"];
const invalid=()=>new Error("Data storyboard tidak valid.");
export function validateEditorState(value:unknown):EditorState{
 if(!value||typeof value!=="object")throw invalid();
 const row=value as Partial<EditorState>;
 if(row.version!==1||!row.ratio||!ratios.includes(row.ratio)||!Array.isArray(row.shots)||row.shots.length>60)throw invalid();
 const seen=new Set<string>();
 const shots=row.shots.map((s:Shot)=>{
  if(!s||typeof s.id!=="string"||!/^[0-9a-f-]{36}$/i.test(s.id)||seen.has(s.id)||typeof s.title!=="string"||!s.title.trim()||s.title.length>120||typeof s.note!=="string"||s.note.length>1000||!Number.isInteger(s.duration)||s.duration<1||s.duration>300)throw invalid();
  seen.add(s.id);return {id:s.id,title:s.title.trim(),duration:s.duration,note:s.note.trim()};
 });
 return {version:1,ratio:row.ratio,shots};
}
export function loadEditorState(value:unknown):EditorState{
 if(value&&typeof value==="object"&&Object.keys(value).length===0)return {version:1,ratio:"16:9",shots:[]};
 return validateEditorState(value);
}
