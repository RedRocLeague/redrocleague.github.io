BEGIN;
CREATE OR REPLACE FUNCTION private.rr_unique_deck_name() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 NEW.name:=btrim(NEW.name);
 IF NEW.name IS NULL OR length(NEW.name) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Nome decklist obbligatorio (1–100 caratteri)'; END IF;
 IF TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'Proprietario non modificabile'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.user_id::text, 7347));
 IF EXISTS(SELECT 1 FROM public.saved_decks d WHERE d.user_id=NEW.user_id AND d.id<>NEW.id AND lower(btrim(d.name))=lower(NEW.name)) THEN RAISE EXCEPTION 'Nome decklist già presente: scegli una versione diversa' USING ERRCODE='23505'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS rr_unique_deck_name ON public.saved_decks;
CREATE TRIGGER rr_unique_deck_name BEFORE INSERT OR UPDATE ON public.saved_decks FOR EACH ROW EXECUTE FUNCTION private.rr_unique_deck_name();
DROP POLICY IF EXISTS rr_admin_read_saved_decks ON public.saved_decks;
CREATE POLICY rr_admin_read_saved_decks ON public.saved_decks FOR SELECT TO authenticated USING(private.is_admin());
DROP POLICY IF EXISTS rr_admin_update_saved_decks ON public.saved_decks;
CREATE POLICY rr_admin_update_saved_decks ON public.saved_decks FOR UPDATE TO authenticated USING(private.is_admin()) WITH CHECK(private.is_admin());
DROP POLICY IF EXISTS rr_admin_delete_saved_decks ON public.saved_decks;
CREATE POLICY rr_admin_delete_saved_decks ON public.saved_decks FOR DELETE TO authenticated USING(private.is_admin());
-- Audit admin changes without exposing private decks to other users.
CREATE TABLE IF NOT EXISTS public.rr_saved_deck_admin_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor uuid NOT NULL,owner_id uuid NOT NULL,deck_id uuid NOT NULL,operation text NOT NULL,old_row jsonb NOT NULL,new_row jsonb,changed_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.rr_saved_deck_admin_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rr_saved_deck_admin_audit FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.rr_audit_saved_deck() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND auth.uid()<>OLD.user_id AND private.is_admin() THEN
 INSERT INTO public.rr_saved_deck_admin_audit(actor,owner_id,deck_id,operation,old_row,new_row) VALUES(auth.uid(),OLD.user_id,OLD.id,TG_OP,to_jsonb(OLD),CASE WHEN TG_OP='UPDATE' THEN to_jsonb(NEW) ELSE NULL END);
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS rr_audit_saved_deck ON public.saved_decks;
CREATE TRIGGER rr_audit_saved_deck AFTER UPDATE OR DELETE ON public.saved_decks FOR EACH ROW EXECUTE FUNCTION private.rr_audit_saved_deck();
CREATE OR REPLACE FUNCTION public.rr_delete_unused_player_account(p_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.is_super_admin() IS DISTINCT FROM true OR auth.uid()=p_user THEN RAISE EXCEPTION 'Solo super admin; impossibile cancellare il proprio account'; END IF;
 PERFORM 1 FROM auth.users WHERE id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account non trovato'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=p_user AND (role<>'player' OR player_id IS NOT NULL)) OR EXISTS(SELECT 1 FROM public.event_registrations WHERE user_id=p_user) OR EXISTS(SELECT 1 FROM public.rr_test_live s CROSS JOIN LATERAL jsonb_array_elements(s.roster) r WHERE r->>'id'=p_user::text) THEN RAISE EXCEPTION 'Account con ruolo protetto o storico torneo: eliminazione bloccata'; END IF;
 -- Auth deletion can be rejected by Storage ownership or another FK. Entire transaction rolls back.
 DELETE FROM public.saved_decks WHERE user_id=p_user;
 DELETE FROM public.player_details WHERE user_id=p_user;
 DELETE FROM auth.users WHERE id=p_user;
END $$;
REVOKE ALL ON FUNCTION public.rr_delete_unused_player_account(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_delete_unused_player_account(uuid) TO authenticated;
COMMIT;
