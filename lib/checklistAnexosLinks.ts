import type { ChecklistAnexoProvedor } from "@/lib/types/shell";

export type ProvedorDetectado = {
  provedor: ChecklistAnexoProvedor;
  /** Rótulo curto para nome padrão / UI. */
  rotulo: string;
};

const SUFIXOS_TITULO = [
  " - Planilhas Google",
  " - Google Sheets",
  " - Documentos Google",
  " - Google Docs",
  " - Apresentações Google",
  " - Google Slides",
  " - Google Drive",
  " – Planilhas Google",
  " – Google Sheets",
  " – Documentos Google",
  " – Google Docs",
  " – Apresentações Google",
  " – Google Slides",
  " – Google Drive",
];

export function limparTituloLink(titulo: string) {
  let t = titulo.trim().replace(/\s+/g, " ");
  for (const s of SUFIXOS_TITULO) {
    if (t.endsWith(s)) t = t.slice(0, -s.length).trim();
  }
  return t || titulo.trim();
}

export function dominioDaUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
}

/** Detecta o provedor pelo padrão da URL. */
export function detectarProvedor(url: string): ProvedorDetectado {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { provedor: "outro", rotulo: "Link" };
  }
  const host = u.hostname.toLowerCase();
  const path = u.pathname.toLowerCase();

  if (host.includes("docs.google.com")) {
    if (path.includes("/spreadsheets")) return { provedor: "google_sheets", rotulo: "Planilha Google" };
    if (path.includes("/document")) return { provedor: "google_docs", rotulo: "Doc Google" };
    if (path.includes("/presentation")) return { provedor: "google_slides", rotulo: "Apresentação Google" };
  }
  if (host.includes("drive.google.com")) return { provedor: "google_drive", rotulo: "Google Drive" };
  if (host.includes("onedrive.live.com") || host.includes("sharepoint.com") || host.includes("1drv.ms")) {
    return { provedor: "onedrive", rotulo: "OneDrive" };
  }
  return { provedor: "outro", rotulo: `Link · ${dominioDaUrl(url)}` };
}

export function rotuloProvedor(provedor: ChecklistAnexoProvedor | null | undefined, url?: string | null) {
  switch (provedor) {
    case "google_sheets":
      return "Planilha Google";
    case "google_docs":
      return "Doc Google";
    case "google_slides":
      return "Apresentação Google";
    case "google_drive":
      return "Google Drive";
    case "onedrive":
      return "OneDrive";
    default:
      return url ? `Link · ${dominioDaUrl(url)}` : "Link";
  }
}
