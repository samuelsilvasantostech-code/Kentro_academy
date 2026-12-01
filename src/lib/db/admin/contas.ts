import { isPostgres } from "../backend";
import { getPool } from "../pg/pool";
import * as core from "../pg/auth-core";
import type { AdminSession } from "./session";

/**
 * Cadastro de alunos e admins pelo admin (só no banco do Doca, DATA_BACKEND=postgres).
 * Sem e-mail por enquanto: o admin copia o link do convite e manda para a pessoa.
 * Cada função confere de novo no banco que quem chama é admin.
 */
export type Conta = {
  id: string; email: string; full_name: string; company: string | null; is_admin: boolean;
  status: "ativo" | "convite" | "desativado"; created_at: string; last_seen_at: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- a prova de admin é exigida pela assinatura
export const cadastroDisponivel = (_admin: AdminSession): boolean => isPostgres() && !!getPool();

async function db(admin: AdminSession) {
  const pool = getPool();
  if (!isPostgres() || !pool) throw new Error("cadastro só existe no banco do Doca (DATA_BACKEND=postgres)");
  if (!(await core.isAdmin(pool, admin.user.id))) throw Object.assign(new Error("não é admin"), { code: "42501" });
  return pool;
}

export async function listContas(admin: AdminSession): Promise<Conta[]> {
  const { rows } = await (await db(admin)).query(
    `select u.id, u.email, coalesce(p.full_name, '') as full_name, p.company, coalesce(p.is_admin, false) as is_admin,
       case when u.disabled_at is not null then 'desativado' when u.password_hash is null then 'convite' else 'ativo' end as status,
       u.created_at, (select max(s.last_seen_at) from sessions s where s.user_id = u.id) as last_seen_at
     from users u left join profiles p on p.id = u.id
     order by u.created_at desc`,
  );
  return rows as Conta[];
}

export async function createConta(admin: AdminSession, a: core.NewAccount) {
  return core.createAccount(await db(admin), a);
}

export async function newInvite(admin: AdminSession, userId: string): Promise<string | null> {
  return core.createInviteToken(await db(admin), userId);
}

export async function setContaDisabled(admin: AdminSession, userId: string, disabled: boolean): Promise<boolean> {
  return core.setDisabled(await db(admin), admin.user.id, userId, disabled);
}
