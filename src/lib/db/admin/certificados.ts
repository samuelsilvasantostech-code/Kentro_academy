import { isPostgres } from "../backend";
import { getPool } from "../pg/pool";
import * as core from "../pg/auth-core";
import type { AdminSession } from "./session";

/** Registro dos certificados emitidos (só no banco do Doca). Confere de novo no banco que quem chama é admin. */
export type CertificadoEmitido = {
  code: string; issued_at: string; track_id: string; track: string;
  user_id: string; name: string; email: string; company: string | null; disabled: boolean;
};

export async function listCertificados(admin: AdminSession): Promise<CertificadoEmitido[]> {
  const pool = getPool();
  if (!isPostgres() || !pool) throw new Error("certificados só existem no banco do Doca (DATA_BACKEND=postgres)");
  if (!(await core.isAdmin(pool, admin.user.id))) throw Object.assign(new Error("não é admin"), { code: "42501" });
  const { rows } = await pool.query(
    `select c.code, c.issued_at, c.track_id, t.name as track, u.id as user_id, coalesce(p.full_name, '') as name,
       u.email, p.company, u.disabled_at is not null as disabled
     from track_certificates c
     join tracks t on t.id = c.track_id
     join users u on u.id = c.user_id
     left join profiles p on p.id = u.id
     order by c.issued_at desc`,
  );
  return rows as CertificadoEmitido[];
}
