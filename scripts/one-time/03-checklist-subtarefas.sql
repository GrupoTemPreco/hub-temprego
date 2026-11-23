-- =====================================================================
-- 03 — Checklist: subtarefas (parent_id, árvore até 3 níveis)
-- one-time — rodar no SQL Editor do Supabase (depois do 02)
--
-- parent_id → shell.checklist_itens(id) ON DELETE CASCADE
-- ordem entre irmãs: já existe checklist_itens.ordem (não recria)
-- Ao mudar grupo_id da mãe, as descendentes acompanham (trigger).
-- =====================================================================

alter table shell.checklist_itens
  add column if not exists parent_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'checklist_itens_parent_id_fkey'
  ) then
    alter table shell.checklist_itens
      add constraint checklist_itens_parent_id_fkey
      foreign key (parent_id) references shell.checklist_itens(id) on delete cascade;
  end if;
end $$;

create index if not exists checklist_itens_parent_id_idx
  on shell.checklist_itens (parent_id);

comment on column shell.checklist_itens.parent_id is
  'Subtarefa: aponta para a mãe. Null = raiz. Profundidade máx. 3 no app (MAX_NIVEL_SUBTAREFA).';

-- Impede apontar para si mesma.
alter table shell.checklist_itens
  drop constraint if exists checklist_itens_parent_nao_si;
alter table shell.checklist_itens
  add constraint checklist_itens_parent_nao_si
  check (parent_id is null or parent_id <> id);

-- ---------------------------------------------------------------------
-- Cascata de lista: ao mover a mãe, as subs mudam de grupo_id juntas
-- (arrasto entre listas e aceite de envio da mãe).
-- ---------------------------------------------------------------------
create or replace function shell.checklist_itens_cascata_grupo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.grupo_id is distinct from old.grupo_id then
    update shell.checklist_itens
       set grupo_id = new.grupo_id
     where parent_id = new.id
       and grupo_id is distinct from new.grupo_id;
  end if;
  return new;
end;
$$;

drop trigger if exists checklist_itens_cascata_grupo on shell.checklist_itens;
create trigger checklist_itens_cascata_grupo
  after update of grupo_id on shell.checklist_itens
  for each row
  when (old.grupo_id is distinct from new.grupo_id)
  execute function shell.checklist_itens_cascata_grupo();

notify pgrst, 'reload schema';
