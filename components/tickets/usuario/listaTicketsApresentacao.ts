import { tempoRelativo } from "@/lib/format";
import { estaEncerrado, rotuloStatusTicket } from "@/lib/tickets";
import { FUSO } from "@/lib/datas";
import type { Ticket, TicketStatus } from "@/lib/types/shell";

const diaSP = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export type TomPrazo = "vencido" | "hoje" | "futuro" | "idade";

export type TextoPrazo = { texto: string; tom: TomPrazo };

function chaveDia(valor: string | Date) {
  return diaSP.format(typeof valor === "string" ? new Date(valor) : valor);
}

function diasDeCalendario(de: string, ate: string) {
  const [anoDe, mesDe, diaDe] = de.split("-").map(Number);
  const [anoAte, mesAte, diaAte] = ate.split("-").map(Number);
  const ms = Date.UTC(anoAte, mesAte - 1, diaAte) - Date.UTC(anoDe, mesDe - 1, diaDe);
  return Math.round(ms / 86_400_000);
}

function dias(n: number) {
  return `${n} ${n === 1 ? "dia" : "dias"}`;
}

/** Prazo no calendário de São Paulo. Sem prazo, a idade do ticket. */
export function textoPrazo(ticket: Pick<Ticket, "prazo_em" | "criado_em">, agora = new Date()): TextoPrazo {
  if (!ticket.prazo_em) return { texto: tempoRelativo(ticket.criado_em, agora), tom: "idade" };
  const delta = diasDeCalendario(chaveDia(agora), chaveDia(ticket.prazo_em));
  if (delta === 0) return { texto: "vence hoje", tom: "hoje" };
  if (delta < 0) return { texto: `vencido há ${dias(-delta)}`, tom: "vencido" };
  return { texto: `vence em ${dias(delta)}`, tom: "futuro" };
}

function pesoPrioridade(prioridade: string) {
  if (prioridade === "urgente") return 0;
  if (prioridade === "alta") return 1;
  if (prioridade === "baixa") return 3;
  return 2;
}

/** 0 vencido, 1 vence hoje, 2 futuro ou sem prazo. */
function faixaPrazo(ticket: Ticket, agora: Date) {
  if (!ticket.prazo_em) return 2;
  const delta = diasDeCalendario(chaveDia(agora), chaveDia(ticket.prazo_em));
  if (delta < 0) return 0;
  if (delta === 0) return 1;
  return 2;
}

/** Vencidos, depois os de hoje, depois prioridade e os mais antigos. */
export function ordenarAbertos(tickets: Ticket[], agora = new Date()) {
  return [...tickets].sort((a, b) => {
    const faixa = faixaPrazo(a, agora) - faixaPrazo(b, agora);
    if (faixa) return faixa;
    const prioridade = pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade);
    if (prioridade) return prioridade;
    return new Date(a.criado_em).getTime() - new Date(b.criado_em).getTime();
  });
}

function maisRecente(ticket: Ticket) {
  return new Date(ticket.resolvido_em ?? ticket.atualizado_em ?? ticket.criado_em).getTime();
}

export function separarPorSituacao(tickets: Ticket[], agora = new Date()) {
  const abertos: Ticket[] = [];
  const resolvidos: Ticket[] = [];
  for (const ticket of tickets) {
    if (estaEncerrado(ticket.status)) resolvidos.push(ticket);
    else abertos.push(ticket);
  }
  resolvidos.sort((a, b) => maisRecente(b) - maisRecente(a));
  return { abertos: ordenarAbertos(abertos, agora), resolvidos };
}

export function contarAbertos(tickets: Ticket[]) {
  return tickets.filter((t) => !estaEncerrado(t.status)).length;
}

export function classeBarraPrioridade(prioridade: string) {
  if (prioridade === "urgente") return "bg-rose-500";
  if (prioridade === "alta") return "bg-orange-500";
  if (prioridade === "baixa") return "bg-zinc-400";
  return "bg-blue-500";
}

/** Status que a seção ainda não deixa óbvio. Aberto e resolvido ficam só no título. */
export function complementoStatus(status: TicketStatus) {
  if (status === "aberto" || status === "resolvido") return null;
  return rotuloStatusTicket(status);
}
