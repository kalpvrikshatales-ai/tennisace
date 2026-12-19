-- Lock down direct browser writes now that the backend verifies ownership.
-- RUN THIS ONLY AFTER the security update is deployed and you've tested an upload + follow.

-- Gallery rows can only be added/removed through the backend now.
drop policy if exists "public_insert_profile_media" on profile_media;
drop policy if exists "public_delete_profile_media" on profile_media;

-- Follows can only be written through the backend now (reads stay public).
drop policy if exists "public_write_follows" on follows;

notify pgrst, 'reload schema';
