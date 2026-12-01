"use server";

import { redirect } from "next/navigation";
import { setupFirstAdmin } from "@/lib/db/auth";

export type SetupState = { error?: string } | undefined;

const MSG: Record<string, string> = {
  wrong_code: "Código de configuração errado.",
  weak_password: "A senha precisa ter de 8 a 72 caracteres.",
  already_done: "O primeiro acesso já foi feito. Entre pela tela de login.",
  rate_limited: "Muitas tentativas. Aguarde 15 minutos.",
  error: "Não deu certo. Tente de novo em instantes.",
};

export async function criarPrimeiroAdmin(_: SetupState, form: FormData): Promise<SetupState> {
  const fullName = String(form.get("full_name") ?? "").trim().slice(0, 120);
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!fullName || !email.includes("@")) return { error: "Preencha nome e e-mail." };
  if (password !== String(form.get("confirm") ?? "")) return { error: "As senhas estão diferentes." };
  const r = await setupFirstAdmin({ code: String(form.get("code") ?? ""), email, fullName, password });
  if (r !== "ok") return { error: MSG[r] };
  redirect("/admin/cadastro");
}
