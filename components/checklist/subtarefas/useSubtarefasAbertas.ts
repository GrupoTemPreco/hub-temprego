"use client";

import { useCallback, useState } from "react";
import { gravarSubAberta, lerSubAberta } from "@/lib/checklistSubtarefas";

/** Aberto/fechado do acordeão, lembrado no localStorage. */
export function useSubtarefasAbertas(usuarioId: string) {
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});

  const estaAberta = useCallback(
    (tarefaId: string) => abertas[tarefaId] ?? lerSubAberta(usuarioId, tarefaId),
    [abertas, usuarioId],
  );

  const alternar = useCallback(
    (tarefaId: string) => {
      setAbertas((prev) => {
        const atual = prev[tarefaId] ?? lerSubAberta(usuarioId, tarefaId);
        const prox = !atual;
        gravarSubAberta(usuarioId, tarefaId, prox);
        return { ...prev, [tarefaId]: prox };
      });
    },
    [usuarioId],
  );

  const abrir = useCallback(
    (tarefaId: string) => {
      gravarSubAberta(usuarioId, tarefaId, true);
      setAbertas((prev) => ({ ...prev, [tarefaId]: true }));
    },
    [usuarioId],
  );

  return { estaAberta, alternar, abrir };
}
