"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createConta, newInvite, requireAdmin, setContaDisabled } from "@/lib/db/admin";
import { GENERIC_ERROR, fields, type FormState } from "@/lib/admin/form-state";
import { parseCheckbox, parseUuid, text } from "@/lib/admin/validate";

export type CadastroState = (NonNullable<FormState> & { link?: string; nome?: string }) | undefined;

async function inviteUrl(token: string) {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const base = fixed || (host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : "");
  return `${base}/convite?t=${encodeURIComponent(token)}`;
}

function logErr(action: string, err: unknown) {
  console.error(JSON.stringify({ level: "error", scope: "admin", action, msg: err instanceof Error ? err.message : String(err) }));
}

/** Cadastra aluno (ou admin) e devolve o link do convite para o admin copiar. */
export async function cadastrar(_prev: CadastroState, form: FormData): Promise<CadastroState> {
  const admin = await requireAdmin();
  const f = fields();
  const fullName = f.get("full_name", text(form.get("full_name"), { min: 2, max: 120 }));
  const company = f.get("company", text(form.get("company"), { max: 120 }));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) f.errors.email = "Digite um e-mail válido.";
  const values = { full_name: String(form.get("full_name") ?? ""), company: String(form.get("company") ?? ""), email, is_admin: parseCheckbox(form.get("is_admin")) ? "on" : "" };
  if (Object.keys(f.errors).length) return { ok: false, message: "Confira os campos destacados.", fieldErrors: f.errors, values };
  try {
    const r = await createConta(admin, { email, fullName: fullName!, company: company || null, isAdmin: values.is_admin === "on" });
    if (!r.ok) return { ok: false, message: "Já existe uma conta com esse e-mail.", fieldErrors: { email: "E-mail já cadastrado." }, values };
    const token = await newInvite(admin, r.id);
    revalidatePath("/admin/cadastro");
    return { ok: true, message: "Cadastro feito.", nome: fullName, link: token ? await inviteUrl(token) : undefined };
  } catch (err) {
    logErr("cadastrar", err);
    return { ok: false, message: GENERIC_ERROR, values };
  }
}

/** Gera um link novo (o anterior para de valer). Serve também para quem esqueceu a senha. */
export async function gerarLink(id: string): Promise<{ ok: boolean; message?: string; link?: string }> {
  const admin = await requireAdmin();
  const uuid = parseUuid(id);
  if (!uuid.ok) return { ok: false, message: uuid.error };
  try {
    const token = await newInvite(admin, uuid.value);
    if (!token) return { ok: false, message: "Conta não encontrada ou desativada." };
    revalidatePath("/admin/cadastro");
    return { ok: true, link: await inviteUrl(token) };
  } catch (err) {
    logErr("gerarLink", err);
    return { ok: false, message: GENERIC_ERROR };
  }
}

export async function alternarAcesso(id: string, desativar: boolean): Promise<FormState> {
  const admin = await requireAdmin();
  const uuid = parseUuid(id);
  if (!uuid.ok) return { ok: false, message: uuid.error };
  try {
    const ok = await setContaDisabled(admin, uuid.value, desativar);
    if (!ok) return { ok: false, message: "Não é possível alterar esta conta." };
    revalidatePath("/admin/cadastro");
    return { ok: true, message: desativar ? "Acesso desativado." : "Acesso reativado." };
  } catch (err) {
    logErr("alternarAcesso", err);
    return { ok: false, message: GENERIC_ERROR };
  }
}
