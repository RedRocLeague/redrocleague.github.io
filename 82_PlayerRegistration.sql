BEGIN;
CREATE TABLE IF NOT EXISTS public.event_registrations (
 tournament_id uuid NOT NULL REFERENCES public.tournaments(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 bandai_id text NOT NULL,
 deck_snapshot jsonb NOT NULL,
 confirmed boolean NOT NULL DEFAULT false,
 submitted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tournament_id,user_id), UNIQUE(tournament_id,bandai_id)
);
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_registrations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.event_registrations TO authenticated;
DROP POLICY IF EXISTS rr_registration_read ON public.event_registrations;
CREATE POLICY rr_registration_read ON public.event_registrations FOR SELECT TO authenticated USING (user_id=auth.uid() OR private.is_admin());
CREATE OR REPLACE FUNCTION public.rr_submit_registration(p_event uuid,p_deck uuid,p_bandai_confirmed boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; d public.saved_decks%ROWTYPE; p public.player_details%ROWTYPE; total numeric; uid uuid:=auth.uid();
BEGIN
 IF uid IS NULL OR p_bandai_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Conferma iscrizione Bandai richiesta'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status<>'registration' OR ev.date_tbd OR coalesce(ev.bandai_url,'') !~ '^https://' THEN RAISE EXCEPTION 'Registrazioni non disponibili'; END IF;
 SELECT * INTO p FROM public.player_details WHERE user_id=uid;
 IF NOT FOUND OR least(length(trim(p.first_name)),length(trim(p.last_name)),length(trim(p.nickname)),length(trim(p.bandai_id)),length(trim(p.avatar_path)))<1 THEN RAISE EXCEPTION 'Completa il profilo'; END IF;
 SELECT * INTO d FROM public.saved_decks WHERE id=p_deck AND user_id=uid;
 IF NOT FOUND OR coalesce(d.leader_code,'')='' OR jsonb_typeof(d.cards)<>'array' THEN RAISE EXCEPTION 'Mazzo non valido'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.cards) x WHERE coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$' OR coalesce(x->>'card_code','')='') THEN RAISE EXCEPTION 'Quantità non valide'; END IF;
 SELECT sum((x->>'quantity')::numeric) INTO total FROM jsonb_array_elements(d.cards) x;
 IF total IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'Servono esattamente 50 carte'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.cards c WHERE c.card_code=d.leader_code AND lower(c.category)='leader') THEN RAISE EXCEPTION 'Leader non valido'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.cards) x LEFT JOIN public.cards c ON c.card_code=x->>'card_code' WHERE c.card_code IS NULL OR lower(c.category) NOT IN ('character','event','stage')) THEN RAISE EXCEPTION 'Carte non valide'; END IF;
 INSERT INTO public.event_registrations(tournament_id,user_id,bandai_id,deck_snapshot) VALUES(p_event,uid,p.bandai_id,jsonb_build_object('id',d.id,'name',d.name,'leader',d.leader_code,'leader_printing_id',d.leader_printing_id,'cards',d.cards,'format',d.format,'updated_at',d.updated_at))
 ON CONFLICT(tournament_id,user_id) DO UPDATE SET deck_snapshot=excluded.deck_snapshot,bandai_id=excluded.bandai_id,confirmed=false,submitted_at=now();
END $$;
REVOKE ALL ON FUNCTION public.rr_submit_registration(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_submit_registration(uuid,uuid,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.rr_confirm_registration(p_event uuid,p_user uuid,p_confirm boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.is_admin() THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 PERFORM 1 FROM public.tournaments WHERE id=p_event AND status IN ('registration','registration_closed') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Evento non modificabile'; END IF;
 UPDATE public.event_registrations SET confirmed=p_confirm WHERE tournament_id=p_event AND user_id=p_user;
 IF NOT FOUND THEN RAISE EXCEPTION 'Iscrizione non trovata'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.rr_confirm_registration(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_confirm_registration(uuid,uuid,boolean) TO authenticated;
COMMIT;
