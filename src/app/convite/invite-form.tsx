"use client";

import { useActionState } from "react";
import { criarSenha } from "./actions";

export function InviteForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState(criarSenha, undefined);
  return (
    <form action={action} className="auth-card">
      <div>
        <h1>Boas-vindas à Kentro Academy</h1>
        <p className="muted" style={{ marginTop: 6 }}>Crie a senha da conta <b>{email}</b>. Use pelo menos 8 caracteres.</p>
      </div>
      <input type="hidden" name="t" value={token} />
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <label className="field">Senha<input className="input" type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password" required /></label>
      <label className="field">Repita a senha<input className="input" type="password" name="confirm" minLength={8} maxLength={72} autoComplete="new-password" required /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn btn-p" disabled={pending}>{pending ? "Salvando…" : "Criar senha e entrar"}</button>
    </form>
  );
}
