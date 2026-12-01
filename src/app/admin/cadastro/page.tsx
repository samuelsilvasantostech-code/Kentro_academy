import type { Metadata } from "next";
import { cadastroDisponivel, getAdminOrNotFound, listContas } from "@/lib/db/admin";
import { CadastroForm } from "../_components/cadastro-form";
import { ContaAcoes } from "../_components/conta-acoes";

export const metadata: Metadata = { title: "Cadastro" };
export const dynamic = "force-dynamic";

const STATUS = { ativo: ["Ativo", "v"], convite: ["Convite pendente", "a"], desativado: ["Desativado", ""] } as const;
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nunca");

export default async function CadastroPage() {
  const admin = await getAdminOrNotFound();
  if (!cadastroDisponivel(admin)) {
    return (
      <div className="adm-empty"><p>O cadastro funciona só no servidor novo (Doca, com DATA_BACKEND=postgres).</p></div>
    );
  }
  const contas = await listContas(admin);
  return (
    <>
      <div className="adm-head">
        <div><h1>Cadastro</h1><p className="muted">Cadastre alunos e administradores. Cada pessoa recebe um link para criar a própria senha.</p></div>
      </div>
      <section className="adm-card">
        <h2 style={{ marginBottom: 12 }}>Novo cadastro</h2>
        <CadastroForm />
      </section>
      <section style={{ display: "grid", gap: 12 }}>
        <h2>Contas ({contas.length})</h2>
        <ul className="adm-list">
          {contas.map((c) => {
            const [label, tone] = STATUS[c.status];
            return (
              <li key={c.id} className="adm-card">
                <div className="adm-row" style={{ border: 0, padding: 0, background: "none" }}>
                  <div className="adm-grow">
                    <b>{c.full_name || c.email}</b>
                    <span className="adm-sub">{c.email}{c.company ? ` · ${c.company}` : ""} · último acesso: {data(c.last_seen_at)}</span>
                  </div>
                  {c.is_admin && <span className="pill">Admin</span>}
                  <span className={`pill ${tone}`}>{label}</span>
                </div>
                <ContaAcoes id={c.id} nome={c.full_name || c.email} status={c.status} self={c.id === admin.user.id} />
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
