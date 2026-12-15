-- =====================================================================
-- 04 — Checklist: ocorrências, débitos e dias sem expediente
-- one-time — schema shell — versão executada no Bd central em 14/12/2026
--
-- Ajustes sobre a versão do Cursor:
--  1. A sincronização dá baixa nas pendentes que já têm conclusão em
--     checklist_tarefa_conclusoes (feita no dia ou feita_atrasada).
--  2. Trocar os dias da repetição apaga a pendente de hoje se hoje deixou
--     de ser dia programado.
--  3. Débitos contam também em listas arquivadas.
--  4. Débitos contam pela lista gravada na ocorrência (lista_id).
--  5. Conversão "todo dia" -> seg–sex não mexe na lista SEGUNDA-FEIRA B.M.
-- =====================================================================

create table if not exists shell.checklist_dias_sem_expediente (
  data date primary key,
  descricao text
);

comment on table shell.checklist_dias_sem_expediente is
  'Datas em que a recorrência do checklist não gera ocorrência (feriado, recesso).';

insert into shell.checklist_dias_sem_expediente (data, descricao) values
  (date '2026-12-25', 'Natal'),
  (date '2027-01-01', 'Ano-novo')
on conflict (data) do nothing;

create table if not exists shell.checklist_ocorrencias (
  id uuid primary key default gen_random_uuid(),
  tarefa_id uuid not null references shell.checklist_itens(id) on delete cascade,
  lista_id uuid references shell.checklist_grupos(id) on delete set null,
  data_devida date not null,
  status text not null check (status in ('pendente', 'feita', 'feita_atrasada', 'nao_feita')),
  concluida_em timestamptz,
  concluida_por uuid references shell.usuarios(id) on delete set null,
  oculta_em timestamptz,
  oculta_por uuid references shell.usuarios(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tarefa_id, data_devida)
);

create index if not exists checklist_ocorrencias_lista_idx
  on shell.checklist_ocorrencias (lista_id, data_devida);

create index if not exists checklist_ocorrencias_pendente_idx
  on shell.checklist_ocorrencias (tarefa_id, data_devida)
  where status = 'pendente';

comment on table shell.checklist_ocorrencias is
  'Uma linha por tarefa recorrente e data devida. nao_feita é o débito; oculta_em marca quem escondeu a atrasada.';

-- ---------------------------------------------------------------------
-- Diárias antigas com "todo dia" (null) viram dias úteis,
-- exceto a lista SEGUNDA-FEIRA B.M, que fica como está.
-- ---------------------------------------------------------------------
update shell.checklist_itens
   set dias_semana = '{1,2,3,4,5}'::smallint[]
 where diaria
   and dias_semana is null
   and grupo_id <> '84c9f095-ea88-46c1-9c4c-543bbfb5fe25';

update shell.checklist_grupos
   set dias_semana = '{1,2,3,4,5}'::smallint[]
 where diaria
   and dias_semana is null
   and id <> '84c9f095-ea88-46c1-9c4c-543bbfb5fe25';

-- ---------------------------------------------------------------------
-- Sincroniza ocorrências. Idempotente.
-- ---------------------------------------------------------------------
create or replace function shell.checklist_sincronizar_ocorrencias()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date;
  v_deploy date := date '2026-12-14';
begin
  insert into shell.checklist_ocorrencias (
    tarefa_id, lista_id, data_devida, status, concluida_em, concluida_por
  )
  select
    i.id,
    i.grupo_id,
    g.dia,
    case when g.dia = v_hoje and c.tarefa_id is not null then 'feita' else 'pendente' end,
    case when g.dia = v_hoje then c.concluida_em else null end,
    case when g.dia = v_hoje then c.usuario_id else null end
  from shell.checklist_itens i
  join shell.checklist_grupos gr on gr.id = i.grupo_id
  join lateral (
    select gs::date as dia
    from pg_catalog.generate_series(
      greatest(
        v_deploy,
        (pg_catalog.timezone('America/Sao_Paulo', i.criado_em))::date,
        v_hoje - 7
      )::timestamp,
      v_hoje::timestamp,
      interval '1 day'
    ) as gs
  ) g on true
  left join shell.checklist_tarefa_conclusoes c
    on c.tarefa_id = i.id
   and c.data = g.dia
   and g.dia = v_hoje
  where i.diaria
    and not coalesce(gr.arquivado, false)
    and not exists (
      select 1 from shell.checklist_dias_sem_expediente f where f.data = g.dia
    )
    and (
      i.dias_semana is null
      or extract(dow from g.dia)::int = any (i.dias_semana::int[])
    )
  on conflict (tarefa_id, data_devida) do nothing;

  -- Baixa nas pendentes que já têm conclusão gravada na tabela antiga.
  update shell.checklist_ocorrencias o
     set status = case
                    when (pg_catalog.timezone('America/Sao_Paulo', c.concluida_em))::date <= o.data_devida
                      then 'feita'
                    else 'feita_atrasada'
                  end,
         concluida_em = c.concluida_em,
         concluida_por = c.usuario_id
    from shell.checklist_tarefa_conclusoes c
   where o.status = 'pendente'
     and c.tarefa_id = o.tarefa_id
     and c.data = o.data_devida;

  -- Fecha a pendente quando já existe ocorrência mais nova da mesma tarefa.
  update shell.checklist_ocorrencias o
     set status = 'nao_feita'
   where o.status = 'pendente'
     and exists (
       select 1
       from shell.checklist_ocorrencias o2
       where o2.tarefa_id = o.tarefa_id
         and o2.data_devida > o.data_devida
     );
end;
$$;

revoke all on function shell.checklist_sincronizar_ocorrencias() from public, anon;
grant execute on function shell.checklist_sincronizar_ocorrencias() to authenticated;

-- ---------------------------------------------------------------------
-- Mover de lista: pendentes acompanham. Fechadas ficam na lista antiga.
-- Desligar a repetição: apaga a pendente de hoje; as anteriores viram débito.
-- Trocar os dias: se hoje deixou de ser dia programado, apaga a pendente de hoje.
-- ---------------------------------------------------------------------
create or replace function shell.checklist_ocorrencias_ao_gravar_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date;
begin
  if new.grupo_id is distinct from old.grupo_id then
    update shell.checklist_ocorrencias
       set lista_id = new.grupo_id
     where tarefa_id = new.id
       and status = 'pendente'
       and lista_id is distinct from new.grupo_id;
  end if;

  if old.diaria and not new.diaria then
    delete from shell.checklist_ocorrencias
     where tarefa_id = new.id
       and status = 'pendente'
       and data_devida = v_hoje;
    update shell.checklist_ocorrencias
       set status = 'nao_feita'
     where tarefa_id = new.id
       and status = 'pendente'
       and data_devida < v_hoje;
  end if;

  if new.diaria
     and new.dias_semana is distinct from old.dias_semana
     and new.dias_semana is not null
     and not (extract(dow from v_hoje)::int = any (new.dias_semana::int[])) then
    delete from shell.checklist_ocorrencias
     where tarefa_id = new.id
       and status = 'pendente'
       and data_devida = v_hoje;
  end if;

  return new;
end;
$$;

drop trigger if exists checklist_ocorrencias_ao_gravar_item on shell.checklist_itens;
create trigger checklist_ocorrencias_ao_gravar_item
  after update of grupo_id, diaria, dias_semana on shell.checklist_itens
  for each row
  when (
    old.grupo_id is distinct from new.grupo_id
    or old.diaria is distinct from new.diaria
    or old.dias_semana is distinct from new.dias_semana
  )
  execute function shell.checklist_ocorrencias_ao_gravar_item();

-- ---------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------
create or replace function shell.usuario_eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select u.is_admin from shell.usuarios u where u.id = auth.uid()
  ), false);
$$;

revoke all on function shell.usuario_eh_admin() from public, anon;
grant execute on function shell.usuario_eh_admin() to authenticated;

alter table shell.checklist_ocorrencias enable row level security;

drop policy if exists checklist_ocorrencias_select on shell.checklist_ocorrencias;
drop policy if exists checklist_ocorrencias_insert on shell.checklist_ocorrencias;
drop policy if exists checklist_ocorrencias_update on shell.checklist_ocorrencias;
drop policy if exists checklist_ocorrencias_delete on shell.checklist_ocorrencias;

create policy checklist_ocorrencias_select on shell.checklist_ocorrencias
  for select to authenticated
  using (
    shell.pode_ver_checklist_tarefa(tarefa_id)
    or shell.usuario_eh_admin()
  );

create policy checklist_ocorrencias_insert on shell.checklist_ocorrencias
  for insert to authenticated
  with check (shell.pode_editar_checklist_tarefa(tarefa_id));

create policy checklist_ocorrencias_update on shell.checklist_ocorrencias
  for update to authenticated
  using (shell.pode_editar_checklist_tarefa(tarefa_id))
  with check (shell.pode_editar_checklist_tarefa(tarefa_id));

create policy checklist_ocorrencias_delete on shell.checklist_ocorrencias
  for delete to authenticated
  using (shell.pode_editar_checklist_tarefa(tarefa_id));

grant select, insert, update, delete on shell.checklist_ocorrencias to authenticated;

alter table shell.checklist_dias_sem_expediente enable row level security;

drop policy if exists checklist_feriados_select on shell.checklist_dias_sem_expediente;
drop policy if exists checklist_feriados_insert on shell.checklist_dias_sem_expediente;
drop policy if exists checklist_feriados_update on shell.checklist_dias_sem_expediente;
drop policy if exists checklist_feriados_delete on shell.checklist_dias_sem_expediente;

create policy checklist_feriados_select on shell.checklist_dias_sem_expediente
  for select to authenticated
  using (true);

create policy checklist_feriados_insert on shell.checklist_dias_sem_expediente
  for insert to authenticated
  with check (shell.usuario_eh_admin());

create policy checklist_feriados_update on shell.checklist_dias_sem_expediente
  for update to authenticated
  using (shell.usuario_eh_admin())
  with check (shell.usuario_eh_admin());

create policy checklist_feriados_delete on shell.checklist_dias_sem_expediente
  for delete to authenticated
  using (shell.usuario_eh_admin());

grant select, insert, update, delete on shell.checklist_dias_sem_expediente to authenticated;

-- ---------------------------------------------------------------------
-- Débitos do mês corrente, por pessoa com acesso à lista (dono ou membro).
-- Conta pela lista gravada na ocorrência e inclui listas arquivadas.
-- ---------------------------------------------------------------------
create or replace function shell.rh_checklist_debitos_mes()
returns table (
  usuario_id uuid,
  nao_feitas integer,
  feitas_atraso integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date;
  v_inicio date := date_trunc('month', v_hoje)::date;
begin
  if not shell.pode_monitorar_rh() then
    raise exception 'Acesso restrito';
  end if;

  return query
  with acesso as (
    select g.id as grupo_id, g.dono_id as usuario_id
    from shell.checklist_grupos g
    union
    select m.grupo_id, m.usuario_id
    from shell.checklist_grupo_membros m
  )
  select
    a.usuario_id,
    count(*) filter (where o.status = 'nao_feita')::integer,
    count(*) filter (where o.status = 'feita_atrasada')::integer
  from shell.checklist_ocorrencias o
  join shell.checklist_itens i on i.id = o.tarefa_id
  join acesso a on a.grupo_id = coalesce(o.lista_id, i.grupo_id)
  where o.data_devida >= v_inicio
    and o.data_devida <= v_hoje
    and o.status in ('nao_feita', 'feita_atrasada')
  group by a.usuario_id;
end;
$$;

revoke all on function shell.rh_checklist_debitos_mes() from public, anon;
grant execute on function shell.rh_checklist_debitos_mes() to authenticated;

-- ---------------------------------------------------------------------
-- Detalhe do RH
-- ---------------------------------------------------------------------
create or replace function shell.rh_checklist_usuario(p_usuario_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date;
  v_inicio date := date_trunc('month', v_hoje)::date;
  v_u shell.usuarios%rowtype;
begin
  if not shell.pode_monitorar_rh() then
    raise exception 'Acesso restrito';
  end if;

  select * into v_u from shell.usuarios where id = p_usuario_id;
  if not found or coalesce(v_u.is_admin, false) then
    raise exception 'Acesso restrito';
  end if;
  if v_u.status is distinct from 'aprovado' or not coalesce(v_u.acesso_checklist, false) then
    raise exception 'Checklist não disponível';
  end if;

  return jsonb_build_object(
    'listas', coalesce((
      select jsonb_agg(
        to_jsonb(g)
          || jsonb_build_object(
            'ordem', coalesce(part.ordem, g.ordem),
            'dono_nome', dono.nome,
            'membros_nomes', coalesce((
              select pg_catalog.array_agg(mu.nome order by m.adicionado_em)
              from shell.checklist_grupo_membros m
              join shell.usuarios mu on mu.id = m.usuario_id
              where m.grupo_id = g.id
            ), '{}'::text[]),
            'recebida_de_nome', orig.nome,
            'recebida_em', orig.em
          )
        order by coalesce(part.ordem, g.ordem), g.nome
      )
      from shell.checklist_grupos g
      join shell.usuarios dono on dono.id = g.dono_id
      left join shell.checklist_grupo_membros part
        on part.grupo_id = g.id and part.usuario_id = p_usuario_id
      left join lateral (
        select de.nome, e.respondido_em as em
        from shell.checklist_envios_lista e
        join shell.usuarios de on de.id = e.de_usuario_id
        where e.status = 'aceito'
          and e.para_usuario_id = p_usuario_id
          and (e.copia_grupo_id = g.id or e.grupo_id = g.id)
        order by (e.copia_grupo_id = g.id) desc, e.respondido_em
        limit 1
      ) orig on true
      where g.dono_id = p_usuario_id
         or part.usuario_id is not null
    ), '[]'::jsonb),

    'itens', coalesce((
      select jsonb_agg(
        to_jsonb(i) || jsonb_build_object(
          'inicio_em', coalesce(origem.em, i.criado_em),
          'recorrente', i.diaria,
          'ocorrencia_atual', oc.d,
          'ocorrencia_status', oc.status,
          'feita_na_ocorrencia', oc.status in ('feita', 'feita_atrasada'),
          'atrasada', i.diaria and oc.status = 'pendente' and oc.d < v_hoje,
          'recebida_de_nome', origem.nome,
          'recebida_em', origem.em
        )
        order by i.grupo_id, i.ordem, i.criado_em
      )
      from shell.checklist_itens i
      left join lateral (
        select o.data_devida as d, o.status
        from shell.checklist_ocorrencias o
        where o.tarefa_id = i.id
          and o.data_devida <= v_hoje
        order by o.data_devida desc
        limit 1
      ) oc on i.diaria
      left join lateral (
        select de.nome, e.respondido_em as em
        from shell.checklist_envios e
        join shell.usuarios de on de.id = e.de_usuario_id
        where e.status = 'aceito'
          and e.para_usuario_id = p_usuario_id
          and (e.copia_item_id = i.id or e.item_id = i.id)
        order by (e.copia_item_id = i.id) desc, e.respondido_em
        limit 1
      ) origem on true
      where i.grupo_id in (
        select g.id
        from shell.checklist_grupos g
        where g.dono_id = p_usuario_id
           or exists (
             select 1
             from shell.checklist_grupo_membros m
             where m.grupo_id = g.id and m.usuario_id = p_usuario_id
           )
      )
    ), '[]'::jsonb),

    'debitos_mes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'tarefa_id', i.id,
          'titulo', i.titulo,
          'lista', g.nome,
          'data_devida', o.data_devida,
          'status', o.status,
          'compartilhada', exists (
            select 1 from shell.checklist_grupo_membros m where m.grupo_id = g.id
          )
        )
        order by o.data_devida desc, i.titulo
      )
      from shell.checklist_ocorrencias o
      join shell.checklist_itens i on i.id = o.tarefa_id
      join shell.checklist_grupos g on g.id = coalesce(o.lista_id, i.grupo_id)
      where o.status in ('nao_feita', 'feita_atrasada')
        and o.data_devida >= v_inicio
        and o.data_devida <= v_hoje
        and (
          g.dono_id = p_usuario_id
          or exists (
            select 1 from shell.checklist_grupo_membros m
            where m.grupo_id = g.id and m.usuario_id = p_usuario_id
          )
        )
    ), '[]'::jsonb),

    'envios', coalesce((
      select jsonb_agg(
        to_jsonb(e) || jsonb_build_object(
          'de_nome', de.nome,
          'para_nome', para.nome
        )
        order by e.criado_em desc
      )
      from shell.checklist_envios e
      left join shell.usuarios de on de.id = e.de_usuario_id
      left join shell.usuarios para on para.id = e.para_usuario_id
      where (e.de_usuario_id = p_usuario_id or e.para_usuario_id = p_usuario_id)
        and e.criado_em >= pg_catalog.now() - interval '90 days'
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function shell.rh_checklist_usuario(uuid) from public, anon;
grant execute on function shell.rh_checklist_usuario(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Cron 00:05 em São Paulo (03:05 UTC).
-- ---------------------------------------------------------------------
do $cron$
declare
  j bigint;
begin
  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron desligada. Job não agendado.';
    return;
  end if;

  for j in select jobid from cron.job where jobname = 'checklist-ocorrencias-diarias'
  loop
    perform cron.unschedule(j);
  end loop;

  perform cron.schedule(
    'checklist-ocorrencias-diarias',
    '5 3 * * *',
    'select shell.checklist_sincronizar_ocorrencias()'
  );
end
$cron$;

select shell.checklist_sincronizar_ocorrencias();

notify pgrst, 'reload schema';
