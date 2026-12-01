BEGIN;
-- Read only; existing owner upload/update/delete policies are unchanged.
DROP POLICY IF EXISTS rr_admin_read_player_avatars ON storage.objects;
CREATE POLICY rr_admin_read_player_avatars ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'player-avatars' AND private.is_admin());
COMMIT;
