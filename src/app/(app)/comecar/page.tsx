import type { Metadata } from "next";
import { progress } from "@/lib/catalog";
import { getCatalog, getMe } from "@/lib/db/aluno";
import { Onboarding } from "./onboarding";

export const metadata: Metadata = { title: "Começar" };

// Papéis do onboarding → trilha recomendada (vêm do protótipo). O ícone de cada papel é escolhido no cliente, pela chave `k`.
const ROLES = [
  { k: "atendente", t: "Atendo clientes", s: "Converso com clientes pelo WhatsApp, Instagram ou webchat" },
  { k: "gestor", t: "Lidero uma equipe", s: "Acompanho os atendentes e os resultados" },
  { k: "implantacao", t: "Configuro o Kentro", s: "Sou responsável por conectar canais e deixar tudo funcionando" },
  { k: "automacao", t: "Crio automações", s: "Quero montar fluxos, URAs e integrações" },
];

export default async function Comecar() {
  const [{ done }, tracks] = await Promise.all([getMe(), getCatalog()]);
  const plans = Object.fromEntries(tracks.map((t) => {
    const p = progress(t, done);
    return [t.id, { name: t.name, color: t.color, outcomes: t.outcomes, total: p.count, seconds: p.seconds }];
  }));
  const roles = ROLES.filter((r) => plans[r.k]);
  // Sem nenhuma das trilhas dos papéis publicada, não há o que escolher: avisa em vez de travar na pergunta.
  if (roles.length === 0) return (
    <div className="center">
      <h1>Os cursos estão sendo preparados</h1>
      <p className="muted" style={{ marginTop: 6 }}>Ainda não há trilhas publicadas. Volte em breve: avisaremos quando o conteúdo estiver disponível.</p>
    </div>
  );
  return <Onboarding roles={roles} plans={plans} />;
}
