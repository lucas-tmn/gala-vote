-- =====================================================================
-- GALA VOTE - schema cho Supabase
-- Cách chạy: Supabase Dashboard -> SQL Editor -> New query -> dán cả file -> Run
-- Chạy lại nhiều lần vẫn an toàn (không xóa dữ liệu đang có).
-- Sau khi chạy xong, chạy tiếp file supabase/set_pin.sql để đặt mật khẩu admin.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- Bảng ----------
create table if not exists public.teams (
  id    int  primary key,
  name  text not null,
  sort  int  not null default 0
);

create table if not exists public.settings (
  id           int primary key default 1 check (id = 1),
  status       text not null default 'idle' check (status in ('idle', 'open', 'closed')),
  session_code text not null,
  closes_at    timestamptz,
  revealed     int not null default 0 check (revealed between 0 and 3)
);

create table if not exists public.admin_config (
  id       int primary key default 1 check (id = 1),
  pin_hash text not null
);

create table if not exists public.votes (
  id         bigserial primary key,
  device_id  text not null unique,          -- mỗi thiết bị tối đa 1 phiếu
  team_id    int  not null references public.teams (id),
  fp         text,                          -- dấu vân tay trình duyệt (chỉ để gắn cờ)
  ua         text,
  created_at timestamptz not null default now()
);
create index if not exists votes_team_idx on public.votes (team_id);
create index if not exists votes_fp_idx   on public.votes (fp);

-- ---------- Dữ liệu ban đầu ----------
insert into public.teams (id, name, sort) values
  (1, 'Đội 1', 1), (2, 'Đội 2', 2), (3, 'Đội 3', 3)
on conflict (id) do nothing;

insert into public.settings (id, status, session_code)
values (1, 'idle', substr(md5(random()::text || clock_timestamp()::text), 1, 8))
on conflict (id) do nothing;

-- ---------- Bảo mật: khóa hết quyền trực tiếp ----------
-- Không có policy nào => khách (anon) không đọc/ghi được bảng. Chỉ đi qua các hàm bên dưới.
alter table public.teams        enable row level security;
alter table public.settings     enable row level security;
alter table public.admin_config enable row level security;
alter table public.votes        enable row level security;

revoke all on public.teams, public.settings, public.admin_config, public.votes from anon, authenticated;
revoke all on sequence public.votes_id_seq from anon, authenticated;

-- ---------- Hàm nội bộ (khách không gọi được) ----------
create or replace function public._eff_status()
returns text
language sql stable security definer set search_path = public
as $$
  select case
           when status = 'open' and closes_at is not null and closes_at <= now() then 'closed'
           else status
         end
  from public.settings where id = 1;
$$;

create or replace function public._check_pin(p_pin text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if p_pin is null
     or not exists (select 1 from public.admin_config where pin_hash = extensions.crypt(p_pin, pin_hash)) then
    perform pg_sleep(0.6);                      -- làm chậm việc dò mật khẩu
    raise exception 'bad_pin';
  end if;
end;
$$;

revoke execute on function public._eff_status()      from public, anon, authenticated;
revoke execute on function public._check_pin(text)   from public, anon, authenticated;

-- ---------- Hàm công khai cho khách ----------
create or replace function public.get_state()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'status',     public._eff_status(),
    'closes_at',  s.closes_at,
    'server_now', now(),
    'total',      (select count(*) from public.votes),
    'teams',      (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name)
                                             order by t.sort, t.id), '[]'::jsonb)
                   from public.teams t)
  )
  from public.settings s where s.id = 1;
$$;

create or replace function public.check_voted(p_device text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.votes where device_id = p_device);
$$;

create or replace function public.submit_vote(
  p_device text, p_team int, p_code text, p_fp text default null, p_ua text default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_status text;
  v_code   text;
  v_id     bigint;
begin
  if p_device is null or length(p_device) < 16 or length(p_device) > 64 then
    return jsonb_build_object('ok', false, 'error', 'bad_device');
  end if;

  select session_code into v_code from public.settings where id = 1;
  v_status := public._eff_status();

  if v_status = 'idle'   then return jsonb_build_object('ok', false, 'error', 'not_open'); end if;
  if v_status = 'closed' then return jsonb_build_object('ok', false, 'error', 'closed');   end if;
  if p_code is distinct from v_code then
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  if not exists (select 1 from public.teams where id = p_team) then
    return jsonb_build_object('ok', false, 'error', 'bad_team');
  end if;

  insert into public.votes (device_id, team_id, fp, ua)
  values (p_device, p_team, left(p_fp, 64), left(p_ua, 200))
  on conflict (device_id) do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('ok', false, 'error', 'already_voted');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Hàm cho admin / sân khấu (cần mật khẩu) ----------
create or replace function public.admin_state(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  return public.get_state() || (
    select jsonb_build_object('code', session_code, 'revealed', revealed)
    from public.settings where id = 1);
end;
$$;

create or replace function public.admin_open(p_pin text, p_minutes int default 3)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  update public.settings
     set status = 'open',
         closes_at = now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 3), 60))),
         revealed = 0
   where id = 1;
  return public.admin_state(p_pin);
end;
$$;

create or replace function public.admin_close(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  update public.settings set status = 'closed', closes_at = now() where id = 1;
  return public.admin_state(p_pin);
end;
$$;

create or replace function public.admin_set_reveal(p_pin text, p_n int)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  if public._eff_status() <> 'closed' then raise exception 'not_closed'; end if;
  update public.settings set revealed = greatest(0, least(coalesce(p_n, 0), 3)) where id = 1;
  return public.admin_state(p_pin);
end;
$$;

-- Xóa toàn bộ phiếu, về trạng thái chờ, đổi mã QR mới (dùng sau khi test)
create or replace function public.admin_reset(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  delete from public.votes where true;
  update public.settings
     set status = 'idle', closes_at = null, revealed = 0,
         session_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8)
   where id = 1;
  return public.admin_state(p_pin);
end;
$$;

-- Đặt tên đội. p_names là mảng JSON, ví dụ ["Đội A","Đội B","Đội C"]. Chỉ làm được khi chưa có phiếu.
create or replace function public.admin_set_teams(p_pin text, p_names jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_n int;
begin
  perform public._check_pin(p_pin);
  if jsonb_typeof(p_names) <> 'array' then raise exception 'bad_input'; end if;
  v_n := jsonb_array_length(p_names);
  if v_n < 2 or v_n > 20 then raise exception 'bad_input'; end if;
  if exists (select 1 from jsonb_array_elements_text(p_names) e
             where length(btrim(e)) = 0 or length(e) > 40) then
    raise exception 'bad_input';
  end if;
  if exists (select 1 from public.votes) then raise exception 'has_votes'; end if;

  delete from public.teams where true;
  insert into public.teams (id, name, sort)
  select ord::int, btrim(val), ord::int
  from jsonb_array_elements_text(p_names) with ordinality as t(val, ord);

  return public.admin_state(p_pin);
end;
$$;

-- Kết quả chi tiết + nhóm phiếu nghi trùng (chỉ để tham khảo)
create or replace function public.admin_results(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  return jsonb_build_object(
    'total', (select count(*) from public.votes),
    'teams', (select coalesce(jsonb_agg(x order by (x->>'votes')::int desc, (x->>'sort')::int, (x->>'id')::int), '[]'::jsonb)
              from (select jsonb_build_object('id', t.id, 'name', t.name, 'sort', t.sort,
                                              'votes', count(v.id)) as x
                    from public.teams t left join public.votes v on v.team_id = t.id
                    group by t.id, t.name, t.sort) q),
    'dups',  (select coalesce(jsonb_agg(jsonb_build_object('fp', left(fp, 8), 'n', n) order by n desc), '[]'::jsonb)
              from (select fp, count(*) n from public.votes
                    where fp is not null group by fp having count(*) > 1 limit 20) d)
  );
end;
$$;

-- Danh sách phiếu để xuất CSV
create or replace function public.admin_votes(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  perform public._check_pin(p_pin);
  return (select coalesce(jsonb_agg(jsonb_build_object(
                    'time', v.created_at, 'team', t.name,
                    'device', left(v.device_id, 8), 'fp', left(v.fp, 8), 'ua', v.ua)
                  order by v.created_at), '[]'::jsonb)
          from public.votes v join public.teams t on t.id = v.team_id);
end;
$$;

-- ---------- Cấp quyền gọi hàm ----------
revoke execute on function
  public.get_state(), public.check_voted(text), public.submit_vote(text, int, text, text, text),
  public.admin_state(text), public.admin_open(text, int), public.admin_close(text),
  public.admin_set_reveal(text, int), public.admin_reset(text), public.admin_set_teams(text, jsonb),
  public.admin_results(text), public.admin_votes(text)
from public;

grant execute on function
  public.get_state(), public.check_voted(text), public.submit_vote(text, int, text, text, text),
  public.admin_state(text), public.admin_open(text, int), public.admin_close(text),
  public.admin_set_reveal(text, int), public.admin_reset(text), public.admin_set_teams(text, jsonb),
  public.admin_results(text), public.admin_votes(text)
to anon, authenticated;
