"use client";

import { useState, useTransition } from "react";
import { alternarAcesso, gerarLink } from "../_actions/cadastro";
import { CopyLink } from "./copy-link";

export function ContaAcoes({ id, nome, status, self }: { id: string; nome: string; status: string; self: boolean }) {
  const [pending, start] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) => start(async () => { setError(null); await fn(); });

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="adm-acts">
        {status !== "desativado" && (
          <button type="button" className="btn btn-s btn-sm" disabled={pending} title={status === "ativo" ? "A pessoa cria uma senha nova pelo link" : undefined}
            onClick={() => run(async () => {
              const r = await gerarLink(id);
              if (r.ok && r.link) setLink(r.link); else setError(r.message ?? "Não deu certo.");
            })}>
            {status === "ativo" ? "Link para nova senha" : "Novo link de convite"}
          </button>
        )}
        {!self && (
          <button type="button" className="btn btn-s btn-sm" disabled={pending}
            aria-label={`${status === "desativado" ? "Reativar" : "Desativar"} acesso de ${nome}`}
            onClick={() => run(async () => {
              const r = await alternarAcesso(id, status !== "desativado");
              setLink(null);
              if (r && r.ok === false) setError(r.message ?? "Não deu certo.");
            })}>
            {status === "desativado" ? "Reativar" : "Desativar"}
          </button>
        )}
      </div>
      {link && <CopyLink link={link} />}
      {error && <span className="adm-fielderr" role="alert">{error}</span>}
    </div>
  );
}
