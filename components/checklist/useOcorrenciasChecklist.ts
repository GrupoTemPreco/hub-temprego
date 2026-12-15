"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  gravarOcorrencia,
  listarOcorrencias,
  ocultarOcorrencia,
  sincronizarOcorrencias,
  type Ocorrencia,
} from "@/lib/checklistOcorrencias";
import type { ChecklistItem } from "@/lib/types/shell";

/**
 * Sincroniza ao montar e quando `dia` (São Paulo) muda.
 * O relógio de 30s só altera `dia` na virada; a função não roda nesse intervalo.
 */
export function useOcorrenciasChecklist(ativo: boolean, dia: string) {
  const [linhas, setLinhas] = useState<Ocorrencia[]>([]);
  const diaVisto = useRef(dia);
  const vivo = useRef(true);

  const ler = useCallback(async () => {
    const lista = await listarOcorrencias();
    if (vivo.current) setLinhas(lista);
  }, []);

  const sincronizarELer = useCallback(async () => {
    await sincronizarOcorrencias();
    await ler();
  }, [ler]);

  useEffect(() => {
    vivo.current = true;
    if (!ativo) return;
    sincronizarELer().catch((err) => console.error("[checklist] Falha ao sincronizar ocorrências:", err));
    return () => {
      vivo.current = false;
    };
  }, [ativo, sincronizarELer]);

  useEffect(() => {
    if (!ativo || diaVisto.current === dia) return;
    diaVisto.current = dia;
    sincronizarELer().catch((err) => console.error("[checklist] Falha ao sincronizar o dia:", err));
  }, [ativo, dia, sincronizarELer]);

  const concluir = useCallback(async (item: Pick<ChecklistItem, "id" | "grupo_id">, data: string, feito: boolean, usuarioId: string) => {
    await gravarOcorrencia(item, data, feito, usuarioId);
    await ler();
  }, [ler]);

  const ocultar = useCallback(async (id: string, usuarioId: string) => {
    await ocultarOcorrencia(id, usuarioId);
    await ler();
  }, [ler]);

  return { linhas, concluir, ocultar };
}
