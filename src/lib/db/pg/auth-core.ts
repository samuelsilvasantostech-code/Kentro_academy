import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Regras do login próprio, sem Next (testáveis contra Postgres real).
 * O token vai só no cookie ou no link do e-mail; no banco fica o HMAC-SHA256 dele com AUTH_SECRET.
 */
export type Db = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };

export const SESSION_DAYS = 30;
export const RESET_MINUTES = 60;
export const INVITE_DAYS = 7;
const MAX_FAIL_EMAIL = 5; // por e-mail, em 15 min
const MAX_FAIL_IP = 20; // por IP, em 15 min
const MAX_RESET_HOUR = 3; // links de redefinição por conta, por hora
const BCRYPT_COST = 10;

export function authSecret(): string {
  const s = process.env.AUTH_SECRET ?? "";
  if (s.length < 32) throw new Error("AUTH_SECRET ausente ou curta (mínimo 32 caracteres)");
  return s;
}

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string, secret = authSecret()) => createHmac("sha256", secret).update(token).digest("hex");
export const normEmail = (e: string) => e.trim().toLowerCase().slice(0, 254);

// Hash fixo para comparar mesmo quando o e-mail não existe: o tempo de resposta não revela contas.
const DUMMY_HASH = bcrypt.hashSync("kentro-conta-inexistente", BCRYPT_COST);

export type LoginOutcome =
  | { ok: true; userId: string; token: string }
  | { ok: false; reason: "invalid_credentials" | "email_not_confirmed" | "rate_limited" };

async function tooManyFailures(db: Db, email: string, ip: string | null): Promise<boolean> {
  const { rows } = await db.query(
    `select
       count(*) filter (where key = $1)::int as by_email,
       count(*) filter (where key = $2)::int as by_ip
     from login_attempts where not ok and at > now() - interval '15 minutes' and key in ($1, $2)`,
    [`email:${email}`, `ip:${ip ?? "-"}`],
  );
  const r = rows[0] as { by_email: number; by_ip: number };
  return r.by_email >= MAX_FAIL_EMAIL || (!!ip && r.by_ip >= MAX_FAIL_IP);
}

async function record(db: Db, email: string, ip: string | null, ok: boolean) {
  await db.query(
    `insert into login_attempts (key, ok) select k, $2 from unnest($1::text[]) k`,
    [ip ? [`email:${email}`, `ip:${ip}`] : [`email:${email}`], ok],
  );
  // Faxina leve: tentativas com mais de 1 dia não servem para nada.
  if (Math.random() < 0.02) await db.query(`delete from login_attempts where at < now() - interval '1 day'`);
}

export async function createSession(db: Db, userId: string, secret?: string): Promise<string> {
  const token = newToken();
  await db.query(
    `insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token, secret), userId, SESSION_DAYS],
  );
  return token;
}

export async function login(db: Db, rawEmail: string, password: string, ip: string | null, secret?: string): Promise<LoginOutcome> {
  const email = normEmail(rawEmail);
  if (await tooManyFailures(db, email, ip)) return { ok: false, reason: "rate_limited" };
  const { rows } = await db.query(
    `select id, password_hash, email_confirmed_at from users where email = $1 and disabled_at is null`,
    [email],
  );
  const u = rows[0] as { id: string; password_hash: string | null; email_confirmed_at: Date | null } | undefined;
  const match = await bcrypt.compare(password.slice(0, 72), u?.password_hash ?? DUMMY_HASH);
  if (!u || !u.password_hash || !match) {
    await record(db, email, ip, false);
    return { ok: false, reason: "invalid_credentials" };
  }
  if (!u.email_confirmed_at) return { ok: false, reason: "email_not_confirmed" };
  await record(db, email, ip, true);
  return { ok: true, userId: u.id, token: await createSession(db, u.id, secret) };
}

export async function sessionUser(db: Db, token: string, secret?: string): Promise<{ id: string; email: string } | null> {
  const { rows } = await db.query(
    `select u.id, u.email from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.disabled_at is null`,
    [hashToken(token, secret)],
  );
  const r = rows[0] as { id: string; email: string } | undefined;
  return r ? { id: r.id, email: r.email } : null;
}

/** Sessão + se é admin numa ida só (o /admin não precisa de uma segunda consulta). */
export async function sessionInfo(db: Db, token: string, secret?: string): Promise<{ id: string; email: string; admin: boolean } | null> {
  const { rows } = await db.query(
    `select u.id, u.email, coalesce(p.is_admin, false) as admin
     from sessions s join users u on u.id = s.user_id left join profiles p on p.id = u.id
     where s.token_hash = $1 and s.expires_at > now() and u.disabled_at is null`,
    [hashToken(token, secret)],
  );
  const r = rows[0] as { id: string; email: string; admin: boolean } | undefined;
  return r ? { id: r.id, email: r.email, admin: r.admin === true } : null;
}

export async function deleteSession(db: Db, token: string, secret?: string) {
  await db.query(`delete from sessions where token_hash = $1`, [hashToken(token, secret)]);
}

/** Link de redefinição. null = conta inexistente/desativada ou limite atingido (quem pede vê sempre a mesma resposta). */
export async function createResetToken(db: Db, rawEmail: string, secret?: string): Promise<{ token: string; email: string } | null> {
  const email = normEmail(rawEmail);
  const { rows } = await db.query(
    `select u.id,
       (select count(*)::int from auth_tokens t where t.user_id = u.id and t.purpose = 'reset'
          and t.created_at > now() - interval '1 hour') as recent
     from users u where u.email = $1 and u.disabled_at is null`,
    [email],
  );
  const u = rows[0] as { id: string; recent: number } | undefined;
  if (!u || u.recent >= MAX_RESET_HOUR) return null;
  const token = newToken();
  await db.query(
    `insert into auth_tokens (token_hash, user_id, purpose, expires_at)
     values ($1, $2, 'reset', now() + make_interval(mins => $3))`,
    [hashToken(token, secret), u.id, RESET_MINUTES],
  );
  return { token, email };
}

/** Usa o link (uma vez só) e devolve o usuário. Convite aceito também confirma o e-mail. */
export async function consumeToken(db: Db, token: string, purpose: "reset" | "invite", secret?: string): Promise<string | null> {
  const { rows } = await db.query(
    `update auth_tokens set used_at = now()
     where token_hash = $1 and purpose = $2 and used_at is null and expires_at > now()
       and user_id in (select id from users where disabled_at is null)
     returning user_id`,
    [hashToken(token, secret), purpose],
  );
  const id = (rows[0] as { user_id: string } | undefined)?.user_id ?? null;
  if (id) await db.query(`update users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1`, [id]);
  return id;
}

export type ChangePasswordResult = "ok" | "same_password" | "weak_password" | "error";

/** Troca a senha e derruba as outras sessões da conta (mantém a atual). */
export async function changePassword(
  db: Db, userId: string, password: string, keepToken: string | null, secret?: string,
): Promise<ChangePasswordResult> {
  if (password.length < 8 || password.length > 72) return "weak_password";
  const { rows } = await db.query(`select password_hash from users where id = $1 and disabled_at is null`, [userId]);
  const u = rows[0] as { password_hash: string | null } | undefined;
  if (!u) return "error";
  if (u.password_hash && (await bcrypt.compare(password, u.password_hash))) return "same_password";
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  await db.query(`update users set password_hash = $2, updated_at = now() where id = $1`, [userId, hash]);
  await db.query(
    `delete from sessions where user_id = $1 and token_hash <> coalesce($2, '')`,
    [userId, keepToken ? hashToken(keepToken, secret) : null],
  );
  await db.query(`update auth_tokens set used_at = now() where user_id = $1 and used_at is null and purpose = 'reset'`, [userId]);
  return "ok";
}

export async function isAdmin(db: Db, userId: string): Promise<boolean> {
  const { rows } = await db.query(`select is_admin($1) as a`, [userId]);
  return (rows[0] as { a: boolean } | undefined)?.a === true;
}

// ---------- cadastro feito pelo admin (sem e-mail: o admin copia o link do convite) ----------

export type NewAccount = { email: string; fullName: string; company: string | null; isAdmin: boolean };

/** Cria conta + perfil num único comando. Sem senha: o aluno cria a dele pelo link do convite. */
export async function createAccount(db: Db, a: NewAccount): Promise<{ ok: true; id: string } | { ok: false; reason: "email_taken" }> {
  try {
    const { rows } = await db.query(
      `with u as (insert into users (email) values ($1) returning id)
       insert into profiles (id, full_name, company, is_admin) select id, $2, $3, $4 from u returning id`,
      [normEmail(a.email), a.fullName, a.company, a.isAdmin],
    );
    return { ok: true, id: (rows[0] as { id: string }).id };
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { ok: false, reason: "email_taken" };
    throw err;
  }
}

/** Novo link de convite (vale INVITE_DAYS dias). Os links anteriores ainda não usados deixam de valer. */
export async function createInviteToken(db: Db, userId: string, secret?: string): Promise<string | null> {
  const { rows } = await db.query(`select 1 from users where id = $1 and disabled_at is null`, [userId]);
  if (!rows.length) return null;
  await db.query(`update auth_tokens set used_at = now() where user_id = $1 and purpose = 'invite' and used_at is null`, [userId]);
  const token = newToken();
  await db.query(
    `insert into auth_tokens (token_hash, user_id, purpose, expires_at) values ($1, $2, 'invite', now() + make_interval(days => $3))`,
    [hashToken(token, secret), userId, INVITE_DAYS],
  );
  return token;
}

/** Só olha o convite (a página do link não gasta o token: prévia do WhatsApp não estraga o convite). */
export async function inviteEmail(db: Db, token: string, secret?: string): Promise<string | null> {
  const { rows } = await db.query(
    `select u.email from auth_tokens t join users u on u.id = t.user_id
     where t.token_hash = $1 and t.purpose = 'invite' and t.used_at is null and t.expires_at > now() and u.disabled_at is null`,
    [hashToken(token, secret)],
  );
  return (rows[0] as { email: string } | undefined)?.email ?? null;
}

/** Aceita o convite: confere a senha antes de gastar o link, grava a senha e devolve o usuário. */
export async function acceptInvite(
  db: Db, token: string, password: string, secret?: string,
): Promise<{ ok: true; userId: string } | { ok: false; reason: "weak_password" | "invalid_link" }> {
  if (password.length < 8 || password.length > 72) return { ok: false, reason: "weak_password" };
  const userId = await consumeToken(db, token, "invite", secret);
  if (!userId) return { ok: false, reason: "invalid_link" };
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  await db.query(`update users set password_hash = $2, updated_at = now() where id = $1`, [userId, hash]);
  await db.query(`delete from sessions where user_id = $1`, [userId]);
  return { ok: true, userId };
}

/** Desativa (derruba as sessões) ou reativa. Ninguém desativa a própria conta. */
export async function setDisabled(db: Db, adminId: string, userId: string, disabled: boolean): Promise<boolean> {
  if (adminId === userId) return false;
  const { rows } = await db.query(
    `update users set disabled_at = case when $2 then coalesce(disabled_at, now()) else null end, updated_at = now()
     where id = $1 returning id`,
    [userId, disabled],
  );
  if (disabled) await db.query(`delete from sessions where user_id = $1`, [userId]);
  return rows.length > 0;
}

// ---------- primeiro acesso: banco vazio, cria o primeiro admin com o código SETUP_CODE ----------

export const hasAnyUser = async (db: Db) => (await db.query(`select exists (select 1 from users) as e`)).rows[0].e === true;

export function setupCodeOk(given: string): boolean {
  const want = process.env.SETUP_CODE ?? "";
  if (want.length < 16) return false;
  const h = (s: string) => createHmac("sha256", "kentro-setup").update(s).digest();
  return timingSafeEqual(h(given), h(want));
}

/** Cria o primeiro admin já com senha. Só funciona com o banco sem nenhum usuário. */
export async function createFirstAdmin(
  db: Db, a: { email: string; fullName: string; password: string },
): Promise<{ ok: true; userId: string } | { ok: false; reason: "weak_password" | "already_done" }> {
  if (a.password.length < 8 || a.password.length > 72) return { ok: false, reason: "weak_password" };
  const hash = await bcrypt.hash(a.password, BCRYPT_COST);
  const { rows } = await db.query(
    `with u as (
       insert into users (email, password_hash, email_confirmed_at)
       select $1, $2, now() where not exists (select 1 from users) returning id)
     insert into profiles (id, full_name, is_admin) select id, $3, true from u returning id`,
    [normEmail(a.email), hash, a.fullName],
  );
  const id = (rows[0] as { id: string } | undefined)?.id;
  return id ? { ok: true, userId: id } : { ok: false, reason: "already_done" };
}

// ---------- cadastro pela API (sistema de atendimento) ----------

/** Confere a chave da API (CADASTRO_API_KEY, mínimo 32 caracteres) sem vazar tempo de comparação. */
export function apiKeyOk(given: string): boolean {
  const want = process.env.CADASTRO_API_KEY ?? "";
  if (want.length < 32 || !given) return false;
  const h = (s: string) => createHmac("sha256", "kentro-api").update(s).digest();
  return timingSafeEqual(h(given), h(want));
}

/** Cria aluno (nunca admin) já com senha. E-mail existente não é alterado. */
export async function createStudentWithPassword(
  db: Db, a: { email: string; fullName: string; password: string; company?: string | null },
): Promise<{ ok: true; id: string } | { ok: false; reason: "weak_password" | "email_taken" }> {
  if (a.password.length < 8 || a.password.length > 72) return { ok: false, reason: "weak_password" };
  const hash = await bcrypt.hash(a.password, BCRYPT_COST);
  try {
    const { rows } = await db.query(
      `with u as (insert into users (email, password_hash, email_confirmed_at) values ($1, $2, now()) returning id)
       insert into profiles (id, full_name, company, is_admin) select id, $3, $4, false from u returning id`,
      [normEmail(a.email), hash, a.fullName, a.company ?? null],
    );
    return { ok: true, id: (rows[0] as { id: string }).id };
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { ok: false, reason: "email_taken" };
    throw err;
  }
}
