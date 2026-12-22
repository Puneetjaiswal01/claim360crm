-- Preserve the existing membership rule and evaluate it once per statement.
alter policy "only team members can access leads" on public.leads
 using ((select public.crm_is_member())) with check ((select public.crm_is_member()));

create or replace function public.crm_pipeline_summary(p_owner uuid default null)
returns table (owner_id uuid,status text,n bigint,recent bigint,due bigint,upcoming bigint)
language sql stable security invoker set search_path='' as $$
 select l.owner_id,l.status::text,count(*),
 count(*) filter(where l.created_at>=now()-interval '7 days'),
 count(*) filter(where l.followup_priority_date<=to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD')),
 count(*) filter(where l.followup_priority_date>to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD'))
 from public.leads l where l.archived_at is null and (p_owner is null or l.owner_id=p_owner)
 group by l.owner_id,l.status;
$$;
revoke all on function public.crm_pipeline_summary(uuid) from public,anon;
grant execute on function public.crm_pipeline_summary(uuid) to authenticated;
notify pgrst,'reload schema';
