"use client";

import { useEffect, useRef } from "react";
import { ListTree, Send } from "lucide-react";

const OPCAO = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-superficie-hover";

export type PosicaoMenu = { x: number; y: number };

type Props = {
  posicao: PosicaoMenu;
  podeSub: boolean;
  podeEnviar: boolean;
  onAdicionarSub: () => void;
  onEnviar?: () => void;
  onFechar: () => void;
};

/** Menu de contexto (botão direito / long-press). */
export function MenuContextoItem({
  posicao,
  podeSub,
  podeEnviar,
  onAdicionarSub,
  onEnviar,
  onFechar,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function fora(e: MouseEvent | TouchEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onFechar();
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    document.addEventListener("mousedown", fora);
    document.addEventListener("touchstart", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("touchstart", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [onFechar]);

  return (
    <div
      ref={ref}
      style={{ left: posicao.x, top: posicao.y }}
      className="fixed z-50 w-52 space-y-0.5 rounded-lg border border-borda bg-superficie-forte p-1.5 shadow-xl"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <button
        type="button"
        disabled={!podeSub}
        title={podeSub ? undefined : "Profundidade máxima de subtarefas"}
        className={`${OPCAO} text-texto/85 disabled:cursor-not-allowed disabled:opacity-40`}
        onClick={() => {
          onFechar();
          onAdicionarSub();
        }}
      >
        <ListTree className="h-3.5 w-3.5" /> Adicionar subtarefa
      </button>
      {podeEnviar && onEnviar && (
        <button
          type="button"
          className={`${OPCAO} text-texto/85`}
          onClick={() => {
            onFechar();
            onEnviar();
          }}
        >
          <Send className="h-3.5 w-3.5" /> Enviar para…
        </button>
      )}
    </div>
  );
}
