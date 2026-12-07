# Kumpul.in v2

Aplikasi pengumpulan tugas sekolah berbasis Next.js dan Supabase. Antarmuka dibuat minimal, berfokus pada daftar tugas dan tabel rekap.

## Fitur
- Login siswa memakai NISN + kata sandi.
- Login guru memakai kode guru + kata sandi.
- Guru membuat tugas dan menetapkan tanggal/jam deadline.
- Siswa melihat tugas, memilih/mengambil foto, lalu menekan **Kumpulkan tugas**.
- Setiap siswa hanya melihat daftar pengumpulannya sendiri.
- Guru melihat rekap seluruh siswa, NISN, nama tugas, waktu pengumpulan, status, dan foto.
- Upload foto disimpan di Supabase Storage.
- RLS membatasi pembuatan tugas untuk guru dan pengumpulan untuk siswa.

> Catatan autentikasi: Supabase Auth tetap menjadi penyedia autentikasi. NISN/kode guru dipakai sebagai ID login; setiap akun juga memiliki kata sandi. Ini menghindari sistem kode bersama tanpa autentikasi yang aman.

## 1. Buat project Supabase
1. Buat project di https://supabase.com/dashboard.
2. Buka **SQL Editor → New query**.
3. Salin dan jalankan seluruh isi `supabase/schema.sql`.
4. Buka **Authentication → Providers → Email**. Untuk akun yang dibuat admin, atur konfirmasi email sesuai kebijakan sekolah (biasanya nonaktif untuk alamat alias internal).

## 2. Siapkan akun
Buat akun melalui **Supabase → Authentication → Users → Add user → Create new user**. Gunakan alamat alias berikut:

- Siswa dengan NISN `0098765432`: `0098765432@siswa.kumpulin.local`
- Guru dengan kode `GURU-01`: `GURU-01@guru.kumpulin.local`

Tentukan kata sandi untuk masing-masing akun. Simpan ID (UUID) user yang dibuat.

Setelah akun dibuat, tambahkan profil melalui SQL Editor. Ganti UUID dan data contoh:

```sql
insert into public.profiles (id, full_name, role, nisn)
values
('UUID-AKUN-GURU', 'Nama Guru', 'teacher', null),
('UUID-AKUN-SISWA', 'Nama Siswa', 'student', '0098765432');
```

Untuk menambah akun lain, buat user Auth lalu tambahkan baris profilnya. Kode guru adalah bagian sebelum `@guru.kumpulin.local`; NISN adalah bagian sebelum `@siswa.kumpulin.local`.

## 3. Konfigurasi lokal
```bash
npm install
cp .env.example .env.local
npm run dev
```

Isi `.env.local` dari **Supabase → Project Settings → API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=SUPABASE_PUBLISHABLE_OR_LEGACY_ANON_KEY
```

Gunakan publishable key (atau legacy anon key), jangan pernah masukkan `service_role` / secret key ke variabel `NEXT_PUBLIC_` atau ke browser.

## 4. Deploy ke Vercel
1. Push folder project ini ke repository GitHub.
2. Import repository di Vercel. Framework preset: **Next.js**.
3. Tambahkan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` pada Environment Variables.
4. Deploy.
5. Untuk Supabase Auth URL Configuration, masukkan URL deployment Vercel ke Site URL dan Redirect URLs.

## Catatan operasional
- Waktu pengumpulan dicatat otomatis oleh database (`submitted_at`).
- Deadline dibandingkan dengan waktu server/database.
- Foto maksimal 10 MB; format JPEG, PNG, WebP, atau HEIC.
- Satu siswa hanya dapat mengumpulkan satu kali untuk satu tugas pada versi ini.
- Bucket foto dibuat public agar tautan foto dapat ditampilkan di dashboard. Jangan unggah dokumen pribadi atau data sensitif.
- Aplikasi ini adalah fondasi siap konfigurasi. Buat akun dan profil siswa/guru terlebih dahulu sebelum login.

## Membuat akun langsung dari aplikasi (versi pembaruan)

Guru yang sudah berhasil login dapat membuka menu **Data siswa** lalu memilih **Tambah akun**. Form ini membuat akun Supabase Auth sekaligus baris `profiles`, sehingga tidak perlu menambahkan akun dan profil satu per satu di dashboard Supabase.

### Konfigurasi tambahan wajib

Di Vercel → Project → Settings → Environment Variables, tambahkan:

- `SUPABASE_SERVICE_ROLE_KEY` = Secret/service_role key dari Supabase → Project Settings → API Keys (jangan memakai publishable/anon key).

Pilih Production, Preview, dan Development, lalu Save dan Redeploy. Variabel ini hanya dipakai di server API dan **tidak boleh** diberi awalan `NEXT_PUBLIC_`, dibagikan, atau dimasukkan ke kode browser.

`NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` tetap seperti sebelumnya.

### Login awal guru

Pembuatan akun dari aplikasi hanya tersedia untuk guru yang sudah login. Untuk bootstrap pertama, buat satu akun guru awal satu kali melalui Supabase Authentication, lalu buat profilnya di `public.profiles` dengan `role='teacher'`, `nisn=NULL`, dan `id` sama dengan UUID akun Auth. Email akun guru harus berbentuk `KODEGURU@guru.kumpulin.local`. Setelah guru pertama dapat login, guru dapat membuat akun siswa/guru berikutnya dari menu Data siswa.

Akun siswa menggunakan email internal otomatis `NISN@siswa.kumpulin.local`; akun guru menggunakan `KODEGURU@guru.kumpulin.local`. Pengguna tetap login di halaman aplikasi menggunakan NISN/kode guru dan kata sandi.
