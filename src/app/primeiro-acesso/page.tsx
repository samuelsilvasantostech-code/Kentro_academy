import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setupAvailable } from "@/lib/db/auth";
import { SetupForm } from "./setup-form";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Primeiro acesso", robots: { index: false } };
export const dynamic = "force-dynamic";

// Só existe com o banco vazio e SETUP_CODE no servidor; depois do primeiro admin, vira 404.
export default async function PrimeiroAcessoPage() {
  if (!(await setupAvailable())) notFound();
  return (
    <div className="auth solo">
      <section className="auth-form">
        <div className="auth-stack">
          <div className="logo"><Logo /></div>
          <SetupForm />
        </div>
      </section>
    </div>
  );
}
