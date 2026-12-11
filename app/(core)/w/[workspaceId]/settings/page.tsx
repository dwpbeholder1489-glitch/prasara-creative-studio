import { ownerOnly } from "@/lib/availability";
import { requireWorkspace } from "@/lib/core";
import { removeMember,setMember } from "./actions";
const labels:Record<string,string>={owner:"Pemilik",editor:"Editor",viewer:"Peninjau"};
const notices:Record<string,string>={saved:"Akses anggota disimpan.",removed:"Akses anggota dicabut.",invalid:"Periksa email dan peran.",denied:"Anda tidak dapat mengelola akses workspace ini.",error:"Akses belum berubah. Pastikan akun anggota sudah mendaftar dan verifikasi email."};
export default async function Settings({params,searchParams}:{params:Promise<{workspaceId:string}>,searchParams:Promise<{notice?:string}>}){
 const {workspaceId}=await params,{supabase,workspace,role,userId}=await requireWorkspace(workspaceId),{notice}=await searchParams;
 const {data,error}=await supabase.from("workspace_members").select("user_id,role").eq("workspace_id",workspaceId).order("role");
 if(error)throw new Error("Peran workspace tidak dapat dimuat.");
 const canManage=!ownerOnly()&&role==="owner"&&workspace.kind==="team";
 return <div className="core-stack"><div className="core-lead"><p className="core-kicker">Akses workspace</p><h1>Pengaturan</h1><p>Peran Anda: <strong>{labels[role]}</strong></p></div>
  {typeof notice==="string"&&Object.hasOwn(notices,notice)&&<p className="core-notice" role="status">{notices[notice]}</p>}
  <section className="core-card core-stack"><h2>Izin per peran</h2><ul className="core-results"><li><strong>Pemilik</strong><span>Kelola anggota, proyek, dan aset.</span></li><li><strong>Editor</strong><span>Buat dan ubah proyek, edit produksi, serta kelola aset.</span></li><li><strong>Peninjau</strong><span>Lihat proyek dan unduh aset tanpa mengubah data.</span></li></ul></section>
  {canManage&&<section className="core-card core-stack"><h2>Tambah atau ubah peran</h2><p className="core-subtle">Masukkan email akun Creative Studio yang sudah terverifikasi. Sistem tidak mengirim undangan.</p>
  <form action={setMember} className="core-actions core-build-team"><input type="hidden" name="workspace" value={workspaceId}/><label className="core-field">Email akun<input type="email" name="email" required maxLength={254}/></label><label className="core-field">Peran<select name="role"><option value="viewer">Peninjau</option><option value="editor">Editor</option></select></label><button className="core-btn core-btn-primary">Simpan akses</button></form></section>}
  <section className="core-card core-stack"><h2>{canManage?"Anggota workspace":"Akses saya"}</h2>
   {workspace.kind==="personal"&&<p className="core-subtle">{ownerOnly()?"Versi ini khusus akun pemilik. Kolaborasi tim belum dibuka.":"Workspace pribadi tidak dapat dibagikan. Buat workspace tim untuk berkolaborasi."}</p>}
   <ul className="core-results">{(data??[]).map(member=><li key={member.user_id}><span>{member.user_id===userId?"Anda":member.user_id.slice(0,8)} · {labels[member.role]}</span>
    {canManage&&member.role!=="owner"&&<form action={removeMember}><input type="hidden" name="workspace" value={workspaceId}/><input type="hidden" name="user" value={member.user_id}/><button className="core-btn">Cabut akses</button></form>}</li>)}</ul>
  </section>
 </div>;
}
