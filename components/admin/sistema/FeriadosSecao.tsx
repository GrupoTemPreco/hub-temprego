"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { adicionarFeriado, listarFeriados, removerFeriado, type Feriado } from "@/lib/checklistFeriados";

function mensagem(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

function dataBR(iso: string) {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Datas em que a recorrência do checklist não gera ocorrência. */
export function FeriadosSecao() {
  const toast = useToast();
  const [lista, setLista] = useState<Feriado[]>([]);
  const [data, setData] = useState("");
  const [descricao, setDescricao] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const recarregar = useCallback(async () => {
    setLista(await listarFeriados());
  }, []);

  useEffect(() => {
    recarregar().catch((err) => console.error("[feriados]", err));
  }, [recarregar]);

  async function adicionar() {
    if (!data) return;
    setOcupado(true);
    try {
      await adicionarFeriado(data, descricao);
      setData("");
      setDescricao("");
      await recarregar();
    } catch (err) {
      toast.error(mensagem(err));
    } finally {
      setOcupado(false);
    }
  }

  async function remover(dia: string) {
    setOcupado(true);
    try {
      await removerFeriado(dia);
      await recarregar();
    } catch (err) {
      toast.error(mensagem(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-texto/50">Dias sem expediente</h2>
      <p className="mb-3 text-sm text-texto/55">
        Nessas datas o checklist recorrente não gera ocorrência e não conta débito.
      </p>
      <form
        className="mb-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void adicionar();
        }}
      >
        <label className="text-xs text-texto/60">
          Data
          <input
            type="date"
            required
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="mt-1 block rounded-md border border-borda bg-superficie px-2 py-1.5 text-sm text-texto"
          />
        </label>
        <label className="min-w-48 flex-1 text-xs text-texto/60">
          Descrição
          <input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Natal"
            className="mt-1 block w-full rounded-md border border-borda bg-superficie px-2 py-1.5 text-sm text-texto"
          />
        </label>
        <Button type="submit" size="sm" disabled={ocupado || !data}>
          Adicionar
        </Button>
      </form>
      {lista.length === 0 ? (
        <p className="text-sm text-texto/45">Nenhuma data cadastrada.</p>
      ) : (
        <ul className="divide-y divide-borda rounded-lg border border-borda">
          {lista.map((f) => (
            <li key={f.data} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-24 shrink-0 tabular-nums text-texto/80">{dataBR(f.data)}</span>
              <span className="min-w-0 flex-1 truncate text-texto/70">{f.descricao || "—"}</span>
              <button
                type="button"
                aria-label={`Remover ${dataBR(f.data)}`}
                disabled={ocupado}
                onClick={() => void remover(f.data)}
                className="rounded p-1 text-texto/40 hover:bg-superficie-hover hover:text-rose-300 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
