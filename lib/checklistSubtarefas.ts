import { normalizarDias, mesmosDias, programadaNaData } from "@/lib/checklistDiarias";
import { hojeSP, ordemNoFim } from "@/lib/checklistRegras";
import type { ChecklistItem } from "@/lib/types/shell";

/** Mãe > sub > sub-da-sub. No 3º nível não dá para adicionar. */
export const MAX_NIVEL_SUBTAREFA = 3;

export type ItemComParent = Pick<
  ChecklistItem,
  "id" | "parent_id" | "grupo_id" | "ordem" | "status" | "titulo" | "diaria" | "dias_semana"
>;

export function mapaPorId<T extends { id: string }>(itens: T[]) {
  return new Map(itens.map((i) => [i.id, i]));
}

/** 1 = raiz, 2 = sub, 3 = sub da sub. */
export function profundidadeSub(item: ItemComParent, porId: Map<string, ItemComParent>): number {
  let nivel = 1;
  let atual: ItemComParent | undefined = item;
  const vistos = new Set<string>();
  while (atual?.parent_id) {
    if (vistos.has(atual.id)) break;
    vistos.add(atual.id);
    nivel += 1;
    atual = porId.get(atual.parent_id);
    if (nivel > MAX_NIVEL_SUBTAREFA + 2) break;
  }
  return nivel;
}

export function podeAdicionarSubtarefa(item: ItemComParent, porId: Map<string, ItemComParent>) {
  return profundidadeSub(item, porId) < MAX_NIVEL_SUBTAREFA;
}

export function ehSubtarefa(item: Pick<ChecklistItem, "parent_id">) {
  return Boolean(item.parent_id);
}

/** Filhos diretos, ordenados. */
export function filhosDiretos<T extends ItemComParent>(itens: T[], parentId: string): T[] {
  return itens.filter((i) => i.parent_id === parentId).sort((a, b) => a.ordem - b.ordem);
}

/** Todos os descendentes (BFS). */
export function descendentesDe<T extends ItemComParent>(itens: T[], raizId: string): T[] {
  const filhos = new Map<string, T[]>();
  for (const i of itens) {
    if (!i.parent_id) continue;
    const lista = filhos.get(i.parent_id) ?? [];
    lista.push(i);
    filhos.set(i.parent_id, lista);
  }
  const out: T[] = [];
  const fila = [...(filhos.get(raizId) ?? [])];
  while (fila.length) {
    const atual = fila.shift()!;
    out.push(atual);
    fila.push(...(filhos.get(atual.id) ?? []));
  }
  return out;
}

export function idsDaArvore(itens: ItemComParent[], raizId: string) {
  return [raizId, ...descendentesDe(itens, raizId).map((i) => i.id)];
}

/** Filhos diretos que contam no dia (ex.: sub só-quarta fora da quarta não entra). */
export function filhosAtivosNoDia<T extends ItemComParent>(itens: T[], parentId: string, hoje = hojeSP()): T[] {
  return filhosDiretos(itens, parentId).filter((f) => programadaNaData(f, hoje));
}

export function contagemSubs(itens: ItemComParent[], parentId: string, hoje = hojeSP()) {
  const filhos = filhosAtivosNoDia(itens, parentId, hoje);
  return {
    total: filhos.length,
    feitas: filhos.filter((f) => f.status === "feito").length,
  };
}

/** Raízes (parent_id null), ou itens cujo ancestral não está no conjunto filtrado. */
export function raizesVisiveis<T extends ItemComParent>(itens: T[]): T[] {
  const ids = new Set(itens.map((i) => i.id));
  return itens
    .filter((i) => !i.parent_id || !ids.has(i.parent_id))
    .sort((a, b) => a.ordem - b.ordem);
}

export function tituloMae(item: ItemComParent, porId: Map<string, ItemComParent>) {
  if (!item.parent_id) return null;
  return porId.get(item.parent_id)?.titulo ?? null;
}

/** Dias da sub devem estar contidos nos da mãe (null mãe = todo dia → qualquer ok). */
export function diasSubPermitidos(
  diasMae: number[] | null | undefined,
  diasSub: number[] | null | undefined,
): boolean {
  if (!diasMae || diasMae.length === 0) return true;
  const sub = normalizarDias(diasSub);
  if (!sub) return false; // sub "todo dia" com mãe parcial: não
  return sub.every((d) => diasMae.includes(d));
}

/** Intersecta dias da sub com a mãe; se sobrar vazio, herda a mãe. */
export function ajustarDiasSubAMae(
  diasMae: number[] | null | undefined,
  diasSub: number[] | null | undefined,
): number[] | null {
  const mae = normalizarDias(diasMae);
  const sub = normalizarDias(diasSub);
  if (!mae) return sub;
  if (!sub) return mae;
  const inter = sub.filter((d) => mae.includes(d));
  return normalizarDias(inter.length ? inter : mae);
}

export function precisouAjustarDias(
  diasMae: number[] | null | undefined,
  diasSub: number[] | null | undefined,
) {
  const ajustado = ajustarDiasSubAMae(diasMae, diasSub);
  return !mesmosDias(ajustado, diasSub);
}

/**
 * Quando a repetição da mãe muda: desliga a árvore, liga quem não tinha própria,
 * ou corta dias que saíram da janela da mãe. Null = sub já está ok.
 */
export function ajusteRepeticaoSubPorMae(
  sub: Pick<ChecklistItem, "diaria" | "dias_semana">,
  mae: Pick<ChecklistItem, "diaria" | "dias_semana">,
): Pick<ChecklistItem, "diaria" | "dias_semana"> | null {
  if (!mae.diaria) {
    if (!sub.diaria) return null;
    return { diaria: false, dias_semana: null };
  }
  if (!sub.diaria) {
    return { diaria: true, dias_semana: normalizarDias(mae.dias_semana) };
  }
  if (!precisouAjustarDias(mae.dias_semana, sub.dias_semana)) return null;
  return { diaria: true, dias_semana: ajustarDiasSubAMae(mae.dias_semana, sub.dias_semana) };
}

/** Prazo da sub não pode passar o da mãe (YYYY-MM-DD). */
export function prazoSubValido(prazoSub: string | null | undefined, prazoMae: string | null | undefined) {
  if (!prazoMae || !prazoSub) return true;
  return prazoSub <= prazoMae;
}

export function ordemEntreIrmaos(itens: ChecklistItem[], parentId: string | null, grupoId: string) {
  const irmas = itens.filter((i) => i.grupo_id === grupoId && (i.parent_id ?? null) === parentId);
  return ordemNoFim(irmas);
}

const chaveAberto = (usuarioId: string, tarefaId: string) => `hub:checklist-sub-aberta:${usuarioId}:${tarefaId}`;

export function lerSubAberta(usuarioId: string, tarefaId: string): boolean {
  try {
    return window.localStorage.getItem(chaveAberto(usuarioId, tarefaId)) === "1";
  } catch {
    return false;
  }
}

export function gravarSubAberta(usuarioId: string, tarefaId: string, aberta: boolean) {
  try {
    if (aberta) window.localStorage.setItem(chaveAberto(usuarioId, tarefaId), "1");
    else window.localStorage.removeItem(chaveAberto(usuarioId, tarefaId));
  } catch {
    // Sem localStorage: o acordeão só vale nesta sessão.
  }
}
