-- When customs first answered on an entry, or someone closed it. It stays when that record is taken back, so only an owner can delete the entry.
alter table entry add column finished_at text;
update entry set finished_at = (select min(created_at) from claim c where c.workspace_id = entry.workspace_id and c.entry = entry.number and c.state <> 'filed');
create trigger entry_finished after insert on claim when new.state <> 'filed'
begin update entry set finished_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') where workspace_id = new.workspace_id and number = new.entry and finished_at is null; end;
