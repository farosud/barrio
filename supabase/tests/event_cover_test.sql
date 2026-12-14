-- P0 gap: event cover upload (bucket, storage RLS, set_event_cover). Fixture slugs 'faro-test-204', 'faro-test-205'.
begin;
select plan(27);

select is((select public from storage.buckets where id = 'event-covers'), false, 'the bucket is private');
select is((select file_size_limit from storage.buckets where id = 'event-covers'), 5242880::bigint, 'the bucket caps files at 5 MB');
select is((select allowed_mime_types from storage.buckets where id = 'event-covers'), array['image/jpeg', 'image/png', 'image/webp'], 'the bucket only takes JPEG, PNG and WebP');
select is(has_function_privilege('anon', 'public.set_event_cover(uuid, text)', 'execute'), false, 'anon cannot execute set_event_cover');
select is(has_function_privilege('authenticated', 'public.set_event_cover(uuid, text)', 'execute'), true, 'authenticated can execute set_event_cover');
select is(has_function_privilege('anon', 'public.event_cover_path_readable(text)', 'execute'), false, 'anon cannot execute the read helper');
select is(has_function_privilege('anon', 'public.event_cover_path_manageable(text)', 'execute'), false, 'anon cannot execute the upload helper');

select test_helpers.create_community('faro-test-204') as c_id \gset
select test_helpers.create_community('faro-test-205') as other_c_id \gset
select test_helpers.create_user('cover-host') as host_id \gset
select test_helpers.create_user('cover-cohost') as cohost_id \gset
select test_helpers.create_user('cover-member') as member_id \gset
select test_helpers.create_user('cover-other-host') as other_host_id \gset
select test_helpers.create_user('cover-outsider') as outsider_id \gset

select test_helpers.add_membership(:'c_id'::uuid, :'host_id'::uuid, 'trusted_host');
select test_helpers.add_membership(:'c_id'::uuid, :'cohost_id'::uuid, 'member');
select test_helpers.add_membership(:'c_id'::uuid, :'member_id'::uuid, 'member');
select test_helpers.add_membership(:'other_c_id'::uuid, :'other_host_id'::uuid, 'trusted_host');

insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan con portada', now() + interval '3 days', now() + interval '3 days 2 hours', 20, 'published', 'in_person', 'Plaza')
returning id as e_id \gset
insert into public.events (community_id, host_id, type, title, start_at, end_at, max_people, status, location_type, address)
values (:'c_id'::uuid, :'host_id'::uuid, 'casual_meetup', 'plan cancelado', now() + interval '3 days', now() + interval '3 days 2 hours', 20, 'cancelled', 'in_person', 'Plaza')
returning id as dead_id \gset
insert into public.event_cohosts (event_id, user_id) values (:'e_id'::uuid, :'cohost_id'::uuid);

select (:'c_id' || '/' || :'e_id' || '/' || gen_random_uuid() || '.png') as good_path \gset
select (:'c_id' || '/' || :'e_id' || '/' || gen_random_uuid() || '.jpg') as cohost_path \gset
select (:'c_id' || '/' || :'e_id' || '/' || gen_random_uuid() || '.gif') as gif_path \gset
select (:'c_id' || '/' || gen_random_uuid() || '/' || gen_random_uuid() || '.png') as other_event_path \gset
select (:'other_c_id' || '/' || :'e_id' || '/' || gen_random_uuid() || '.png') as other_community_path \gset
select (:'c_id' || '/' || :'dead_id' || '/' || gen_random_uuid() || '.png') as dead_path \gset

-- Uploading -------------------------------------------------------------------

call test_helpers.authenticate_as(:'host_id'::uuid);
select lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', :'good_path'), 'the host can upload a cover under their event');
call test_helpers.authenticate_as(:'cohost_id'::uuid);
select lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', :'cohost_path'), 'a co-host can upload a cover too');
call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', :'gif_path'), '42501', NULL, 'a name with another extension is refused');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', :'other_event_path'), '42501', NULL, 'a folder that is not one of their events is refused');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', :'other_community_path'), '42501', NULL, 'the community folder has to be the event''s own community');
call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', replace(:'good_path', '.png', '.webp')), '42501', NULL, 'a plain member cannot upload');
call test_helpers.authenticate_as(:'other_host_id'::uuid);
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', replace(:'good_path', '.png', '.webp')), '42501', NULL, 'the host of another community cannot upload into this one');
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'event-covers', replace(:'good_path', '.png', '.webp')), '42501', NULL, 'someone outside every community cannot upload');
call test_helpers.clear_authentication();

-- Reading ---------------------------------------------------------------------

call test_helpers.authenticate_as(:'member_id'::uuid);
select is((select count(*)::int from storage.objects where bucket_id = 'event-covers'), 2, 'a member of the community can read the covers');
call test_helpers.authenticate_as(:'other_host_id'::uuid);
select is((select count(*)::int from storage.objects where bucket_id = 'event-covers'), 0, 'a member of another community sees none');
call test_helpers.authenticate_as(:'outsider_id'::uuid);
select is((select count(*)::int from storage.objects where bucket_id = 'event-covers'), 0, 'an outsider sees none');
call test_helpers.clear_authentication();

-- set_event_cover -------------------------------------------------------------

select throws_ok(format('select public.set_event_cover(%L, %L)', :'e_id', :'good_path'), 'P0001', NULL, 'no session is refused');

call test_helpers.authenticate_as(:'member_id'::uuid);
select throws_ok(format('select public.set_event_cover(%L, %L)', :'e_id', :'good_path'), 'P0001', 'event_cover_forbidden', 'a plain member cannot set the cover');

call test_helpers.authenticate_as(:'host_id'::uuid);
select throws_ok(format('select public.set_event_cover(%L, %L)', :'e_id', :'other_event_path'), 'P0001', 'event_cover_bad_path', 'a path outside this event''s folder is refused');
select throws_ok(format('select public.set_event_cover(%L, %L)', :'e_id', :'c_id' || '/' || :'e_id' || '/' || gen_random_uuid() || '.png'), 'P0001', 'event_cover_missing_file', 'a path with no uploaded file is refused');
select lives_ok(format('select public.set_event_cover(%L, %L)', :'e_id', :'good_path'), 'the host can point the event at an uploaded file');
select is((select cover_url from public.events where id = :'e_id'::uuid), :'good_path', 'cover_url holds the path');
select lives_ok(format('select public.set_event_cover(%L, null)', :'e_id'), 'the host can clear the cover');
select is((select cover_url from public.events where id = :'e_id'::uuid), null, 'cover_url is empty again');
select throws_ok(format('select public.set_event_cover(%L, %L)', :'dead_id', :'dead_path'), 'P0001', 'event_cover_closed', 'a cancelled plan cannot get a cover');
call test_helpers.clear_authentication();

select * from finish();
rollback;
