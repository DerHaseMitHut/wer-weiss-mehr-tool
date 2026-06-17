-- Reuse-compatible schema for Wer weiß mehr?
-- If you already executed the schema from the first quizshow tool, this table already exists.

create table if not exists public.quiz_rooms (
  code text primary key,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_quiz_rooms_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_quiz_rooms_updated_at on public.quiz_rooms;

create trigger trg_quiz_rooms_updated_at
before update on public.quiz_rooms
for each row
execute function public.set_quiz_rooms_updated_at();

alter table public.quiz_rooms enable row level security;

drop policy if exists "quiz_rooms_select" on public.quiz_rooms;
drop policy if exists "quiz_rooms_insert" on public.quiz_rooms;
drop policy if exists "quiz_rooms_update" on public.quiz_rooms;
drop policy if exists "quiz_rooms_delete" on public.quiz_rooms;

create policy "quiz_rooms_select" on public.quiz_rooms for select to anon, authenticated using (true);
create policy "quiz_rooms_insert" on public.quiz_rooms for insert to anon, authenticated with check (true);
create policy "quiz_rooms_update" on public.quiz_rooms for update to anon, authenticated using (true) with check (true);
create policy "quiz_rooms_delete" on public.quiz_rooms for delete to anon, authenticated using (true);
