import {
  File,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Link2,
  Presentation,
} from "lucide-react";
import type { ChecklistAnexo, ChecklistAnexoProvedor } from "@/lib/types/shell";

function IconeProvedor({ provedor, className }: { provedor: ChecklistAnexoProvedor | null; className: string }) {
  switch (provedor) {
    case "google_sheets":
      return <FileSpreadsheet className={`${className} text-emerald-400`} />;
    case "google_docs":
      return <FileText className={`${className} text-sky-400`} />;
    case "google_slides":
      return <Presentation className={`${className} text-amber-400`} />;
    case "google_drive":
      return <HardDrive className={`${className} text-yellow-400`} />;
    case "onedrive":
      return <HardDrive className={`${className} text-blue-400`} />;
    default:
      return <Link2 className={className} />;
  }
}

function IconeMime({ mime, className }: { mime: string | null; className: string }) {
  const t = mime ?? "";
  if (t.includes("sheet") || t.includes("excel")) return <FileSpreadsheet className={`${className} text-emerald-400`} />;
  if (t.includes("pdf")) return <FileText className={`${className} text-rose-400`} />;
  if (t.includes("word") || t.includes("msword") || t.includes("document")) {
    return <FileText className={`${className} text-sky-400`} />;
  }
  return <File className={className} />;
}

export function IconeAnexo({ anexo, className = "h-4 w-4" }: { anexo: ChecklistAnexo; className?: string }) {
  if (anexo.tipo === "link") return <IconeProvedor provedor={anexo.provedor} className={className} />;
  return <IconeMime mime={anexo.mime_type} className={className} />;
}
