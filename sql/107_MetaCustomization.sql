BEGIN;
CREATE TABLE IF NOT EXISTS public.rr_meta_leader_art (card_code text PRIMARY KEY, printing_id text NOT NULL);
ALTER TABLE public.rr_meta_leader_art ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rr_meta_leader_art FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.rr_meta_leader_art TO authenticated;
DROP POLICY IF EXISTS rr_meta_read ON public.rr_meta_leader_art;
CREATE POLICY rr_meta_read ON public.rr_meta_leader_art FOR SELECT TO authenticated USING (true);
CREATE OR REPLACE FUNCTION public.rr_meta_can_configure() RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ SELECT auth.uid() IS NOT NULL AND private.is_admin() $$;
CREATE OR REPLACE FUNCTION public.rr_meta_set_art(p_code text,p_print text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF auth.uid() IS NULL OR NOT coalesce(private.is_admin(),false) THEN RAISE EXCEPTION 'Accesso negato'; END IF;
IF p_print IS NULL THEN DELETE FROM public.rr_meta_leader_art WHERE card_code=p_code; RETURN; END IF;
IF NOT EXISTS (SELECT 1 FROM public.cards c JOIN public.card_printings p ON p.card_code=c.card_code WHERE c.card_code=p_code AND lower(c.category)='leader' AND p.printing_id::text=p_print AND coalesce(p.image_storage_path,p.thumbnail_storage_path) IS NOT NULL) THEN RAISE EXCEPTION 'Artwork non valido'; END IF;
INSERT INTO public.rr_meta_leader_art VALUES(p_code,p_print) ON CONFLICT(card_code) DO UPDATE SET printing_id=excluded.printing_id;
END $$;
REVOKE ALL ON FUNCTION public.rr_meta_can_configure(),public.rr_meta_set_art(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_meta_can_configure(),public.rr_meta_set_art(text,text) TO authenticated;
COMMIT;
