export type Ferramenta = {
  id: "estoque" | "financeiro" | "compras" | "inventario" | "checklist" | "escala" | "criador";
  modulo: string;
  item: string;
  label: string;
  url: string;
};

export type PermissaoUsuario = { modulo: string; item: string };

export type AcessoUsuario = {
  id: string;
  nome: string | null;
  isAdmin: boolean;
  permissoes: PermissaoUsuario[];
};

export const FERRAMENTAS: Ferramenta[] = [
  {
    id: "estoque",
    modulo: "analytics",
    item: "estoque",
    label: "Estoque",
    url: "https://estoque-seven-kappa.vercel.app/",
  },
  {
    id: "financeiro",
    modulo: "analytics",
    item: "contas_a_pagar",
    label: "Contas a Pagar",
    url: "https://dashboard-financeiro-zeta.vercel.app/",
  },
  {
    id: "compras",
    modulo: "analytics",
    item: "compras",
    label: "Compras",
    url: "https://dashboard-compras-kappa.vercel.app/",
  },
  {
    id: "inventario",
    modulo: "analytics",
    item: "inventario",
    label: "Inventário",
    url: "https://painel-inventario-delta.vercel.app",
  },
  {
    id: "checklist",
    modulo: "checklist",
    item: "preencher",
    label: "Checklist lojas",
    url: "https://checklist-nu-nine.vercel.app/checklist",
  },
  {
    id: "escala",
    modulo: "rh",
    item: "escala",
    label: "Escala",
    url: "https://escala-frontend-indol.vercel.app",
  },
  {
    id: "criador",
    modulo: "marketing",
    item: "artes",
    label: "Criador de Artes",
    url: "https://criador-artes.vercel.app",
  },
];

export function buscarFerramenta(id: Ferramenta["id"]): Ferramenta {
  return FERRAMENTAS.find((f) => f.id === id)!;
}

/** Origem exata do painel de inventário: única aceita no postMessage (nos dois sentidos). */
export const ORIGEM_INVENTARIO = process.env.NEXT_PUBLIC_INVENTARIO_ORIGEM ?? "https://painel-inventario-delta.vercel.app";

/** Origem exata da Escala: única aceita no postMessage (nos dois sentidos). */
export const ORIGEM_ESCALA = process.env.NEXT_PUBLIC_ESCALA_ORIGEM ?? "https://escala-frontend-indol.vercel.app";

/** Origem de produção do Dashboard Financeiro. */
export const ORIGEM_FINANCEIRO_PRODUCAO = "https://dashboard-financeiro-zeta.vercel.app";

/**
 * Endereço carregado no iframe do financeiro. Em produção é a URL do catálogo;
 * numa prévia do hub dá para apontar para uma prévia do financeiro com NEXT_PUBLIC_FINANCEIRO_URL.
 */
export const URL_FINANCEIRO = process.env.NEXT_PUBLIC_FINANCEIRO_URL || buscarFerramenta("financeiro").url;

/**
 * Origens exatas aceitas no postMessage do financeiro: produção, a origem de URL_FINANCEIRO
 * e as extras de NEXT_PUBLIC_FINANCEIRO_ORIGENS (separadas por vírgula, ex. prévias da Vercel).
 */
export const ORIGENS_FINANCEIRO: readonly string[] = Array.from(
  new Set(
    [
      ORIGEM_FINANCEIRO_PRODUCAO,
      new URL(URL_FINANCEIRO).origin,
      ...(process.env.NEXT_PUBLIC_FINANCEIRO_ORIGENS ?? "").split(","),
    ]
      .map((o) => o.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  ),
);

/** Origem de produção do Criador de Artes. */
export const ORIGEM_CRIADOR_PRODUCAO = "https://criador-artes.vercel.app";

/** Endereço carregado no iframe do Criador (numa prévia do hub dá para trocar com NEXT_PUBLIC_CRIADOR_URL). */
export const URL_CRIADOR = process.env.NEXT_PUBLIC_CRIADOR_URL || buscarFerramenta("criador").url;

/** Origens exatas aceitas no postMessage do Criador (produção, URL_CRIADOR e NEXT_PUBLIC_CRIADOR_ORIGENS). */
export const ORIGENS_CRIADOR: readonly string[] = Array.from(
  new Set(
    [
      ORIGEM_CRIADOR_PRODUCAO,
      new URL(URL_CRIADOR).origin,
      ...(process.env.NEXT_PUBLIC_CRIADOR_ORIGENS ?? "").split(","),
    ]
      .map((o) => o.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  ),
);

/** Itens do submenu "Análises" da sidebar, com o rótulo exibido no menu. */
export const ITENS_ANALISES = [
  { id: "analise-estoque", label: "Estoque", app: buscarFerramenta("estoque") },
  { id: "analise-financeiro", label: "Financeiro", app: buscarFerramenta("financeiro") },
  { id: "analise-compras", label: "Compras", app: buscarFerramenta("compras") },
  { id: "analise-inventario", label: "Inventário", app: buscarFerramenta("inventario") },
];

export function temPermissao(usuario: AcessoUsuario, modulo: string, item: string) {
  return usuario.permissoes.some((p) => p.modulo === modulo && p.item === item);
}

/** Rota nativa do monitoramento de tarefas do RH. */
export const ROTA_RH_MONITORAMENTO = "/rh/monitoramento";

/** Admin ou permissão rh/monitoramento (a mesma regra da RPC pode_monitorar_rh). */
export function podeMonitorarRh(usuario: AcessoUsuario) {
  return usuario.isAdmin || temPermissao(usuario, "rh", "monitoramento");
}

export function temPermissaoChecklist(usuario: AcessoUsuario) {
  return (
    usuario.isAdmin ||
    temPermissao(usuario, "checklist", "preencher") ||
    temPermissao(usuario, "checklist", "preencher_supervisao")
  );
}

export function podeAcessar(usuario: AcessoUsuario, app: Ferramenta) {
  return app.id === "checklist" ? temPermissaoChecklist(usuario) : temPermissao(usuario, app.modulo, app.item);
}

/** Nome da ferramenta como aparece no menu (ex.: "Financeiro" para Contas a Pagar). */
export function rotuloFerramentaMenu(appId: string) {
  return ITENS_ANALISES.find((i) => i.app.id === appId)?.label ?? FERRAMENTAS.find((f) => f.id === appId)?.label ?? appId;
}

export function srcIframe(app: Ferramenta, usuario: AcessoUsuario) {
  if (app.id === "compras") {
    const url = new URL(app.url);
    url.searchParams.set("uid", usuario.id);
    url.searchParams.set("nome", usuario.nome ?? "");
    return url.href;
  }

  if (app.id !== "checklist") return app.url;
  const perfil = usuario.isAdmin
    ? "admin"
    : temPermissao(usuario, "checklist", "preencher_supervisao")
      ? "supervisor"
      : "gerente";
  const url = new URL(app.url);
  url.searchParams.set("perfil", perfil);
  url.searchParams.set("uid", usuario.id);
  return url.href;
}
