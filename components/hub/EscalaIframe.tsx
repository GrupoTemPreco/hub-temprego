"use client";

import { useRef } from "react";
import { usePonteEscala } from "@/hooks/usePonteEscala";
import { buscarFerramenta, podeAcessar } from "@/lib/ferramentas";
import { useUsuarioAtual } from "./UsuarioAtualProvider";

/** A Escala não recebe nada pela URL: a sessão chega por postMessage. */
export function EscalaIframe() {
  const usuario = useUsuarioAtual();
  const app = buscarFerramenta("escala");
  const permitido = podeAcessar(usuario, app);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  usePonteEscala(iframeRef, permitido);

  if (!permitido) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <p className="text-sm text-texto-suave">Sem permissão para acessar.</p>
      </div>
    );
  }

  return <iframe ref={iframeRef} src={app.url} title={app.label} className="min-h-0 w-full flex-1 border-none" />;
}
