BEGIN;
CREATE OR REPLACE FUNCTION public.rr_admin_deck_choices(p_event uuid,p_user uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tournaments WHERE id=p_event AND status IN ('scheduled','registration','registration_closed','ongoing')) THEN RAISE EXCEPTION 'Evento non modificabile'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'leader',d.leader_code,'leader_printing_id',d.leader_printing_id) ORDER BY d.updated_at DESC) FROM public.saved_decks d WHERE d.user_id=p_user),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.rr_admin_deck_choices(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rr_admin_deck_choices(uuid,uuid) TO authenticated;
COMMIT;
