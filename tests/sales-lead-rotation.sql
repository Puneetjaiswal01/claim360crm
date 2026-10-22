-- Run only against an empty disposable PostgreSQL database.
\ir lead-rotation.sql
\ir ../docs/crm_sales_lead_rotation.sql
\ir ../docs/crm_sales_lead_rotation.sql
UPDATE public.crm_team_members SET role='agent' WHERE user_id<>'00000000-0000-4000-8000-000000000001';
SELECT set_config('request.test_user','00000000-0000-4000-8000-000000000001',false);
INSERT INTO public.leads(id,owner_id,status,sales_remarks,activities)
 SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'00000000-0000-4000-8000-000000000002',
 'RINGING NOT RESPONDING','Preserve sales work','[{"kind":"comment","note":"Sales call"}]'::jsonb FROM generate_series(1,12) i;
SET ROLE authenticated;
CREATE TEMP TABLE sales_balanced AS SELECT * FROM public.crm_rotate_sales_leads(
 (SELECT array_agg(id) FROM public.leads WHERE id::text LIKE '20000000%'),
 (SELECT jsonb_object_agg(id,updated_at) FROM public.leads));
SELECT pg_temp.check_result((SELECT count(*)=12 FROM sales_balanced WHERE rotated),'all selected RNR leads rotated');
SELECT pg_temp.check_result(NOT EXISTS(SELECT 1 FROM sales_balanced WHERE new_owner=previous_owner),'selected rotation excludes current owner');
SELECT pg_temp.check_result((SELECT count(*)=6 FROM sales_balanced WHERE new_owner='00000000-0000-4000-8000-000000000003'),'selected batch evenly distributed');
CREATE TEMP TABLE sales_random AS SELECT * FROM public.crm_rotate_sales_leads(
 (SELECT array_agg(id) FROM public.leads WHERE id::text LIKE '20000000%'),
 (SELECT jsonb_object_agg(id,updated_at) FROM public.leads),'random');
SELECT pg_temp.check_result((SELECT count(*)=12 FROM sales_random WHERE rotated),'random RNR batch succeeds');
SELECT pg_temp.check_result(NOT EXISTS(SELECT 1 FROM sales_random WHERE new_owner=previous_owner OR new_owner='00000000-0000-4000-8000-000000000001'),'random excludes owner and admin');
SELECT pg_temp.check_result(NOT EXISTS(SELECT 1 FROM public.leads WHERE id::text LIKE '20000000%' AND (status<>'RINGING NOT RESPONDING' OR sales_remarks<>'Preserve sales work' OR activities->0->>'note'<>'Sales call')),'sales notes and status preserved');
SELECT pg_temp.check_result((SELECT count(*)=24 FROM public.crm_lead_assignments WHERE lead_id::text LIKE '20000000%' AND reason='Rotation'),'all sales assignments journaled');
-- Explicit recipient and idempotency checks on a known owner.
UPDATE public.leads SET owner_id='00000000-0000-4000-8000-000000000002' WHERE id='20000000-0000-4000-8000-000000000001';
CREATE TEMP TABLE sales_versions AS SELECT jsonb_object_agg(id,updated_at) value FROM public.leads;
CREATE TEMP TABLE sales_selective AS SELECT * FROM public.crm_rotate_sales_leads(
 ARRAY['20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000001']::uuid[],
 (SELECT value FROM sales_versions),'selective','00000000-0000-4000-8000-000000000003');
SELECT pg_temp.check_result((SELECT count(*)=4 FROM sales_selective),'duplicates handled once');
SELECT pg_temp.check_result((SELECT count(*)=1 FROM sales_selective WHERE rotated AND new_owner='00000000-0000-4000-8000-000000000003'),'selective uses chosen employee only');
SELECT pg_temp.check_result((SELECT message='Only RNR leads are eligible' FROM sales_selective WHERE lead_id='10000000-0000-4000-8000-000000000002'),'Cold leads skipped in sales flow');
SELECT pg_temp.check_result((SELECT NOT rotated FROM public.crm_rotate_sales_leads(ARRAY['20000000-0000-4000-8000-000000000001']::uuid[],(SELECT value FROM sales_versions),'random')),'stale version rejected');
SELECT pg_temp.check_result((SELECT NOT rotated AND message='Selected employee already owns this lead' FROM public.crm_rotate_sales_leads(ARRAY['20000000-0000-4000-8000-000000000001']::uuid[],(SELECT jsonb_object_agg(id,updated_at) FROM public.leads),'selective','00000000-0000-4000-8000-000000000003')),'selective cannot reassign to current owner');
DO $$ BEGIN
 BEGIN PERFORM public.crm_rotate_sales_leads(ARRAY['20000000-0000-4000-8000-000000000001']::uuid[],'{}','invalid'); RAISE EXCEPTION 'FAILED: invalid mode allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Choose a valid rotation method' THEN RAISE; END IF; END;
 BEGIN PERFORM public.crm_rotate_sales_leads(ARRAY['20000000-0000-4000-8000-000000000001']::uuid[],'{}','selective','00000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'FAILED: admin recipient allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Choose an eligible sales employee' THEN RAISE; END IF; END;
 BEGIN PERFORM public.crm_rotate_sales_leads(ARRAY['20000000-0000-4000-8000-000000000001']::uuid[],'{}','selective'); RAISE EXCEPTION 'FAILED: missing recipient allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Choose an eligible sales employee' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
SELECT set_config('request.test_user','00000000-0000-4000-8000-000000000004',false);
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.crm_rotate_sales_leads(ARRAY['20000000-0000-4000-8000-000000000001']::uuid[],'{}','random'); RAISE EXCEPTION 'FAILED: non-admin sales rotation allowed';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Admin access required' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
\echo Sales lead rotation PostgreSQL checks passed.
