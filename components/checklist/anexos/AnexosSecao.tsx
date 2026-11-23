"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { Paperclip, Plus } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import {
  assinarUrlsChecklist,
  buscarTituloDoLink,
  criarLinkChecklist,
  enviarArquivosChecklist,
  excluirAnexoChecklist,
  listarAnexosDaTarefa,
  renomearAnexoChecklist,
  type ArquivoChecklistEnvio,
  type ChecklistAnexoComAutor,
} from "@/lib/checklistAnexos";
import { ACCEPT_CHECKLIST_ANEXOS, prepararArquivoChecklist } from "@/lib/checklistAnexosArquivo";
import { detectarProvedor, limparTituloLink } from "@/lib/checklistAnexosLinks";
import { AnexoLinha } from "./AnexoLinha";

type Props = {
  tarefaId: string;
  usuarioId: string;
  /** false = RH / lista só leitura: vê e abre/baixa, sem alterar. */
  podeEditar?: boolean;
  nomeDe?: (id: string | null) => string;
  /** Avisa o card da tarefa quando a quantidade muda. */
  onContagem?: (tarefaId: string, total: number) => void;
};

export function AnexosSecao({ tarefaId, usuarioId, podeEditar = true, nomeDe, onContagem }: Props) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [anexos, setAnexos] = useState<ChecklistAnexoComAutor[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [carregando, setCarregando] = useState(true);
  const [link, setLink] = useState("");
  const [enviandoLink, setEnviandoLink] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [progresso, setProgresso] = useState<Record<string, number>>({});

  const avisarContagem = useCallback(
    (lista: ChecklistAnexoComAutor[]) => onContagem?.(tarefaId, lista.length),
    [onContagem, tarefaId],
  );

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const lista = await listarAnexosDaTarefa(tarefaId);
      setAnexos(lista);
      avisarContagem(lista);
      setUrls(await assinarUrlsChecklist(lista));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível carregar os anexos");
    } finally {
      setCarregando(false);
    }
  }, [tarefaId, avisarContagem, toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function enviarArquivos(files: FileList | File[]) {
    if (!podeEditar) return;
    const lista = Array.from(files);
    const preparados: ArquivoChecklistEnvio[] = [];
    for (const f of lista) {
      try {
        const p = prepararArquivoChecklist(f);
        preparados.push({ id: crypto.randomUUID(), arquivo: p.arquivo, nome: p.nome, tipo: p.tipo });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err));
      }
    }
    if (preparados.length === 0) return;

    const { ok, falhas } = await enviarArquivosChecklist(tarefaId, usuarioId, preparados, (id, p) =>
      setProgresso((prev) => ({ ...prev, [id]: p })),
    );
    setProgresso({});
    if (ok.length) {
      setAnexos((prev) => {
        const prox = [...prev, ...ok];
        avisarContagem(prox);
        return prox;
      });
      const novasUrls = await assinarUrlsChecklist(ok);
      setUrls((prev) => ({ ...prev, ...novasUrls }));
    }
    for (const f of falhas) toast.error(`${f.arquivo.nome}: ${f.erro}`);
  }

  async function adicionarLink() {
    const url = link.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      toast.error("Cole um link começando com http:// ou https://");
      return;
    }
    setEnviandoLink(true);
    try {
      const det = detectarProvedor(url);
      const tituloRemoto = await buscarTituloDoLink(url);
      const nomeOriginal = tituloRemoto ? limparTituloLink(tituloRemoto) : det.rotulo;
      const criado = await criarLinkChecklist({
        tarefaId,
        autorId: usuarioId,
        url,
        nome: nomeOriginal,
        nomeOriginal,
        provedor: det.provedor,
      });
      setAnexos((prev) => {
        const prox = [...prev, criado];
        avisarContagem(prox);
        return prox;
      });
      setLink("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível adicionar o link");
    } finally {
      setEnviandoLink(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setArrastando(false);
    if (e.dataTransfer.files?.length) void enviarArquivos(e.dataTransfer.files);
  }

  return (
    <section className="space-y-3">
      <h4 className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-texto/45">
        <Paperclip className="h-3.5 w-3.5" /> Anexos
        {anexos.length > 0 ? <span className="normal-case text-texto/35">({anexos.length})</span> : null}
      </h4>

      {carregando ? (
        <p className="text-xs text-texto-suave">Carregando anexos…</p>
      ) : anexos.length === 0 ? (
        <p className="text-xs text-texto/40">Nenhum anexo ainda.</p>
      ) : (
        <ul className="space-y-2">
          {anexos.map((a) => (
            <AnexoLinha
              key={a.id}
              anexo={a}
              autorNome={a.autor_nome ?? nomeDe?.(a.criado_por)}
              urlAssinada={a.storage_path ? urls[a.storage_path] : null}
              somenteLeitura={!podeEditar}
              onRenomear={async (nome) => {
                await renomearAnexoChecklist(a.id, nome);
                setAnexos((prev) => prev.map((x) => (x.id === a.id ? { ...x, nome } : x)));
              }}
              onExcluir={async () => {
                await excluirAnexoChecklist(a);
                setAnexos((prev) => {
                  const prox = prev.filter((x) => x.id !== a.id);
                  avisarContagem(prox);
                  return prox;
                });
              }}
            />
          ))}
        </ul>
      )}

      {podeEditar && (
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setArrastando(false)}
          onDrop={onDrop}
          className={`rounded-lg border border-dashed px-3 py-3 transition-colors ${
            arrastando ? "border-blue-500 bg-blue-500/5" : "border-borda"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-borda px-2 py-1 text-xs text-texto/80 hover:bg-superficie-hover"
            >
              <Plus className="h-3.5 w-3.5" /> Arquivos
            </button>
            <span className="text-[11px] text-texto/40">ou arraste PDF, Word ou Excel aqui</span>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPT_CHECKLIST_ANEXOS}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void enviarArquivos(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          {Object.keys(progresso).length > 0 && (
            <p className="mt-2 text-[11px] text-texto/45">
              Enviando… {Math.round(Object.values(progresso).reduce((s, n) => s + n, 0) / Object.keys(progresso).length)}%
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void adicionarLink())}
              placeholder="Colar link"
              className="min-w-0 flex-1 rounded-md border border-borda bg-superficie px-2 py-1.5 text-sm text-texto placeholder:text-texto/35"
            />
            <button
              type="button"
              disabled={enviandoLink || !link.trim()}
              onClick={() => void adicionarLink()}
              className="shrink-0 rounded-md border border-borda px-2.5 py-1.5 text-xs font-medium text-texto/80 hover:bg-superficie-hover disabled:opacity-40"
            >
              {enviandoLink ? "…" : "Adicionar"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
