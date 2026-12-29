"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";
import { AdminAlert, AdminButton, AdminField, AdminPasswordInput } from "@/components/admin/AdminUI";
import { AuthLayout } from "./AuthLayout";

declare global {
  interface Window {
    google?: {
      accounts: { id: { initialize(config: Record<string, unknown>): void; renderButton(element: HTMLElement, config: Record<string, unknown>): void } };
    };
  }
}

type Props = {
  email: string;
  password: string;
  rememberDevice: boolean;
  error: string;
  loading: boolean;
  onEmailChange(value: string): void;
  onPasswordChange(value: string): void;
  onRememberChange(value: boolean): void;
  onPasswordSignIn(): void;
  onGoogleSignIn(credential: string): void;
  onForgotPassword(): void;
};

export function AdminSignIn(props: Props) {
  const googleButton = useRef<HTMLDivElement>(null);
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const renderGoogle = () => {
    if (!googleClientId || !window.google || !googleButton.current) return;
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: (response: { credential?: string }) => response.credential && props.onGoogleSignIn(response.credential),
      auto_select: false,
      cancel_on_tap_outside: true,
    });
    googleButton.current.replaceChildren();
    window.google.accounts.id.renderButton(googleButton.current, {
      type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: Math.min(384, googleButton.current.clientWidth || 384),
    });
  };

  useEffect(renderGoogle, [googleClientId, props.rememberDevice]);

  return (
    <AuthLayout title="Admin sign in" description="Manage appointments, services and availability." footer={<>
      <p>Only approved administrators can sign in.</p>
      <p>Need help? <a className="admin-link" href="mailto:adjiashairbraiding@gmail.com">Contact support</a></p>
    </>}>
      {googleClientId && <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={renderGoogle} />}
      {props.error && <AdminAlert tone="error">{props.error}</AdminAlert>}
      {googleClientId
        ? <div ref={googleButton} className="flex min-h-11 w-full justify-center overflow-hidden" />
        : <AdminAlert tone="neutral">Google sign-in is not set up yet.</AdminAlert>}
      <div className="admin-meta flex items-center gap-3"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      <form onSubmit={(event) => { event.preventDefault(); props.onPasswordSignIn(); }} className="space-y-4">
        <AdminField label="Email"><input type="email" autoComplete="email" value={props.email} onChange={(e) => props.onEmailChange(e.target.value)} className="admin-input" /></AdminField>
        <AdminField label="Password"><AdminPasswordInput autoComplete="current-password" value={props.password} onChange={(e) => props.onPasswordChange(e.target.value)} /></AdminField>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={props.rememberDevice} onChange={(e) => props.onRememberChange(e.target.checked)} />Remember this device</label>
          <button type="button" onClick={props.onForgotPassword} className="admin-link">Forgot password?</button>
        </div>
        <AdminButton type="submit" variant="primary" loading={props.loading} className="w-full">{props.loading ? "Signing in…" : "Sign in"}</AdminButton>
      </form>
    </AuthLayout>
  );
}
