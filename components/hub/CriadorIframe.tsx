"use client";

import { useRef } from "react";
import { usePonteFerramenta } from "@/hooks/usePonteFerramenta";
import { ORIGENS_CRIADOR, URL_CRIADOR, buscarFerramenta, podeAcessar } from "@/lib/ferramentas";
import { useUsuarioAtual } from "./UsuarioAtualProvider";

const PONTE_CRIADOR = { tipoPronto: "criador-pronto", origens: ORIGENS_CRIADOR } as const;

/** O Criador de Artes não recebe nada pela URL: a sessão e o tema chegam por postMessage. */
export function CriadorIframe() {
  const usuario = useUsuarioAtual();
  const app = buscarFerramenta("criador");
  const permitido = podeAcessar(usuario, app);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  usePonteFerramenta(iframeRef, permitido, PONTE_CRIADOR);

  if (!permitido) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <p className="text-sm text-texto-suave">Sem permissão para acessar.</p>
      </div>
    );
  }

  return <iframe ref={iframeRef} src={URL_CRIADOR} title={app.label} className="min-h-0 w-full flex-1 border-none" />;
}
