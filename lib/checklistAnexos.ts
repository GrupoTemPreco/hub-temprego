import { supabase } from "@/lib/supabase";
import { BUCKET_ANEXOS } from "@/lib/ticketsAnexos";
import { sanitizarNome } from "@/lib/checklistAnexosArquivo";
import type { ChecklistAnexo, ChecklistAnexoProvedor } from "@/lib/types/shell";

const VALIDADE_URL_SEGUNDOS = 60 * 60;
const COLUNAS =
  "id, tarefa_id, tipo, nome, nome_original, storage_path, url, provedor, mime_type, tamanho_bytes, criado_por, criado_em";

export type ArquivoChecklistEnvio = { id: string; arquivo: File; nome: string; tipo: string };
export type FalhaAnexoChecklist = { arquivo: ArquivoChecklistEnvio; erro: string };

function falhar(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function mensagemErroStorage(status: number, corpo: string) {
  let detalhe = "";
  try {
    detalhe = String(JSON.parse(corpo).message ?? "");
  } catch {
    detalhe = corpo;
  }
  if (status === 413 || /too large|exceeded|maximum|payload/i.test(detalhe)) {
    return "Arquivo maior que o permitido pelo servidor";
  }
  if (status === 415 || /mime type/i.test(detalhe)) return "tipo de arquivo não aceito";
  if (status === 401 || status === 403) return "sem permissão para enviar arquivos";
  return detalhe || `erro ${status}`;
}

function uploadComProgresso(
  caminho: string,
  item: ArquivoChecklistEnvio,
  token: string,
  aoProgredir: (p: number) => void,
) {
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET_ANEXOS}/${caminho
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    xhr.setRequestHeader("Content-Type", item.tipo);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && aoProgredir(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status < 300 ? resolve() : reject(new Error(mensagemErroStorage(xhr.status, xhr.responseText)));
    xhr.onerror = () => reject(new Error("falha de conexão"));
    xhr.send(item.arquivo);
  });
}

async function enviarUmArquivo(
  tarefaId: string,
  item: ArquivoChecklistEnvio,
  autorId: string,
  token: string,
  aoProgredir: (arquivoId: string, p: number) => void,
) {
  const caminho = `checklist/${tarefaId}/${crypto.randomUUID()}-${sanitizarNome(item.nome)}`;
  await uploadComProgresso(caminho, item, token, (p) => aoProgredir(item.id, p));

  const { data, error } = await supabase
    .from("checklist_anexos")
    .insert({
      tarefa_id: tarefaId,
      tipo: "arquivo",
      nome: item.nome,
      nome_original: item.nome,
      storage_path: caminho,
      mime_type: item.tipo,
      tamanho_bytes: item.arquivo.size,
      criado_por: autorId,
    })
    .select(COLUNAS)
    .single();
  if (error) {
    await supabase.storage.from(BUCKET_ANEXOS).remove([caminho]);
    throw new Error(error.message);
  }
  return data as ChecklistAnexo;
}

/** Envia vários arquivos em paralelo. Não lança: devolve anexos ok e falhas. */
export async function enviarArquivosChecklist(
  tarefaId: string,
  autorId: string,
  arquivos: ArquivoChecklistEnvio[],
  aoProgredir: (arquivoId: string, p: number) => void = () => {},
): Promise<{ ok: ChecklistAnexo[]; falhas: FalhaAnexoChecklist[] }> {
  if (arquivos.length === 0) return { ok: [], falhas: [] };
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    return { ok: [], falhas: arquivos.map((arquivo) => ({ arquivo, erro: "sessão expirada" })) };
  }

  const resultados = await Promise.allSettled(
    arquivos.map((item) => enviarUmArquivo(tarefaId, item, autorId, session.access_token, aoProgredir)),
  );
  const ok: ChecklistAnexo[] = [];
  const falhas: FalhaAnexoChecklist[] = [];
  resultados.forEach((r, i) => {
    if (r.status === "fulfilled") ok.push(r.value);
    else falhas.push({ arquivo: arquivos[i], erro: r.reason instanceof Error ? r.reason.message : String(r.reason) });
  });
  return { ok, falhas };
}

export async function criarLinkChecklist(dados: {
  tarefaId: string;
  autorId: string;
  url: string;
  nome: string;
  nomeOriginal: string;
  provedor: ChecklistAnexoProvedor;
}) {
  const { data, error } = await supabase
    .from("checklist_anexos")
    .insert({
      tarefa_id: dados.tarefaId,
      tipo: "link",
      nome: dados.nome,
      nome_original: dados.nomeOriginal,
      url: dados.url,
      provedor: dados.provedor,
      criado_por: dados.autorId,
    })
    .select(COLUNAS)
    .single();
  falhar(error);
  return data as ChecklistAnexo;
}

export type ChecklistAnexoComAutor = ChecklistAnexo & { autor_nome?: string | null };

function nomeDoAutor(autor: unknown): string | null {
  if (!autor) return null;
  if (Array.isArray(autor)) return (autor[0] as { nome?: string | null } | undefined)?.nome ?? null;
  return (autor as { nome?: string | null }).nome ?? null;
}

export async function listarAnexosDaTarefa(tarefaId: string): Promise<ChecklistAnexoComAutor[]> {
  const { data, error } = await supabase
    .from("checklist_anexos")
    .select(`${COLUNAS}, autor:usuarios!criado_por(nome)`)
    .eq("tarefa_id", tarefaId)
    .order("criado_em", { ascending: true });
  falhar(error);
  return ((data ?? []) as Record<string, unknown>[]).map((linha) => {
    const { autor, ...anexo } = linha;
    return { ...(anexo as ChecklistAnexo), autor_nome: nomeDoAutor(autor) };
  });
}

/** Contagens por tarefa_id (para o clipe no card). */
export async function contarAnexosPorTarefas(tarefaIds: string[]): Promise<Record<string, number>> {
  if (tarefaIds.length === 0) return {};
  const { data, error } = await supabase.from("checklist_anexos").select("tarefa_id").in("tarefa_id", tarefaIds);
  falhar(error);
  const contagem: Record<string, number> = {};
  for (const linha of data ?? []) {
    const id = linha.tarefa_id as string;
    contagem[id] = (contagem[id] ?? 0) + 1;
  }
  return contagem;
}

export async function renomearAnexoChecklist(id: string, nome: string) {
  const { error } = await supabase.from("checklist_anexos").update({ nome: nome.trim() }).eq("id", id);
  falhar(error);
}

/** Apaga a linha e, se for arquivo, o objeto no bucket. */
export async function excluirAnexoChecklist(anexo: ChecklistAnexo) {
  if (anexo.tipo === "arquivo" && anexo.storage_path) {
    const { error: storageError } = await supabase.storage.from(BUCKET_ANEXOS).remove([anexo.storage_path]);
    if (storageError) throw new Error(`Não foi possível apagar o arquivo: ${storageError.message}`);
  }
  const { error } = await supabase.from("checklist_anexos").delete().eq("id", anexo.id);
  falhar(error);
}

/**
 * URLs assinadas (1h) indexadas por storage_path.
 * Inclui &download= para baixar com o nome de exibição.
 */
export async function assinarUrlsChecklist(anexos: ChecklistAnexo[]) {
  const arquivos = anexos.filter((a) => a.tipo === "arquivo" && a.storage_path);
  if (arquivos.length === 0) return {} as Record<string, string>;

  const { data, error } = await supabase.storage
    .from(BUCKET_ANEXOS)
    .createSignedUrls(
      arquivos.map((a) => a.storage_path!),
      VALIDADE_URL_SEGUNDOS,
    );
  falhar(error);

  const porCaminho = new Map(arquivos.map((a) => [a.storage_path!, a]));
  const urls: Record<string, string> = {};
  for (const item of data ?? []) {
    const anexo = item.path ? porCaminho.get(item.path) : undefined;
    if (!item.signedUrl || !anexo?.storage_path) continue;
    urls[anexo.storage_path] = `${item.signedUrl}&download=${encodeURIComponent(anexo.nome)}`;
  }
  return urls;
}

/** Apaga do bucket todos os arquivos da tarefa (antes do delete da linha / cascade). */
export async function removerArquivosStorageDaTarefa(tarefaId: string) {
  const { data, error } = await supabase
    .from("checklist_anexos")
    .select("storage_path")
    .eq("tarefa_id", tarefaId)
    .eq("tipo", "arquivo")
    .not("storage_path", "is", null);
  falhar(error);
  const caminhos = (data ?? []).map((a) => a.storage_path as string).filter(Boolean);
  if (caminhos.length === 0) return;

  const { error: storageError } = await supabase.storage.from(BUCKET_ANEXOS).remove(caminhos);
  if (storageError) throw new Error(`Não foi possível apagar os anexos da tarefa: ${storageError.message}`);
}

/** Busca o <title> da URL via rota do servidor (timeout 3s). */
export async function buscarTituloDoLink(url: string): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const res = await fetch("/api/checklist/titulo-link", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) return null;
  const corpo = (await res.json()) as { titulo?: string | null };
  return corpo.titulo?.trim() || null;
}
