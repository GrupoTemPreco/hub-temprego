import { extensao, sanitizarNome } from "@/lib/anexosArquivo";

/** Tipos aceitos nos anexos do checklist (extensão → mime canônico). */
const TIPOS_POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Mimes que o navegador/Supabase às vezes manda no lugar do canônico. */
const MIMES_ALTERNATIVOS: Record<string, string[]> = {
  "application/pdf": ["application/pdf"],
  "application/msword": ["application/msword"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
  ],
  "application/vnd.ms-excel": ["application/vnd.ms-excel", "application/excel"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
  ],
};

export const ACCEPT_CHECKLIST_ANEXOS = Object.keys(TIPOS_POR_EXTENSAO)
  .map((ext) => `.${ext}`)
  .join(",");

export const DESCRICAO_TIPOS_CHECKLIST = "PDF, Word (doc, docx) ou Excel (xls, xlsx)";

export type ArquivoChecklistPreparado = { arquivo: File; nome: string; tipo: string };

export { sanitizarNome };

function mimeOk(canonico: string, informado: string) {
  if (!informado) return true;
  const alts = MIMES_ALTERNATIVOS[canonico] ?? [canonico];
  return alts.includes(informado) || informado === canonico;
}

/**
 * Valida extensão e mime. Sem limite de tamanho no app — o Storage pode recusar depois.
 */
export function prepararArquivoChecklist(original: File): ArquivoChecklistPreparado {
  const nome = original.name || "arquivo";
  const tipo = TIPOS_POR_EXTENSAO[extensao(nome)] ?? null;
  if (!tipo) throw new Error(`"${nome}": tipo não aceito. Envie ${DESCRICAO_TIPOS_CHECKLIST}.`);
  if (original.size === 0) throw new Error(`"${nome}" está vazio.`);
  if (!mimeOk(tipo, original.type)) {
    throw new Error(`"${nome}": o conteúdo não bate com a extensão. Envie ${DESCRICAO_TIPOS_CHECKLIST}.`);
  }
  return { arquivo: original, nome, tipo };
}
