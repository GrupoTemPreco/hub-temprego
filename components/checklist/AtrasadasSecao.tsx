"use client";

import { useState } from "react";
import { EyeOff } from "lucide-react";
import { textoEra } from "@/lib/checklistDiarias";
import type { ChecklistItem } from "@/lib/types/shell";

type Props = {
  itens: ChecklistItem[];
  podeEditar: boolean;
  onConcluir: (item: ChecklistItem) => void;
  onOcultar: (item: ChecklistItem) => void;
};

/** Atrasadas no topo da lista. Recolhida quando passam de 3. */
export function AtrasadasSecao({ itens, podeEditar, onConcluir, onOcultar }: Props) {
  const [aberta, setAberta] = useState(itens.length <= 3);
  if (itens.length === 0) return null;

  return (
    <section className="border-b border-borda">
      <button
        type="button"
        aria-expanded={aberta}
        onClick={() => setAberta((v) => !v)}
        className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs font-medium text-rose-300/90 hover:bg-superficie"
      >
        <span className={`inline-block transition-transform ${aberta ? "rotate-90" : ""}`}>›</span>
        Atrasadas ({itens.length})
      </button>
      {aberta && (
        <ul>
          {itens.map((item) => (
            <li key={item.id} className="flex items-center gap-2 px-3 py-1 text-xs text-texto/70">
              {podeEditar && (
                <input
                  type="checkbox"
                  aria-label={`Concluir "${item.titulo}" com atraso`}
                  onChange={() => onConcluir(item)}
                  className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-blue-500"
                />
              )}
              <span className="min-w-0 flex-1 truncate">{item.titulo}</span>
              <span className="shrink-0 text-[11px] text-rose-300/80">
                {item.ocorrenciaDevida ? textoEra(item.ocorrenciaDevida) : "Atrasada"}
              </span>
              {podeEditar && (
                <button
                  type="button"
                  title="Ocultar até a próxima data. Conta como não feita."
                  aria-label={`Ocultar "${item.titulo}"`}
                  onClick={() => onOcultar(item)}
                  className="shrink-0 rounded p-1 text-texto/40 hover:bg-superficie-hover hover:text-texto"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
