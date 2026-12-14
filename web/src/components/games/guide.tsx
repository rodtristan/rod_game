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
    tips: ['Klik petak di papan untuk melihat harga & sewa.', 'Tawarkan tukar properti ke pemain lain untuk melengkapi warna.'],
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
