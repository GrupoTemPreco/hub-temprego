"use client";

import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Tooltip } from "@/components/ui/Tooltip";
import { aplicarTema, lerTemaLocal, salvarTemaNoBanco, type Tema } from "@/lib/tema";
import { useUsuarioAtual } from "./UsuarioAtualProvider";

const BOTAO =
  "flex w-full items-center rounded-lg bg-superficie py-1.5 text-sm text-texto/60 transition-colors hover:bg-superficie-hover hover:text-texto";

/** No rodapé da sidebar. O texto (e o ícone) indicam o modo para o qual a troca vai. */
export function SeletorTema({ recolhido = false }: { recolhido?: boolean }) {
  const { id } = useUsuarioAtual();
  const [tema, setTema] = useState<Tema>(lerTemaLocal);

  function alternar() {
    const proximo: Tema = tema === "escuro" ? "claro" : "escuro";
    setTema(proximo);
    aplicarTema(proximo);
    void salvarTemaNoBanco(id, proximo);
  }

  const paraClaro = tema === "escuro";
  const rotulo = paraClaro ? "Modo claro" : "Modo escuro";
  const Icone = paraClaro ? Sun : Moon;

  const botao = (
    <button
      type="button"
      onClick={alternar}
      aria-label={rotulo}
      className={`${BOTAO} ${recolhido ? "justify-center" : "gap-2 px-2"}`}
    >
      <Icone className="h-4 w-4 shrink-0" />
      {!recolhido && <span className="truncate">{rotulo}</span>}
    </button>
  );

  if (recolhido) {
    return (
      <Tooltip conteudo={rotulo} as="div" className="mb-2 w-full">
        {botao}
      </Tooltip>
    );
  }

  return <div className="mb-2">{botao}</div>;
}
