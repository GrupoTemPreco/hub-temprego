"use client";

import { useCallback, useSyncExternalStore } from "react";

export type SecaoTickets = "abertos" | "resolvidos";

type Estado = Record<SecaoTickets, boolean>;

const PADRAO: Estado = { abertos: false, resolvidos: true };

const chave = (usuarioId: string) => `hub:tickets-secoes:${usuarioId}`;

function ler(usuarioId: string): Estado {
  try {
    const bruto = window.localStorage.getItem(chave(usuarioId));
    if (!bruto) return { ...PADRAO };
    const json = JSON.parse(bruto) as Partial<Estado>;
    return {
      abertos: typeof json.abertos === "boolean" ? json.abertos : PADRAO.abertos,
      resolvidos: typeof json.resolvidos === "boolean" ? json.resolvidos : PADRAO.resolvidos,
    };
  } catch {
    return { ...PADRAO };
  }
}

function gravar(usuarioId: string, estado: Estado) {
  try {
    window.localStorage.setItem(chave(usuarioId), JSON.stringify(estado));
  } catch {
    // Sem localStorage, o estado vale só nesta sessão.
  }
}

const cache = new Map<string, Estado>();
const ouvintes = new Set<() => void>();

function salvasDe(usuarioId: string) {
  let atual = cache.get(usuarioId);
  if (!atual) {
    atual = ler(usuarioId);
    cache.set(usuarioId, atual);
  }
  return atual;
}

function salvar(usuarioId: string, estado: Estado) {
  cache.set(usuarioId, estado);
  gravar(usuarioId, estado);
  ouvintes.forEach((avisar) => avisar());
}

function inscrever(avisar: () => void) {
  ouvintes.add(avisar);
  return () => {
    ouvintes.delete(avisar);
  };
}

/** Seções recolhidas da lista de tickets. Resolvidos começam fechados. */
export function useSecoesTickets(usuarioId: string) {
  const estado = useSyncExternalStore(inscrever, () => salvasDe(usuarioId), () => PADRAO);

  const alternar = useCallback(
    (secao: SecaoTickets) => {
      const atual = salvasDe(usuarioId);
      salvar(usuarioId, { ...atual, [secao]: !atual[secao] });
    },
    [usuarioId],
  );

  return { recolhida: (secao: SecaoTickets) => estado[secao], alternar };
}
