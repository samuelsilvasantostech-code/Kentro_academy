"use server";

import { redirect } from "next/navigation";
import { acceptInvite } from "@/lib/db/auth";

export type InviteState = { error?: string } | undefined;

export async function criarSenha(_: InviteState, form: FormData): Promise<InviteState> {
  const token = String(form.get("t") ?? "");
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };
  if (password.length > 72) return { error: "A senha aceita até 72 caracteres." };
  if (password !== String(form.get("confirm") ?? "")) return { error: "As senhas estão diferentes. Digite a mesma senha nos dois campos." };
  const r = await acceptInvite(token, password);
  if (r === "invalid_link") return { error: "Este convite já foi usado ou venceu. Peça um novo link para a equipe Kentro." };
  if (r !== "ok") return { error: "Não foi possível salvar a senha. Tente de novo em instantes." };
  redirect("/comecar");
}
