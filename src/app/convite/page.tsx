import type { Metadata } from "next";
import Link from "next/link";
import { getInviteEmail } from "@/lib/db/auth";
import { InviteForm } from "./invite-form";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Convite", robots: { index: false } };

// Abrir o link não gasta o convite (prévias de WhatsApp e e-mail abrem links sozinhas); só criar a senha gasta.
export default async function ConvitePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const token = (await searchParams).t?.slice(0, 100) ?? "";
  const email = await getInviteEmail(token);
  return (
    <div className="auth solo">
      <section className="auth-form">
        <div className="auth-stack">
          <Link className="logo" href="/"><Logo /></Link>
          {email ? <InviteForm token={token} email={email} /> : (
            <div className="auth-card">
              <h1>Convite inválido</h1>
              <p className="muted">Este link já foi usado ou venceu (vale 7 dias). Peça um novo link para a equipe Kentro.</p>
              <Link className="btn btn-s" href="/entrar">Ir para o login</Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
