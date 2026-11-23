"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type Ctx = {
  contagem: (tarefaId: string) => number;
  definir: (tarefaId: string, total: number) => void;
  hidratar: (mapa: Record<string, number>) => void;
};

const ContagemAnexosContext = createContext<Ctx>({
  contagem: () => 0,
  definir: () => {},
  hidratar: () => {},
});

export function ContagemAnexosProvider({ children }: { children: ReactNode }) {
  const [mapa, setMapa] = useState<Record<string, number>>({});
  const contagem = useCallback((tarefaId: string) => mapa[tarefaId] ?? 0, [mapa]);
  const definir = useCallback((tarefaId: string, total: number) => {
    setMapa((prev) => (prev[tarefaId] === total ? prev : { ...prev, [tarefaId]: total }));
  }, []);
  const hidratar = useCallback((novo: Record<string, number>) => setMapa(novo), []);
  const valor = useMemo(() => ({ contagem, definir, hidratar }), [contagem, definir, hidratar]);
  return <ContagemAnexosContext.Provider value={valor}>{children}</ContagemAnexosContext.Provider>;
}

export function useContagemAnexos() {
  return useContext(ContagemAnexosContext);
}
