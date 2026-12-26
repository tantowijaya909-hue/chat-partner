# LINGUORA
Teman ngobrol AI berbasis suara: Bahasa Indonesia menuju Bahasa Inggris.

## Jalankan
    npm ci
    cp .env.example .env
    npm start        # http://localhost:3000
    npm test
Node 20+ (disarankan 22).

## Konfigurasi eksternal
- **Groq (model open-weight, diutamakan bila diisi):** buat kunci di console.groq.com dan isi `GROQ_API_KEY`. Whisper untuk suara ke teks, gpt-oss untuk percakapan, suara browser untuk balasan. Bergiliran, bukan WebRTC; ketuk wajah untuk menyela. Audio dan teks diproses Groq. Kuota gratis dibagi semua pengguna.
- **Tanpa kunci = demo mode:** balasan skrip, suara bawaan browser, pengenalan suara hanya di browser yang mendukung (selain itu ketik). Tidak ada AI, adaptasi bahasa, atau WebRTC.
- **OpenAI:** isi `OPENAI_API_KEY` (berbayar). Server meneruskan SDP ke `/v1/realtime/calls`. [Dokumentasi](https://developers.openai.com/api/docs/guides/realtime-webrtc)
- **Supabase:** buat proyek, jalankan `supabase/migrations/001_init.sql` di SQL Editor, isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY`. Jangan pakai service_role. Tanpa Supabase, data hilang saat restart dan dipakai bersama semua pengunjung: hanya untuk lokal.

## Deployment
Render: Dashboard > New > Blueprint, pilih repo ini (`render.yaml`), lalu isi `GROQ_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
Host Node apa pun dengan HTTPS (wajib untuk mikrofon), mis. Render, Railway, Fly.io. Build `npm ci`, start `npm start`, set env di atas dan `NODE_ENV=production`. Diasumsikan ada satu reverse proxy di depan.

## Unggah ke GitHub
    git init && git add . && git commit -m "LINGUORA v0.1"
    git branch -M main && git remote add origin <URL_REPO> && git push -u origin main

## Struktur
`server/character.js` karakter, humor, pembelajaran; `server/app.js` API; `server/store.js` memori; `public/` UI dan WebRTC.

## Menambah bahasa
Turki, Jepang, Mandarin sudah ada di `LANGS` sebagai eksperimental. Uji dengan penutur asli sebelum dianggap didukung.

## Privasi dan batasan
- Audio dan transkripsi diproses OpenAI. Aplikasi ini tidak menyimpan audio atau transkrip.
- Fakta dan ringkasan disimpan hanya setelah disetujui. Selera humor dan progres dipelajari otomatis selama memori aktif.
- "Hapus semua memori" menghapus fakta dan ringkasan; selera humor punya tombol reset sendiri. Progres belum bisa dihapus dari UI, dan belum ada hapus akun.
- Belum ada refresh token (masuk ulang setelah kedaluwarsa), reset kata sandi, atau CSRF cookie (tidak diperlukan, memakai Bearer token).
- Rate limit per proses; pasang batas biaya di akun OpenAI.
