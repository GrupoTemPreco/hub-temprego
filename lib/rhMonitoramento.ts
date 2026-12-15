import { supabase } from "@/lib/supabase";
import type { CamposOrigem } from "@/lib/checklistOrigem";
import type { ChecklistEnvio, ChecklistGrupo, ChecklistItem } from "@/lib/types/shell";

// O monitoramento lê SOMENTE pelas RPCs rh_checklist_resumo e rh_checklist_usuario.

export const PERIODOS_RH = [7, 30, 90] as const;
export type PeriodoRh = (typeof PERIODOS_RH)[number];

/** Uma linha por usuário aprovado com acesso ao checklist (sem admins). Números de concluídas, tempo e recusadas são do período. */
export type ResumoUsuarioRh = {
  usuario_id: string;
  nome: string | null;
  email: string | null;
  setores: string[];
  ultimo_acesso_em: string | null;
  ultimo_acesso_checklist_em: string | null;
  ultima_atividade_em: string | null;
  pendentes: number;
  criticos: number;
  vencidos: number;
  concluidas: number;
  concluidas_com_prazo: number;
  concluidas_no_prazo: number;
  tempo_medio_horas: number | null;
  recebidas_pendentes: number;
  recusadas: number;
  /** Débitos do mês corrente (checklist_ocorrencias). */
  nao_feitas_mes: number;
  feitas_atraso_mes: number;
};

/** inicio_em: o aceite, quando a tarefa veio de um envio; senão, a criação. */
export type ItemRh = ChecklistItem &
  CamposOrigem & {
    inicio_em: string;
    recorrente?: boolean;
    ocorrencia_atual?: string | null;
    ocorrencia_status?: string | null;
    feita_na_ocorrencia?: boolean;
    atrasada?: boolean;
    aguardandoDia?: boolean;
  };

export type DebitoRh = {
  tarefa_id: string;
  titulo: string;
  lista: string;
  data_devida: string;
  status: "nao_feita" | "feita_atrasada";
  compartilhada: boolean;
};
/** dono_nome / membros_nomes vêm da RPC quando a lista tem compartilhamento. */
export type ListaRh = ChecklistGrupo &
  CamposOrigem & {
    dono_nome?: string | null;
    membros_nomes?: string[];
  };
export type EnvioRh = ChecklistEnvio & { de_nome: string | null; para_nome: string | null };
export type DetalheUsuarioRh = { listas: ListaRh[]; itens: ItemRh[]; envios: EnvioRh[]; debitosMes: DebitoRh[] };

/** Recorrente: só fica feita com ocorrência feita. Sem ocorrência, fica fora da lista. */
function comStatusRh(item: ItemRh): ItemRh {
  if (!(item.recorrente ?? item.diaria)) return item;
  if (item.ocorrencia_status === "pendente") {
    return { ...item, status: "a_fazer", ocorrenciaAtrasada: Boolean(item.atrasada), ocorrenciaDevida: item.ocorrencia_atual ?? undefined };
  }
  if (item.ocorrencia_status === "feita" || item.ocorrencia_status === "feita_atrasada") {
    return { ...item, status: "feito", ocorrenciaDevida: item.ocorrencia_atual ?? undefined };
  }
  return { ...item, status: "a_fazer", aguardandoDia: true };
}

const CAMPOS_NUMERICOS = [
  "pendentes",
  "criticos",
  "vencidos",
  "concluidas",
  "concluidas_com_prazo",
  "concluidas_no_prazo",
  "recebidas_pendentes",
  "recusadas",
] as const;

function falhar(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Contagens podem chegar como texto (bigint/numeric); aqui viram número. */
function normalizar(linha: Record<string, unknown>): ResumoUsuarioRh {
  const r = { ...linha } as Record<string, unknown>;
  for (const campo of CAMPOS_NUMERICOS) r[campo] = Number(r[campo] ?? 0);
  r.tempo_medio_horas = r.tempo_medio_horas == null ? null : Number(r.tempo_medio_horas);
  r.setores = Array.isArray(r.setores) ? r.setores : [];
  r.nao_feitas_mes = Number(r.nao_feitas_mes ?? 0);
  r.feitas_atraso_mes = Number(r.feitas_atraso_mes ?? 0);
  return r as ResumoUsuarioRh;
}

async function debitosPorUsuario() {
  const { data, error } = await supabase.rpc("rh_checklist_debitos_mes");
  falhar(error);
  const mapa = new Map<string, { nao_feitas: number; feitas_atraso: number }>();
  for (const linha of (data ?? []) as Array<{ usuario_id: string; nao_feitas: number; feitas_atraso: number }>) {
    mapa.set(linha.usuario_id, { nao_feitas: Number(linha.nao_feitas ?? 0), feitas_atraso: Number(linha.feitas_atraso ?? 0) });
  }
  return mapa;
}

export async function carregarResumoRh(dias: PeriodoRh): Promise<ResumoUsuarioRh[]> {
  const [{ data, error }, debitos] = await Promise.all([
    supabase.rpc("rh_checklist_resumo", { p_dias: dias }),
    debitosPorUsuario().catch(() => new Map<string, { nao_feitas: number; feitas_atraso: number }>()),
  ]);
  falhar(error);
  return ((data ?? []) as Record<string, unknown>[]).map((linha) => {
    const resumo = normalizar(linha);
    const extra = debitos.get(resumo.usuario_id);
    return extra ? { ...resumo, nao_feitas_mes: extra.nao_feitas, feitas_atraso_mes: extra.feitas_atraso } : resumo;
  });
}

function normalizarLista(lista: ListaRh): ListaRh {
  const nomes = lista.membros_nomes;
  return {
    ...lista,
    membros_nomes: Array.isArray(nomes) ? nomes.filter((n): n is string => typeof n === "string") : [],
  };
}

export async function carregarDetalheRh(usuarioId: string): Promise<DetalheUsuarioRh> {
  const { data, error } = await supabase.rpc("rh_checklist_usuario", { p_usuario_id: usuarioId });
  falhar(error);
  const d = (data ?? {}) as Partial<DetalheUsuarioRh> & { debitos_mes?: DebitoRh[] };
  return {
    listas: (d.listas ?? []).map(normalizarLista),
    itens: (d.itens ?? []).map(comStatusRh),
    envios: d.envios ?? [],
    debitosMes: Array.isArray(d.debitos_mes) ? d.debitos_mes : [],
  };
}
