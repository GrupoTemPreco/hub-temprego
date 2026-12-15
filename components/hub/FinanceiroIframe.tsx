"use client";

import { useRef } from "react";
import { usePonteFerramenta } from "@/hooks/usePonteFerramenta";
import { ORIGENS_FINANCEIRO, URL_FINANCEIRO, buscarFerramenta, podeAcessar } from "@/lib/ferramentas";
import { useUsuarioAtual } from "./UsuarioAtualProvider";

const PONTE_FINANCEIRO = { tipoPronto: "financeiro-pronto", origens: ORIGENS_FINANCEIRO } as const;

/** O Dashboard Financeiro não recebe nada pela URL: a sessão e o tema chegam por postMessage. */
export function FinanceiroIframe() {
  const usuario = useUsuarioAtual();
  const app = buscarFerramenta("financeiro");
  const permitido = podeAcessar(usuario, app);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  usePonteFerramenta(iframeRef, permitido, PONTE_FINANCEIRO);

  if (!permitido) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <p className="text-sm text-texto-suave">Sem permissão para acessar.</p>
      </div>
    );
  }

  return <iframe ref={iframeRef} src={URL_FINANCEIRO} title={app.label} className="min-h-0 w-full flex-1 border-none" />;
}
