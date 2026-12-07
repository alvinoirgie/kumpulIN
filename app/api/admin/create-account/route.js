import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      return NextResponse.json({ error: 'Konfigurasi server belum lengkap. Tambahkan SUPABASE_SERVICE_ROLE_KEY di Vercel.' }, { status: 500 });
    }
    const authHeader = request.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) return NextResponse.json({ error: 'Sesi login tidak ditemukan. Silakan login ulang.' }, { status: 401 });

    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: { user }, error: userError } = await admin.auth.getUser(token);
    if (userError || !user) return NextResponse.json({ error: 'Sesi login tidak valid.' }, { status: 401 });
    const { data: actor } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (actor?.role !== 'teacher') return NextResponse.json({ error: 'Hanya guru yang dapat membuat akun.' }, { status: 403 });

    const body = await request.json();
    // Endpoint ini khusus membuat akun siswa dari dashboard guru.
    const role = 'student';
    const full_name = String(body.full_name || '').trim();
    const identity = String(body.identity || '').trim();
    const password = String(body.password || '');
    if (!full_name || !identity || password.length < 8) return NextResponse.json({ error: 'Nama, NISN/kode guru, dan kata sandi minimal 8 karakter wajib diisi.' }, { status: 400 });
    if (role === 'student' && !/^\d[\d.]*$/.test(identity)) return NextResponse.json({ error: 'NISN hanya boleh berisi angka dan titik.' }, { status: 400 });
    const email = `${identity}@${role === 'student' ? 'siswa' : 'guru'}.kumpulin.local`.toLowerCase();
    const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (createError) return NextResponse.json({ error: createError.message }, { status: 400 });
    const { error: profileError } = await admin.from('profiles').insert({
      id: created.user.id,
      full_name,
      role,
      nisn: role === 'student' ? identity : null,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return NextResponse.json({ error: `Akun tidak jadi dibuat: ${profileError.message}` }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: `Akun ${role === 'student' ? 'siswa' : 'guru'} berhasil dibuat.` });
  } catch (error) {
    return NextResponse.json({ error: error.message || 'Terjadi kesalahan pada server.' }, { status: 500 });
  }
}
