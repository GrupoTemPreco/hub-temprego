"use client";

import { primeiroNome } from "@/lib/checklistOrigem";
import { ignorarRecolher } from "./TopoLista";

export type SeloCompartilhamento = {
  rotulo: string;
  /** Hover / detalhe: "Com: Ana, Bia" quando a pessoa é membro. */
  detalhe?: string;
};

/** Monta o selo a partir do ponto de vista do usuário (dono vs membro). */
export function seloCompartilhamento(
  usuarioId: string,
  lista: { dono_id: string; dono_nome?: string | null; membros_nomes?: string[] | null },
): SeloCompartilhamento | null {
  const membros = (lista.membros_nomes ?? []).filter(Boolean);
  if (membros.length === 0) return null;

  const nomes = membros.map((n) => primeiroNome(n)).join(", ");
  if (lista.dono_id === usuarioId) {
    return { rotulo: `Compartilhada com ${nomes}` };
  }
  return {
    rotulo: `Compartilhada por ${primeiroNome(lista.dono_nome)}`,
    detalhe: `Com: ${nomes}`,
  };
}

/** Selo discreto na faixa da lista. */
export function SeloCompartilhamentoLista({ selo }: { selo: SeloCompartilhamento | null | undefined }) {
  if (!selo) return null;
  return (
    <span
      className="min-w-0 shrink truncate text-[11px] font-normal text-texto/40"
      title={selo.detalhe || selo.rotulo}
      {...ignorarRecolher}
    >
      {selo.rotulo}
      {selo.detalhe ? <span className="text-texto/30"> · {selo.detalhe}</span> : null}
    </span>
  );
}
