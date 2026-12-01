BEGIN;
CREATE TABLE IF NOT EXISTS public.rr_test_guests (
 event_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
 id uuid NOT NULL DEFAULT gen_random_uuid(), name text NOT NULL, bandai_id text NOT NULL,
 deck_snapshot jsonb NOT NULL, PRIMARY KEY(event_id,id), UNIQUE(event_id,bandai_id)
);
ALTER TABLE public.rr_test_guests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rr_test_guests FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.rr_test_guests TO authenticated;
DROP POLICY IF EXISTS rr_test_guest_admin ON public.rr_test_guests;
CREATE POLICY rr_test_guest_admin ON public.rr_test_guests FOR SELECT TO authenticated USING (private.is_admin());
CREATE OR REPLACE FUNCTION public.rr_test_guest_edit(p_event uuid,p_action text,p_id uuid DEFAULT NULL,p_name text DEFAULT NULL,p_bandai text DEFAULT NULL,p_leader text DEFAULT NULL,p_cards jsonb DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.rr_test_live%ROWTYPE; g record; gid uuid; deck jsonb; picked text; i integer; total integer; n integer;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 PERFORM 1 FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL AND status='ongoing' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo test in corso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND OR s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Modifica partecipanti consentita prima dei pairing'; END IF;
 IF p_action='delete' THEN
  DELETE FROM public.rr_test_guests WHERE event_id=p_event AND id=p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partecipante non trovato'; END IF;
  UPDATE public.rr_test_live SET roster=(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM jsonb_array_elements(s.roster) x WHERE x->>'id'<>p_id::text),version=version+1 WHERE event_id=p_event;
  RETURN;
 END IF;
 IF p_action NOT IN ('seed','save') THEN RAISE EXCEPTION 'Azione sconosciuta'; END IF;
 FOR i IN 1..CASE WHEN p_action='seed' THEN 7 ELSE 1 END LOOP
  IF p_action='seed' THEN
   p_name:=(ARRAY['Maro · Mario Rossi','Luk3 · Luca Bianchi','Andrex · Andrea Verdi','SimoN · Simone Neri','Dado · Davide Gallo','MatF · Matteo Fabbri','Ricky · Riccardo Costa'])[i];
   p_bandai:='TEST-'||i; p_id:=NULL; p_cards:=NULL;
   IF EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=p_event AND bandai_id=p_bandai) THEN CONTINUE; END IF;
   SELECT card_code INTO p_leader FROM public.cards c WHERE lower(category)='leader' AND coalesce(image_storage_path,thumbnail_storage_path) IS NOT NULL AND (SELECT count(*) FROM jsonb_array_elements_text(to_jsonb(c.colors)))=CASE WHEN i IN (1,3,5,7) THEN 2 ELSE 1 END ORDER BY md5(card_code||((i+1)/2)::text) LIMIT 1;
  END IF;
  IF coalesce(trim(p_name),'')='' OR coalesce(trim(p_bandai),'')='' OR length(p_name)>100 OR length(p_bandai)>50 THEN RAISE EXCEPTION 'Nome o ID non valido'; END IF;
  IF EXISTS(SELECT 1 FROM public.event_registrations WHERE tournament_id=p_event AND bandai_id=p_bandai) THEN RAISE EXCEPTION 'Bandai ID già presente'; END IF;
  SELECT card_code INTO picked FROM public.cards WHERE card_code=p_leader AND lower(category)='leader';
  IF NOT FOUND THEN RAISE EXCEPTION 'Leader non valido: %',p_leader; END IF;
  IF p_cards IS NULL THEN
   SELECT jsonb_agg(jsonb_build_object('card_code',card_code,'quantity',CASE WHEN rn=13 THEN 2 ELSE 4 END) ORDER BY rn) INTO p_cards FROM (SELECT c.card_code,row_number() OVER(ORDER BY md5(c.card_code||p_leader)) rn FROM public.cards c JOIN public.cards l ON l.card_code=p_leader WHERE lower(c.category) IN ('character','event','stage') AND coalesce(c.deck_copy_limit,4)>=4 AND coalesce(c.image_storage_path,c.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(c.colors)) x JOIN jsonb_array_elements_text(to_jsonb(l.colors)) y ON lower(x.value)=lower(y.value)) ORDER BY rn LIMIT 13) a;
  END IF;
  IF jsonb_typeof(p_cards) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Mazzo non valido'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_cards) x LEFT JOIN public.cards c ON c.card_code=x->>'card_code' WHERE c.card_code IS NULL OR lower(c.category) NOT IN ('character','event','stage') OR coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$') THEN RAISE EXCEPTION 'Carte o quantità non valide'; END IF;
  SELECT sum((x->>'quantity')::integer),count(DISTINCT x->>'card_code') INTO total,n FROM jsonb_array_elements(p_cards) x;
  IF total IS DISTINCT FROM 50 OR n<>jsonb_array_length(p_cards) THEN RAISE EXCEPTION 'Servono 50 carte senza codici duplicati'; END IF;
  gid:=coalesce(p_id,gen_random_uuid());
  IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=p_event AND id=p_id) THEN RAISE EXCEPTION 'Partecipante non trovato'; END IF;
  deck:=jsonb_build_object('id',gid,'name','Demo · '||p_name,'leader',p_leader,'cards',p_cards,'updated_at',now());
  INSERT INTO public.rr_test_guests(event_id,id,name,bandai_id,deck_snapshot) VALUES(p_event,gid,p_name,p_bandai,deck) ON CONFLICT(event_id,id) DO UPDATE SET name=excluded.name,bandai_id=excluded.bandai_id,deck_snapshot=excluded.deck_snapshot;
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO s.roster FROM jsonb_array_elements(s.roster) x WHERE x->>'id'<>gid::text;
  s.roster:=s.roster||jsonb_build_array(jsonb_build_object('id',gid,'name',p_name));
 END LOOP;
 UPDATE public.rr_test_live SET roster=s.roster,version=version+1 WHERE event_id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_test_guest_edit(uuid,text,uuid,text,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_test_guest_edit(uuid,text,uuid,text,text,text,jsonb) TO authenticated;
COMMIT;
