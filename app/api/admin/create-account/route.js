import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceKey) {
      return NextResponse.json(
        {
          error:
            "Konfigurasi server belum lengkap. Tambahkan SUPABASE_SERVICE_ROLE_KEY di Vercel.",
        },
        { status: 500 },
      );
    }

    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

    if (!token) {
      return NextResponse.json(
        { error: "Sesi login tidak ditemukan. Silakan login ulang." },
        { status: 401 },
      );
    }

    const admin = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verifikasi akun yang sedang login
    const {
      data: { user },
      error: userError,
    } = await admin.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        { error: "Sesi login tidak valid." },
        { status: 401 },
      );
    }

    // Periksa profil guru berdasarkan ID akun Auth
    const { data: actor, error: profileCheckError } = await admin
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileCheckError) {
      console.error("PROFILE CHECK ERROR:", profileCheckError);

      return NextResponse.json(
        {
          error: "Gagal memeriksa profil guru.",
          detail: profileCheckError.message,
        },
        { status: 500 },
      );
    }

    if (!actor) {
      console.error("PROFILE NOT FOUND FOR AUTH USER:", user.id);

      return NextResponse.json(
        {
          error: "Profil akun login tidak ditemukan.",
          authUserId: user.id,
        },
        { status: 403 },
      );
    }

    if (actor.role !== "teacher") {
      console.error("USER ROLE MISMATCH:", actor);

      return NextResponse.json(
        {
          error: "Role akun bukan teacher.",
          authUserId: user.id,
          detectedRole: actor.role,
        },
        { status: 403 },
      );
    }

    // Endpoint ini khusus membuat akun siswa
    const body = await request.json();

    const role = "student";
    const full_name = String(body.full_name || "").trim();
    const identity = String(body.identity || "").trim();
    const password = String(body.password || "");

    if (!full_name || !identity || password.length < 8) {
      return NextResponse.json(
        {
          error: "Nama, NISN, dan kata sandi minimal 8 karakter wajib diisi.",
        },
        { status: 400 },
      );
    }

    if (!/^\d[\d.]*$/.test(identity)) {
      return NextResponse.json(
        { error: "NISN hanya boleh berisi angka dan titik." },
        { status: 400 },
      );
    }

    const email = `${identity}@siswa.kumpulin.local`.toLowerCase();

    // Buat akun siswa di Supabase Auth
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 400 });
    }

    // Buat profil siswa
    const { error: profileError } = await admin.from("profiles").insert({
      id: created.user.id,
      full_name,
      role,
      nisn: identity,
    });

    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);

      return NextResponse.json(
        {
          error: `Akun tidak jadi dibuat: ${profileError.message}`,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Akun siswa berhasil dibuat.",
    });
  } catch (error) {
    console.error("CREATE STUDENT ACCOUNT ERROR:", error);

    return NextResponse.json(
      {
        error: error.message || "Terjadi kesalahan pada server.",
      },
      { status: 500 },
    );
  }
}
