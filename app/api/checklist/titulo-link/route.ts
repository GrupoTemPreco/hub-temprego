import { criarSupabaseAdmin } from "@/lib/supabaseAdmin";
import { limparTituloLink } from "@/lib/checklistAnexosLinks";

const TIMEOUT_MS = 3000;

function responder(status: number, corpo: { titulo?: string | null; erro?: string }) {
  return Response.json(corpo, { status });
}

function tituloDoHtml(html: string) {
  const m = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return m?.[1] ? limparTituloLink(m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")) : null;
}

/** POST { url } — tenta o <title> da página (3s). Requer Bearer de usuário autenticado. */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return responder(401, { erro: "Sessão não informada." });

  let corpo: { url?: unknown };
  try {
    corpo = await request.json();
  } catch {
    return responder(400, { erro: "Requisição inválida." });
  }

  const url = typeof corpo.url === "string" ? corpo.url.trim() : "";
  if (!url || !/^https?:\/\//i.test(url)) return responder(400, { erro: "URL inválida." });

  let admin: ReturnType<typeof criarSupabaseAdmin>;
  try {
    admin = criarSupabaseAdmin();
  } catch {
    return responder(500, { erro: "Configuração do servidor incompleta." });
  }

  const { data: autenticado, error: erroToken } = await admin.auth.getUser(token);
  if (erroToken || !autenticado.user) return responder(401, { erro: "Sessão inválida ou expirada." });

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "HubTempregoChecklist/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) return responder(200, { titulo: null });
    const html = await res.text();
    return responder(200, { titulo: tituloDoHtml(html) });
  } catch {
    return responder(200, { titulo: null });
  } finally {
    clearTimeout(timer);
  }
}
