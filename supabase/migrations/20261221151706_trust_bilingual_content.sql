-- Additive extension of the existing private status schema; no new database or auth roles.
set lock_timeout = '5s';
alter table rifzki_status.services add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
alter table rifzki_status.incidents add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
alter table rifzki_status.updates add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');
alter table rifzki_status.maintenance add column if not exists translations jsonb not null default '{}' check (jsonb_typeof(translations)='object');

-- Only deterministic, reviewed system prose is backfilled. Keep original columns intact.
update rifzki_status.incidents set translations = jsonb_build_object(
 'en-US', jsonb_build_object('title',title,'description',description,'rootCause',root_cause),
 'id-ID', jsonb_build_object('title',regexp_replace(title,' is (down|unavailable)$',' tidak tersedia'),
 'description',regexp_replace(description,'^Monitoring detected ([0-9]+) consecutive failed checks\.',E'Monitoring mendeteksi \\1 pemeriksaan gagal berturut-turut.'),'rootCause',root_cause)
) where source='automatic' and translations='{}' and title ~ ' is (down|unavailable)$' and root_cause='';

update rifzki_status.updates set translations=jsonb_build_object(
 'en-US',jsonb_build_object('message',message),
 'id-ID',jsonb_build_object('message',case message
 when 'Repeated monitoring failures confirmed. Investigation is required.' then 'Kegagalan monitoring berulang telah dikonfirmasi. Investigasi diperlukan.'
 when 'The latest check confirms the service has recovered.' then 'Pemeriksaan terbaru memastikan layanan telah pulih.' end)
) where author='monitor' and translations='{}' and message in (
 'Repeated monitoring failures confirmed. Investigation is required.',
 'The latest check confirms the service has recovered.');

update rifzki_status.maintenance set translations=jsonb_build_object(
 'en-US',jsonb_build_object('title','KR server storage expansion','description',''),
 'id-ID',jsonb_build_object('title',title,'description','')
) where title='Penambahan Storage Server KR' and description='' and translations='{}';

update rifzki_status.maintenance set translations=jsonb_build_object(
 'en-US',jsonb_build_object('title',title,'description',description),
 'id-ID',jsonb_build_object('title','Pembaruan kebijakan: penghapusan akun tidak aktif','description',
 E'Mulai 1 Desember 2026, kami menerapkan kebijakan retensi data baru untuk mengoptimalkan penggunaan sumber daya dan mendukung operasional infrastruktur yang berkelanjutan serta ramah lingkungan. Berdasarkan kebijakan ini, akun pengguna yang tidak aktif selama lebih dari 6 bulan akan dihapus secara otomatis dari sistem kami.\n\nPembersihan ini membantu mengurangi beban server yang tidak diperlukan, meminimalkan konsumsi energi, dan menjaga layanan tetap cepat serta andal bagi pengguna aktif. Setelah akun dihapus, seluruh data terkait akan dihapus secara permanen dan tidak dapat dipulihkan.\n\nAgar akun tetap aktif, cukup masuk ke akun Anda sebelum masa tidak aktif 6 bulan berakhir. Jika memiliki pertanyaan atau membutuhkan bantuan, silakan hubungi tim dukungan kami.')
) where title='Update Policy : Inactive Account Cleanup Policy' and description like 'Effective December 1, 2026,%' and translations='{}';

-- Translate known service categories and descriptions, keeping names/domains shared.
update rifzki_status.services set translations=jsonb_build_object(
 'en-US',jsonb_build_object('name',name,'group',group_name,'description',description),
 'id-ID',jsonb_build_object('name',name,'group',case group_name
 when 'Communication & Email' then 'Komunikasi & Email'
 when 'Dashboard & Core App' then 'Dashboard & Aplikasi Utama'
 when 'Games' then 'Permainan'
 when 'Hosting & Network' then 'Hosting & Jaringan'
 when 'Identity & Access' then 'Identitas & Akses'
 when 'Monitoring & Diagnostics' then 'Monitoring & Diagnostik'
 when 'Public Service & App' then 'Layanan & Aplikasi Publik'
 end,'description',case when description='Rifzki ID service' then 'Layanan Rifzki ID' else '' end)
) where translations='{}' and group_name in ('Communication & Email','Dashboard & Core App','Games','Hosting & Network','Identity & Access','Monitoring & Diagnostics','Public Service & App') and description in ('','Rifzki ID service');
