"use client";

import { useActionState, useEffect, useRef } from "react";
import { cadastrar } from "../_actions/cadastro";
import { Field } from "./field";
import { SubmitButton } from "./submit-button";
import { CopyLink } from "./copy-link";

export function CadastroForm() {
  const [state, action] = useActionState(cadastrar, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const err = state?.fieldErrors ?? {};
  const v = (k: string) => state?.values?.[k] ?? "";
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="adm-form" noValidate>
      <Field name="full_name" label="Nome" required maxLength={120} autoComplete="off" defaultValue={v("full_name")} error={err.full_name} />
      <Field name="email" label="E-mail" type="email" required maxLength={254} autoComplete="off" defaultValue={v("email")} error={err.email} />
      <Field name="company" label="Empresa" note="(opcional)" maxLength={120} autoComplete="off" defaultValue={v("company")} error={err.company} />
      <label className="adm-check">
        <input type="checkbox" name="is_admin" defaultChecked={v("is_admin") === "on"} />
        <span>Administrador (acessa esta área de Admin)</span>
      </label>
      {state && !state.ok && state.message && <p className="err" role="alert">{state.message}</p>}
      {state?.ok && (
        <div role="status" style={{ display: "grid", gap: 8 }}>
          <p className="ok-msg">Cadastro de {state.nome} feito. Envie este link para a pessoa criar a senha (vale 7 dias e funciona uma vez):</p>
          {state.link && <CopyLink link={state.link} />}
        </div>
      )}
      <div className="adm-btns"><SubmitButton>Cadastrar</SubmitButton></div>
    </form>
  );
}
