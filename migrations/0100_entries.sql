create table entry (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  number text not null,
  importer text,
  type text,
  entry_date text,
  paid_date text,
  liquidation text not null check (liquidation in ('open', 'liquidated', 'extended', 'suspended', 'unknown')),
  liquidation_date text,
  reconciliation integer,
  as_of text not null,
  rows text not null,
  open_protest integer not null default 0,
  on_drawback integer not null default 0,
  note text not null default '',
  unique (workspace_id, number)
);
create table claim (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  entry text not null,
  route text not null,
  state text not null check (state in ('filed', 'accepted', 'rejected', 'paid', 'dismissed')),
  claim_on text not null,
  reference text,
  reason text,
  paid integer,
  by_name text not null
);
create index claim_entry on claim (workspace_id, entry);
create table report (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name text not null,
  file_id text,
  as_of text not null,
  summary text not null,
  before text not null,
  undone_at text,
  by_name text not null
);
create table profile (
  id text primary key,
  workspace_id text not null unique references organization(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  importers text not null default '[]',
  corporation integer not null default 1,
  bank_ready text not null default 'unknown' check (bank_ready in ('yes', 'no', 'unknown')),
  own_lawsuit integer not null default 0,
  exported text not null default '{}'
);
create table pack (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  title text not null,
  approved_by text not null,
  made_on text not null,
  items text not null
);
