-- ===========================================================================
-- Invoices Master — core schema
-- Safe to run once on a fresh Supabase project (SQL Editor or `supabase db push`).
-- ===========================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles (one row per user, id === auth.users.id)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  location text not null default '',
  website text not null default '',
  linkedin text not null default '',
  github text not null default '',
  avatar_url text,
  business_name text not null default '',
  business_type text not null default '',
  business_address text not null default '',
  business_city text not null default '',
  business_postal_code text not null default '',
  business_country text not null default '',
  business_id text not null default '',
  vat_number text not null default '',
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- user_settings
-- ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  invoice_prefix text not null default 'INV',
  invoice_start_number integer not null default 1 check (invoice_start_number >= 1),
  invoice_number_format text not null default '{prefix}-{year}-{seq:3}',
  default_currency text not null default 'EUR',
  default_tax_rate numeric(5, 2) not null default 0 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  default_payment_terms_days integer not null default 14 check (default_payment_terms_days >= 0),
  default_notes text not null default '',
  default_terms text not null default '',
  invoice_footer text not null default '',
  bank_name text not null default '',
  account_holder text not null default '',
  iban text not null default '',
  bic text not null default '',
  payment_instructions text not null default '',
  email_sender_name text not null default '',
  email_sender_email text not null default '',
  email_default_subject text not null default '',
  email_default_body text not null default '',
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  company_name text not null default '',
  email text not null default '',
  phone text not null default '',
  address_line1 text not null default '',
  address_line2 text not null default '',
  city text not null default '',
  postal_code text not null default '',
  country text not null default '',
  vat_number text not null default '',
  website text not null default '',
  notes text not null default '',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- invoices
-- ---------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_number text not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  issue_date date not null,
  due_date date not null,
  currency text not null default 'EUR',
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'partially_paid', 'paid', 'cancelled')),
  payment_terms text not null default '',
  reference text not null default '',
  purchase_order text not null default '',
  notes text not null default '',
  terms text not null default '',
  discount_type text not null default 'none'
    check (discount_type in ('none', 'percentage', 'fixed')),
  discount_value numeric(14, 2) not null default 0 check (discount_value >= 0),
  tax_treatment text not null default 'standard'
    check (tax_treatment in ('standard', 'zero_rated', 'exempt', 'reverse_charge', 'outside_scope')),
  subtotal numeric(14, 2) not null default 0,
  discount_amount numeric(14, 2) not null default 0,
  taxable_amount numeric(14, 2) not null default 0,
  tax_amount numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  amount_paid numeric(14, 2) not null default 0,
  balance_due numeric(14, 2) not null default 0,
  sent_at timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  archived boolean not null default false,
  credit_note_for uuid references public.invoices (id) on delete set null,
  pdf_path text,
  last_emailed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  constraint invoices_due_after_issue check (due_date >= issue_date),
  constraint invoices_number_unique_per_user unique (user_id, invoice_number)
);

-- ---------------------------------------------------------------------------
-- invoice_items
-- ---------------------------------------------------------------------------
create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  position integer not null default 0,
  description text not null,
  quantity numeric(12, 2) not null default 1 check (quantity >= 0),
  unit text not null default '',
  unit_price numeric(14, 2) not null default 0 check (unit_price >= 0),
  tax_rate numeric(5, 2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  line_subtotal numeric(14, 2) not null default 0,
  line_tax numeric(14, 2) not null default 0,
  line_total numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  payment_date date not null,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'EUR',
  method text not null default 'bank_transfer'
    check (method in ('bank_transfer', 'cash', 'paypal', 'wise', 'other')),
  reference text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- email_logs
-- ---------------------------------------------------------------------------
create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  to_email text not null,
  subject text not null,
  body text not null default '',
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'delivered', 'bounced', 'failed')),
  provider_id text,
  error text,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- invoice_number_sequences (atomic server-side numbering)
-- ---------------------------------------------------------------------------
create table if not exists public.invoice_number_sequences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  prefix text not null,
  last_number integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year, prefix)
);

-- ---------------------------------------------------------------------------
-- sync_metadata
-- ---------------------------------------------------------------------------
create table if not exists public.sync_metadata (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text not null default 'browser',
  last_pushed_at timestamptz,
  last_pulled_at timestamptz,
  cursor text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, device_id)
);

-- ---------------------------------------------------------------------------
-- audit_logs (append-only financial history)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entity text not null,
  entity_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists clients_user_idx on public.clients (user_id, archived);
create index if not exists invoices_user_idx on public.invoices (user_id, status);
create index if not exists invoices_client_idx on public.invoices (client_id);
create index if not exists invoices_due_idx on public.invoices (user_id, due_date);
create index if not exists invoices_issue_idx on public.invoices (user_id, issue_date);
create index if not exists invoice_items_invoice_idx on public.invoice_items (invoice_id, position);
create index if not exists invoice_items_user_idx on public.invoice_items (user_id);
create index if not exists payments_invoice_idx on public.payments (invoice_id);
create index if not exists payments_user_idx on public.payments (user_id, payment_date);
create index if not exists email_logs_invoice_idx on public.email_logs (invoice_id);
create index if not exists email_logs_provider_idx on public.email_logs (provider_id);
create index if not exists email_logs_user_idx on public.email_logs (user_id, created_at desc);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index if not exists audit_logs_user_idx on public.audit_logs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security — every table is private to its owner
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.clients enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.email_logs enable row level security;
alter table public.invoice_number_sequences enable row level security;
alter table public.sync_metadata enable row level security;
alter table public.audit_logs enable row level security;

alter table public.profiles force row level security;
alter table public.user_settings force row level security;
alter table public.clients force row level security;
alter table public.invoices force row level security;
alter table public.invoice_items force row level security;
alter table public.payments force row level security;
alter table public.email_logs force row level security;
alter table public.invoice_number_sequences force row level security;
alter table public.sync_metadata force row level security;
alter table public.audit_logs force row level security;

drop policy if exists "profiles_owner" on public.profiles;
create policy "profiles_owner" on public.profiles
  for all to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

do $$
declare
  t text;
begin
  foreach t in array array['user_settings', 'clients', 'invoices', 'invoice_items',
                           'payments', 'email_logs', 'invoice_number_sequences',
                           'sync_metadata', 'audit_logs']
  loop
    execute format('drop policy if exists "%s_owner" on public.%I', t, t);
    execute format(
      'create policy "%s_owner" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t, t
    );
  end loop;
end;
$$;

-- audit logs are append-only for the owner
drop policy if exists "audit_logs_no_update" on public.audit_logs;
create policy "audit_logs_no_update" on public.audit_logs
  for update to authenticated using (false) with check (false);

-- ---------------------------------------------------------------------------
-- Grants (Supabase normally sets these defaults; explicit is safer)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.user_settings, public.clients, public.invoices,
  public.invoice_items, public.payments, public.email_logs,
  public.invoice_number_sequences, public.sync_metadata, public.audit_logs
  to authenticated;
revoke all on public.profiles, public.user_settings, public.clients, public.invoices,
  public.invoice_items, public.payments, public.email_logs,
  public.invoice_number_sequences, public.sync_metadata, public.audit_logs
  from anon;

-- ---------------------------------------------------------------------------
-- First-run defaults: create a profile and settings row for every new user
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, user_id, email, full_name)
  values (
    new.id,
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;

  -- The id mirrors the user id so the offline-first client (which uses the
  -- user id as the local settings key) can upsert without a key collision.
  insert into public.user_settings (id, user_id)
  values (new.id, new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Atomic invoice numbering
-- Returns the next formatted invoice number for the calling user.
-- ---------------------------------------------------------------------------
drop function if exists public.allocate_invoice_number(text, integer, text);

create or replace function public.allocate_invoice_number(
  p_prefix text,
  p_year integer,
  p_format text default null,
  p_min integer default null
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_prefix text := upper(coalesce(nullif(trim(p_prefix), ''), 'INV'));
  v_format text;
  v_seq integer;
  v_result text;
  m text[];
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select coalesce(p_format, invoice_number_format, '{prefix}-{year}-{seq:3}')
    into v_format
    from public.user_settings
   where user_id = v_user;

  v_format := coalesce(v_format, '{prefix}-{year}-{seq:3}');

  insert into public.invoice_number_sequences (user_id, year, prefix, last_number)
  values (v_user, p_year, v_prefix, 0)
  on conflict (user_id, year, prefix) do nothing;

  -- Row lock makes simultaneous invoice creation safe.
  select last_number
    into v_seq
    from public.invoice_number_sequences
   where user_id = v_user
     and year = p_year
     and prefix = v_prefix
     for update;

  v_seq := greatest(coalesce(v_seq, 0), coalesce(p_min, 0));

  -- Never reuse a number, even if an offline device already used it.
  loop
    v_seq := v_seq + 1;
    v_result := v_format;
    m := regexp_match(v_result, '\{seq:(\d+)\}');
    if m is not null then
      v_result := replace(v_result, m[0], lpad(v_seq::text, greatest(m[1]::integer, 1), '0'));
    end if;
    v_result := replace(v_result, '{prefix}', v_prefix);
    v_result := replace(v_result, '{year}', p_year::text);
    v_result := replace(v_result, '{seq}', v_seq::text);

    exit when not exists (
      select 1 from public.invoices
       where user_id = v_user
         and invoice_number = v_result
    );

    if v_seq > coalesce(p_min, 0) + 10000 then
      raise exception 'Could not allocate a free invoice number';
    end if;
  end loop;

  update public.invoice_number_sequences
     set last_number = v_seq,
         updated_at = now()
   where user_id = v_user
     and year = p_year
     and prefix = v_prefix;

  return v_result;
end;
$$;
grant execute on function public.allocate_invoice_number(text, integer, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Audit trail for financial tables
-- ---------------------------------------------------------------------------
create or replace function public.log_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_id uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if tg_op = 'DELETE' then
    v_user := old.user_id;
    v_id := old.id;
    v_before := to_jsonb(old);
    v_after := null;
  elsif tg_op = 'UPDATE' then
    v_user := new.user_id;
    v_id := new.id;
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);
  else
    v_user := new.user_id;
    v_id := new.id;
    v_before := null;
    v_after := to_jsonb(new);
  end if;

  insert into public.audit_logs (user_id, entity, entity_id, action, before, after)
  values (v_user, tg_table_name, v_id, lower(tg_op), v_before, v_after);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_audit on public.invoices;
create trigger invoices_audit
  after insert or update or delete on public.invoices
  for each row execute function public.log_audit();

drop trigger if exists invoice_items_audit on public.invoice_items;
create trigger invoice_items_audit
  after insert or update or delete on public.invoice_items
  for each row execute function public.log_audit();

drop trigger if exists payments_audit on public.payments;
create trigger payments_audit
  after insert or update or delete on public.payments
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- Guard: issued invoices keep their number and cannot be hard-deleted
-- ---------------------------------------------------------------------------
create or replace function public.protect_issued_invoice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.status <> 'draft'
     and new.invoice_number is distinct from old.invoice_number then
    raise exception 'Invoice numbers cannot change after an invoice is issued';
  end if;

  if tg_op = 'UPDATE'
     and old.status <> 'draft'
     and old.status <> 'cancelled'
     and new.status = 'draft' then
    raise exception 'An issued invoice cannot return to draft';
  end if;

  if tg_op = 'DELETE' and old.status <> 'draft' then
    raise exception 'Issued invoices cannot be deleted; cancel them instead';
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists invoices_protect on public.invoices;
create trigger invoices_protect
  before update or delete on public.invoices
  for each row execute function public.protect_issued_invoice();
