"use client";

import { Button } from "@/components/ui/Button";

type Props = {
  titulo: string;
  onConcluir: () => void;
  onDispensar: () => void;
};

/** Aparece na mãe quando todas as subs diretas estão feitas. */
export function SugestaoConcluirMae({ titulo, onConcluir, onDispensar }: Props) {
  return (
    <div
      className="mx-3 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-borda bg-superficie-hover/60 px-2.5 py-2 text-xs text-texto/75"
      onClick={(e) => e.stopPropagation()}
    >
      <span className="min-w-0 flex-1">
        Todas as subtarefas concluídas. Concluir &ldquo;{titulo}&rdquo;?
      </span>
      <Button size="sm" onClick={onConcluir}>
        Concluir
      </Button>
      <Button size="sm" variant="secondary" onClick={onDispensar}>
        Agora não
      </Button>
    </div>
  );
}
