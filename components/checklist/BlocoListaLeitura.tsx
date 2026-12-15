"use client";

import { Fragment, useState } from "react";
import { origemDosCampos, type CamposOrigem } from "@/lib/checklistOrigem";
import type { ChecklistGrupo, ChecklistItem } from "@/lib/types/shell";
import { classeCorGrupo } from "@/lib/checklistOpcoes";
import { contagemSubs, filhosDiretos, raizesVisiveis } from "@/lib/checklistSubtarefas";
import { ItemConteudo } from "./ItemLinha";
import { DiariaChip } from "./ItemChips";
import { RecebidaDeLista } from "./RecebidaDe";
import { ConcluidosSecao } from "./ConcluidosSecao";
import { SeloCompartilhamentoLista, type SeloCompartilhamento } from "./SeloCompartilhamento";
import { TopoLista, contagemLista, ignorarRecolher } from "./TopoLista";

const nada = () => {};

type Props = {
  lista: ChecklistGrupo & CamposOrigem;
  itens: ChecklistItem[];
  cabecalho?: boolean;
  minimizada?: boolean;
  onAlternarMinimizada?: () => void;
  onAbrirItem?: (item: ChecklistItem) => void;
  destaqueId?: string | null;
  /** Selo do monitoramento RH (compartilhamento); opcional fora do RH. */
  compartilhamento?: SeloCompartilhamento | null;
};

/** Lista em leitura: árvore de subtarefas com setinha; sem arrastar/checkbox/menus. */
export function BlocoListaLeitura({
  lista,
  itens,
  cabecalho = true,
  minimizada = false,
  onAlternarMinimizada,
  onAbrirItem,
  destaqueId = null,
  compartilhamento = null,
}: Props) {
  const naLista = itens.filter((i) => !i.aguardandoDia);
  const pendentes = naLista.filter((i) => i.status !== "feito").sort((a, b) => a.ordem - b.ordem);
  const concluidos = naLista.filter((i) => i.status === "feito").sort((a, b) => a.ordem - b.ordem);
  const raizes = raizesVisiveis(pendentes);
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const abrir = onAbrirItem ?? nada;

  function renderNo(item: ChecklistItem, nivel: number) {
    const cont = contagemSubs(itens, item.id);
    const aberta = Boolean(abertas[item.id]);
    const filhos = filhosDiretos(itens, item.id);
    return (
      <Fragment key={item.id}>
        <li className={item.id === destaqueId ? "bg-blue-500/10" : undefined}>
          <ItemConteudo
            item={item}
            somenteLeitura
            repeticaoLista={lista}
            onAbrir={() => abrir(item)}
            nivelIndent={nivel}
            subs={
              cont.total > 0
                ? {
                    feitas: cont.feitas,
                    total: cont.total,
                    aberta,
                    onAlternar: () => setAbertas((p) => ({ ...p, [item.id]: !aberta })),
                  }
                : null
            }
          />
        </li>
        {aberta && filhos.map((f) => renderNo(f, nivel + 1))}
      </Fragment>
    );
  }

  return (
    <section className="rounded-xl border border-borda bg-superficie">
      {cabecalho && (
        <>
          <div className={`h-1.5 rounded-t-xl ${classeCorGrupo(lista.cor)}`} />
          <TopoLista minimizada={minimizada} onAlternar={onAlternarMinimizada}>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-semibold text-texto">{lista.nome}</h3>
              <SeloCompartilhamentoLista selo={compartilhamento} />
            </div>
            <RecebidaDeLista origem={origemDosCampos(lista.recebida_de_nome, lista.recebida_em)} />
            {lista.diaria && (
              <span className="shrink-0" {...ignorarRecolher}>
                <DiariaChip dias={lista.dias_semana} />
              </span>
            )}
            {minimizada ? (
              <span className="shrink-0 text-xs text-texto-suave">{contagemLista(pendentes.length, concluidos.length)}</span>
            ) : (
              <span
                title="Pendentes"
                className="shrink-0 rounded-full bg-superficie-hover px-1.5 text-xs font-medium text-texto/70"
                {...ignorarRecolher}
              >
                {pendentes.length}
              </span>
            )}
          </TopoLista>
        </>
      )}
      {!minimizada && (
        <>
          <ul className="divide-y divide-borda">
            {raizes.map((item) => renderNo(item, 0))}
            {raizes.length === 0 && <li className="px-3 py-3 text-xs text-texto/40">Nenhum item pendente.</li>}
          </ul>
          <ConcluidosSecao
            itens={raizesVisiveis(concluidos)}
            somenteLeitura
            autorDe={() => undefined}
            onAbrir={abrir}
            onReabrir={nada}
            onAlternarFixado={nada}
            repeticaoLista={lista}
            destaqueId={destaqueId}
          />
        </>
      )}
    </section>
  );
}
