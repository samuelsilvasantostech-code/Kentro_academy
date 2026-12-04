import { getPool } from "@/lib/db/pg/pool";
import { isPostgres } from "@/lib/db/backend";
import { apiKeyOk, createStudentWithPassword } from "@/lib/db/pg/auth-core";

/**
 * Cadastro de aluno vindo do sistema de atendimento.
 * POST /api/alunos  com  Authorization: Bearer <CADASTRO_API_KEY>  (ou cabeçalho x-api-key)
 * Corpo JSON ou formulário: Nome, Email, Senha (maiúsculas não importam; aceita também name, password, empresa).
 * Cria só aluno (nunca admin). E-mail já cadastrado devolve 409 e não muda nada.
 */
export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status });

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) return (await req.json()) as Record<string, unknown>;
    if (type.includes("form")) return Object.fromEntries(await req.formData());
  } catch {
    return null;
  }
  return null;
}

/** Lê o campo sem diferenciar maiúsculas: "Nome", "nome" e "NOME" valem igual. */
const pick = (b: Record<string, unknown>, ...keys: string[]) => {
  const lower = new Map(Object.entries(b).map(([k, v]) => [k.trim().toLowerCase(), v]));
  for (const k of keys) {
    const v = lower.get(k);
    if (typeof v === "string" && v.trim()) return v;
  }
  return "";
};

export async function POST(req: Request) {
  const pool = getPool();
  if (!isPostgres() || !pool || !process.env.CADASTRO_API_KEY) return json(503, { ok: false, error: "api_desativada" });

  const auth = req.headers.get("authorization") ?? "";
  const key = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : (req.headers.get("x-api-key") ?? "").trim();
  if (!apiKeyOk(key)) return json(401, { ok: false, error: "nao_autorizado" });

  const body = await readBody(req);
  if (!body || typeof body !== "object") return json(400, { ok: false, error: "corpo_invalido", detalhe: "Envie JSON com nome, email e senha." });

  const nome = pick(body, "nome", "name", "full_name").trim().slice(0, 120);
  const email = pick(body, "email", "e-mail").trim().toLowerCase();
  const senha = pick(body, "senha", "password");
  const empresa = pick(body, "empresa", "company").trim().slice(0, 120) || null;

  if (!nome) return json(400, { ok: false, error: "nome_obrigatorio" });
  if (!EMAIL.test(email) || email.length > 254) return json(400, { ok: false, error: "email_invalido" });

  const r = await createStudentWithPassword(pool, { email, fullName: nome, password: senha, company: empresa });
  if (r.ok) return json(201, { ok: true, id: r.id, email });
  if (r.reason === "weak_password") return json(400, { ok: false, error: "senha_invalida", detalhe: "A senha precisa ter de 8 a 72 caracteres." });
  return json(409, { ok: false, error: "email_ja_cadastrado" });
}
