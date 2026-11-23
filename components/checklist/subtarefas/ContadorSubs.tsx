"use client";

import { ChevronRight } from "lucide-react";

type Props = {
  feitas: number;
  total: number;
  aberta: boolean;
  onAlternar: () => void;
};

/** Setinha + "2/5". Só o contador/seta alterna; o título continua abrindo o detalhe. */
export function ContadorSubs({ feitas, total, aberta, onAlternar }: Props) {
  if (total <= 0) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onAlternar();
      }}
      title={aberta ? "Esconder subtarefas" : "Mostrar subtarefas"}
      aria-expanded={aberta}
      className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[11px] text-texto/50 hover:bg-superficie-hover hover:text-texto/80"
    >
      <ChevronRight className={`h-3.5 w-3.5 transition-transform ${aberta ? "rotate-90" : ""}`} />
      <span>
        {feitas}/{total}
      </span>
    </button>
  );
}
