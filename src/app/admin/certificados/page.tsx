import type { Metadata } from "next";
import Link from "next/link";
import { cadastroDisponivel, getAdminOrNotFound, listCertificados } from "@/lib/db/admin";
import { formatCertCode } from "@/lib/db/aluno/certificate";

export const metadata: Metadata = { title: "Certificados" };
export const dynamic = "force-dynamic";

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function CertificadosPage({ searchParams }: { searchParams: Promise<{ trilha?: string }> }) {
  const admin = await getAdminOrNotFound();
  if (!cadastroDisponivel(admin)) {
    return <div className="adm-empty"><p>O registro de certificados funciona só no servidor novo (Doca, com DATA_BACKEND=postgres).</p></div>;
  }
  const { trilha } = await searchParams;
  const todos = await listCertificados(admin);
  const porTrilha = new Map<string, { name: string; n: number }>();
  for (const c of todos) {
    const t = porTrilha.get(c.track_id) ?? { name: c.track, n: 0 };
    t.n++;
    porTrilha.set(c.track_id, t);
  }
  const lista = trilha ? todos.filter((c) => c.track_id === trilha) : todos;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Certificados</h1>
          <p className="muted">Registro de cada certificado emitido: para quem, de qual trilha, quando e com qual código de validação.</p>
        </div>
      </div>
      {todos.length > 0 && (
        <nav className="adm-filters" aria-label="Filtrar por trilha" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link className={`pill${!trilha ? " v" : ""}`} href="/admin/certificados" aria-current={!trilha ? "page" : undefined}>Todas ({todos.length})</Link>
          {[...porTrilha].map(([id, t]) => (
            <Link key={id} className={`pill${trilha === id ? " v" : ""}`} href={`/admin/certificados?trilha=${encodeURIComponent(id)}`} aria-current={trilha === id ? "page" : undefined}>
              {t.name} ({t.n})
            </Link>
          ))}
        </nav>
      )}
      {lista.length === 0 ? (
        <div className="adm-empty"><p>Nenhum certificado emitido ainda. Ele é emitido quando o aluno conclui todas as aulas com vídeo e passa nos quizzes da trilha.</p></div>
      ) : (
        <section style={{ display: "grid", gap: 12 }}>
          <h2>Emitidos ({lista.length})</h2>
          <ul className="adm-list">
            {lista.map((c) => (
              <li key={c.code} className="adm-card">
                <div className="adm-row" style={{ border: 0, padding: 0, background: "none" }}>
                  <div className="adm-grow">
                    <b>{c.name || c.email}</b>
                    <span className="adm-sub">
                      {c.track} · emitido em {dataHora(c.issued_at)} · {c.email}{c.company ? ` · ${c.company}` : ""}
                    </span>
                  </div>
                  {c.disabled && <span className="pill">Conta desativada</span>}
                  <a className="pill v" href={`/validar/${c.code}`} target="_blank" rel="noopener" title="Abrir a página pública de validação">
                    {formatCertCode(c.code)}<span className="sr-only"> (abre em outra aba)</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
