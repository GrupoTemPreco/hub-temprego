"use client";

import { useState, type KeyboardEvent } from "react";
import { Download, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatarTamanho } from "@/lib/format";
import { formatarDataHoraSP } from "@/lib/datas";
import { primeiroNome } from "@/lib/checklistOrigem";
import type { ChecklistAnexo } from "@/lib/types/shell";
import { IconeAnexo } from "./IconeAnexo";

type Props = {
  anexo: ChecklistAnexo;
  autorNome?: string | null;
  urlAssinada?: string | null;
  somenteLeitura?: boolean;
  onRenomear: (nome: string) => Promise<void>;
  onExcluir: () => Promise<void>;
};

export function AnexoLinha({
  anexo,
  autorNome,
  urlAssinada,
  somenteLeitura = false,
  onRenomear,
  onExcluir,
}: Props) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(anexo.nome);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const originalDiferente =
    Boolean(anexo.nome_original) && anexo.nome_original !== anexo.nome && anexo.tipo === "arquivo";

  async function salvarNome() {
    const limpo = nome.trim();
    if (!limpo || limpo === anexo.nome) {
      setNome(anexo.nome);
      setEditando(false);
      return;
    }
    setOcupado(true);
    try {
      await onRenomear(limpo);
      setEditando(false);
    } finally {
      setOcupado(false);
    }
  }

  function teclaNome(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void salvarNome();
    }
    if (e.key === "Escape") {
      setNome(anexo.nome);
      setEditando(false);
    }
  }

  async function confirmarExclusao() {
    setOcupado(true);
    try {
      await onExcluir();
      setConfirmando(false);
    } finally {
      setOcupado(false);
    }
  }

  const abrirHref = anexo.tipo === "link" ? anexo.url : urlAssinada;

  return (
    <li className="flex items-start gap-2 rounded-lg border border-borda px-2.5 py-2">
      <span className="mt-0.5 shrink-0 text-texto/55">
        <IconeAnexo anexo={anexo} />
      </span>
      <div className="min-w-0 flex-1">
        {editando ? (
          <input
            autoFocus
            value={nome}
            disabled={ocupado}
            onChange={(e) => setNome(e.target.value)}
            onBlur={() => void salvarNome()}
            onKeyDown={teclaNome}
            className="w-full rounded border border-borda bg-superficie px-1.5 py-0.5 text-sm text-texto"
          />
        ) : (
          <button
            type="button"
            className="block max-w-full truncate text-left text-sm font-medium text-texto hover:underline"
            onDoubleClick={() => !somenteLeitura && setEditando(true)}
            onClick={() => abrirHref && window.open(abrirHref, "_blank", "noopener,noreferrer")}
            title={anexo.nome}
          >
            {anexo.nome}
          </button>
        )}
        {originalDiferente && (
          <p className="truncate text-[11px] text-texto/40" title={anexo.nome_original ?? undefined}>
            {anexo.nome_original}
          </p>
        )}
        <p className="mt-0.5 text-[11px] text-texto/45">
          {anexo.tipo === "arquivo" && anexo.tamanho_bytes != null ? `${formatarTamanho(anexo.tamanho_bytes)} · ` : null}
          {autorNome ? `${primeiroNome(autorNome)} · ` : null}
          {formatarDataHoraSP(anexo.criado_em)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {abrirHref && (
          <a
            href={abrirHref}
            target="_blank"
            rel="noopener noreferrer"
            download={anexo.tipo === "arquivo" ? anexo.nome : undefined}
            className="rounded p-1 text-texto/45 hover:bg-superficie-hover hover:text-texto"
            title={anexo.tipo === "arquivo" ? "Baixar" : "Abrir"}
            aria-label={anexo.tipo === "arquivo" ? "Baixar anexo" : "Abrir link"}
            onClick={(e) => e.stopPropagation()}
          >
            {anexo.tipo === "arquivo" ? <Download className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
          </a>
        )}
        {!somenteLeitura && (
          <>
            <button
              type="button"
              className="rounded p-1 text-texto/45 hover:bg-superficie-hover hover:text-texto"
              title="Renomear"
              aria-label="Renomear anexo"
              onClick={() => setEditando(true)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rounded p-1 text-texto/45 hover:bg-superficie-hover hover:text-rose-300"
              title="Excluir"
              aria-label="Excluir anexo"
              onClick={() => setConfirmando(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmando}
        title="Excluir anexo?"
        description={`"${anexo.nome}" será apagado${anexo.tipo === "arquivo" ? " do armazenamento também" : ""}.`}
        confirmLabel="Excluir"
        danger
        loading={ocupado}
        onConfirm={confirmarExclusao}
        onCancel={() => setConfirmando(false)}
      />
    </li>
  );
}
