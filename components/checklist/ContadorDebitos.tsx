"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { debitosDoMes } from "@/lib/checklistOcorrencias";
import { textoEra } from "@/lib/checklistDiarias";
import type { Ocorrencia } from "@/lib/checklistOcorrencias";
import type { ChecklistItem } from "@/lib/types/shell";

type Props = {
  linhas: readonly Ocorrencia[];
  itens: readonly ChecklistItem[];
  listasCompartilhadas: ReadonlySet<string>;
};

function frase(n: number, uma: string, varias: string) {
  return `${n} ${n === 1 ? uma : varias}`;
}

/** Contador discreto do mês. Abre a lista de não feitas e feitas com atraso. */
export function ContadorDebitos({ linhas, itens, listasCompartilhadas }: Props) {
  const [aberto, setAberto] = useState(false);
  const debitos = useMemo(() => debitosDoMes(linhas, itens), [linhas, itens]);
  const naoFeitas = debitos.filter((d) => d.status === "nao_feita");
  const comAtraso = debitos.filter((d) => d.status === "feita_atrasada");
  const texto = `${frase(naoFeitas.length, "não feita este mês", "não feitas este mês")} · ${frase(comAtraso.length, "feita com atraso", "feitas com atraso")}`;

  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="text-xs text-texto/45 hover:text-texto/80">
        {texto}
      </button>
      <Modal open={aberto} onClose={() => setAberto(false)} title="Este mês" size="md" rolavel>
        {debitos.length === 0 ? (
          <p className="text-sm text-texto/50">Nenhuma não feita nem feita com atraso neste mês.</p>
        ) : (
          <ul className="space-y-2">
            {debitos.map((d) => {
              const compartilhada = d.listaId ? listasCompartilhadas.has(d.listaId) : false;
              return (
                <li key={d.id} className="text-sm">
                  <p className="text-texto/90">{d.titulo}</p>
                  <p className="text-xs text-texto/50">
                    {d.status === "nao_feita" ? "Não feita" : "Feita com atraso"}
                    {" · "}
                    {textoEra(d.data_devida)}
                    {compartilhada ? " · lista compartilhada" : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
    </>
  );
}
