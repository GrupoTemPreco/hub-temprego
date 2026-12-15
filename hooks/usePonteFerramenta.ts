"use client";

import { useEffect, useRef, type RefObject } from "react";
import { supabase } from "@/lib/supabase";
import { lerTemaLocal, temaValido } from "@/lib/tema";

type RefIframe = RefObject<HTMLIFrameElement | null>;

export type ConfigPonte = {
  /** Tipo da mensagem que o app filho manda ao carregar (ex.: "financeiro-pronto"). */
  tipoPronto: string;
  /** Origens exatas aceitas (sem barra no fim). Só elas recebem token. */
  origens: readonly string[];
};

/**
 * Ponte hub → app filho por postMessage.
 * - Só responde a `tipoPronto` vindo de uma origem da lista E do contentWindow deste iframe.
 * - Responde para a origem exata que se anunciou (nunca "*").
 * - Antes do "pronto", não manda nada; depois, reenvia o token a cada SIGNED_IN/TOKEN_REFRESHED,
 *   manda access_token null no SIGNED_OUT e manda "hub-tema" quando o tema muda.
 * - Só o access_token: nunca o refresh_token nem o objeto session.
 */
export function usePonteFerramenta(iframeRef: RefIframe, permitido: boolean, config: ConfigPonte) {
  const { tipoPronto } = config;
  const origensChave = config.origens.join(",");
  /** Origem que mandou o último "pronto"; null até o filho se anunciar. */
  const origemRef = useRef<string | null>(null);

  useEffect(() => {
    if (!permitido) return;
    const origens = new Set(origensChave.split(","));

    function enviar(mensagem: Record<string, unknown>) {
      const origem = origemRef.current;
      const alvo = iframeRef.current?.contentWindow;
      if (!origem || !alvo) return;
      alvo.postMessage(mensagem, origem);
    }

    async function aoReceberMensagem(event: MessageEvent) {
      if (!origens.has(event.origin)) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      if ((event.data as { tipo?: unknown } | null)?.tipo !== tipoPronto) return;
      origemRef.current = event.origin;
      // getSession espera a sessão ser restaurada do storage; se ainda não houver login,
      // não manda nada agora e o SIGNED_IN abaixo entrega o token depois.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) enviar({ tipo: "hub-sessao", access_token: session.access_token, tema: lerTemaLocal() });
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((evento, session) => {
      if ((evento === "TOKEN_REFRESHED" || evento === "SIGNED_IN") && session) {
        enviar({ tipo: "hub-sessao", access_token: session.access_token, tema: lerTemaLocal() });
      } else if (evento === "SIGNED_OUT") {
        enviar({ tipo: "hub-sessao", access_token: null });
      }
    });

    // Tema: acompanha o data-tema do <html>, que o seletor de tema altera via aplicarTema.
    const raiz = document.documentElement;
    const observador = new MutationObserver((mutacoes) => {
      const tema = raiz.getAttribute("data-tema");
      if (!temaValido(tema) || mutacoes.every((m) => m.oldValue === tema)) return;
      enviar({ tipo: "hub-tema", tema });
    });
    observador.observe(raiz, { attributes: true, attributeFilter: ["data-tema"], attributeOldValue: true });

    window.addEventListener("message", aoReceberMensagem);
    return () => {
      window.removeEventListener("message", aoReceberMensagem);
      subscription.unsubscribe();
      observador.disconnect();
      origemRef.current = null;
    };
  }, [iframeRef, permitido, tipoPronto, origensChave]);
}
