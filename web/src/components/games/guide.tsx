'use client';
// ================================================================
// guide.tsx — Panduan "Cara main" tiap permainan: tombol + modal, terbuka otomatis saat pertama kali memainkan game itu.
// ================================================================
import { useEffect, useState } from 'react';
import { Button, Modal } from '@/components/ui';
import { GameLogo } from '@/components/game-logos';
import { useStoredValue } from '@/lib/hooks';

interface Guide {
  title: string;
  goal: string;
  steps: [string, string][]; // [judul langkah, penjelasan]
  tips: string[];
}

export const GUIDES: Record<string, Guide> = {
  monopoly: {
    title: 'Juragan Nusantara',
    goal: 'Jadilah pemain terkaya: beli kota, bangun rumah & hotel, tagih sewa sampai lawan bangkrut.',
    steps: [
      ['Lempar dadu', 'Pionmu maju sesuai jumlah dua dadu. Dadu kembar = lempar lagi (3× kembar berturut-turut = masuk penjara).'],
      ['Beli atau lelang', 'Mendarat di petak tak bertuan → beli seharga tertera, atau tolak dan petak dilelang ke semua pemain.'],
      ['Tagih sewa', 'Lawan yang mendarat di petakmu membayar sewa. Punya semua kota satu warna = sewa dasar 2×.'],
      ['Bangun', 'Di tab Asetku: punya satu warna lengkap → bangun rumah (maks 4, lalu hotel). Bangun merata antar kota.'],
      ['Kartu & petak khusus', 'Peluang / Dana Umum memberi kejutan. Pajak dibayar ke bank. Lewat START = terima gaji.'],
      ['Uang menipis?', 'Jual bangunan atau gadaikan properti di Asetku. Tidak bisa membayar = bangkrut & keluar.'],
    ],
    tips: [
      'Klik petak di papan untuk melihat harga & sewa.',
      'Tawarkan tukar properti ke pemain lain untuk melengkapi warna.',
      'Semua tombol aksi ada di pop-up di papan (ketuk judulnya untuk menyembunyikan). Panel samping: Asetku & Log.',
      'Tombol tampilan berganti 3D → 2D → Isometrik. Tombol 🎲 memilih skin dadu (Sakura, Berlian, …) — pemain lain ikut melihat efeknya.',
      'Tema peta (Es, Hutan, Kota, Hujan) dipilih saat membuat room. Tombol 🔊 menyalakan/mematikan suara angka dadu.',
    ],
  },
  ludo: {
    title: 'Ludo',
    goal: 'Bawa keempat pionmu keliling papan dan masuk ke rumah di tengah lebih dulu.',
    steps: [
      ['Keluarkan pion', 'Pion di kandang hanya bisa keluar bila dadu 6.'],
      ['Jalankan pion', 'Setelah melempar, pion yang bisa bergerak menyala — klik salah satunya.'],
      ['Makan lawan', 'Mendarat tepat di pion lawan → pion lawan kembali ke kandang. Petak bintang ★ aman.'],
      ['Bonus', 'Dadu 6, memakan lawan, atau masuk rumah = lempar lagi.'],
      ['Masuk rumah', 'Setelah satu putaran, pion masuk jalur warnamu dan harus pas tiba di tengah.'],
    ],
    tips: ['Tiga kali 6 berturut-turut = giliran hangus.', 'Jangan biarkan pion sendirian di depan lawan.'],
  },
  snakes: {
    title: 'Ular Tangga',
    goal: 'Jadilah yang pertama tiba tepat di petak 100.',
    steps: [
      ['Lempar dadu', 'Pion maju sebanyak angka dadu, berzig-zag dari petak 1.'],
      ['Tangga', 'Berhenti di kaki tangga → naik ke ujungnya.'],
      ['Ular', 'Berhenti di kepala ular → turun ke ekornya.'],
      ['Harus pas', 'Lebih dari 100 → memantul mundur sisanya. Dadu 6 = lempar lagi.'],
    ],
    tips: [],
  },
  poker: {
    title: "Poker Texas Hold'em",
    goal: 'Kumpulkan semua chip lawan. Tangan terbaik = 5 kartu terbaik dari 2 kartumu + 5 kartu bersama.',
    steps: [
      ['Blind', 'Tiap tangan dua pemain setelah dealer (D) memasang taruhan wajib: small blind & big blind.'],
      ['Pre-flop', 'Kamu dapat 2 kartu tertutup. Ronde taruhan pertama dimulai.'],
      ['Flop · Turn · River', 'Kartu bersama dibuka 3, lalu 1, lalu 1 — masing-masing diikuti ronde taruhan.'],
      ['Pilihanmu', 'Fold (menyerah tangan ini) · Check (lewat bila tak ada taruhan) · Call (samakan taruhan) · Raise (naikkan) · All-in (semua chip).'],
      ['Showdown', 'Pemain yang tersisa membuka kartu; tangan terkuat mengambil pot. Semua fold = pemain terakhir menang tanpa buka kartu.'],
    ],
    tips: [
      'Urutan tangan (lemah → kuat): Kartu Tinggi, Sepasang, Dua Pasang, Tris, Lurus, Warna, Full House, Kuartet, Straight Flush, Royal Flush.',
      'Label "Tanganmu" di bawah kartu menunjukkan kekuatan tanganmu saat ini.',
      'All-in dengan chip lebih sedikit tetap bisa menang pot sebesar taruhanmu (side pot).',
    ],
  },
  kilat: {
    title: 'Kartu Kilat',
    goal: 'Habiskan kartu di tanganmu lebih dulu. Pemenang babak mendapat poin dari kartu lawan; pertama mencapai target (bawaan 500) juara.',
    steps: [
      ['Bandar & bagi kartu', 'Babak pertama tiap pemain menarik 1 kartu — angka tertinggi jadi bandar. Tiap pemain dapat 7 kartu, kartu teratas dek dibuka. Bandar bergeser searah jarum jam tiap babak.'],
      ['Cocokkan', 'Di giliranmu mainkan 1 kartu yang sama WARNA atau sama ANGKA/SIMBOL dengan kartu teratas, atau kartu bebas (Pilih Warna / +4).'],
      ['Tidak bisa main?', 'Ambil 1 kartu dari dek. Bila cocok boleh langsung dimainkan, kalau tidak giliran lewat. (Boleh juga mengambil walau punya kartu yang cocok.)'],
      ['Kartu aksi', 'Lewati: pemain berikutnya kehilangan giliran · Balik: arah berbalik (2 pemain = Lewati) · +2: pemain berikutnya ambil 2 & dilewati · Pilih Warna: tentukan warna berikutnya · +4: pilih warna, pemain berikutnya ambil 4 & dilewati.'],
      ['Tantangan +4', '+4 hanya sah bila kamu tidak punya kartu sewarna kartu teratas. Pemain berikutnya boleh menantang: terbukti curang → pemain +4 ambil 4; tidak terbukti → penantang ambil 6 & dilewati.'],
      ['Kilat!', 'Saat sisa 1 kartu, tekan Kilat! (boleh sebelum memainkan kartu kedua terakhir). Lupa dan ditangkap pemain lain (tombol Tangkap!) sebelum pemain berikutnya bergerak → ambil 2 kartu.'],
      ['Skor', 'Kartu habis → babak selesai. Pemenang dapat poin kartu lawan: angka = nilainya, Lewati/Balik/+2 = 20, Pilih Warna/+4 = 50. Kartu terakhir +2/+4 tetap membuat pemain berikutnya mengambil kartu.'],
    ],
    tips: [
      'Kartu pembuka: +4 dikocok ulang · Pilih Warna → pemain kiri bandar memilih warna · Lewati/+2 → pemain kiri bandar dilewati (+2: ambil 2) · Balik → bandar main duluan, arah berbalik.',
      '+2 dan +4 tidak bisa ditumpuk — pemain yang terkena langsung mengambil kartu dan dilewati.',
      'Simpan kartu bebas untuk saat darurat, dan buang kartu angka besar lebih dulu agar poin lawan kecil bila kalah.',
    ],
  },
  mahjong4: {
    title: 'Mahjong 13 Ubin (Thirteen-Tile)',
    goal: 'Susun 14 ubin menjadi 4 set + 1 pasang (atau 7 pasang / tiga belas yatim) sebelum lawan. 144 ubin termasuk 8 bunga.',
    steps: [
      ['1. Tentukan angin', 'Semua pemain melempar 2 dadu. Tertinggi = Timur (bandar), lalu Selatan, Barat, Utara searah jarum jam.'],
      ['2. Bongkar tembok', 'Bandar melempar dadu lagi: jumlahnya menentukan tembok siapa dan tumpukan ke berapa yang dibongkar.'],
      ['3. Bagi ubin', 'Mulai bandar, searah jarum jam, tiap pemain mengambil 4 ubin × 3 putaran (12). Lalu 1 ubin untuk 3 pemain dan 2 untuk bandar (13 vs 14).'],
      ['4. Bunga', 'Ubin bunga 梅蘭菊竹 / musim 春夏秋冬 langsung dibuka di sampingmu dan diganti ubin dari belakang tembok. Bunga sesuai anginmu = bonus fan.'],
      ['5. Ambil & buang', 'Bandar membuang dulu. Sesudah tiap buangan ada jeda 2 detik, lalu pemain berikutnya mengambil 1 ubin dan membuang 1 (klik ubin, klik lagi untuk buang).'],
      ['6. Klaim buangan', 'PONG 碰 (punya 2 sama, siapa saja) · KONG 杠 (punya 3 sama, ambil ubin pengganti) · CHI 吃 (urutan 3, hanya dari buangan pemain sebelummu) · MENANG. Prioritas: Menang > Pong/Kong > Chi.'],
      ['7. Kong sendiri', 'Punya 4 ubin sama → kong tertutup. Punya pong + ubin ke-4 → kong tambahan, tapi lawan yang menunggu ubin itu boleh MERAMPOK-nya untuk menang.'],
      ['8. Menang & bandar', 'Skor = fan (maks 13) × 8 poin; ambil sendiri dibayar semua lawan, dari buangan dibayar pembuang ×3. Bandar menang / seri → bandar tetap; selain itu bandar pindah, dan angin putaran naik setelah semua pernah jadi bandar.'],
    ],
    tips: [
      'Set = PUNG (3 ubin sama) atau URUT (3 angka berurutan satu jenis, mis. 3-4-5 bambu). Pasang = 2 ubin sama.',
      'Fan besar: satu warna murni 7, semua kehormatan 10, tiga naga besar 8 / kecil 5, empat angin besar 13 / kecil 10, tiga belas yatim 13, menang langit/bumi 13, semua pung 3, tujuh pasang 4.',
      'Fan kecil (+1): ambil sendiri, tangan tertutup, semua urut, pung naga / angin sendiri / angin putaran, kong, tanpa bunga, bunga sendiri, menang dari ubin pengganti / ubin terakhir, rampok kong.',
      'Seret ubin di rak untuk menyusun set, atau tekan Urutkan. Tombol klaim muncul otomatis bila kamu bisa mengklaim — diam = lewat.',
    ],
  },
  catur: {
    title: 'Catur',
    goal: 'Skakmat raja lawan: raja diserang (skak) dan tidak ada langkah sah untuk menyelamatkannya.',
    steps: [
      ['Mulai', 'Putih (pemain pertama) jalan duluan, lalu bergantian. Klik bidakmu, petak tujuan sah menyala, klik tujuan.'],
      ['Gerak bidak', 'Raja 1 petak ke segala arah · Ratu lurus & miring sejauhnya · Benteng lurus · Gajah miring · Kuda bentuk L (boleh melompat) · Pion maju 1 (2 dari posisi awal), makan miring.'],
      ['Rokade', 'Raja bergeser 2 petak ke arah benteng dan benteng melompatinya. Syarat: raja & benteng belum pernah bergerak, jalur kosong, raja tidak sedang diskak dan tidak melewati petak yang diserang.'],
      ['En passant', 'Pion lawan maju 2 petak dan mendarat di samping pionmu → langsung di langkah berikutnya kamu boleh memakannya seolah ia maju 1 petak.'],
      ['Promosi', 'Pion yang mencapai baris terakhir berubah jadi Ratu, Benteng, Gajah, atau Kuda (pilih).'],
      ['Remis', 'Pat (tidak ada langkah sah tapi tidak diskak), posisi sama 3 kali, 50 langkah tanpa makan / gerak pion, materi tidak cukup, atau tawaran remis diterima.'],
      ['Jam catur', 'Bila room memakai batas waktu, jam pihak yang jalan terus berkurang (+ tambahan detik tiap melangkah). Waktu habis = kalah, kecuali lawan tinggal raja / satu kuda / satu gajah (remis).'],
      ['Mode turnamen', 'Seri 3/5/7 game: warna bertukar tiap game, menang = 1 poin, remis = ½. Juara = poin terbanyak; seri berhenti begitu skor tak terkejar. Tekan "Game berikutnya" setelah satu game selesai.'],
    ],
    tips: [
      'Langkah yang membuat rajamu sendiri diskak tidak sah — papan hanya menyalakan langkah yang sah.',
      'Nilai bidak kira-kira: Pion 1, Kuda 3, Gajah 3, Benteng 5, Ratu 9. Angka +N di daftar pemain = keunggulan materi.',
      'Kuasai tengah papan, keluarkan kuda & gajah lebih dulu, lalu rokade agar raja aman.',
    ],
  },
  connect4: {
    title: 'Empat Sejajar',
    goal: 'Susun 4 koin warnamu berderet — mendatar, tegak, atau diagonal.',
    steps: [
      ['Pilih kolom', 'Klik kolom; koin jatuh ke baris terbawah yang kosong.'],
      ['Bergantian', 'Pemain bergiliran menjatuhkan koin.'],
      ['Menang', 'Empat berderet pertama menang. Papan penuh tanpa deret = seri.'],
    ],
    tips: ['Kuasai kolom tengah dan hadang deret 3 lawan.'],
  },
  tictactoe: {
    title: 'XOX',
    goal: 'Buat 3 tanda berderet di papan 3×3.',
    steps: [
      ['Pilih kotak', 'Klik kotak kosong untuk menaruh tanda ✕ / ◯.'],
      ['Menang', 'Tiga berderet mendatar, tegak, atau diagonal menang. Penuh = seri.'],
    ],
    tips: [],
  },
  mahjong: {
    title: 'Mahjong Solitaire',
    goal: 'Bersihkan papan dengan memasangkan ubin yang sama.',
    steps: [
      ['Ubin bebas', 'Ubin bisa diambil bila tidak tertindih dan sisi kiri ATAU kanannya kosong (ubin terkunci tampak lebih gelap).'],
      ['Pasangkan', 'Klik dua ubin bebas yang sama. Bunga cocok dengan bunga apa pun, musim dengan musim.'],
      ['Buntu?', 'Petunjuk menyorot pasangan (−20), Kocok mengacak ulang (−50), Batal mengembalikan langkah.'],
    ],
    tips: ['Pasangan beruntun < 3,5 detik = combo. Selesai cepat = bonus waktu.'],
  },
  diner: {
    title: 'Warung Sibuk',
    goal: 'Lewati 5 hari kerja: tiap shift 2½ menit, capai target skor hari itu untuk lanjut (target ahli = ⭐⭐⭐).',
    steps: [
      ['Dudukkan', 'Seret rombongan dari antrean ke meja yang muat (meja 2 atau 4 kursi), atau klik meja kosong bercahaya hijau. Kursi sewarna baju rombongan = bonus 🎨.'],
      ['Catat pesanan', 'Tamu mengangkat ✋ → klik mejanya.'],
      ['Ke dapur', 'Klik 🧾 nota di dapur; koki memasak.'],
      ['Antar', 'Piring siap (bernomor meja) → klik piring lalu klik meja itu.'],
      ['Bayar & bersih', 'Tamu 💰 → klik untuk menerima bayaran; meja 🍽️ → klik untuk membersihkan.'],
    ],
    tips: [
      'Klik beberapa tugas sekaligus — pelayan mengerjakannya berurutan.',
      'Aksi sejenis beruntun = combo. ♥ habis = tamu pergi (−20). Tip = sisa ♥ × jumlah tamu.',
      '⏰ Tamu buru-buru: ♥ cepat habis tapi tip besar · 🍵 Tamu santai: sabar tapi makan lama.',
    ],
  },
  xoxduel: {
    title: 'XOX Duel',
    goal: 'Buat garis tandamu sendiri (mendatar, tegak, atau miring) lebih dulu. Menangkan ronde terbanyak (terbaik dari 3 atau 5).',
    steps: [
      ['Pilih lawan & papan', 'Lawan komputer (Mudah – Ekstrem) atau 2 pemain bergantian di satu layar. Papan 3×3 klasik, 5×5 (perlu 4 sejajar), atau Tiga tanda.'],
      ['Isi kotak', 'Klik / ketuk kotak kosong. X dan O bergantian; yang jalan pertama bergantian tiap ronde.'],
      ['Mode Tiga tanda', 'Tiap pemain hanya punya 3 tanda. Saat menaruh tanda ke-4, tanda tertuamu (yang ditandai pudar) hilang — tidak pernah seri.'],
      ['Ronde selesai', 'Garis kemenangan ditandai ★. Papan penuh tanpa garis = seri.'],
    ],
    tips: ['Komputer Sulit ke atas di 3×3 tidak pernah kalah — target realistisnya seri.', 'Diam 5 menit → bot melanjutkan permainanmu.'],
  },
  memori: {
    title: 'Kartu Memori',
    goal: 'Temukan semua pasangan kartu bergambar sama dengan langkah dan waktu sesedikit mungkin.',
    steps: [
      ['Buka dua kartu', 'Klik dua kartu tertutup. Sama → tetap terbuka. Beda → tertutup lagi setelah sebentar; ingat letaknya!'],
      ['Mode', 'Sendiri (kejar rekor langkah & waktu), 2 pemain, atau lawan komputer. Menemukan pasangan = boleh membuka lagi.'],
      ['Bintang', 'Selesai dengan langkah sedikit → bintang lebih banyak. Rekor disimpan per ukuran papan.'],
    ],
    tips: ['Buka kartu baru dulu, baru tebak pasangannya dari ingatan.', 'Komputer Mudah sering lupa, Ekstrem ingat semua kartu yang pernah terbuka.'],
  },
  roda: {
    title: 'Roda Undian',
    goal: 'Undian acak yang adil: tulis daftar nama/hadiah, putar roda, pemenang ditunjuk jarum di atas.',
    steps: [
      ['Isi daftar', 'Satu entri per baris (2–100). Format lengkap: Nama, bobot, #warna, stok — bobot lebih besar = peluang lebih besar. Bisa impor file .txt / .csv.'],
      ['Putar', 'Tekan Putar. Hasil ditentukan acak aman (crypto) lalu roda berhenti tepat di irisan pemenang.'],
      ['Setelah menang', 'Pilih: biarkan pemenang, hapus dari daftar, atau kurangi stoknya.'],
      ['Riwayat', 'Semua hasil tersimpan; unduh sebagai CSV. Lihat peluang tiap entri di daftar peluang.'],
    ],
    tips: ['Daftar bisa disimpan dengan nama dan dibuka lagi kapan saja.'],
  },
  ular: {
    title: 'Ular Rakus',
    goal: 'Makan sebanyak mungkin makanan tanpa menabrak dinding atau tubuh sendiri.',
    steps: [
      ['Arahkan', 'Panah atau W A S D, geser (swipe) di layar, atau tombol arah di HP. Tidak bisa berbalik 180°.'],
      ['Makan', 'Makanan = +10 dan ular memanjang serta makin cepat. Tiap 5 makanan muncul bonus (+50) selama 5 detik.'],
      ['Dinding', 'Pilih Dinding mematikan atau Tembus dinding (keluar di sisi seberang).'],
    ],
    tips: ['Spasi = jeda.', 'Gerak di sepanjang tepi agar tengah tetap lega saat ular panjang.'],
  },
  jalak: {
    title: 'Kepak Jalak',
    goal: 'Terbangkan burung melewati celah pipa sebanyak mungkin.',
    steps: [
      ['Kepak', 'Ketuk layar, klik, Spasi, Panah atas, atau Enter → burung melompat naik. Lepas → jatuh karena gravitasi.'],
      ['Lewati pipa', 'Tiap pipa yang dilewati = 1 poin. Celah makin sempit setiap 5 poin.'],
      ['Jatuh', 'Menyentuh pipa atau tanah = selesai. Medali: perunggu 10, perak 20, emas 30, platina 40.'],
    ],
    tips: ['Kepak kecil-kecil berirama, jangan menekan beruntun.'],
  },
  komodo: {
    title: 'Komodo Lari',
    goal: 'Berlari sejauh mungkin, hindari kaktus dan burung. Kecepatan terus naik.',
    steps: [
      ['Lompat', 'Spasi / Panah atas / ketuk tombol Lompat. Ditekan sesaat sebelum mendarat tetap dihitung.'],
      ['Tunduk', 'Tahan Panah bawah / tombol Tunduk untuk lewat di bawah burung. Saat di udara = jatuh lebih cepat.'],
      ['Skor', 'Jarak tempuh. Siang dan malam berganti tiap 700 poin.'],
    ],
    tips: ['Burung terbang rendah harus dilompati, burung tinggi cukup ditunduki.'],
  },
  kuis: {
    title: 'Kuis Pintar',
    goal: 'Jawab soal pilihan ganda secepat dan setepat mungkin.',
    steps: [
      ['Pilih soal', 'Kategori, tingkat (Mudah / Sedang / Sulit / Campur), dan mode 10 soal atau Bertahan hidup (salah sekali selesai).'],
      ['Jawab', 'Klik salah satu dari 4 jawaban. Waktu 15 detik per soal.'],
      ['Skor', 'Benar = 500 + bonus sisa waktu (maks 1000). Benar 3× beruntun atau lebih = +100 per soal.'],
      ['Bantuan', 'Masing-masing sekali: 50:50 (hapus dua jawaban salah), +10 detik, Lewati.'],
    ],
    tips: ['Setiap soal menampilkan penjelasan setelah dijawab.', 'Di akhir ada ulasan semua soal.'],
  },
  ketik: {
    title: 'Uji Ketik',
    goal: 'Ketik kata yang tampil secepat dan seakurat mungkin. Hasil: kata per menit (WPM) dan akurasi.',
    steps: [
      ['Mulai mengetik', 'Waktu berjalan saat huruf pertama diketik. Huruf benar putih, salah merah, kelebihan huruf merah tua.'],
      ['Spasi', 'Pindah ke kata berikutnya. Backspace bisa kembali ke kata sebelumnya hanya jika kata itu salah.'],
      ['Mode', 'Waktu (15/30/60/120 detik) atau Jumlah kata. Bahasa Indonesia / Inggris, opsional tanda baca & angka.'],
      ['Hasil', 'WPM = karakter benar ÷ 5 per menit. Grafik kecepatan per detik dan rekor per mode.'],
    ],
    tips: ['Tab lalu Enter = ulangi. Esc = berhenti.', 'Kejar akurasi dulu, kecepatan menyusul.'],
  },
  bata: {
    title: 'Pecah Bata',
    goal: 'Pantulkan bola dengan papan untuk memecahkan semua bata.',
    steps: [
      ['Gerakkan papan', 'Mouse, geser jari, atau Panah kiri/kanan. Spasi / ketuk = luncurkan bola.'],
      ['Arah pantul', 'Bola mengenai ujung papan → memantul lebih miring; tengah papan → lurus ke atas.'],
      ['Bata', 'Bata biasa pecah sekali kena, bata kuat (berbingkai putih) perlu dua kali dan retak dulu, bata baja abu-abu tidak bisa pecah.'],
      ['Bonus jatuh', 'Tangkap: ↔ papan lebar, ×3 tiga bola, 🐢 bola lambat, ♥ nyawa tambahan (maks 5).'],
    ],
    tips: ['3 nyawa. Bola makin cepat tiap 10 bata pecah.'],
  },
  tebak: {
    title: 'Tebak Kata',
    goal: 'Tebak kata 5 huruf dalam 6 kali. Satu kata harian yang sama untuk semua orang (berganti 00.00 WIB).',
    steps: [
      ['Ketik tebakan', 'Kata 5 huruf yang ada di kamus, lalu Enter.'],
      ['Baca warna', '🟩 huruf benar & posisi benar · 🟨 huruf ada tapi posisi salah · ⬜ huruf tidak ada. Huruf kembar dihitung sesuai jumlahnya di jawaban.'],
      ['Mode sulit', 'Petunjuk hijau & kuning wajib dipakai di tebakan berikutnya. Hanya bisa diaktifkan sebelum tebakan pertama.'],
      ['Mode lain', 'Latihan (kata acak tanpa batas) dan Arsip (main kata hari sebelumnya).'],
    ],
    tips: ['Mode buta warna mengganti hijau/kuning dengan oranye/biru.', 'Bagikan hasil tanpa membocorkan jawaban.'],
  },
  tebaken: {
    title: 'Tebak Kata (English)',
    goal: 'Guess the English word (4–7 letters) in 6 tries. One daily word for everyone, resets at local midnight.',
    steps: [
      ['Ketik tebakan', 'Type a valid English word of the chosen length, then Enter.'],
      ['Baca warna', '🟩 right letter, right spot · 🟨 in the word, wrong spot · ⬜ not in the word. Repeated letters count as many times as they appear.'],
      ['Hard mode', 'Revealed hints must be used in later guesses. Only before the first guess.'],
      ['Panjang kata', 'Choose 4, 5, 6 or 7 letters — each length has its own daily word and stats.'],
    ],
    tips: ['Colorblind mode swaps green/yellow for orange/blue.'],
  },
  sudoku: {
    title: 'Sudoku',
    goal: 'Isi kotak 9×9 sehingga setiap baris, kolom, dan blok 3×3 memuat angka 1–9 tepat sekali.',
    steps: [
      ['Pilih sel', 'Klik sel atau gunakan panah. Ketik 1–9 atau pakai tombol angka. Backspace = hapus.'],
      ['Catatan', 'Aktifkan Catatan (N) untuk menulis kandidat kecil di sel. Catatan di baris/kolom/blok terhapus otomatis saat angka diisi.'],
      ['Bantuan', 'Petunjuk (3×) mengisi satu sel. Undo / Redo kapan saja. Pemeriksa bisa menandai angka kembar atau jawaban salah.'],
      ['Tingkat', 'Mudah sampai Ahli — setiap puzzle dijamin hanya punya satu jawaban.'],
    ],
    tips: ['Permainan tersimpan otomatis — boleh ditutup dan dilanjutkan.', 'Cari sel yang hanya punya satu kandidat.'],
  },
  permata: {
    title: 'Tukar Permata',
    goal: 'Capai skor target dalam 20 langkah dengan menukar permata bersebelahan menjadi 3 atau lebih sejajar.',
    steps: [
      ['Tukar', 'Klik permata lalu tetangganya (atau geser). Tanpa deret baru → kembali, langkah tidak berkurang.'],
      ['Skor', '3 sejajar 30, 4 sejajar 60, 5 sejajar 100 — dikali tahap beruntun (cascade).'],
      ['Benda khusus', '4 sejajar → Roket (hapus satu baris/kolom). Bentuk L/T → Bom (hapus 3×3). 5 sejajar → Pelangi (tukar dengan permata mana pun = hapus semua jenis itu).'],
      ['Buntu', 'Tidak ada langkah tersisa → papan diacak ulang otomatis.'],
    ],
    tips: ['Diam 5 detik → petunjuk berkedip.', 'Main dari bawah papan agar cascade lebih sering.'],
  },
  gelembung: {
    title: 'Tembak Gelembung',
    goal: 'Bersihkan semua gelembung sebelum ada yang melewati garis bawah.',
    steps: [
      ['Bidik & tembak', 'Gerakkan mouse/jari untuk membidik (garis bidik menunjukkan pantulan dinding), lepas untuk menembak.'],
      ['Pecahkan', 'Gelembung menempel lalu 3 atau lebih warna sama yang tersambung pecah (+10). Gelembung yang tidak lagi tergantung ikut jatuh (+20).'],
      ['Meleset', 'Setiap 5 tembakan tanpa memecah, satu baris baru turun dari atas.'],
      ['Antrian', 'Lihat gelembung berikutnya; tombol Tukar menukar gelembung sekarang dan berikutnya.'],
    ],
    tips: ['Tiap warna punya simbol (● ■ ▲ ◆ ★) agar mudah dibedakan.', 'Jatuhkan kelompok besar dengan memecah penyangganya.'],
  },
  biliar: {
    title: 'Biliar 8',
    goal: 'Masukkan semua bola kelompokmu (solid 1–7 atau belang 9–15), lalu masukkan bola 8 ke lubang yang kamu pilih.',
    steps: [
      ['Break', 'Bola putih diletakkan di belakang garis kepala. Break sah = ada bola masuk atau minimal 4 bola menyentuh bantalan; jika tidak, lawan memilih lanjut atau susun ulang.'],
      ['Membidik', 'Gerakkan mouse/jari untuk membidik, rapikan dengan tombol ‹ › (atau ←/→), atur Tenaga lalu tekan Pukul (atau tarik mundur lalu lepas). Garis kuning = arah bola sasaran, garis putih tipis = perkiraan jalur bola putih.'],
      ['Efek (spin)', 'Ketuk bola putih kecil di panel untuk memilih titik pukul: atas = putih ikut maju setelah menabrak, bawah = putih mundur, kiri/kanan = putih berbelok saat memantul bantalan.'],
      ['Meja terbuka', 'Kelompok ditentukan oleh bola pertama yang masuk secara sah setelah break.'],
      ['Pelanggaran', 'Putih masuk, tidak kena bola, kena bola lawan/8 lebih dulu, tak ada bola menyentuh bantalan, atau waktu bidik 30 dtk habis → lawan bebas meletakkan bola putih.'],
      ['Bola 8', 'Setelah kelompokmu habis, pilih lubang (klik lubangnya) lalu masukkan bola 8 ke sana. Bola 8 masuk lebih awal, ke lubang lain, atau bersama pelanggaran = kalah.'],
    ],
    tips: ['Bola 8 masuk saat break dikembalikan ke titik kaki.', 'Komputer Mudah sering meleset, Ekstrem hampir selalu tepat.'],
  },
};

export function GuideButton({ code, auto = false }: { code: string; auto?: boolean }) {
  const g = GUIDES[code];
  const [seen, setSeen] = useStoredValue(`rodgame.guide.${code}`, '');
  const [open, setOpen] = useState(false);
  // pertama kali membuka game ini → tampilkan panduan otomatis
  useEffect(() => {
    if (auto && g && !seen) {
      const t = setTimeout(() => setOpen(true), 400);
      return () => clearTimeout(t);
    }
  }, [auto, g, seen]);
  if (!g) return null;
  const close = () => {
    setSeen('1');
    setOpen(false);
  };
  return (
    <>
      <Button size="xs" variant="soft" icon="book-open" onClick={() => setOpen(true)}>
        Cara main
      </Button>
      <Modal open={open} onClose={close} title={<span className="flex items-center gap-2"><GameLogo code={code} className="size-7" /> Cara main {g.title}</span>} description={g.goal} wide footer={<Button onClick={close}>Mengerti, ayo main!</Button>}>
        <ol className="flex flex-col gap-3">
          {g.steps.map(([t, d], i) => (
            <li key={i} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">{i + 1}</span>
              <div>
                <div className="font-semibold text-highlighted">{t.replace(/^\d+\.\s*/, '')}</div>
                <div className="text-sm text-muted">{d}</div>
              </div>
            </li>
          ))}
        </ol>
        {g.tips.length > 0 && (
          <div className="mt-4 rounded-lg bg-warning/10 p-3 text-sm ring-1 ring-warning/25">
            <b className="text-warning">💡 Tips</b>
            <ul className="mt-1 list-disc space-y-1 ps-5 text-default">
              {g.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </>
  );
}
