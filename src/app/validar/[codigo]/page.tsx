import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { checkCertificate, formatCertCode, normalizeCertCode } from "@/lib/db/aluno/certificate";

export const metadata: Metadata = { title: "Validar certificado", robots: { index: false } };

const dateBR = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function ValidarCodigo({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const code = normalizeCertCode(decodeURIComponent(codigo).slice(0, 40));
  const cert = code ? await checkCertificate(code) : null;
  return (
    <div className="auth solo">
      <section className="auth-form">
        <div className="auth-stack">
          <Link className="logo" href="/"><Logo /></Link>
          <div className="auth-card">
            {cert && code ? (
              <>
                <p className="cert-valid">Certificado válido</p>
                <h1>{cert.name}</h1>
                <p>concluiu a trilha <b>{cert.track}</b> na Kentro Academy em {dateBR(cert.issued_at)}.</p>
                <p className="muted">Código {formatCertCode(code)}</p>
              </>
            ) : (
              <>
                <h1>Certificado não encontrado</h1>
                <p className="muted">Confira se o código foi digitado igual ao do certificado.</p>
              </>
            )}
            <Link className="btn btn-s" href="/validar">Validar outro código</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
