import { supabase } from "@/lib/supabase";

export type Feriado = { data: string; descricao: string | null };

function falhar(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function listarFeriados(): Promise<Feriado[]> {
  const { data, error } = await supabase
    .from("checklist_dias_sem_expediente")
    .select("data, descricao")
    .order("data");
  falhar(error);
  return (data ?? []) as Feriado[];
}

export async function adicionarFeriado(data: string, descricao: string) {
  const { error } = await supabase.from("checklist_dias_sem_expediente").insert({
    data,
    descricao: descricao.trim() || null,
  });
  falhar(error);
}

export async function removerFeriado(data: string) {
  const { error } = await supabase.from("checklist_dias_sem_expediente").delete().eq("data", data);
  falhar(error);
}
