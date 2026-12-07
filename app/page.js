"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "../lib/supabase";
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileImage,
  FileText,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Upload,
  Users,
  X,
  Image as ImageIcon,
  Menu,
  ArrowUpRight,
  ClipboardList,
} from "lucide-react";

const db = () => createClient();
const fmt = (value) =>
  value
    ? new Date(value).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const deadlineState = (deadline) =>
  new Date(deadline) < new Date() ? "Terlambat" : "Dibuka";

export default function Home() {
  const [session, setSession] = useState(null),
    [profile, setProfile] = useState(null);
  const [role, setRole] = useState("student"),
    [identity, setIdentity] = useState(""),
    [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [page, setPage] = useState("tasks"),
    [tasks, setTasks] = useState([]),
    [submissions, setSubmissions] = useState([]),
    [students, setStudents] = useState([]);
  const [search, setSearch] = useState(""),
    [showCreate, setShowCreate] = useState(false),
    [selected, setSelected] = useState(null),
    [photo, setPhoto] = useState(null),
    [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [deadline, setDeadline] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [showAccount, setShowAccount] = useState(false),
    [accountName, setAccountName] = useState(""),
    [accountIdentity, setAccountIdentity] = useState(""),
    [accountPassword, setAccountPassword] = useState(""),
    [accountBusy, setAccountBusy] = useState(false);

  useEffect(() => {
    const client = db();
    client.auth.getSession().then(({ data }) => {
      if (data.session) {
        setSession(data.session);
        loadProfile(data.session.user.id);
      }
    });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) loadProfile(s.user.id);
      else {
        setProfile(null);
        setTasks([]);
        setSubmissions([]);
      }
    });
    return () => subscription.unsubscribe();
  }, []);
  async function loadProfile(id) {
    const { data, error } = await db()
      .from("profiles")
      .select("*")
      .eq("id", id)
      .single();
    if (error) {
      setError(
        "Profil tidak ditemukan. Pastikan data akun sudah disiapkan guru.",
      );
      return;
    }
    setProfile(data);
  }
  useEffect(() => {
    if (profile) refresh();
  }, [profile]);

  async function refresh() {
    const client = db();
    const { data: t, error: te } = await client
      .from("tasks")
      .select("*, profiles!tasks_teacher_id_fkey(full_name)")
      .order("created_at", { ascending: false });
    if (te) setError(te.message);
    else setTasks(t || []);
    if (profile.role === "student") {
      const { data: s, error: se } = await client
        .from("submissions")
        .select("*, tasks(title,deadline)")
        .eq("student_id", profile.id)
        .order("submitted_at", { ascending: false });
      if (se) setError(se.message);
      else setSubmissions(s || []);
    } else {
      const { data: s, error: se } = await client
        .from("submissions")
        .select(
          "*, tasks(title,deadline), profiles!submissions_student_id_fkey(full_name,nisn)",
        )
        .order("submitted_at", { ascending: false });
      if (se) setError(se.message);
      else setSubmissions(s || []);
      const { data: p } = await client
        .from("profiles")
        .select("id,full_name,nisn")
        .eq("role", "student")
        .order("full_name");
      setStudents(p || []);
    }
  }

  async function login(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const email =
      role === "student"
        ? `${identity.trim()}@siswa.kumpulin.local`
        : `${identity.trim()}@guru.kumpulin.local`;
    const { data, error } = await db().auth.signInWithPassword({
      email,
      password,
    });
    if (error)
      setError(
        "Login gagal. Periksa " +
          (role === "student" ? "NISN" : "kode guru") +
          " dan kata sandi.",
      );
    else {
      setSession(data.session);
      await loadProfile(data.user.id);
    }
    setLoading(false);
  }

  async function createAccount(e) {
    e.preventDefault();
    setAccountBusy(true);
    setError("");
    try {
      const {
        data: { session: currentSession },
      } = await db().auth.getSession();
      const response = await fetch("/api/admin/create-account", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${currentSession?.access_token || ""}`,
        },
        body: JSON.stringify({
          role: "student",
          full_name: accountName,
          identity: accountIdentity,
          password: accountPassword,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal membuat akun.");
      setNotice(result.message);
      setShowAccount(false);
      setAccountName("");
      setAccountIdentity("");
      setAccountPassword("");
      await refresh();
    } catch (err) {
      setError(err.message);
    }
    setAccountBusy(false);
  }

  async function logout() {
    await db().auth.signOut();
    setProfile(null);
    setSession(null);
    setPage("tasks");
    setIdentity("");
    setPassword("");
  }

  async function createTask(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await db()
      .from("tasks")
      .insert({
        title,
        description,
        deadline: new Date(deadline).toISOString(),
        teacher_id: profile.id,
      });
    if (error) setError(error.message);
    else {
      setNotice("Tugas berhasil dibuat.");
      setShowCreate(false);
      setTitle("");
      setDescription("");
      setDeadline("");
      await refresh();
    }
    setLoading(false);
  }

  async function submitTask(e) {
    e.preventDefault();
    if (!photo) return;
    setSubmitting(true);
    setError("");
    const ext = photo.name.split(".").pop().toLowerCase();
    const path = `${profile.id}/${selected.id}/${Date.now()}.${ext}`;
    const client = db();
    const { error: upErr } = await client.storage
      .from("task-photos")
      .upload(path, photo, { contentType: photo.type, upsert: false });
    if (upErr) {
      setError(upErr.message);
      setSubmitting(false);
      return;
    }
    const {
      data: { publicUrl },
    } = client.storage.from("task-photos").getPublicUrl(path);
    const { error: insErr } = await client.from("submissions").insert({
      task_id: selected.id,
      student_id: profile.id,
      photo_url: publicUrl,
      photo_path: path,
    });
    if (insErr) setError(insErr.message);
    else {
      setNotice("Tugas berhasil dikumpulkan.");
      setSelected(null);
      setPhoto(null);
      await refresh();
    }
    setSubmitting(false);
  }

  const ownSubmitted = useMemo(
    () => new Set(submissions.map((s) => s.task_id)),
    [submissions],
  );
  const visibleTasks = tasks.filter((t) =>
    (t.title + " " + (t.description || ""))
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const submittedForTask = (id) => submissions.filter((s) => s.task_id === id);
  const pending = tasks.filter(
    (t) => !ownSubmitted.has(t.id) && new Date(t.deadline) > new Date(),
  );
  const nav = [
    {
      id: "tasks",
      label: profile?.role === "teacher" ? "Daftar tugas" : "Tugas tersedia",
      icon: ClipboardList,
    },
    {
      id: "submissions",
      label:
        profile?.role === "teacher" ? "Rekap pengumpulan" : "Tugas terkumpul",
      icon: CheckCircle2,
    },
    ...(profile?.role === "teacher"
      ? [{ id: "students", label: "Data siswa", icon: Users }]
      : []),
  ];

  if (!profile)
    return (
      <main className="login-wrap">
        <section className="login-brand">
          <div className="brand-lockup">
            <span className="brand-mark">k.</span>
            <span>Kumpul.in</span>
          </div>
          <div className="brand-copy">
            <p className="eyebrow">RUANG KELAS DIGITAL</p>
            <h1>
              Semua tugas,
              <br />
              terkumpul rapi.
            </h1>
            <p>
              Satu tempat untuk membagikan, mengerjakan, dan memantau
              pengumpulan tugas sekolah.
            </p>
          </div>
          <div className="brand-foot">
            Sederhana untuk siswa. Jelas untuk guru.
          </div>
        </section>
        <section className="login-panel">
          <form className="login-card" onSubmit={login}>
            <div className="small-brand">
              <span className="brand-mark">k.</span> Kumpul.in
            </div>
            <p className="eyebrow">SELAMAT DATANG</p>
            <h2>Masuk ke akun</h2>
            <p className="muted">Pilih jenis akun untuk melanjutkan.</p>
            <div className="role-switch">
              <button
                type="button"
                className={role === "student" ? "active" : ""}
                onClick={() => {
                  setRole("student");
                  setIdentity("");
                  setError("");
                }}
              >
                Siswa
              </button>
              <button
                type="button"
                className={role === "teacher" ? "active" : ""}
                onClick={() => {
                  setRole("teacher");
                  setIdentity("");
                  setError("");
                }}
              >
                Guru
              </button>
            </div>
            <label>
              {role === "student"
                ? "Nomor Induk Siswa Nasional (NISN)"
                : "Kode guru"}
            </label>
            <input
              required
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              placeholder={
                role === "student" ? "Masukkan NISN" : "Masukkan kode guru"
              }
              autoComplete="username"
            />
            <label>Kata sandi</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              autoComplete="current-password"
            />
            <button className="primary full" disabled={loading}>
              {loading ? "Memeriksa akun…" : "Masuk"} <ArrowUpRight size={17} />
            </button>
            {error && <p className="error">{error}</p>}
            <p className="login-note">
              Belum memiliki akun? Hubungi guru atau administrator sekolah.
            </p>
          </form>
          <div className="login-bottom">
            © {new Date().getFullYear()} Kumpul.in
          </div>
        </section>
      </main>
    );

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "show" : ""}`}>
        <div className="brand-lockup">
          <span className="brand-mark">k.</span>
          <span>Kumpul.in</span>
        </div>
        <div className="workspace">
          <span className="workspace-dot" />
          <div>
            <b>{profile.role === "teacher" ? "Ruang Guru" : "Ruang Siswa"}</b>
            <small>Pengumpulan tugas</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <p className="nav-caption">MENU UTAMA</p>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              className={page === n.id ? "nav-item selected" : "nav-item"}
              onClick={() => {
                setPage(n.id);
                setMobileNav(false);
              }}
            >
              <n.icon size={18} />
              {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <ShieldCheck size={18} />
            <b>Ruang belajar tertata</b>
            <p>Semua pengumpulan tercatat otomatis.</p>
          </div>
          <button className="profile-row" onClick={logout}>
            <span className="avatar">
              {profile.full_name?.[0]?.toUpperCase() || "U"}
            </span>
            <span className="profile-meta">
              <b>{profile.full_name}</b>
              <small>
                {profile.role === "teacher" ? "Guru" : "Siswa"}
                {profile.nisn ? " · " + profile.nisn : ""}
              </small>
            </span>
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button
            className="mobile-menu"
            onClick={() => setMobileNav(!mobileNav)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            Kumpul.in <span>/</span> {nav.find((n) => n.id === page)?.label}
          </div>
          <div className="top-user">
            <span className="online-dot" /> Sistem aktif{" "}
            <span className="avatar tiny">
              {profile.full_name?.[0]?.toUpperCase()}
            </span>
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                {profile.role === "teacher"
                  ? "PENGELOLAAN KELAS"
                  : "AKTIVITAS BELAJAR"}
              </p>
              <h1>
                {page === "tasks"
                  ? profile.role === "teacher"
                    ? "Daftar tugas"
                    : "Tugas untukmu"
                  : page === "submissions"
                    ? profile.role === "teacher"
                      ? "Rekap pengumpulan"
                      : "Tugas terkumpul"
                    : "Data siswa"}
              </h1>
              <p className="muted">
                {page === "tasks"
                  ? profile.role === "teacher"
                    ? "Buat tugas dan pantau pengumpulan dari siswa."
                    : "Kerjakan tugas, lalu kumpulkan foto hasil pekerjaanmu."
                  : "Pantau aktivitas pengumpulan tugas dengan lebih mudah."}
              </p>
            </div>
            {profile.role === "teacher" && page === "tasks" && (
              <button className="primary" onClick={() => setShowCreate(true)}>
                <Plus size={17} /> Buat tugas
              </button>
            )}
          </div>

          {notice && (
            <div className="notice">
              <CheckCircle2 size={17} />
              {notice}
              <button onClick={() => setNotice("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {error && (
            <div className="error-banner">
              {error}
              <button onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {page === "tasks" && (
            <>
              <div className="toolbar">
                <div className="searchbox">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari tugas…"
                  />
                </div>
                <span className="result-count">
                  {visibleTasks.length} tugas
                </span>
              </div>
              {visibleTasks.length === 0 ? (
                <Empty
                  title="Belum ada tugas"
                  text={
                    profile.role === "teacher"
                      ? "Buat tugas pertama untuk mulai menggunakan Kumpul.in."
                      : "Belum ada tugas yang dibagikan oleh guru."
                  }
                />
              ) : (
                <div className="task-list">
                  {visibleTasks.map((t) => {
                    const done = ownSubmitted.has(t.id);
                    const mine = submissions.find((s) => s.task_id === t.id);
                    return (
                      <article className="task-row" key={t.id}>
                        <div className="task-icon">
                          <FileText size={20} />
                        </div>
                        <div className="task-main">
                          <div className="task-title-line">
                            <h3>{t.title}</h3>
                            <span
                              className={`status ${done ? "done" : deadlineState(t.deadline) === "Terlambat" ? "late" : "open"}`}
                            >
                              {done
                                ? "Sudah dikumpulkan"
                                : deadlineState(t.deadline) === "Terlambat"
                                  ? "Deadline lewat"
                                  : "Belum dikumpulkan"}
                            </span>
                          </div>
                          <p>
                            {t.description || "Tidak ada deskripsi tambahan."}
                          </p>
                          <div className="task-meta">
                            <span>
                              <CalendarDays size={14} /> Deadline{" "}
                              {fmt(t.deadline)}
                            </span>
                            {profile.role === "student" && (
                              <span>
                                <Clock3 size={14} />
                                {done
                                  ? "Dikumpulkan " + fmt(mine?.submitted_at)
                                  : "Dibagikan " + fmt(t.created_at)}
                              </span>
                            )}
                            {profile.role === "teacher" && (
                              <span>
                                <Users size={14} />
                                {submittedForTask(t.id).length} siswa
                                mengumpulkan
                              </span>
                            )}
                          </div>
                        </div>
                        {profile.role === "student" &&
                          !done &&
                          new Date(t.deadline) > new Date() && (
                            <button
                              className="secondary"
                              onClick={() => {
                                setSelected(t);
                                setPhoto(null);
                              }}
                            >
                              Kerjakan <ArrowUpRight size={16} />
                            </button>
                          )}
                        {profile.role === "teacher" && (
                          <button
                            className="icon-button"
                            title="Lihat pengumpulan"
                            onClick={() => {
                              setPage("submissions");
                              setSearch(t.title);
                            }}
                          >
                            <ArrowUpRight size={18} />
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {page === "submissions" && (
            <>
              <div className="toolbar">
                <div className="searchbox">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      profile.role === "teacher"
                        ? "Cari nama siswa atau tugas…"
                        : "Cari tugas…"
                    }
                  />
                </div>
                <span className="result-count">
                  {submissions.length} pengumpulan
                </span>
              </div>
              {profile.role === "student" ? (
                <div className="task-list">
                  {submissions
                    .filter((s) =>
                      (s.tasks?.title || "")
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((s) => (
                      <article className="task-row" key={s.id}>
                        <div className="task-icon success-icon">
                          <Check size={20} />
                        </div>
                        <div className="task-main">
                          <h3>{s.tasks?.title}</h3>
                          <p>Tugas berhasil dikumpulkan.</p>
                          <div className="task-meta">
                            <span>
                              <Clock3 size={14} /> {fmt(s.submitted_at)}
                            </span>
                            <span className="status done">Terkumpul</span>
                          </div>
                        </div>
                        <button
                          className="secondary"
                          onClick={() =>
                            setSelected({
                              title: s.tasks?.title,
                              photo_url: s.photo_url,
                              readOnly: true,
                            })
                          }
                        >
                          Lihat foto <ArrowUpRight size={16} />
                        </button>
                      </article>
                    ))}
                  {submissions.length === 0 && (
                    <Empty
                      title="Belum ada tugas terkumpul"
                      text="Tugas yang kamu kumpulkan akan muncul di halaman ini."
                    />
                  )}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Nama siswa</th>
                        <th>NISN</th>
                        <th>Nama tugas</th>
                        <th>Tanggal & waktu</th>
                        <th>Status</th>
                        <th>Foto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions
                        .filter((s) =>
                          `${s.profiles?.full_name || ""} ${s.profiles?.nisn || ""} ${s.tasks?.title || ""}`
                            .toLowerCase()
                            .includes(search.toLowerCase()),
                        )
                        .map((s) => (
                          <tr key={s.id}>
                            <td className="person-cell">
                              <span className="avatar tiny">
                                {s.profiles?.full_name?.[0] || "S"}
                              </span>
                              <b>{s.profiles?.full_name || "—"}</b>
                            </td>
                            <td>{s.profiles?.nisn || "—"}</td>
                            <td>{s.tasks?.title || "—"}</td>
                            <td>{fmt(s.submitted_at)}</td>
                            <td>
                              <span className="status done">Terkumpul</span>
                            </td>
                            <td>
                              <button
                                className="text-action"
                                onClick={() =>
                                  setSelected({
                                    title: s.tasks?.title,
                                    photo_url: s.photo_url,
                                    student: s.profiles?.full_name,
                                    readOnly: true,
                                  })
                                }
                              >
                                Lihat foto <ArrowUpRight size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  {submissions.length === 0 && (
                    <Empty
                      title="Belum ada pengumpulan"
                      text="Data pengumpulan siswa akan tampil di sini."
                    />
                  )}
                </div>
              )}
            </>
          )}

          {page === "students" && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama siswa</th>
                    <th>NISN</th>
                    <th>Tugas dikumpulkan</th>
                    <th>Belum dikumpulkan</th>
                    <th>Total tugas</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((st) => {
                    const count = submissions.filter(
                      (s) => s.student_id === st.id,
                    ).length;
                    return (
                      <tr key={st.id}>
                        <td className="person-cell">
                          <span className="avatar tiny">
                            {st.full_name?.[0]}
                          </span>
                          <b>{st.full_name}</b>
                        </td>
                        <td>{st.nisn}</td>
                        <td>
                          <span className="status done">{count}</span>
                        </td>
                        <td>{Math.max(tasks.length - count, 0)}</td>
                        <td>{tasks.length}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {students.length === 0 && (
                <Empty
                  title="Data siswa belum tersedia"
                  text="Akun siswa yang terdaftar akan muncul di sini."
                />
              )}
            </div>
          )}
        </div>
      </main>

      {profile.role === "teacher" && page === "students" && (
        <button
          className="add-student-fab"
          onClick={() => {
            setError("");
            setShowAccount(true);
          }}
        >
          <Plus size={18} /> Tambah akun siswa
        </button>
      )}

      {showAccount && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowAccount(false);
          }}
        >
          <form className="modal" onSubmit={createAccount}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">AKUN SISWA BARU</p>
                <h2>Tambah akun siswa</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowAccount(false)}
              >
                <X />
              </button>
            </div>
            <label>Nama lengkap siswa</label>
            <input
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Masukkan nama lengkap"
            />
            <label>NISN</label>
            <input
              required
              inputMode="numeric"
              value={accountIdentity}
              onChange={(e) => setAccountIdentity(e.target.value)}
              placeholder="Contoh: 25.013307"
            />
            <label>Kata sandi (minimal 8 karakter)</label>
            <input
              required
              minLength={8}
              type="password"
              value={accountPassword}
              onChange={(e) => setAccountPassword(e.target.value)}
              placeholder="Buat kata sandi untuk siswa"
            />
            <p className="muted">
              Akun login siswa akan langsung dibuat. Berikan NISN dan kata sandi
              ini kepada siswa.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setShowAccount(false)}
              >
                Batal
              </button>
              <button className="primary" disabled={accountBusy}>
                {accountBusy ? "Membuat akun…" : "Simpan akun siswa"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showCreate && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowCreate(false);
          }}
        >
          <form className="modal" onSubmit={createTask}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">TUGAS BARU</p>
                <h2>Buat tugas</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowCreate(false)}
              >
                <X />
              </button>
            </div>
            <label>Nama tugas</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Latihan Persamaan Linear"
            />
            <label>Deskripsi / instruksi</label>
            <textarea
              rows="4"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tuliskan instruksi pengerjaan tugas…"
            />
            <label>Batas pengumpulan</label>
            <input
              required
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              min={new Date().toISOString().slice(0, 16)}
            />
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setShowCreate(false)}
              >
                Batal
              </button>
              <button className="primary" disabled={loading}>
                {loading ? "Menyimpan…" : "Terbitkan tugas"}
              </button>
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <form className="modal" onSubmit={submitTask}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">
                  {selected.readOnly
                    ? "DETAIL PENGUMPULAN"
                    : "PENGUMPULAN TUGAS"}
                </p>
                <h2>{selected.title}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
            </div>
            {selected.readOnly ? (
              <>
                {selected.student && (
                  <p className="muted">Dikumpulkan oleh {selected.student}</p>
                )}
                <img
                  className="submission-preview"
                  src={selected.photo_url}
                  alt="Foto tugas yang dikumpulkan"
                />
              </>
            ) : (
              <>
                <p className="muted">
                  Foto harus jelas dan memperlihatkan hasil pekerjaan di buku.
                </p>
                <label className="upload-area">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                  />
                  {photo ? (
                    <>
                      <FileImage size={28} />
                      <b>{photo.name}</b>
                      <small>Foto siap dikumpulkan</small>
                    </>
                  ) : (
                    <>
                      <Upload size={28} />
                      <b>Pilih atau ambil foto tugas</b>
                      <small>Format JPG, PNG, atau HEIC</small>
                    </>
                  )}
                </label>
                {photo && (
                  <img
                    className="submission-preview"
                    src={URL.createObjectURL(photo)}
                    alt="Pratinjau foto tugas"
                  />
                )}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setSelected(null)}
                  >
                    Batal
                  </button>
                  <button className="primary" disabled={!photo || submitting}>
                    {submitting ? "Mengirim…" : "Kumpulkan tugas"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

function Empty({ title, text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <ClipboardList size={23} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
