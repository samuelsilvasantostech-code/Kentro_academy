import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "./auth-form";
import { setupAvailable } from "@/lib/db/auth";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Entrar" };

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  const setup = await setupAvailable();
  return (
    <main className="kauth">
      <div className="kauth-in">
        <div className="logo"><Logo /></div>
        {setup && <p className="ok-msg" role="status">Nenhuma conta criada ainda. <Link href="/primeiro-acesso">Fazer o primeiro acesso</Link>.</p>}
        <AuthForm linkError={erro === "link"} />
      </div>
    </main>
  );
}
