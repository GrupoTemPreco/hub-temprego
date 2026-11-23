"use client";

import { Fragment, useState, type ReactNode } from "react";
import { SortableContext, verticalListSortingStrategy, type SortingStrategy } from "@dnd-kit/sortable";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useUsuarioAtual } from "@/components/hub/UsuarioAtualProvider";
import type { RepeticaoLista } from "@/lib/checklistDiarias";
import {
  contagemSubs,
  filhosAtivosNoDia,
  filhosDiretos,
  mapaPorId,
  podeAdicionarSubtarefa,
  raizesVisiveis,
} from "@/lib/checklistSubtarefas";
import type { ChecklistItem } from "@/lib/types/shell";
import type { AcoesChecklist } from "../useChecklistDados";
import { ItemArrastavel } from "../ItemLinha";
import { idItem } from "../useArrastoChecklist";
import { CriarSubInline } from "./CriarSubInline";
import { SugestaoConcluirMae } from "./SugestaoConcluirMae";
import { useSubtarefasAbertas } from "./useSubtarefasAbertas";

const semReordenar: SortingStrategy = () => null;

type Props = {
  itensGrupo: ChecklistItem[];
  pendentes: ChecklistItem[];
  ordemManual: boolean;
  pelaAlca: boolean;
  editavel: boolean;
  acoes: AcoesChecklist;
  autorDe: (item: ChecklistItem) => string | undefined;
  repeticaoLista: RepeticaoLista | null;
  onAbrirItem: (item: ChecklistItem) => void;
  setListaRef: (node: HTMLElement | null) => void;
};

export function ListaComArvore({
  itensGrupo,
  pendentes,
  ordemManual,
  pelaAlca,
  editavel,
  acoes,
  autorDe,
  repeticaoLista,
  onAbrirItem,
  setListaRef,
}: Props) {
  const usuario = useUsuarioAtual();
  const acordeao = useSubtarefasAbertas(usuario.id);
  const [criandoEm, setCriandoEm] = useState<string | null>(null);
  const [sugestaoIgnorada, setSugestaoIgnorada] = useState<Record<string, boolean>>({});
  const [confirmarMae, setConfirmarMae] = useState<{ item: ChecklistItem; pendentes: number } | null>(null);
  const porId = mapaPorId(itensGrupo);
  const raizes = raizesVisiveis(pendentes);

  async function concluirItem(item: ChecklistItem, forcarArvore = false) {
    if (item.diaria) return acoes.alternarDiaria(item.id, true);

    if (!forcarArvore && !item.parent_id) {
      const pend = filhosAtivosNoDia(itensGrupo, item.id).filter((f) => f.status !== "feito").length;
      if (pend > 0) {
        setConfirmarMae({ item, pendentes: pend });
        return false;
      }
    }

    if (forcarArvore) {
      const filhos = filhosAtivosNoDia(itensGrupo, item.id).filter((f) => f.status !== "feito");
      for (const f of filhos) {
        if (f.diaria) await acoes.alternarDiaria(f.id, true);
        else await acoes.alterarItem(f.id, { status: "feito" });
      }
    }
    return acoes.alterarItem(item.id, { status: "feito" });
  }

  async function reabrirItem(item: ChecklistItem) {
    const cadeia: string[] = [];
    let atual: ChecklistItem | undefined = item;
    while (atual?.parent_id) {
      const mae = porId.get(atual.parent_id);
      if (mae && mae.status === "feito") cadeia.push(mae.id);
      atual = mae;
    }
    if (item.diaria) await acoes.alternarDiaria(item.id, false);
    else await acoes.alterarItem(item.id, { status: "a_fazer" });
    for (const maeId of cadeia) {
      const mae = porId.get(maeId);
      if (!mae) continue;
      if (mae.diaria) await acoes.alternarDiaria(maeId, false);
      else await acoes.alterarItem(maeId, { status: "a_fazer" });
    }
    return true;
  }

  async function alternarFeito(item: ChecklistItem) {
    if (item.status === "feito") return reabrirItem(item);
    return concluirItem(item);
  }

  function renderNo(item: ChecklistItem, nivel: number): ReactNode {
    const cont = contagemSubs(itensGrupo, item.id);
    const aberta = acordeao.estaAberta(item.id);
    const filhos = filhosDiretos(itensGrupo, item.id);
    const todasFeitas = cont.total > 0 && cont.feitas === cont.total && item.status !== "feito";
    const mostrarSugestao = todasFeitas && !sugestaoIgnorada[item.id] && editavel;

    return (
      <Fragment key={item.id}>
        <ItemArrastavel
          item={item}
          pelaAlca={pelaAlca}
          editavel={editavel}
          autor={autorDe(item)}
          onAbrir={() => onAbrirItem(item)}
          onAlternarFeito={() => void alternarFeito(item)}
          onAlternarFixado={() => void acoes.alterarItem(item.id, { fixado: !item.fixado })}
          repeticaoLista={repeticaoLista}
          nivelIndent={nivel}
          podeAdicionarSub={podeAdicionarSubtarefa(item, porId)}
          onAdicionarSub={
            editavel
              ? () => {
                  acordeao.abrir(item.id);
                  setCriandoEm(item.id);
                }
              : undefined
          }
          subs={
            cont.total > 0
              ? {
                  feitas: cont.feitas,
                  total: cont.total,
                  aberta,
                  onAlternar: () => acordeao.alternar(item.id),
                }
              : null
          }
        />
        {mostrarSugestao && (
          <li className="list-none">
            <SugestaoConcluirMae
              titulo={item.titulo}
              onConcluir={() => void concluirItem(item)}
              onDispensar={() => setSugestaoIgnorada((p) => ({ ...p, [item.id]: true }))}
            />
          </li>
        )}
        {aberta && (
          <SortableContext
            items={filhos.map((f) => idItem(f.id))}
            strategy={ordemManual ? verticalListSortingStrategy : semReordenar}
          >
            {filhos.map((f) => renderNo(f, nivel + 1))}
            {criandoEm === item.id && editavel && (
              <CriarSubInline
                onCriar={async (titulo) => Boolean(await acoes.adicionarSubtarefa(item.id, titulo))}
                onCancelar={() => setCriandoEm(null)}
              />
            )}
          </SortableContext>
        )}
      </Fragment>
    );
  }

  return (
    <>
      <SortableContext
        items={raizes.map((i) => idItem(i.id))}
        strategy={ordemManual ? verticalListSortingStrategy : semReordenar}
      >
        <ul ref={setListaRef} className="min-h-10 divide-y divide-borda">
          {raizes.map((item) => renderNo(item, 0))}
          {raizes.length === 0 && <li className="px-3 py-3 text-xs text-texto/40">Nenhum item pendente.</li>}
        </ul>
      </SortableContext>

      <ConfirmDialog
        open={Boolean(confirmarMae)}
        title="Concluir subtarefas?"
        description={
          confirmarMae
            ? `Esta tarefa tem ${confirmarMae.pendentes} subtarefa${confirmarMae.pendentes === 1 ? "" : "s"} pendente${
                confirmarMae.pendentes === 1 ? "" : "s"
              }. Concluir todas?`
            : undefined
        }
        confirmLabel="Concluir todas"
        danger={false}
        onConfirm={async () => {
          if (!confirmarMae) return;
          await concluirItem(confirmarMae.item, true);
          setConfirmarMae(null);
        }}
        onCancel={() => setConfirmarMae(null)}
      />
    </>
  );
}
