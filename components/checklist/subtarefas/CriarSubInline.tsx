"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

type Props = {
  onCriar: (titulo: string) => Promise<boolean>;
  onCancelar: () => void;
  /** Depois de criar com Enter, mantém o campo para a próxima. */
  continuar?: boolean;
};

/** Título inline: Enter cria; Enter de novo cria a próxima; Esc sai. */
export function CriarSubInline({ onCriar, onCancelar, continuar = true }: Props) {
  const [titulo, setTitulo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  async function confirmar() {
    const t = titulo.trim();
    if (!t || ocupado) return;
    setOcupado(true);
    const ok = await onCriar(t);
    setOcupado(false);
    if (!ok) return;
    if (continuar) {
      setTitulo("");
      ref.current?.focus();
    } else onCancelar();
  }

  function tecla(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void confirmar();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancelar();
    }
  }

  return (
    <li className="border-l-2 border-borda/60 py-1 pl-3">
      <input
        ref={ref}
        value={titulo}
        disabled={ocupado}
        onChange={(e) => setTitulo(e.target.value)}
        onKeyDown={tecla}
        onBlur={() => {
          if (!titulo.trim()) onCancelar();
        }}
        placeholder="Nova subtarefa…"
        className="w-full rounded-md border border-borda bg-superficie px-2 py-1.5 text-sm text-texto placeholder:text-texto/35"
      />
    </li>
  );
}
