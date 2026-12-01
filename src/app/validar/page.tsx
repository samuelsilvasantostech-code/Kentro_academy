import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { normalizeCertCode } from "@/lib/db/aluno/certificate";

export const metadata: Metadata = { title: "Validar certificado" };

export default async function ValidarPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const raw = (await searchParams).c?.slice(0, 40);
  const code = raw ? normalizeCertCode(raw) : null;
  if (code) redirect(`/validar/${code}`);
  return (
    <div className="auth solo">
      <section className="auth-form">
        <div className="auth-stack">
          <Link className="logo" href="/"><Logo /></Link>
          <form action="/validar" method="get" className="auth-card">
            <div>
              <h1>Validar certificado</h1>
              <p className="muted" style={{ marginTop: 6 }}>Digite o código que aparece no rodapé do certificado da Kentro Academy.</p>
            </div>
            <label className="field">Código<input className="input" name="c" required autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX" defaultValue={raw ?? ""} /></label>
            {raw && <p className="err" role="alert">Código inválido. Ele tem 12 caracteres, como ABCD-1234-EF56.</p>}
            <button className="btn btn-p" type="submit">Validar</button>
          </form>
        </div>
      </section>
    </div>
  );
}
