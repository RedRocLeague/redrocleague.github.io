BEGIN;
-- Expose only the avatar of players already present in published standings.
CREATE OR REPLACE VIEW public.v_public_ranking_avatars AS
SELECT DISTINCT p.id AS player_id,d.avatar_path
FROM public.players p JOIN public.player_details d ON d.bandai_id=p.bandai_id
WHERE nullif(d.avatar_path,'') IS NOT NULL AND EXISTS
(SELECT 1 FROM public.v_public_standings s WHERE s.player_id=p.id);
REVOKE ALL ON public.v_public_ranking_avatars FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_public_ranking_avatars TO anon,authenticated;
CREATE OR REPLACE FUNCTION private.rr_ranking_avatar_visible(path text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.v_public_ranking_avatars a WHERE a.avatar_path=path);
$$;
REVOKE ALL ON FUNCTION private.rr_ranking_avatar_visible(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.rr_ranking_avatar_visible(text) TO anon,authenticated;
DROP POLICY IF EXISTS rr_ranked_avatar_read ON storage.objects;
CREATE POLICY rr_ranked_avatar_read ON storage.objects FOR SELECT TO anon,authenticated
USING (bucket_id='player-avatars' AND private.rr_ranking_avatar_visible(name));
COMMIT;
