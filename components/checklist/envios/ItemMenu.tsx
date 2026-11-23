"use client";

import { useRef, useState } from "react";
import { Ban, Check, ListTree, MoreHorizontal, Send } from "lucide-react";
import { useClickOutside } from "@/hooks/useClickOutside";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import type { SituacaoEnvioItem } from "@/lib/checklistLotes";
import { ehSubtarefa } from "@/lib/checklistSubtarefas";
import type { ChecklistItem } from "@/lib/types/shell";
import { useChecklistEnvios } from "./ChecklistEnviosProvider";
import { useAcoesEnvioItem } from "./AcoesEnvioItem";
import { BotaoReenviar } from "./BotaoReenviar";

const OPCAO = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-superficie-hover";

type Props = {
  item: ChecklistItem;
  situacao: SituacaoEnvioItem | null;
  onAdicionarSub?: () => void;
  podeAdicionarSub?: boolean;
};

/** Menu "⋯" da linha: subtarefa, enviar, ou reenviar/cancelar enquanto aguarda. */
export function ItemMenu({ item, situacao, onAdicionarSub, podeAdicionarSub = false }: Props) {
  const acoes = useAcoesEnvioItem();
  const { marcarCiente } = useChecklistEnvios();
  const ref = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);
  useClickOutside(ref, aberto, fechar);
  useEscapeKey(aberto, fechar);
  if (!acoes) return null;

  const aguardando =
    situacao?.tipo === "aguardando" || (situacao?.tipo === "todos" && situacao.lote.pendentes.length > 0);
  const sub = ehSubtarefa(item);

  return (
    <div ref={ref} className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label="Mais ações do item"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="rounded p-1 text-texto-fraco transition-colors hover:bg-superficie-hover hover:text-texto/80"
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>

      {aberto && (
        <div className="absolute right-0 top-full z-30 mt-1 w-52 space-y-0.5 rounded-lg border border-borda bg-superficie-forte p-1.5 shadow-xl">
          {aguardando ? (
            <>
              <BotaoReenviar lote={situacao.lote} className={`${OPCAO} text-texto/85`} onFeito={fechar} />
              <button
                type="button"
                className={`${OPCAO} text-rose-300 hover:bg-rose-500/10`}
                onClick={() => {
                  fechar();
                  acoes.cancelar(situacao.lote);
                }}
              >
                <Ban className="h-3.5 w-3.5" /> Cancelar envio
              </button>
            </>
          ) : (
            <>
              {onAdicionarSub && (
                <button
                  type="button"
                  disabled={!podeAdicionarSub}
                  title={podeAdicionarSub ? undefined : "Profundidade máxima de subtarefas"}
                  className={`${OPCAO} text-texto/85 disabled:cursor-not-allowed disabled:opacity-40`}
                  onClick={() => {
                    fechar();
                    onAdicionarSub();
                  }}
                >
                  <ListTree className="h-3.5 w-3.5" /> Adicionar subtarefa
                </button>
              )}
              {!sub && (
                <button
                  type="button"
                  disabled={item.diaria}
                  title={item.diaria ? "Tarefa recorrente não pode ser enviada" : undefined}
                  className={`${OPCAO} text-texto/85 disabled:cursor-not-allowed disabled:opacity-40`}
                  onClick={() => {
                    if (item.diaria) return;
                    fechar();
                    acoes.enviar(item);
                  }}
                >
                  <Send className="h-3.5 w-3.5" /> Enviar para…
                </button>
              )}
              {situacao?.tipo === "recusado" && (
                <button
                  type="button"
                  className={`${OPCAO} text-texto/85`}
                  onClick={() => {
                    fechar();
                    void marcarCiente(situacao.lote);
                  }}
                >
                  <Check className="h-3.5 w-3.5" /> Ok, ciente da recusa
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
