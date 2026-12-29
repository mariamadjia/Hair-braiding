"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { AdminAlert, AdminButton, AdminField, AdminLoading, AdminPasswordInput } from "@/components/admin/AdminUI";
import { AuthLayout } from "./AuthLayout";

export function PasswordSetupPage({ purpose }: { purpose:"INVITATION"|"PASSWORD_RESET" }) {
  const token = useSearchParams().get("token") || "";
  const [valid,setValid]=useState<boolean|null>(null), [email,setEmail]=useState(""), [role,setRole]=useState("ROLE_ADMIN"), [password,setPassword]=useState(""), [confirm,setConfirm]=useState(""), [error,setError]=useState(""), [done,setDone]=useState(false), [busy,setBusy]=useState(false);
  useEffect(()=>{ if(!token){setValid(false);return;} apiClient<{email:string;role:string}>(`/api/auth/password-token/validate?token=${encodeURIComponent(token)}&purpose=${purpose}`).then(r=>{setEmail(r.email);setRole(r.role||"ROLE_ADMIN");setValid(true)}).catch(()=>setValid(false)); },[token,purpose]);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setError("");if(password!==confirm){setError("The passwords do not match.");return;}if(password.length<12){setError("Use at least 12 characters.");return;}setBusy(true);try{await apiClient(purpose==="INVITATION"?"/api/auth/accept-invitation":"/api/auth/reset-password",{method:"POST",body:JSON.stringify({token,newPassword:password,confirmPassword:confirm})});setDone(true);}catch(e:any){setError(e.message)}finally{setBusy(false)}};
  const destination=role==="ROLE_EMPLOYEE"?"/staff":"/admin";
  const invited = purpose === "INVITATION";
  if (valid === null) return <AuthLayout title={invited ? "Create your password" : "Reset your password"}><AdminLoading label="Checking your link…" className="py-4" /></AuthLayout>;
  if (!valid) return <AuthLayout title="This link has expired" description="Ask for a new invitation or password reset email."><Link className="admin-button admin-button-secondary w-full" href="/admin">Back to sign in</Link></AuthLayout>;
  if (done) return <AuthLayout title="Password saved" description={`Your ${role === "ROLE_EMPLOYEE" ? "employee" : "administrator"} account is ready.`}><Link className="admin-button admin-button-primary w-full" href={destination}>Continue to sign in</Link></AuthLayout>;
  return <AuthLayout title={invited ? "Create your password" : "Reset your password"} description={email}>
    {error && <AdminAlert tone="error">{error}</AdminAlert>}
    <form onSubmit={submit} className="space-y-4">
      <AdminField label="New password" required hint="At least 12 characters. A phrase you can remember works well."><AdminPasswordInput required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></AdminField>
      <AdminField label="Confirm password" required><AdminPasswordInput required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></AdminField>
      <AdminButton type="submit" variant="primary" loading={busy} className="w-full">{busy ? "Saving…" : invited ? "Create password" : "Reset password"}</AdminButton>
    </form>
  </AuthLayout>;
}
