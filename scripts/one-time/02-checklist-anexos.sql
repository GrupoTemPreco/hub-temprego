-- =====================================================================
-- 02 — Checklist: anexos de tarefa (arquivos + links)
-- one-time — rodar no SQL Editor do Supabase (depois do 01, se houver)
--
-- Tabela shell.checklist_anexos → FK shell.checklist_itens(id) ON DELETE CASCADE
-- Arquivos no bucket tickets-anexos, pasta checklist/{tarefa_id}/…
-- O cascade limpa só a tabela; o app apaga o storage antes de excluir a tarefa.
-- =====================================================================

create table if not exists shell.checklist_anexos (
  id uuid primary key default gen_random_uuid(),
  tarefa_id uuid not null references shell.checklist_itens(id) on delete cascade,
  tipo text not null check (tipo in ('arquivo', 'link')),
  nome text not null,
  nome_original text,
  storage_path text,
  url text,
  provedor text check (
    provedor is null
    or provedor in (
      'google_sheets',
      'google_docs',
      'google_slides',
      'google_drive',
      'onedrive',
      'outro'
    )
  ),
  mime_type text,
  tamanho_bytes bigint,
  criado_por uuid references shell.usuarios(id) on delete set null,
  criado_em timestamptz not null default now(),
  constraint checklist_anexos_arquivo_ck check (
    tipo <> 'arquivo' or storage_path is not null
  ),
  constraint checklist_anexos_link_ck check (
    tipo <> 'link' or (url is not null and length(trim(url)) > 0)
  )
);

create index if not exists checklist_anexos_tarefa_id_idx
  on shell.checklist_anexos (tarefa_id);

create index if not exists checklist_anexos_criado_por_idx
  on shell.checklist_anexos (criado_por);

comment on table shell.checklist_anexos is
  'Anexos (arquivo ou link) das tarefas do checklist. Arquivos em tickets-anexos/checklist/{tarefa_id}/.';

-- ---------------------------------------------------------------------
-- Acesso: dono da lista, membro do compartilhamento, ou monitoramento RH
-- ---------------------------------------------------------------------
create or replace function shell.pode_ver_checklist_tarefa(p_tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from shell.checklist_itens i
    join shell.checklist_grupos g on g.id = i.grupo_id
    where i.id = p_tarefa_id
      and (
        g.dono_id = auth.uid()
        or exists (
          select 1
          from shell.checklist_grupo_membros m
          where m.grupo_id = g.id and m.usuario_id = auth.uid()
        )
        or shell.pode_monitorar_rh()
      )
  );
$$;

create or replace function shell.pode_editar_checklist_tarefa(p_tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from shell.checklist_itens i
    join shell.checklist_grupos g on g.id = i.grupo_id
    where i.id = p_tarefa_id
      and (
        g.dono_id = auth.uid()
        or exists (
          select 1
          from shell.checklist_grupo_membros m
          where m.grupo_id = g.id
            and m.usuario_id = auth.uid()
            and m.pode_editar
        )
      )
  );
$$;

-- Dono sempre edita; membro com pode_editar também.
-- Compartilhamento “só leitura” (pode_editar = false): vê, não altera anexos.
-- Ajuste: a spec diz "Dono da lista e membros do compartilhamento podem anexar".
-- Inclui todos os membros (mesmo só leitura da lista).
create or replace function shell.pode_gerir_anexo_checklist(p_tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from shell.checklist_itens i
    join shell.checklist_grupos g on g.id = i.grupo_id
    where i.id = p_tarefa_id
      and (
        g.dono_id = auth.uid()
        or exists (
          select 1
          from shell.checklist_grupo_membros m
          where m.grupo_id = g.id and m.usuario_id = auth.uid()
        )
      )
  );
$$;

revoke all on function shell.pode_ver_checklist_tarefa(uuid) from public, anon;
revoke all on function shell.pode_editar_checklist_tarefa(uuid) from public, anon;
revoke all on function shell.pode_gerir_anexo_checklist(uuid) from public, anon;
grant execute on function shell.pode_ver_checklist_tarefa(uuid) to authenticated;
grant execute on function shell.pode_editar_checklist_tarefa(uuid) to authenticated;
grant execute on function shell.pode_gerir_anexo_checklist(uuid) to authenticated;

alter table shell.checklist_anexos enable row level security;

drop policy if exists checklist_anexos_select on shell.checklist_anexos;
drop policy if exists checklist_anexos_insert on shell.checklist_anexos;
drop policy if exists checklist_anexos_update on shell.checklist_anexos;
drop policy if exists checklist_anexos_delete on shell.checklist_anexos;

create policy checklist_anexos_select on shell.checklist_anexos
  for select to authenticated
  using (shell.pode_ver_checklist_tarefa(tarefa_id));

create policy checklist_anexos_insert on shell.checklist_anexos
  for insert to authenticated
  with check (
    shell.pode_gerir_anexo_checklist(tarefa_id)
    and criado_por = auth.uid()
  );

create policy checklist_anexos_update on shell.checklist_anexos
  for update to authenticated
  using (shell.pode_gerir_anexo_checklist(tarefa_id))
  with check (shell.pode_gerir_anexo_checklist(tarefa_id));

create policy checklist_anexos_delete on shell.checklist_anexos
  for delete to authenticated
  using (shell.pode_gerir_anexo_checklist(tarefa_id));

grant select, insert, update, delete on shell.checklist_anexos to authenticated;

-- ---------------------------------------------------------------------
-- Storage (bucket privado tickets-anexos): pasta checklist/{tarefa_id}/…
-- Policies adicionais — não removem as de tickets.
-- ---------------------------------------------------------------------
-- Leitura (URL assinada)
drop policy if exists checklist_anexos_storage_select on storage.objects;
create policy checklist_anexos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tickets-anexos'
    and (storage.foldername(name))[1] = 'checklist'
    and shell.pode_ver_checklist_tarefa(((storage.foldername(name))[2])::uuid)
  );

-- Upload
drop policy if exists checklist_anexos_storage_insert on storage.objects;
create policy checklist_anexos_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'tickets-anexos'
    and (storage.foldername(name))[1] = 'checklist'
    and shell.pode_gerir_anexo_checklist(((storage.foldername(name))[2])::uuid)
  );

-- Exclusão do arquivo
drop policy if exists checklist_anexos_storage_delete on storage.objects;
create policy checklist_anexos_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'tickets-anexos'
    and (storage.foldername(name))[1] = 'checklist'
    and shell.pode_gerir_anexo_checklist(((storage.foldername(name))[2])::uuid)
  );

notify pgrst, 'reload schema';
