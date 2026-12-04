// Cadastro sem e-mail: primeiro admin com código, convite por link copiado, desativar conta.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { runMigrations } from "./migrate.ts";
import * as auth from "./auth-core.ts";

const S = "s".repeat(40);
let pg, ADM;
const db = { query: (sql, p) => pg.query(sql, p) };

before(async () => {
  pg = new PGlite({ extensions: { pgcrypto } });
  await runMigrations({ exec: (s) => pg.exec(s), query: (s, p) => pg.query(s, p) }, path.join(import.meta.dirname, "..", "..", "..", "..", "db", "migrations"), () => {});
});

test("código de configuração: curto ou errado nunca passa", () => {
  delete process.env.SETUP_CODE;
  assert.equal(auth.setupCodeOk(""), false);
  process.env.SETUP_CODE = "curto";
  assert.equal(auth.setupCodeOk("curto"), false);
  process.env.SETUP_CODE = "c".repeat(20);
  assert.equal(auth.setupCodeOk("c".repeat(19)), false);
  assert.equal(auth.setupCodeOk("c".repeat(20)), true);
});

test("primeiro admin só com o banco vazio, e entra com a senha", async () => {
  assert.equal(await auth.hasAnyUser(db), false);
  assert.deepEqual(await auth.createFirstAdmin(db, { email: "a@x.com", fullName: "A", password: "curta" }), { ok: false, reason: "weak_password" });
  const r = await auth.createFirstAdmin(db, { email: " Dono@X.com", fullName: "Dono", password: "senha-forte-1" });
  assert.equal(r.ok, true);
  ADM = r.userId;
  assert.equal(await auth.isAdmin(db, ADM), true);
  assert.deepEqual(await auth.createFirstAdmin(db, { email: "b@x.com", fullName: "B", password: "senha-forte-1" }), { ok: false, reason: "already_done" });
  const l = await auth.login(db, "dono@x.com", "senha-forte-1", "1.1.1.1", S);
  assert.equal(l.ok, true);
  assert.deepEqual(await auth.sessionInfo(db, l.token, S), { id: ADM, email: "dono@x.com", admin: true });
});

test("convite: abrir não gasta, senha fraca não gasta, uso único, link novo invalida o antigo", async () => {
  const c = await auth.createAccount(db, { email: "Aluno@X.com", fullName: "Aluno", company: "ACME", isAdmin: false });
  assert.equal(c.ok, true);
  assert.deepEqual(await auth.createAccount(db, { email: "aluno@x.com", fullName: "X", company: null, isAdmin: false }), { ok: false, reason: "email_taken" });
  assert.equal(await auth.isAdmin(db, c.id), false);
  assert.equal((await auth.login(db, "aluno@x.com", "qualquer-coisa", "2.2.2.2", S)).ok, false, "sem senha não entra");

  const velho = await auth.createInviteToken(db, c.id, S);
  const t = await auth.createInviteToken(db, c.id, S);
  assert.equal(await auth.inviteEmail(db, velho, S), null, "link antigo deixou de valer");
  assert.equal(await auth.inviteEmail(db, t, S), "aluno@x.com");
  assert.equal(await auth.inviteEmail(db, t, S), "aluno@x.com", "abrir duas vezes não gasta");
  assert.deepEqual(await auth.acceptInvite(db, t, "curta", S), { ok: false, reason: "weak_password" });
  assert.equal((await auth.acceptInvite(db, t, "minha-senha-1", S)).ok, true);
  assert.deepEqual(await auth.acceptInvite(db, t, "outra-senha-1", S), { ok: false, reason: "invalid_link" });
  assert.equal((await auth.login(db, "aluno@x.com", "minha-senha-1", "2.2.2.2", S)).ok, true);

  // Esqueceu a senha: link novo do admin troca a senha e derruba as sessões.
  const t2 = await auth.createInviteToken(db, c.id, S);
  assert.equal((await auth.acceptInvite(db, t2, "senha-nova-22", S)).ok, true);
  const [{ n }] = (await pg.query(`select count(*)::int n from sessions where user_id = $1`, [c.id])).rows;
  assert.equal(n, 0);
  assert.equal((await auth.login(db, "aluno@x.com", "senha-nova-22", "2.2.2.2", S)).ok, true);

  // Desativar: derruba sessão, não entra, não recebe link; ninguém desativa a si mesmo.
  assert.equal(await auth.setDisabled(db, ADM, ADM, true), false);
  assert.equal(await auth.setDisabled(db, ADM, c.id, true), true);
  assert.equal((await auth.login(db, "aluno@x.com", "senha-nova-22", "3.3.3.3", S)).ok, false);
  assert.equal(await auth.createInviteToken(db, c.id, S), null);
  assert.equal(await auth.setDisabled(db, ADM, c.id, false), true);
  assert.equal((await auth.login(db, "aluno@x.com", "senha-nova-22", "3.3.3.3", S)).ok, true);
});

test("API do atendimento: chave forte obrigatória; cria aluno com senha e não sobrescreve e-mail existente", async () => {
  delete process.env.CADASTRO_API_KEY;
  assert.equal(auth.apiKeyOk("qualquer"), false);
  process.env.CADASTRO_API_KEY = "k".repeat(20);
  assert.equal(auth.apiKeyOk("k".repeat(20)), false); // curta demais nunca vale
  process.env.CADASTRO_API_KEY = "k".repeat(40);
  assert.equal(auth.apiKeyOk(""), false);
  assert.equal(auth.apiKeyOk("k".repeat(39)), false);
  assert.equal(auth.apiKeyOk("k".repeat(40)), true);

  assert.deepEqual(await auth.createStudentWithPassword(db, { email: "x@y.com", fullName: "X", password: "curta" }), { ok: false, reason: "weak_password" });
  const r = await auth.createStudentWithPassword(db, { email: "Aluno.Api@Y.com", fullName: "Aluno API", password: "senha-api-123" });
  assert.equal(r.ok, true);
  assert.equal(await auth.isAdmin(db, r.id), false);
  const l = await auth.login(db, "aluno.api@y.com", "senha-api-123", "2.2.2.2", S);
  assert.equal(l.ok, true);
  assert.deepEqual(await auth.createStudentWithPassword(db, { email: "aluno.api@y.com", fullName: "Outro", password: "outra-senha-1" }), { ok: false, reason: "email_taken" });
  assert.equal((await auth.login(db, "aluno.api@y.com", "outra-senha-1", "2.2.2.3", S)).ok, false);
  delete process.env.CADASTRO_API_KEY;
});
