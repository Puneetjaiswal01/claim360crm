-- Apply after crm_lead_rotation.sql. RNR-only sales rotation; safe to reapply.
BEGIN;
CREATE OR REPLACE FUNCTION public.crm_rotate_sales_leads(
 p_lead_ids uuid[],p_expected_versions jsonb DEFAULT '{}'::jsonb,
 p_mode text DEFAULT 'selected',p_recipient uuid DEFAULT NULL
)
RETURNS TABLE(lead_id uuid,previous_owner uuid,new_owner uuid,rotated boolean,message text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE lead public.leads%rowtype; requested uuid; recipient uuid; previous_setting text;
 assigned_recipients uuid[]:='{}'::uuid[];
BEGIN
 IF auth.uid() IS NULL OR NOT public.crm_is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF p_mode IS NULL OR p_mode NOT IN ('selected','random','selective') THEN RAISE EXCEPTION 'Choose a valid rotation method'; END IF;
 IF coalesce(cardinality(p_lead_ids),0)=0 OR cardinality(p_lead_ids)>500 THEN RAISE EXCEPTION 'Select between 1 and 500 leads'; END IF;
 IF p_expected_versions IS NULL OR jsonb_typeof(p_expected_versions)<>'object' THEN RAISE EXCEPTION 'Lead versions are required'; END IF;
 -- Share the legacy rotation lock so simultaneous batches cannot double-assign.
 PERFORM pg_advisory_xact_lock(360,20261017);
 -- Lock eligible memberships for this transaction so a removed/promoted employee
 -- cannot receive leads after the recipient check.
 PERFORM m.user_id FROM public.crm_team_members m WHERE m.role='agent' ORDER BY m.user_id FOR SHARE;
 IF p_mode='selective' AND (p_recipient IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.crm_team_members m WHERE m.user_id=p_recipient AND m.role='agent'
 )) THEN RAISE EXCEPTION 'Choose an eligible sales employee'; END IF;
 previous_setting:=coalesce(current_setting('crm.rotation',true),'');
 PERFORM set_config('crm.rotation','on',true);
 FOR requested IN SELECT DISTINCT unnest(p_lead_ids) ORDER BY 1 LOOP
  lead_id:=requested; previous_owner:=NULL; new_owner:=NULL; rotated:=false;
  SELECT * INTO lead FROM public.leads l WHERE l.id=requested FOR UPDATE;
  IF NOT FOUND OR lead.archived_at IS NOT NULL THEN message:='Lead unavailable or archived'; RETURN NEXT; CONTINUE; END IF;
  previous_owner:=lead.owner_id;
  IF NOT (p_expected_versions ? requested::text) OR (p_expected_versions->>requested::text)::timestamptz IS DISTINCT FROM lead.updated_at THEN
   message:='Lead changed; refresh before rotating'; RETURN NEXT; CONTINUE;
  END IF;
  IF lead.status IS DISTINCT FROM 'RINGING NOT RESPONDING' THEN message:='Only RNR leads are eligible'; RETURN NEXT; CONTINUE; END IF;
  recipient:=NULL;
  SELECT m.user_id INTO recipient FROM public.crm_team_members m
  WHERE m.role='agent' AND m.user_id IS DISTINCT FROM lead.owner_id
   AND (p_mode<>'selective' OR m.user_id=p_recipient)
  ORDER BY CASE WHEN p_mode='random' THEN random() ELSE 0 END,
   (SELECT count(*) FROM unnest(assigned_recipients) a(id) WHERE a.id=m.user_id),
   (SELECT count(*) FROM public.leads l WHERE l.owner_id=m.user_id AND l.archived_at IS NULL),m.user_id LIMIT 1;
  IF recipient IS NULL THEN
   message:=CASE WHEN p_mode='selective' THEN 'Selected employee already owns this lead' ELSE 'No other employee is available' END;
   RETURN NEXT; CONTINUE;
  END IF;
  UPDATE public.leads l SET owner_id=recipient,updated_at=greatest(clock_timestamp(),lead.updated_at+interval '1 microsecond') WHERE l.id=requested;
  assigned_recipients:=array_append(assigned_recipients,recipient);
  new_owner:=recipient; rotated:=true; message:='Rotated'; RETURN NEXT;
 END LOOP;
 PERFORM set_config('crm.rotation',previous_setting,true);
END $$;
REVOKE ALL ON FUNCTION public.crm_rotate_sales_leads(uuid[],jsonb,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.crm_rotate_sales_leads(uuid[],jsonb,text,uuid) TO authenticated;
COMMIT;
