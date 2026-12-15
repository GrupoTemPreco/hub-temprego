import { supabase } from "@/lib/supabase";
import { desmarcarConclusao, marcarConclusoes, somarDias } from "@/lib/checklistDiarias";
import { hojeSP } from "@/lib/checklistRegras";
import type { ChecklistItem } from "@/lib/types/shell";

export type StatusOcorrencia = "pendente" | "feita" | "feita_atrasada" | "nao_feita";

export type Ocorrencia = {
  id: string;
  tarefa_id: string;
  lista_id: string | null;
  data_devida: string;
  status: StatusOcorrencia;
  concluida_em: string | null;
  oculta_em: string | null;
};

const COLUNAS = "id, tarefa_id, lista_id, data_devida, status, concluida_em, oculta_em";

function falhar(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export function inicioDoMes(hoje = hojeSP()) {
  return `${hoje.slice(0, 8)}01`;
}

/** Gera e fecha ocorrências. Chamada ao abrir o checklist e na virada do dia em São Paulo. */
export async function sincronizarOcorrencias() {
  const { error } = await supabase.rpc("checklist_sincronizar_ocorrencias");
  falhar(error);
}

/** Pendentes (qualquer data) e o que cai no mês ou na última semana. */
export async function listarOcorrencias(hoje = hojeSP()): Promise<Ocorrencia[]> {
  const desde = inicioDoMes(hoje) < somarDias(hoje, -7) ? inicioDoMes(hoje) : somarDias(hoje, -7);
  const { data, error } = await supabase
    .from("checklist_ocorrencias")
    .select(COLUNAS)
    .or(`status.eq.pendente,data_devida.gte.${desde}`);
  falhar(error);
  return (data ?? []) as Ocorrencia[];
}

export function ocorrenciasPorTarefa(linhas: readonly Ocorrencia[]) {
  const mapa = new Map<string, Ocorrencia[]>();
  for (const linha of linhas) {
    const lista = mapa.get(linha.tarefa_id);
    if (lista) lista.push(linha);
    else mapa.set(linha.tarefa_id, [linha]);
  }
  for (const lista of mapa.values()) lista.sort((a, b) => (a.data_devida < b.data_devida ? 1 : -1));
  return mapa;
}

/**
 * Status da tela a partir da ocorrência gravada.
 * Sem linha pendente nem feita, a tarefa não entra como concluída nem como pendente.
 */
export function aplicarOcorrencia(item: ChecklistItem, linhas: readonly Ocorrencia[] | undefined, hoje = hojeSP()): ChecklistItem {
  if (!item.diaria) return item;
  const aberta = linhas?.find((o) => o.status === "pendente");
  if (aberta) {
    return {
      ...item,
      status: "a_fazer",
      aguardandoDia: false,
      ocorrenciaId: aberta.id,
      ocorrenciaDevida: aberta.data_devida,
      ocorrenciaAtrasada: aberta.data_devida < hoje,
    };
  }
  const ultima = linhas?.find((o) => o.data_devida <= hoje);
  if (ultima && (ultima.status === "feita" || ultima.status === "feita_atrasada")) {
    return {
      ...item,
      status: "feito",
      aguardandoDia: false,
      ocorrenciaId: ultima.id,
      ocorrenciaDevida: ultima.data_devida,
      ocorrenciaAtrasada: false,
    };
  }
  return { ...item, status: "a_fazer", aguardandoDia: true };
}

export function aplicarOcorrencias(item: ChecklistItem, mapa: ReadonlyMap<string, Ocorrencia[]>, hoje = hojeSP()): ChecklistItem {
  return aplicarOcorrencia(item, mapa.get(item.id), hoje);
}

export function ehAguardandoDia(item: ChecklistItem) {
  return Boolean(item.aguardandoDia);
}

export function ehAtrasada(item: ChecklistItem) {
  return Boolean(item.ocorrenciaAtrasada) && item.status !== "feito";
}

/** Marca ou reabre a ocorrência da data, e a conclusão do dia junto. */
export async function gravarOcorrencia(
  item: Pick<ChecklistItem, "id" | "grupo_id">,
  data: string,
  concluir: boolean,
  usuarioId: string,
  hoje = hojeSP(),
) {
  const status: StatusOcorrencia = !concluir ? "pendente" : data < hoje ? "feita_atrasada" : "feita";
  const { error } = await supabase.from("checklist_ocorrencias").upsert(
    {
      tarefa_id: item.id,
      lista_id: item.grupo_id,
      data_devida: data,
      status,
      concluida_em: concluir ? new Date().toISOString() : null,
      concluida_por: concluir ? usuarioId : null,
      oculta_em: null,
      oculta_por: null,
    },
    { onConflict: "tarefa_id,data_devida" },
  );
  falhar(error);
  if (concluir) await marcarConclusoes([{ tarefaId: item.id, data }], usuarioId);
  else await desmarcarConclusao(item.id, data);
}

/** Esconder a atrasada fecha na hora como não feita. Não conclui. */
export async function ocultarOcorrencia(id: string, usuarioId: string) {
  const { error } = await supabase
    .from("checklist_ocorrencias")
    .update({
      status: "nao_feita",
      oculta_em: new Date().toISOString(),
      oculta_por: usuarioId,
    })
    .eq("id", id)
    .eq("status", "pendente");
  falhar(error);
}

export type DebitoMes = Ocorrencia & { titulo: string; listaId: string | null };

export function debitosDoMes(linhas: readonly Ocorrencia[], itens: readonly ChecklistItem[], hoje = hojeSP()) {
  const inicio = inicioDoMes(hoje);
  const titulos = new Map(itens.map((i) => [i.id, i]));
  return linhas
    .filter((o) => (o.status === "nao_feita" || o.status === "feita_atrasada") && o.data_devida >= inicio && o.data_devida <= hoje)
    .map((o) => ({
      ...o,
      titulo: titulos.get(o.tarefa_id)?.titulo ?? "Tarefa",
      listaId: o.lista_id,
    }));
}
