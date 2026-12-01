"use client";

import { useActionState } from "react";
import { criarPrimeiroAdmin } from "./actions";

export function SetupForm() {
  const [state, action, pending] = useActionState(criarPrimeiroAdmin, undefined);
  return (
    <form action={action} className="auth-card">
      <div>
        <h1>Primeiro acesso</h1>
        <p className="muted" style={{ marginTop: 6 }}>Crie a conta do primeiro administrador. Depois, os demais são cadastrados no Admin.</p>
      </div>
      <label className="field">Código de configuração<input className="input" type="password" name="code" autoComplete="off" required /></label>
      <label className="field">Nome<input className="input" name="full_name" maxLength={120} autoComplete="name" required /></label>
      <label className="field">E-mail<input className="input" type="email" name="email" maxLength={254} autoComplete="username" required /></label>
      <label className="field">Senha<input className="input" type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password" required /></label>
      <label className="field">Repita a senha<input className="input" type="password" name="confirm" minLength={8} maxLength={72} autoComplete="new-password" required /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="btn btn-p" disabled={pending}>{pending ? "Criando…" : "Criar administrador"}</button>
    </form>
  );
}
