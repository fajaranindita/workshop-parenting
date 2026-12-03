/* Dashboard panitia */
window.ADMIN_VERSI = '2026.12.03';
(function () {
  'use strict';
  var A = App, $ = A.$, $$ = A.$$, esc = A.esc;

  var S = {
    sesi: null, admin: null, bank: '', acara: {}, batasJam: 24,
    peserta: [], filter: 'menunggu_verifikasi', cari: '', tab: 'peserta',
    pengaturan: null, hasilMutasi: []
  };

  var URUTAN_STATUS = ['menunggu_verifikasi', 'menunggu_bayar', 'ditolak', 'lunas', 'hadir', 'kedaluwarsa', 'batal'];

  // ---------------- Sesi ----------------
  function apiA(aksi, data) {
    return A.api(aksi, Object.assign({ sesi: S.sesi }, data || {})).catch(function (e) {
      if (e.kode === 'SESI') { keluar(true); }
      throw e;
    });
  }

  function mulai() {
    S.sesi = A.ambil('ws_sesi');
    if (!S.sesi) return tampilLogin();
    // Data sesi & daftar peserta diminta bersamaan, bukan berurutan
    var pPeserta = apiA('peserta').catch(function () { return null; });
    apiA('me').then(function (me) {
      masuk(me, true);
      return pPeserta.then(function (r) { if (r) terimaPeserta(r); else muatPeserta(); });
    }).catch(function () { tampilLogin(); });
  }

  function tampilLogin() {
    $('#vUtama').hidden = true;
    $('#vLogin').hidden = false;
  }

  function masuk(me, tanpaMuat) {
    S.admin = me.admin; S.bank = me.bank; S.acara = me.acara; A.setLabelVip(me.acara); S.batasJam = me.batas_bayar_jam; S.asal = me.asal || [];
    $('#vLogin').hidden = true;
    $('#vUtama').hidden = false;
    $('#judulAcara').textContent = S.acara.nama_acara || 'Dashboard';
    $('#infoAdmin').textContent = S.admin.nama + ' (' + S.admin.peran + ')';
    $('#tabPengaturan').hidden = S.admin.peran !== 'koordinator';
    $('#tabLanding').hidden = S.admin.peran !== 'koordinator';
    $('#mBank').textContent = S.bank;
    S.pemeliharaan = me.pemeliharaan || { aktif: false, pesan: '', bawaan: '' };
    $('#btnPemeliharaan').hidden = S.admin.peran !== 'koordinator';
    renderBannerPemeliharaan();
    if (!tanpaMuat) muatPeserta();
    else $('#tbPeserta').innerHTML = '<tr><td colspan="7">' + A.memuat() + '</td></tr>';
  }

  function keluar(diam) {
    if (!diam && S.sesi) A.api('logout', { sesi: S.sesi }).catch(function () { });
    A.hapus('ws_sesi'); S.sesi = null;
    tampilLogin();
    if (diam) A.toast('Sesi berakhir, silakan login kembali.', true);
  }

  $('#formLogin').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('#lBtn'), err = $('#lError');
    btn.disabled = true; err.hidden = true;
    A.api('login', { username: $('#lUser').value, password: $('#lPass').value })
      .then(function (r) {
        S.sesi = r.sesi; A.simpan('ws_sesi', r.sesi);
        $('#lPass').value = '';
        masuk(r); // data dashboard sudah ikut dikirim saat login
      })
      .catch(function (e) { err.textContent = e.message; err.hidden = false; })
      .then(function () { btn.disabled = false; });
  });
  $('#btnKeluar').addEventListener('click', function () { keluar(false); });

  // ---------------- Tab ----------------
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { bukaTab(t.getAttribute('data-tab')); });
  });
  function bukaTab(nama) {
    S.tab = nama;
    $$('.tab').forEach(function (t) { t.classList.toggle('aktif', t.getAttribute('data-tab') === nama); });
    $('#tPeserta').hidden = nama !== 'peserta';
    $('#tMutasi').hidden = nama !== 'mutasi';
    $('#tPengaturan').hidden = nama !== 'pengaturan';
    $('#tLanding').hidden = nama !== 'landing';
    $('#tSponsor').hidden = nama !== 'sponsor';
    $('#tLog').hidden = nama !== 'log';
    if (nama === 'pengaturan') muatPengaturan();
    if (nama === 'landing') muatLanding();
    if (nama === 'sponsor') bukaSponsor();
    if (nama === 'log') muatLog();
    if (nama === 'mutasi' && !S.peserta.length) muatPeserta();
  }

  // ---------------- Peserta ----------------
  function muatPeserta(diam) {
    if (!diam) $('#tbPeserta').innerHTML = '<tr><td colspan="7">' + A.memuat() + '</td></tr>';
    return apiA('peserta').then(terimaPeserta).catch(function (e) { if (!diam) A.toast(e.message, true); });
  }

  function terimaPeserta(r) {
    S.peserta = r.peserta;
    $('#infoMuat').textContent = 'Diperbarui ' + A.fmtJam(new Date()) + ' · ' + S.peserta.length + ' pendaftaran';
    renderPeserta();
  }

  function hitung() {
    var c = { semua: S.peserta.length }, orangLunas = 0, orangAktif = 0, uang = 0, anak = 0;
    URUTAN_STATUS.forEach(function (s) { c[s] = 0; });
    S.peserta.forEach(function (p) {
      c[p.status] = (c[p.status] || 0) + 1;
      if (p.status === 'lunas' || p.status === 'hadir') { orangLunas += p.orang; uang += p.nominal; anak += p.jumlah_anak; }
      if (['menunggu_bayar', 'menunggu_verifikasi', 'ditolak', 'lunas', 'hadir'].indexOf(p.status) >= 0) orangAktif += p.orang;
    });
    return { c: c, orangLunas: orangLunas, orangAktif: orangAktif, uang: uang, anak: anak };
  }

  function renderPeserta() {
    var h = hitung();
    $('#stat').innerHTML = [
      ['Peserta lunas (orang)', h.orangLunas],
      ['Total terdaftar (orang)', h.orangAktif],
      ['Menunggu verifikasi', h.c.menunggu_verifikasi],
      ['Menunggu bayar', h.c.menunggu_bayar + h.c.ditolak],
      ['Dana masuk', A.rupiah(h.uang)],
      ['Anak dititipkan', h.anak]
    ].map(function (s) { return '<div class="stat"><div class="angka">' + s[1] + '</div><div class="lbl">' + s[0] + '</div></div>'; }).join('');
    renderRekap();

    $('#chips').innerHTML = ['semua'].concat(URUTAN_STATUS).map(function (s) {
      return '<button class="chip' + (S.filter === s ? ' aktif' : '') + '" data-f="' + s + '">' + (s === 'semua' ? 'Semua' : A.LABEL_STATUS[s]) + ' (' + (h.c[s] || 0) + ')</button>';
    }).join('');

    var q = S.cari.toLowerCase().replace(/[.\s]/g, '');
    // Nomor WA disimpan berawalan 62: ketikan 08…, +62…, atau 0812-… tetap ditemukan
    var qWA = /^[+\d][\d-]*$/.test(q) ? q.replace(/[^\d]/g, '').replace(/^0/, '62') : '';
    var daftar = S.peserta.filter(function (p) {
      if (S.filter !== 'semua' && p.status !== S.filter) return false;
      if (!q) return true;
      if (qWA.length >= 5 && String(p.wa).indexOf(qWA) >= 0) return true;
      return (p.nama + A.teksAnggota(p) + p.kode + p.wa + p.nominal + p.email + p.asal).toLowerCase().replace(/[.\s]/g, '').indexOf(q) >= 0;
    }).sort(function (a, b) {
      if (S.filter === 'menunggu_verifikasi') return (a.bukti_waktu || '').localeCompare(b.bukti_waktu || '');
      return (b.dibuat || '').localeCompare(a.dibuat || '');
    });

    $('#tbPeserta').innerHTML = daftar.length ? daftar.map(function (p) {
      var klaim = p.dicek_oleh && p.dicek_oleh !== S.admin.username && p.dicek_waktu && (new Date() - new Date(p.dicek_waktu)) < 600000;
      return '<tr class="klik" data-kode="' + esc(p.kode) + '"><td><b>' + esc(p.kode) + '</b>' + A.badgeVip(p) + '</td><td>' + esc(p.nama) +
        (p.anggota.length ? '<br><small>+ ' + esc(A.teksAnggota(p)) + '</small>' : '') + '<br><small>' + esc(p.wa) + '</small>' + (p.asal ? '<br><small class="asal">' + esc(p.asal) + '</small>' : '') + '</td>' +
        '<td>' + esc(p.jenis_nama) + (p.jenis_kelamin.length ? '<br><small>' + esc(A.ringkasJK(p)) + '</small>' : '') + (p.jumlah_anak ? '<br><small>+ ' + p.jumlah_anak + ' anak</small>' : '') + '</td>' +
        '<td class="angka">' + A.rupiah(p.nominal) + '</td><td>' + A.badge(p.status) + (klaim ? '<br><small>🔎 dicek ' + esc(p.dicek_oleh) + '</small>' : '') + '</td>' +
        '<td>' + (p.ada_bukti ? '📎' : '') + '</td><td><small>' + A.fmtWaktu(p.dibuat) + '</small></td></tr>';
    }).join('') : '<tr><td colspan="7" class="muted" style="text-align:center;padding:30px">Tidak ada data.</td></tr>';
  }

  $('#chips').addEventListener('click', function (e) {
    var f = e.target.getAttribute('data-f');
    if (f) { S.filter = f; renderPeserta(); }
  });
  $('#cari').addEventListener('input', function (e) { S.cari = e.target.value; renderPeserta(); });
  $('#btnMuat').addEventListener('click', function () { muatPeserta(); });
  $('#tbPeserta').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-kode]');
    if (tr) bukaDetail(tr.getAttribute('data-kode'));
  });
  $('#btnCsv').addEventListener('click', function () {
    var kol = ['kode', 'status', 'vip', 'nama', 'anggota', 'jenis_kelamin', 'asal', 'wa', 'email', 'jenis_nama', 'orang', 'jumlah_anak', 'usia_anak', 'harga_tiket', 'biaya_anak', 'kode_unik', 'nominal', 'dibuat', 'diverifikasi_oleh', 'diverifikasi_waktu', 'checkin_waktu', 'pertanyaan'];
    var rows = [kol].concat(S.peserta.map(function (p) {
      return kol.map(function (k) { return k === 'anggota' ? A.teksAnggota(p) : k === 'jenis_kelamin' ? A.ringkasJK(p) : k === 'vip' ? (p.vip ? A.teksVip() : '') : p[k]; });
    }));
    A.unduh('peserta-' + new Date().toISOString().slice(0, 10) + '.csv', A.csv(rows));
  });
  // Satu baris per orang (bukan per tiket) — untuk denah tempat duduk dan cetak sertifikat
  $('#btnCsvOrang').addEventListener('click', function () {
    var rows = [['kode', 'status', 'nama', 'jenis_kelamin', 'peran', 'asal', 'jenis_tiket', 'vip', 'wa_pendaftar', 'checkin_waktu']];
    S.peserta.filter(function (p) { return p.status === 'lunas' || p.status === 'hadir'; }).forEach(function (p) {
      A.daftarOrang(p).forEach(function (o) {
        rows.push([p.kode, p.status, o.nama, A.LABEL_JK[o.jk] || '', o.peran, p.asal, p.jenis_nama, p.vip ? A.teksVip() : '', p.wa, p.checkin_waktu]);
      });
    });
    A.unduh('peserta-per-orang-' + new Date().toISOString().slice(0, 10) + '.csv', A.csv(rows));
  });

  /** Rekap peserta lunas: jenis kelamin per jenis tiket & jumlah orang per asal */
  function renderRekap() {
    var perTiket = {}, perAsal = {}, total = { L: 0, P: 0, x: 0 };
    S.peserta.forEach(function (p) {
      if (p.status !== 'lunas' && p.status !== 'hadir') return;
      var t = perTiket[p.jenis_nama] = perTiket[p.jenis_nama] || { L: 0, P: 0, x: 0, vip: p.vip };
      A.daftarOrang(p).forEach(function (o) { var k = o.jk === 'L' || o.jk === 'P' ? o.jk : 'x'; t[k]++; total[k]++; });
      var a = p.asal || '(tidak diisi)';
      if (a.indexOf('Lainnya: ') === 0) a = 'Lainnya';
      perAsal[a] = (perAsal[a] || 0) + p.orang;
    });
    var baris = function (nama, x, vip) {
      return '<tr><td>' + esc(nama) + (vip ? A.badgeVip({ vip: true }) : '') + '</td><td class="angka">' + x.L + '</td><td class="angka">' + x.P + '</td>' +
        (total.x ? '<td class="angka">' + x.x + '</td>' : '') + '<td class="angka"><b>' + (x.L + x.P + x.x) + '</b></td></tr>';
    };
    var h = '<div class="grid2" style="margin-top:12px"><div><h3>Jenis kelamin per tiket</h3><div class="tabel-wrap"><table><thead><tr><th>Tiket</th><th class="angka">Laki-laki</th><th class="angka">Perempuan</th>' +
      (total.x ? '<th class="angka">Belum diisi</th>' : '') + '<th class="angka">Total</th></tr></thead><tbody>';
    Object.keys(perTiket).sort().forEach(function (k) { h += baris(k, perTiket[k], perTiket[k].vip); });
    h += baris('Semua', total) + '</tbody></table></div></div>';
    h += '<div><h3>Asal peserta (orang)</h3><div class="tabel-wrap"><table><tbody>' +
      (Object.keys(perAsal).sort().map(function (a) { return '<tr><td>' + esc(a) + '</td><td class="angka"><b>' + perAsal[a] + '</b></td></tr>'; }).join('') || '<tr><td class="muted">Belum ada peserta lunas.</td></tr>') +
      '</tbody></table></div><p class="hint">Dihitung dari asal pendaftar utama; seluruh orang dalam satu tiket ikut asal tersebut.</p></div></div>';
    $('#rekap').innerHTML = h;
  }

  // Muat ulang otomatis tiap 60 detik saat tab peserta terbuka
  setInterval(function () {
    if (S.sesi && S.tab === 'peserta' && !$('#modal').classList.contains('tampil') && !document.hidden) muatPeserta(true);
  }, 60000);

  // ---------------- Pesan WA ----------------
  function pesanTiket(p) {
    return 'Halo ' + p.nama + ',\n\nPembayaran Anda untuk *' + S.acara.nama_acara + '* sudah kami terima. Terima kasih! 🙏\n\nE-tiket Anda (kode ' + p.kode + '):\n' +
      A.halaman('tiket.html', { t: p.token_tiket }) + '\n\nTunjukkan QR code pada e-tiket saat registrasi ulang.' +
      (S.acara.tanggal_acara ? '\n📅 ' + A.fmtTanggal(S.acara.tanggal_acara) + ', ' + A.fmtJam(S.acara.tanggal_acara) : '') +
      (S.acara.lokasi ? '\n📍 ' + S.acara.lokasi : '') + '\n\nSampai jumpa!';
  }
  function pesanIngat(p) {
    return 'Halo ' + p.nama + ',\n\nPendaftaran *' + S.acara.nama_acara + '* Anda (kode ' + p.kode + ') masih menunggu pembayaran sebesar *' + A.rupiah(p.nominal) +
      '* sebelum ' + A.fmtWaktu(p.batas_bayar) + '.\n\nInstruksi pembayaran & unggah bukti:\n' + A.halaman('bayar.html', { k: p.kode, a: p.akses });
  }
  function pesanTolak(p) {
    return 'Halo ' + p.nama + ',\n\nMohon maaf, bukti pembayaran untuk pendaftaran *' + S.acara.nama_acara + '* (kode ' + p.kode + ') belum bisa kami verifikasi.\nAlasan: ' + p.alasan_tolak +
      '\n\nSilakan unggah ulang sebelum ' + A.fmtWaktu(p.batas_bayar) + ':\n' + A.halaman('bayar.html', { k: p.kode, a: p.akses });
  }

  // ---------------- Modal detail ----------------
  function bukaModal(html) { $('#modalIsi').innerHTML = html; $('#modal').classList.add('tampil'); }
  function tutupModal() { $('#modal').classList.remove('tampil'); }
  $('#modalTutup').addEventListener('click', tutupModal);
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') tutupModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') tutupModal(); });

  function perbaruiLokal(p) {
    for (var i = 0; i < S.peserta.length; i++) if (S.peserta[i].kode === p.kode) { S.peserta[i] = p; break; }
    renderPeserta();
  }

  function bukaDetail(kode) {
    bukaModal(A.memuat('Memuat detail…'));
    apiA('detail', { kode: kode }).then(function (r) {
      var p = r.peserta;
      perbaruiLokal(p);
      S.diagDetail = { kode: p.kode, kendala: r.kendala || [], lain: r.lain || [] };
      renderDetail(p, r.bukti, r.peringatan);
    }).catch(function (e) { bukaModal('<div class="banner danger">' + esc(e.message) + '</div>'); });
  }

  /** Foto HEIC (dari iPhone/Samsung) diubah ke JPEG di browser admin agar bisa dilihat */
  function tampilkanHeic(bukti) {
    var tulis = function (html) { var el = $('#buktiHeic'); if (el) el.outerHTML = html; };
    var unduh = '<a class="btn sekunder kecil" download="bukti.heic" href="data:' + esc(bukti.mime) + ';base64,' + bukti.data + '">Unduh file asli (HEIC)</a>';
    A.muatSkrip('vendor/heic2any.min.js').then(function () {
      var biner = atob(bukti.data), arr = new Uint8Array(biner.length);
      for (var i = 0; i < biner.length; i++) arr[i] = biner.charCodeAt(i);
      return window.heic2any({ blob: new Blob([arr], { type: bukti.mime }), toType: 'image/jpeg', quality: 0.9 });
    }).then(function (hasil) {
      var url = URL.createObjectURL(Array.isArray(hasil) ? hasil[0] : hasil);
      tulis('<a href="' + url + '" target="_blank"><img class="bukti-img" src="' + url + '" alt="Bukti transfer"></a><p class="hint">Foto asli berformat HEIC. ' + unduh + '</p>');
    }).catch(function () {
      tulis('<div class="banner warn">Foto HEIC ini tidak bisa ditampilkan di browser ini. Unduh lalu buka di HP/Mac, atau minta peserta mengirim screenshot lewat WA.</div>' + unduh);
    });
  }

  function renderDetail(p, bukti, peringatan) {
    S.buktiDetail = bukti; // disimpan agar bukti tetap tampil setelah diterima/ditolak
    var koor = S.admin.peran === 'koordinator';
    var h = '<h2>' + esc(p.nama) + ' ' + A.badge(p.status) + A.badgeVip(p) + '</h2>';
    if (peringatan) h += '<div class="banner warn">⚠ ' + esc(peringatan) + '</div>';
    var diag = S.diagDetail && S.diagDetail.kode === p.kode ? S.diagDetail : { kendala: [], lain: [] };
    if (diag.lain.length) {
      h += '<div class="banner info">Nomor WA ini juga dipakai di: ' + diag.lain.map(function (x) {
        return '<a href="#" data-buka="' + esc(x.kode) + '"><b>' + esc(x.kode) + '</b></a> (' + esc(A.LABEL_STATUS[x.status] || x.status) + ', ' + A.fmtWaktu(x.dibuat) + ')';
      }).join(', ') + '. Pastikan peserta membuka link pendaftaran yang benar.</div>';
    }
    if (diag.kendala.length) {
      h += '<div class="banner warn"><b>Kendala unggah yang tercatat:</b><ul style="margin:6px 0 0;padding-left:18px">' + diag.kendala.map(function (k) {
        return '<li><small>' + A.fmtWaktu(k.waktu) + '</small> · ' + esc(k.detail) + '</li>';
      }).join('') + '</ul></div>';
    }
    h += '<div class="grid2"><div class="seksi"><dl class="dl">';
    h += '<dt>Kode</dt><dd>' + esc(p.kode) + '</dd>';
    h += '<dt>WhatsApp</dt><dd>' + esc(p.wa) + '</dd>';
    if (p.email) h += '<dt>Email</dt><dd>' + esc(p.email) + '</dd>';
    if (p.asal) h += '<dt>Asal</dt><dd>' + esc(p.asal) + '</dd>';
    h += '<dt>Tiket</dt><dd>' + esc(p.jenis_nama) + ' (' + p.orang + ' org)</dd>';
    h += '<dt>Peserta</dt><dd>' + A.daftarOrang(p).map(function (o) {
      return esc(o.nama || '-') + ' <small class="muted">(' + (A.LABEL_JK[o.jk] || 'jenis kelamin belum diisi') + (p.orang > 1 ? ', ' + esc(o.peran) : '') + ')</small>';
    }).join('<br>') + '</dd>';
    if (p.jumlah_anak) h += '<dt>Penitipan</dt><dd>' + p.jumlah_anak + ' anak (usia ' + esc(p.usia_anak) + ')</dd>';
    h += '<dt>Didaftar</dt><dd>' + A.fmtWaktu(p.dibuat) + '</dd>';
    if (p.pertanyaan) h += '<dt>Pertanyaan</dt><dd style="font-weight:400">' + esc(p.pertanyaan) + '</dd>';
    h += '</dl></div><div class="seksi"><dl class="dl">';
    h += '<dt>Harga tiket</dt><dd>' + A.rupiah(p.harga_tiket) + '</dd>';
    if (p.biaya_anak) h += '<dt>Biaya anak</dt><dd>' + A.rupiah(p.biaya_anak) + '</dd>';
    h += '<dt>Kode unik</dt><dd>' + p.kode_unik + '</dd>';
    h += '<dt>Harus transfer</dt><dd style="font-size:1.2rem;color:var(--accent)">' + A.rupiah(p.nominal) + '</dd>';
    h += '<dt>Bank tujuan</dt><dd>' + esc(p.bank) + '</dd>';
    if (p.status === 'menunggu_bayar' || p.status === 'ditolak') h += '<dt>Batas bayar</dt><dd>' + A.fmtWaktu(p.batas_bayar) + '</dd>';
    if (p.diverifikasi_oleh) h += '<dt>Diverifikasi</dt><dd>' + esc(p.diverifikasi_oleh) + ', ' + A.fmtWaktu(p.diverifikasi_waktu) + '</dd>';
    if (p.alasan_tolak) h += '<dt>Keterangan</dt><dd>' + esc(p.alasan_tolak) + '</dd>';
    if (p.checkin_waktu) h += '<dt>Check-in</dt><dd>' + A.fmtWaktu(p.checkin_waktu) + ' (' + esc(p.checkin_oleh) + ')</dd>';
    h += '</dl></div></div>';

    h += '<div class="seksi"><h3>Bukti transfer</h3>';
    if (!bukti) h += '<p class="muted">Belum ada bukti diunggah.</p>';
    else if (bukti.error) h += '<div class="banner warn">' + esc(bukti.error) + '</div>';
    else if (/heic|heif/.test(bukti.mime)) h += '<div id="buktiHeic" class="muted">Membuka foto HEIC…</div>';
    else if (bukti.mime === 'application/pdf') h += '<iframe src="data:application/pdf;base64,' + bukti.data + '" style="width:100%;height:420px;border:1px solid var(--line);border-radius:10px"></iframe>';
    else h += '<a href="data:' + esc(bukti.mime) + ';base64,' + bukti.data + '" target="_blank"><img class="bukti-img" src="data:' + esc(bukti.mime) + ';base64,' + bukti.data + '" alt="Bukti transfer"></a>';
    if (p.bukti_waktu) h += '<p class="hint">Diunggah ' + A.fmtWaktu(p.bukti_waktu) + '</p>';
    h += '</div>';

    h += '<div class="seksi"><div class="btn-grup">';
    var bisaVerif = ['menunggu_verifikasi', 'menunggu_bayar', 'ditolak', 'kedaluwarsa'].indexOf(p.status) >= 0;
    if (bisaVerif) {
      h += '<button class="btn" data-aksi="terima">✔ Terima pembayaran</button>';
      if (p.status !== 'kedaluwarsa' && p.ada_bukti) h += '<button class="btn bahaya" data-aksi="tolak">✖ Tolak bukti</button>';
    }
    if (p.status === 'lunas' || p.status === 'hadir') {
      h += '<a class="btn wa" target="_blank" rel="noopener" href="' + A.linkWA(p.wa, pesanTiket(p)) + '">Kirim e-tiket via WA</a>';
      h += '<a class="btn sekunder" target="_blank" href="' + A.halaman('tiket.html', { t: p.token_tiket }) + '">Buka e-tiket</a>';
    }
    if (p.status === 'menunggu_bayar') h += '<a class="btn wa" target="_blank" rel="noopener" href="' + A.linkWA(p.wa, pesanIngat(p)) + '">Ingatkan bayar via WA</a>';
    if (p.status === 'ditolak') h += '<a class="btn wa" target="_blank" rel="noopener" href="' + A.linkWA(p.wa, pesanTolak(p)) + '">Kabari via WA</a>';
    if (koor) {
      h += '<button class="btn sekunder" data-aksi="ubah">Ubah data / alihkan</button>';
      if (p.status !== 'hadir' && p.status !== 'batal') h += '<button class="btn sekunder" data-aksi="batal" style="color:var(--danger)">Batalkan</button>';
    }
    h += '</div>';
    if (p.status === 'kedaluwarsa') h += '<p class="hint">Pendaftaran ini sudah kedaluwarsa. Terima pembayaran hanya jika dana benar-benar sudah masuk ke rekening; sistem akan memeriksa sisa kuota terlebih dahulu.</p>';
    else if (bisaVerif && !p.ada_bukti) h += '<p class="hint">Belum ada bukti. Jika peserta sudah transfer tetapi gagal mengunggah, minta bukti lewat WA, cocokkan nominal dengan mutasi rekening, lalu klik <b>Terima pembayaran</b>.</p>';
    h += '<div id="panelAksi"></div></div>';
    bukaModal(h);
    $$('#modalIsi [data-buka]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); bukaDetail(a.getAttribute('data-buka')); });
    });
    if (bukti && bukti.data && /heic|heif/.test(bukti.mime)) tampilkanHeic(bukti);

    $$('#modalIsi [data-aksi]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-aksi');
        if (a === 'terima') terima(p, b);
        if (a === 'tolak') panelTolak(p);
        if (a === 'ubah') panelUbah(p);
        if (a === 'batal') panelBatal(p);
      });
    });
  }

  function terima(p, btn) {
    btn.disabled = true; btn.textContent = 'Memproses…';
    apiA('verifikasi', { kode: p.kode, terima: true }).then(function (r) {
      A.toast('Pembayaran ' + p.kode + ' diterima.');
      perbaruiLokal(r.peserta);
      renderDetail(r.peserta, S.buktiDetail, '');
      $('#panelAksi').innerHTML = '<div class="banner ok" style="margin-top:12px">✔ Pembayaran diterima dan e-tiket sudah terbit. Langkah berikutnya: klik <b>Kirim e-tiket via WA</b> di atas.</div>';
    }).catch(function (e) { A.toast(e.message, true); btn.disabled = false; btn.textContent = '✔ Terima pembayaran'; });
  }

  function panelTolak(p) {
    var alasan = ['Nominal transfer tidak sesuai', 'Bukti tidak terbaca / buram', 'Dana belum masuk ke rekening', 'Bukti bukan untuk acara ini'];
    $('#panelAksi').innerHTML = '<div class="card" style="margin-top:14px;box-shadow:none"><label>Alasan penolakan</label>' +
      '<div class="chips">' + alasan.map(function (a) { return '<button class="chip" type="button" data-alasan="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</div>' +
      '<textarea id="alasanTolak" placeholder="Tulis alasan…"></textarea><p class="hint">Peserta mendapat tambahan waktu ' + S.batasJam + ' jam untuk mengunggah ulang.</p>' +
      '<button class="btn bahaya" id="kirimTolak">Tolak bukti</button></div>';
    $$('#panelAksi [data-alasan]').forEach(function (c) { c.addEventListener('click', function () { $('#alasanTolak').value = c.getAttribute('data-alasan'); }); });
    $('#kirimTolak').addEventListener('click', function () {
      var alasanIsi = $('#alasanTolak').value.trim();
      if (!alasanIsi) return A.toast('Isi alasan penolakan.', true);
      this.disabled = true;
      apiA('verifikasi', { kode: p.kode, terima: false, alasan: alasanIsi }).then(function (r) {
        perbaruiLokal(r.peserta);
        renderDetail(r.peserta, S.buktiDetail, '');
        $('#panelAksi').innerHTML = '<div class="banner warn" style="margin-top:12px">Bukti ditolak. Langkah berikutnya: klik <b>Kabari via WA</b> di atas agar peserta mengunggah ulang.</div>';
      }).catch(function (e) { A.toast(e.message, true); });
    });
  }

  function panelUbah(p) {
    var orang = A.daftarOrang(p);
    var jkPilih = function (i, v) {
      return '<select class="uJK" data-i="' + i + '" style="max-width:160px"><option value="">Jenis kelamin…</option>' +
        '<option value="L"' + (v === 'L' ? ' selected' : '') + '>Laki-laki</option><option value="P"' + (v === 'P' ? ' selected' : '') + '>Perempuan</option></select>';
    };
    var h = '<div class="card" style="margin-top:14px;box-shadow:none"><h3>Ubah data / alihkan tiket</h3>' +
      '<p class="hint">Untuk koreksi nama sertifikat atau mengalihkan tiket ke orang lain. Perubahan tercatat di Log.</p>' +
      '<label>' + (p.orang > 2 ? 'Penanggung jawab' : 'Nama pendaftar') + '</label><div class="baris-isi"><input type="text" id="uNama" value="' + esc(p.nama) + '">' + jkPilih(0, orang[0].jk) + '</div>';
    for (var i = 1; i < orang.length; i++) {
      h += '<label>' + esc(orang[i].peran) + '</label><div class="baris-isi"><input type="text" class="uAnggota" value="' + esc(orang[i].nama) + '">' + jkPilih(i, orang[i].jk) + '</div>';
    }
    h += '<div class="grid2"><div><label>Nomor WA</label><input type="tel" id="uWa" value="' + esc(p.wa) + '"></div>' +
      '<div><label>Email</label><input type="email" id="uEmail" value="' + esc(p.email) + '"></div>' +
      '<div><label>Asal</label><input type="text" id="uAsal" list="daftarAsalAdmin" value="' + esc(p.asal) + '" placeholder="Pilih dari daftar atau Lainnya: …">' +
      '<datalist id="daftarAsalAdmin">' + (S.asal || []).map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist>' +
      '<div class="hint">Isi persis seperti pilihan di daftar, atau awali dengan "Lainnya: ".</div></div></div>' +
      '<button class="btn" id="simpanUbah" style="margin-top:14px">Simpan perubahan</button></div>';
    $('#panelAksi').innerHTML = h;
    $('#simpanUbah').addEventListener('click', function () {
      this.disabled = true;
      apiA('ubahData', { kode: p.kode, data: {
        nama: $('#uNama').value, wa: $('#uWa').value, email: $('#uEmail').value, asal: $('#uAsal').value,
        anggota: $$('.uAnggota').map(function (i) { return i.value; }),
        jenis_kelamin: $$('.uJK').map(function (s) { return s.value; })
      } })
        .then(function (r) { A.toast('Data tersimpan.'); perbaruiLokal(r.peserta); bukaDetail(p.kode); })
        .catch(function (e) { A.toast(e.message, true); $('#simpanUbah').disabled = false; });
    });
  }

  function panelBatal(p) {
    $('#panelAksi').innerHTML = '<div class="card" style="margin-top:14px;box-shadow:none"><h3>Batalkan pendaftaran</h3>' +
      '<p class="hint">Kuota akan dilepas. ' + ((p.status === 'lunas') ? '<b>Peserta ini sudah lunas</b>; pastikan urusan refund sudah disepakati.' : '') + '</p>' +
      '<label>Keterangan</label><input type="text" id="bAlasan" placeholder="Misalnya: permintaan peserta">' +
      '<button class="btn bahaya" id="kirimBatal" style="margin-top:12px">Ya, batalkan</button></div>';
    $('#kirimBatal').addEventListener('click', function () {
      this.disabled = true;
      apiA('batalkan', { kode: p.kode, alasan: $('#bAlasan').value }).then(function (r) {
        A.toast('Pendaftaran dibatalkan.'); perbaruiLokal(r.peserta); tutupModal();
      }).catch(function (e) { A.toast(e.message, true); });
    });
  }

  // ---------------- Cocokkan mutasi ----------------
  function keRupiah(s) {
    s = String(s).replace(/rp/i, '').replace(/\s/g, '');
    var m;
    if ((m = s.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/))) return parseInt(m[1].replace(/\./g, ''), 10);
    if ((m = s.match(/^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/))) return parseInt(m[1].replace(/,/g, ''), 10);
    if ((m = s.match(/^(\d+)(?:[.,](\d{1,2}))?$/))) return parseInt(m[1], 10);
    return null;
  }

  function pecahCSV(baris) {
    var out = [], cur = '', kutip = false;
    for (var i = 0; i < baris.length; i++) {
      var ch = baris[i];
      if (ch === '"') { if (kutip && baris[i + 1] === '"') { cur += '"'; i++; } else kutip = !kutip; }
      else if ((ch === ',' || ch === ';' || ch === '\t') && !kutip) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  /** Mengambil semua kandidat nominal dari satu baris mutasi */
  function kandidatNominal(baris) {
    var set = {};
    // 1) per kolom (CSV/tab/titik koma)
    pecahCSV(baris).forEach(function (sel) {
      var bersih = sel.trim().replace(/\s*(CR|DB|K|D)$/i, '');
      var n = keRupiah(bersih);
      if (n !== null) set[n] = true;
    });
    // 2) pola angka di seluruh baris (untuk teks yang ditempel)
    var re = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g, m;
    while ((m = re.exec(baris))) { var n2 = keRupiah(m[0]); if (n2 !== null) set[n2] = true; }
    return Object.keys(set).map(Number).filter(function (n) { return n >= 1000; });
  }

  function prosesMutasi(teks) {
    var petaNominal = {};
    S.peserta.forEach(function (p) {
      if (p.status === 'batal') return;
      (petaNominal[p.nominal] = petaNominal[p.nominal] || []).push(p);
    });
    var hasil = [], sudahDipakai = {};
    teks.split(/\r?\n/).forEach(function (baris) {
      if (!baris.trim()) return;
      // Lewati baris debit (uang keluar) jika ada penanda
      if (/\b(DB|DEBET|DEBIT)\b/i.test(baris) && !/\b(CR|KREDIT|CREDIT)\b/i.test(baris)) return;
      kandidatNominal(baris).forEach(function (n) {
        var cocok = petaNominal[n];
        if (!cocok) return;
        var kunciDup = n + '|' + baris;
        if (sudahDipakai[kunciDup]) return;
        sudahDipakai[kunciDup] = true;
        var tertunda = cocok.filter(function (p) { return p.status !== 'lunas' && p.status !== 'hadir'; });
        var ket, pilih = false, p = null;
        if (tertunda.length === 1) {
          p = tertunda[0]; pilih = true;
          ket = p.status === 'kedaluwarsa' ? 'Cocok, tapi sudah kedaluwarsa (cek kuota)' : 'Cocok';
          if (p.status === 'kedaluwarsa') pilih = false;
        } else if (tertunda.length > 1) {
          ket = 'Ambigu: ' + tertunda.map(function (x) { return x.kode; }).join(', ') + ' — cek manual';
        } else {
          p = cocok[0]; ket = 'Sudah lunas';
        }
        hasil.push({ baris: baris.trim(), nominal: n, p: p, ket: ket, pilih: pilih });
      });
    });
    // Satu peserta hanya dicentang sekali
    var dicentang = {};
    hasil.forEach(function (h) {
      if (h.pilih && h.p) { if (dicentang[h.p.kode]) { h.pilih = false; h.ket = 'Duplikat di mutasi'; } dicentang[h.p.kode] = true; }
    });
    return hasil;
  }

  function renderMutasi() {
    var hs = S.hasilMutasi;
    if (!hs.length) {
      $('#mHasil').innerHTML = '<div class="banner warn">Tidak ada nominal yang cocok dengan pendaftar. Pastikan file/teks mutasi benar dan data peserta sudah dimuat ulang.</div>';
      return;
    }
    var h = '<div class="card"><h2>Hasil pencocokan (' + hs.length + ')</h2><div class="tabel-wrap"><table><thead><tr><th></th><th class="angka">Nominal</th><th>Peserta</th><th>Status</th><th>Keterangan</th><th>Baris mutasi</th></tr></thead><tbody>';
    hs.forEach(function (x, i) {
      var bisa = x.p && x.p.status !== 'lunas' && x.p.status !== 'hadir' && x.ket.indexOf('Ambigu') !== 0;
      h += '<tr><td>' + (bisa ? '<input type="checkbox" data-i="' + i + '"' + (x.pilih ? ' checked' : '') + '>' : '') + '</td>' +
        '<td class="angka"><b>' + A.rupiah(x.nominal) + '</b></td>' +
        '<td>' + (x.p ? '<b>' + esc(x.p.kode) + '</b><br>' + esc(x.p.nama) : '-') + '</td>' +
        '<td>' + (x.p ? A.badge(x.p.status) : '') + '</td><td>' + esc(x.ket) + '</td>' +
        '<td><small class="muted">' + esc(x.baris.slice(0, 120)) + '</small></td></tr>';
    });
    h += '</tbody></table></div><div class="btn-grup" style="margin-top:14px"><button class="btn" id="mVerif">Verifikasi yang dicentang</button></div></div>';
    $('#mHasil').innerHTML = h;
    $('#mVerif').addEventListener('click', verifMassal);
  }

  $('#mProses').addEventListener('click', function () {
    var btn = this;
    var f = $('#mFile').files[0];
    var lanjut = function (teks) {
      btn.disabled = true;
      muatPeserta(true).then(function () {
        S.hasilMutasi = prosesMutasi(teks + '\n' + $('#mTeks').value);
        renderMutasi();
      }).then(function () { btn.disabled = false; });
    };
    if (f) { var fr = new FileReader(); fr.onload = function () { lanjut(String(fr.result)); }; fr.readAsText(f); }
    else if ($('#mTeks').value.trim()) lanjut('');
    else A.toast('Pilih file atau tempel teks mutasi dulu.', true);
  });

  function verifMassal() {
    var kodes = $$('#mHasil input[type=checkbox]:checked').map(function (c) { return S.hasilMutasi[+c.getAttribute('data-i')].p.kode; });
    if (!kodes.length) return A.toast('Belum ada yang dicentang.', true);
    if (!confirm('Verifikasi ' + kodes.length + ' pembayaran sebagai LUNAS?')) return;
    var btn = $('#mVerif'); btn.disabled = true; btn.textContent = 'Memproses ' + kodes.length + ' data…';
    apiA('verifikasiMassal', { kodes: kodes }).then(function (r) {
      var okList = r.hasil.filter(function (x) { return x.ok; }), gagal = r.hasil.filter(function (x) { return !x.ok; });
      okList.forEach(function (x) { perbaruiLokal(x.peserta); });
      var h = '<div class="card"><div class="banner ok">' + okList.length + ' pembayaran diverifikasi.' + (gagal.length ? ' ' + gagal.length + ' gagal.' : '') + '</div>';
      if (gagal.length) h += '<div class="banner danger">' + gagal.map(function (g) { return esc(g.kode) + ': ' + esc(g.error); }).join('<br>') + '</div>';
      if (okList.length) {
        h += '<h3>Kirim e-tiket via WhatsApp</h3><p class="hint">Klik satu per satu; tombol berubah setelah diklik.</p><div class="tabel-wrap"><table><tbody>';
        okList.forEach(function (x) {
          h += '<tr><td><b>' + esc(x.peserta.kode) + '</b></td><td>' + esc(x.peserta.nama) + '</td><td><a class="btn wa kecil kirimWa" target="_blank" rel="noopener" href="' + A.linkWA(x.peserta.wa, pesanTiket(x.peserta)) + '">Kirim via WA</a></td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div>';
      $('#mHasil').innerHTML = h;
      $$('#mHasil .kirimWa').forEach(function (a) { a.addEventListener('click', function () { a.classList.remove('wa'); a.classList.add('sekunder'); a.textContent = '✔ Dibuka'; }); });
    }).catch(function (e) { A.toast(e.message, true); btn.disabled = false; btn.textContent = 'Verifikasi yang dicentang'; });
  }

  // ---------------- Pengaturan ----------------
  function muatPengaturan() {
    $('#pIsi').innerHTML = A.memuat('Memuat pengaturan…');
    apiA('getPengaturan').then(function (r) { S.pengaturan = r; renderPengaturan(); })
      .catch(function (e) { $('#pIsi').innerHTML = '<div class="banner danger">' + esc(e.message) + '</div>'; });
  }

  function geserTanggal(str, bulan, hari, jamTetap) {
    var m = String(str || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    if (!m) return '';
    var y = +m[1], mo = +m[2] - 1 + bulan, d = +m[3];
    var dt = new Date(Date.UTC(y, mo, d, +m[4], +m[5]));
    if (bulan && dt.getUTCDate() !== d) dt = new Date(Date.UTC(y, mo + 1, 0, +m[4], +m[5])); // akhir bulan
    if (hari) dt = new Date(dt.getTime() + hari * 86400000);
    var p2 = function (n) { return ('0' + n).slice(-2); };
    var jam = jamTetap || (p2(dt.getUTCHours()) + ':' + p2(dt.getUTCMinutes()));
    return dt.getUTCFullYear() + '-' + p2(dt.getUTCMonth() + 1) + '-' + p2(dt.getUTCDate()) + 'T' + jam;
  }
  function otoBuka(acara) { return geserTanggal(acara, -1, 0); }
  function otoTutup(acara) { return geserTanggal(acara, 0, -3, '23:59'); }

  function renderPengaturan() {
    S.belumDisimpan = false;
    var c = S.pengaturan.config, t = S.pengaturan.terpakai;
    var f = function (k, label, tipe, attr, hint) {
      return '<label for="c_' + k + '">' + label + '</label><input id="c_' + k + '" data-k="' + k + '" type="' + (tipe || 'text') + '" value="' + esc(c[k]) + '" ' + (attr || '') + '>' + (hint ? '<div class="hint">' + hint + '</div>' : '');
    };
    var h = '';
    h += '<div class="card"><h2>A. Info & jadwal acara</h2><div class="grid2">';
    h += '<div>' + f('nama_acara', 'Nama acara') + '</div>';
    h += '<div>' + f('tanggal_acara', 'Tanggal & jam acara', 'datetime-local') + '</div>';
    h += '</div><label for="c_deskripsi">Deskripsi</label><textarea id="c_deskripsi" data-k="deskripsi">' + esc(c.deskripsi) + '</textarea><div class="grid2">';
    h += '<div>' + f('lokasi', 'Lokasi') + '</div>';
    h += '<div>' + f('link_maps', 'Link Google Maps', 'text', 'placeholder="https://maps.app.goo.gl/…"') + '</div>';
    h += '<div>' + f('buka', 'Pendaftaran dibuka', 'datetime-local', '', 'Otomatis 1 bulan sebelum acara saat tanggal acara diubah. Boleh disesuaikan.') + '</div>';
    h += '<div>' + f('tutup', 'Pendaftaran ditutup', 'datetime-local', '', 'Otomatis H-3 pukul 23:59. Boleh disesuaikan.') + '</div>';
    h += '<div>' + f('early_bird_akhir', 'Early bird berakhir', 'date', '', 'Kosongkan jika tanpa early bird.') + '</div>';
    h += '<div>' + f('batas_bayar_jam', 'Batas waktu bayar (jam)', 'number', 'min="1"') + '</div>';
    h += '<div>' + f('kontak_wa', 'Nomor WA panitia (bantuan)', 'tel', 'placeholder="08…"') + '</div>';
    h += '</div></div>';

    h += '<div class="card"><h2>Formulir pendaftaran</h2>' +
      '<label for="c_asal_daftar">Pilihan asal peserta <span class="opsional">(satu per baris)</span></label>' +
      '<textarea id="c_asal_daftar" data-k="asal_daftar" style="min-height:130px" placeholder="Contoh:&#10;SAI Unit A&#10;SAI Unit B&#10;Komunitas lain&#10;Umum">' + esc(String(c.asal_daftar || '').split('|').join('\n')) + '</textarea>' +
      '<div class="hint">Pilihan <b>Lainnya…</b> (dengan isian bebas) otomatis ditambahkan di akhir. Kosongkan jika pertanyaan asal tidak diperlukan.</div>' +
      '<label class="cek" style="margin-top:16px"><input type="checkbox" id="c_pertanyaan_aktif"' + (c.pertanyaan_aktif !== 'tidak' ? ' checked' : '') + '> <span>Tampilkan kolom <b>Pertanyaan atau topik yang ingin dibahas</b> (opsional untuk peserta). Jika dimatikan, kolom ini hilang dari formulir.</span></label>' +
      '<label for="c_catatan_nama">Catatan penulisan nama</label>' +
      '<textarea id="c_catatan_nama" data-k="catatan_nama">' + esc(c.catatan_nama) + '</textarea>' +
      '<div class="hint">Muncul di bawah kolom nama. Bisa ditambah aturan gelar atau tenggat koreksi nama, misalnya "Tanpa gelar. Koreksi nama paling lambat H-3".</div></div>';
    h += '<div class="card"><h2>B. Jenis tiket & harga</h2>';
    h += '<div class="grid2"><div>' + f('kapasitas_total', 'Kapasitas total (orang)', 'number', 'min="1"', 'Sudah terdaftar: <b>' + t.orang + ' orang</b>') + '</div><div id="cekKapasitas" style="padding-top:38px"></div></div>';
    h += '<div class="grid2"><div>' + f('label_vip', 'Tulisan penanda tiket khusus', 'text', 'maxlength="20" placeholder="VIP"', 'Muncul sebagai lencana di tiket yang dicentang khusus: formulir, kartu harga, e-tiket, dashboard, dan layar check-in. Contoh: VIP, SPECIAL') + '</div></div>';
    h += '<p class="hint" style="margin-top:12px">Harga berlaku per tiket. Kursi = kuota × orang per tiket (contoh: Grup 5 orang dengan kuota 20 = 100 kursi). <b>Tampilan</b>: <b>Aktif</b> = bisa dibeli; <b>Abu-abu</b> = terlihat tetapi tidak bisa dipilih; <b>Sembunyi</b> = tidak muncul sama sekali. <b>Dijual</b>: pilih <i>Hanya tanggal tertentu</i> untuk tiket acara offline/pre-sale; pada tanggal itu tiket bisa dibeli walaupun pendaftaran umum belum dibuka. Terjual termasuk yang masih menunggu pembayaran; tiket yang sudah ada pendaftarnya tidak bisa dihapus.</p>';
    h += '<div id="tbJenis" class="jt-daftar"></div>';
    h += '<button class="btn sekunder kecil" id="tambahJenis">+ Tambah jenis tiket</button></div>';

    h += '<div class="card"><h2>C. Penitipan anak</h2>';
    h += '<label class="cek"><input type="checkbox" id="c_penitipan_aktif"' + (c.penitipan_aktif === 'ya' ? ' checked' : '') + '> <span>Aktifkan penitipan anak (jika dimatikan, pertanyaan ini hilang dari formulir)</span></label><div class="grid2">';
    h += '<div>' + f('penitipan_kapasitas', 'Kapasitas (jumlah anak)', 'number', 'min="0"', 'Sudah terdaftar: <b>' + t.anak + ' anak</b>') + '</div>';
    h += '<div>' + f('penitipan_biaya', 'Biaya per anak (Rp, 0 = gratis)', 'number', 'min="0"') + '</div>';
    h += '<div>' + f('penitipan_usia_min', 'Usia minimal (tahun)', 'number', 'min="0"') + '</div>';
    h += '<div>' + f('penitipan_usia_maks', 'Usia maksimal (tahun)', 'number', 'min="0"') + '</div>';
    h += '<div>' + f('penitipan_maks_per_pendaftar', 'Maksimal anak per pendaftar', 'number', 'min="1"') + '</div>';
    h += '</div></div>';

    h += '<div class="card"><h2>D. Pembayaran</h2><div class="grid2">';
    h += '<div><label for="c_bank">Bank</label><select id="c_bank" data-k="bank">' + ['BCA', 'Mandiri', 'BSI'].map(function (b) {
      return '<option value="' + b + '"' + (c.bank === b ? ' selected' : '') + '>' + (b === 'BSI' ? 'BSI (Bank Syariah Indonesia)' : b) + '</option>';
    }).join('') + '</select><div class="hint">Rekening tujuan transfer yang ditampilkan ke peserta.</div></div>';
    h += '<div>' + f('no_rekening', 'Nomor rekening', 'text', 'inputmode="numeric"') + '</div>';
    h += '<div>' + f('atas_nama', 'Atas nama') + '</div>';
    h += '</div></div>';

    h += '<div class="card" style="position:sticky;bottom:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">';
    h += '<button class="btn" id="simpanPengaturan">Simpan pengaturan</button><button class="btn sekunder" id="pratinjauForm">Pratinjau formulir</button>';
    h += '<span class="hint" id="pPesan"></span></div>';
    $('#pIsi').innerHTML = h;

    S.jenisEdit = S.pengaturan.jenis_tiket.map(function (j) { return Object.assign({}, j); });
    renderJenis();

    var elAcara = $('#c_tanggal_acara');
    elAcara.dataset.lama = elAcara.value;
    elAcara.addEventListener('change', function () {
      var lama = elAcara.dataset.lama, baru = elAcara.value;
      var b = $('#c_buka'), t2 = $('#c_tutup'), diubah = [];
      if (!b.value || b.value === otoBuka(lama)) { b.value = otoBuka(baru); diubah.push('buka'); }
      if (!t2.value || t2.value === otoTutup(lama)) { t2.value = otoTutup(baru); diubah.push('tutup'); }
      elAcara.dataset.lama = baru;
      if (diubah.length) A.toast('Tanggal ' + diubah.join(' & ') + ' pendaftaran disesuaikan otomatis.');
      else A.toast('Tanggal buka/tutup sudah diatur manual, jadi tidak diubah. Periksa kembali.');
    });
    $('#c_kapasitas_total').addEventListener('input', cekKapasitas);
    $('#tambahJenis').addEventListener('click', function () {
      S.jenisEdit.push({ id: '', nama: '', harga_normal: 0, harga_eb: 0, orang: 1, kuota: 0, tampilan: 'aktif', vip: false, keterangan: '', tanggal_jual: [], luar_jadwal: 'sembunyi', catatan_abu: '', terpakai: 0 });
      renderJenis();
    });
    $('#simpanPengaturan').addEventListener('click', simpanPengaturan);
    $('#pratinjauForm').addEventListener('click', pratinjau);
  }

  function renderJenis() {
    var opsi = function (nilai, daftar) {
      return daftar.map(function (o) { return '<option value="' + o[0] + '"' + (nilai === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    };
    $('#tbJenis').innerHTML = S.jenisEdit.map(function (j, i) {
      var berjadwal = (j.tanggal_jual || []).length > 0 || j._berjadwal;
      var h = '<div class="jt-kartu jt-' + (j.tampilan || 'aktif') + '" data-i="' + i + '">';
      h += '<div class="jt-kepala"><b>' + (esc(j.nama) || 'Tiket baru') + '</b>' + A.badgeVip(j) +
        '<span class="jt-terjual">Terjual: <b>' + j.terpakai + '</b></span>' +
        (j.terpakai ? '' : '<button class="btn sekunder kecil" data-hapus="' + i + '" type="button">Hapus</button>') + '</div>';
      h += '<div class="jt-grid">';
      h += '<div class="jt-lebar"><label>Nama tiket</label><input type="text" data-f="nama" value="' + esc(j.nama) + '" placeholder="Misalnya: Pre-sale Bazar Sekolah"></div>';
      h += '<div class="jt-lebar"><label>Keterangan / benefit <span class="opsional">(opsional)</span></label><input type="text" data-f="keterangan" value="' + esc(j.keterangan || '') + '"><div class="hint">Coret: <code>~~Rp 200.000~~</code> atau <code>&lt;s&gt;Rp 200.000&lt;/s&gt;</code> · Tebal: <code>**teks**</code></div></div>';
      h += '<div><label>Harga normal</label><input type="number" data-f="harga_normal" value="' + (j.harga_normal || '') + '" min="0"></div>';
      h += '<div><label>Harga early bird</label><input type="number" data-f="harga_eb" value="' + (j.harga_eb || '') + '" min="0" placeholder="opsional"></div>';
      h += '<div><label>Orang per tiket</label><input type="number" data-f="orang" value="' + j.orang + '" min="1" max="10"' + (j.terpakai ? ' disabled title="Tidak bisa diubah, sudah ada pendaftar"' : '') + '></div>';
      h += '<div><label>Kuota (tiket)</label><input type="number" data-f="kuota" value="' + (j.kuota || '') + '" min="' + j.terpakai + '"><div class="hint">= <b class="kursi">' + ((j.kuota || 0) * (j.orang || 1)) + '</b> kursi</div></div>';
      h += '<div><label>Tampilan</label><select data-f="tampilan">' + opsi(j.tampilan || 'aktif', [['aktif', 'Aktif (bisa dibeli)'], ['abu', 'Abu-abu (terlihat, tidak bisa dipilih)'], ['sembunyi', 'Sembunyi (tidak tampil)']]) + '</select></div>';
      h += '<div><label>Dijual</label><select data-f="mode_jadwal">' + opsi(berjadwal ? 'tanggal' : 'periode', [['periode', 'Selama periode pendaftaran'], ['tanggal', 'Hanya tanggal tertentu']]) + '</select></div>';
      if (berjadwal) {
        h += '<div class="jt-lebar jt-jadwal"><label>Tanggal jual <span class="opsional">(bisa lebih dari satu hari)</span></label><div class="jt-chips">' +
          (j.tanggal_jual || []).map(function (d, k) {
            return '<span class="chip aktif">' + esc(A.fmtTanggal(d, { weekday: 'short', month: 'short' })) + ' <button type="button" class="jt-hapus-tgl" data-k="' + k + '" aria-label="Hapus tanggal">×</button></span>';
          }).join('') + '</div>' +
          '<div class="baris-isi" style="margin-top:8px;max-width:360px"><input type="date" class="jt-tgl-baru"><button type="button" class="btn sekunder kecil jt-tambah-tgl">+ Tambah tanggal</button></div>' +
          ((j.tanggal_jual || []).length ? '' : '<div class="hint" style="color:var(--danger)">Belum ada tanggal: tiket ini tidak akan bisa dibeli.</div>') + '</div>';
        h += '<div><label>Di luar tanggal jual</label><select data-f="luar_jadwal">' + opsi(j.luar_jadwal || 'sembunyi', [['sembunyi', 'Sembunyikan'], ['abu', 'Tampil abu-abu']]) + '</select></div>';
      }
      if (j.tampilan === 'abu' || (berjadwal && j.luar_jadwal === 'abu')) {
        h += '<div class="jt-lebar"><label>Teks saat abu-abu <span class="opsional">(opsional)</span></label><input type="text" data-f="catatan_abu" maxlength="120" value="' + esc(j.catatan_abu || '') + '" placeholder="' +
          (berjadwal ? 'Otomatis: Hanya dijual pada (tanggal)' : 'Otomatis: Belum tersedia') + '"></div>';
      }
      h += '<div class="jt-cek"><label class="cek"><input type="checkbox" data-f="vip"' + (j.vip ? ' checked' : '') + '> <span>Tiket ' + esc(A.teksVip()) + '</span></label></div>';
      return h + '</div></div>';
    }).join('');

    $$('#tbJenis [data-f]').forEach(function (el) {
      var perlu = ['tampilan', 'mode_jadwal', 'luar_jadwal', 'vip'].indexOf(el.getAttribute('data-f')) >= 0; // ubah susunan kartu
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', function () {
        var i = +el.closest('[data-i]').getAttribute('data-i'), fld = el.getAttribute('data-f');
        var v = el.type === 'checkbox' ? el.checked : el.value;
        var jj = S.jenisEdit[i];
        if (fld === 'mode_jadwal') {
          jj._berjadwal = v === 'tanggal';
          if (!jj._berjadwal) jj.tanggal_jual = [];
        } else {
          if (fld === 'harga_normal' || fld === 'harga_eb' || fld === 'kuota' || fld === 'orang') v = Number(v) || 0;
          jj[fld] = v;
        }
        if (perlu) { renderJenis(); return; }
        el.closest('[data-i]').querySelector('.kursi').textContent = (jj.kuota || 0) * (jj.orang || 1);
        cekKapasitas();
      });
    });
    $$('#tbJenis .jt-tambah-tgl').forEach(function (b) {
      b.addEventListener('click', function () {
        var kartu = b.closest('[data-i]'), jj = S.jenisEdit[+kartu.getAttribute('data-i')];
        var v = kartu.querySelector('.jt-tgl-baru').value;
        if (!v) return A.toast('Pilih tanggal dulu.', true);
        var acara = String($('#c_tanggal_acara').value || '').slice(0, 10);
        if (acara && v > acara) return A.toast('Tanggal jual tidak boleh setelah tanggal acara.', true);
        jj.tanggal_jual = (jj.tanggal_jual || []).filter(function (x) { return x !== v; }).concat([v]).sort();
        jj._berjadwal = true;
        renderJenis();
      });
    });
    $$('#tbJenis .jt-hapus-tgl').forEach(function (b) {
      b.addEventListener('click', function () {
        var jj = S.jenisEdit[+b.closest('[data-i]').getAttribute('data-i')];
        jj.tanggal_jual.splice(+b.getAttribute('data-k'), 1);
        jj._berjadwal = true;
        renderJenis();
      });
    });
    $$('#tbJenis [data-hapus]').forEach(function (b) {
      b.addEventListener('click', function () { S.jenisEdit.splice(+b.getAttribute('data-hapus'), 1); renderJenis(); });
    });
    cekKapasitas();
  }

  function cekKapasitas() {
    var kap = Number($('#c_kapasitas_total').value) || 0;
    var kursi = S.jenisEdit.filter(function (j) { return j.tampilan !== 'sembunyi'; }).reduce(function (s, j) { return s + (j.kuota || 0) * (j.orang || 1); }, 0);
    $('#cekKapasitas').innerHTML = kursi > kap
      ? '<div class="banner warn" style="margin:0">Total kursi dari kuota tiket yang tampil: <b>' + kursi + ' orang</b>, melebihi kapasitas ' + kap + '. Penjualan akan berhenti otomatis saat kapasitas penuh.</div>'
      : '<div class="banner ok" style="margin:0">Total kursi dari kuota tiket yang tampil: <b>' + kursi + ' orang</b> (kapasitas ' + kap + ').</div>';
  }

  function kumpulkanPengaturan() {
    var c = {};
    $$('#pIsi [data-k]').forEach(function (el) { c[el.getAttribute('data-k')] = el.value; });
    c.penitipan_aktif = $('#c_penitipan_aktif').checked ? 'ya' : 'tidak';
    c.pertanyaan_aktif = $('#c_pertanyaan_aktif').checked ? 'ya' : 'tidak';
    return { config: c, jenis_tiket: S.jenisEdit.map(function (j) { return { id: j.id, nama: j.nama, harga_normal: j.harga_normal, harga_eb: j.harga_eb, orang: j.orang, kuota: j.kuota, vip: !!j.vip, keterangan: j.keterangan || '',
      tampilan: j.tampilan || 'aktif', tanggal_jual: j.tanggal_jual || [], luar_jadwal: j.luar_jadwal || 'sembunyi', catatan_abu: j.catatan_abu || '' }; }) };
  }

  function simpanPengaturan() {
    var tanpaTgl = S.jenisEdit.filter(function (j) { return j._berjadwal && !(j.tanggal_jual || []).length; })[0];
    if (tanpaTgl) return A.toast('Tiket "' + (tanpaTgl.nama || 'baru') + '" dijual pada tanggal tertentu, tapi belum ada tanggalnya. Tambahkan tanggal atau pilih "Selama periode pendaftaran".', true);
    var d = kumpulkanPengaturan();
    var lama = S.pengaturan.config;
    if (d.config.bank !== lama.bank && S.pengaturan.terpakai.pending > 0) {
      if (!confirm('Masih ada ' + S.pengaturan.terpakai.pending + ' pendaftar yang belum selesai membayar ke rekening ' + lama.bank + '.\n\nMereka tetap diarahkan ke rekening lama; pendaftar baru akan diarahkan ke ' + d.config.bank + '. Lanjutkan?')) return;
    }
    var btn = $('#simpanPengaturan'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    apiA('simpanPengaturan', d).then(function (r) {
      A.toast(r.pesan);
      return apiA('me').then(function (me) {
        S.bank = me.bank; S.acara = me.acara; A.setLabelVip(me.acara); S.batasJam = me.batas_bayar_jam; S.asal = me.asal || [];
        $('#mBank').textContent = S.bank; $('#judulAcara').textContent = S.acara.nama_acara;
      }).then(muatPengaturan);
    }).catch(function (e) {
      A.toast(e.message, true);
      $('#pPesan').innerHTML = '<span style="color:var(--danger)">' + esc(e.message) + '</span>';
      btn.disabled = false; btn.textContent = 'Simpan pengaturan';
    });
  }

  function pratinjau() {
    var d = kumpulkanPengaturan(), c = d.config, t = S.pengaturan.terpakai;
    var akhirEB = A.keDate(c.early_bird_akhir ? c.early_bird_akhir + 'T23:59' : '');
    var eb = !!akhirEB && new Date() <= akhirEB;
    var data = {
      acara: { nama_acara: c.nama_acara, deskripsi: c.deskripsi, tanggal_acara: c.tanggal_acara, lokasi: c.lokasi, link_maps: c.link_maps, kontak_wa: c.kontak_wa, label_vip: c.label_vip || 'VIP' },
      status: 'buka', buka: c.buka, tutup: c.tutup, early_bird: eb, early_bird_akhir: c.early_bird_akhir,
      batas_bayar_jam: Number(c.batas_bayar_jam) || 24,
      asal: String(c.asal_daftar || '').split(/[\n|]/).map(function (x) { return x.trim(); }).filter(function (x) { return x && x.toLowerCase() !== 'lainnya'; }),
      catatan_nama: c.catatan_nama,
      pertanyaan_aktif: c.pertanyaan_aktif === 'ya',
      tiket: S.jenisEdit.map(function (j) {
        // Meniru aturan tampil/jual di server untuk hari ini (WIB)
        var hariIni = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
        var tgl = j.tanggal_jual || [], sisa = Math.max(0, j.kuota - j.terpakai);
        var tampil = j.tampilan !== 'sembunyi', bisa = j.tampilan === 'aktif' && sisa > 0, alasan = sisa > 0 ? '' : 'Habis', kode = sisa > 0 ? 'jual' : 'habis';
        if (j.tampilan === 'abu') { alasan = j.catatan_abu || 'Belum tersedia'; kode = 'abu'; }
        else if (tgl.length && tgl.indexOf(hariIni) < 0) {
          bisa = false; tampil = tampil && j.luar_jadwal === 'abu'; kode = 'jadwal';
          var berikut = tgl.filter(function (x) { return x >= hariIni; });
          alasan = j.catatan_abu || (berikut.length ? 'Hanya dijual pada ' + berikut.map(function (x) { return A.fmtTanggal(x, { weekday: undefined, month: 'short' }); }).join(', ') : 'Masa penjualan sudah berakhir');
        }
        return { _tampil: tampil, id: j.id || ('baru' + Math.random()), nama: j.nama, orang: j.orang, vip: !!j.vip, keterangan: j.keterangan || '', harga: (eb && j.harga_eb) ? j.harga_eb : j.harga_normal, harga_normal: j.harga_normal, sisa: sisa, bisa_dibeli: bisa, alasan: alasan, kode_alasan: kode, berjadwal: tgl.length > 0 };
      }).filter(function (k) { return k._tampil; }),
      penitipan: {
        aktif: c.penitipan_aktif === 'ya', sisa: Math.max(0, Number(c.penitipan_kapasitas) - t.anak),
        usia_min: Number(c.penitipan_usia_min), usia_maks: Number(c.penitipan_usia_maks),
        biaya: Number(c.penitipan_biaya), maks: Number(c.penitipan_maks_per_pendaftar)
      }
    };
    A.simpan('ws_pratinjau', data);
    window.open('index.html?pratinjau=1', '_blank');
  }

  // ---------------- Landing page ----------------
  function muatLanding() {
    $('#lIsi').innerHTML = A.memuat('Memuat landing page…');
    apiA('getLanding').then(function (r) { S.landing = r; renderLanding(); })
      .catch(function (e) { $('#lIsi').innerHTML = '<div class="banner danger">' + esc(e.message) + '</div>'; });
  }

  /** Ambil nilai bertingkat, mis. ambilJalur(obj, 'hero.judul') */
  function ambilJalur(o, jalur) { return jalur.split('.').reduce(function (x, k) { return x == null ? x : x[k]; }, o); }
  function setelJalur(o, jalur, v) {
    var bag = jalur.split('.'), akhir = bag.pop();
    bag.reduce(function (x, k) { return x[k] = x[k] || {}; }, o)[akhir] = v;
  }

  function renderLanding() {
    S.belumDisimpan = false;
    var L = S.landing.landing;
    var teks = function (jalur, label, hint, panjang) {
      var v = ambilJalur(L, jalur) || '';
      return '<label>' + label + '</label>' + (panjang
        ? '<textarea data-l="' + jalur + '">' + esc(v) + '</textarea>'
        : '<input type="text" data-l="' + jalur + '" value="' + esc(v) + '">') + (hint ? '<div class="hint">' + hint + '</div>' : '');
    };
    var baris = function (jalur, label, hint) {
      return '<label>' + label + ' <span class="opsional">(satu per baris)</span></label><textarea data-l-baris="' + jalur + '" style="min-height:120px">' +
        esc((ambilJalur(L, jalur) || []).join('\n')) + '</textarea>' + (hint ? '<div class="hint">' + hint + '</div>' : '');
    };
    var pasang = function (jalur, kunci, label, contoh) {
      return '<label>' + label + ' <span class="opsional">(satu per baris, format: ' + contoh + ')</span></label><textarea data-l-pasang="' + jalur + '" data-kunci="' + kunci + '" style="min-height:110px">' +
        esc((ambilJalur(L, jalur) || []).map(function (x) { return kunci.split(',').map(function (k) { return x[k] || ''; }).join(' | '); }).join('\n')) + '</textarea>';
    };
    var h = '';
    h += '<div class="card"><h2>Landing page</h2>';
    h += '<label class="cek"><input type="checkbox" id="lAktif"' + (S.landing.aktif ? ' checked' : '') + '> <span><b>Tampilkan landing page</b> di halaman utama. Jika dimatikan, pengunjung langsung melihat formulir pendaftaran.</span></label>';
    h += '<p class="hint" style="margin-top:10px">Tanggal, jam, lokasi, harga, early bird, dan sisa kuota diambil otomatis dari <b>Pengaturan Acara</b>. Di semua teks bisa dipakai kode <code>{tanggal}</code>, <code>{jam}</code>, <code>{lokasi}</code>, dan <code>{nama_acara}</code>. Bagian yang dikosongkan tidak ditampilkan.</p></div>';

    var LOGO_ADA = [['assets/logo/logo-sai.png', 'Logo memanjang (latar putih)'], ['assets/logo/logo-sai-bulat.png', 'Logo bulat'], ['assets/logo/logo-sai-balon.png', 'Logo balon percakapan']];
    var g = L.logo || {}, fileLogo = g.file || '';
    var dikenal = LOGO_ADA.some(function (x) { return x[0] === fileLogo; });
    var cekL = function (jalur, label) { return '<label class="cek" style="margin:6px 0"><input type="checkbox" data-l-bool="' + jalur + '"' + (ambilJalur(L, jalur) ? ' checked' : '') + '> <span>' + label + '</span></label>'; };
    h += '<div class="card"><h2>Logo</h2>';
    h += cekL('logo.aktif', '<b>Tampilkan logo</b> di landing page');
    h += '<div class="grid2"><div><label>File logo</label><select id="lLogoPilih">' + LOGO_ADA.map(function (x) {
      return '<option value="' + x[0] + '"' + (x[0] === fileLogo ? ' selected' : '') + '>' + x[1] + '</option>';
    }).join('') + '<option value="__lain"' + (dikenal ? '' : ' selected') + '>Logo lain (tulis alamat file)…</option></select>' +
      '<input type="text" id="lLogoFile" data-l="logo.file" value="' + esc(fileLogo) + '" placeholder="assets/logo/nama-file.png atau https://…" style="margin-top:8px"' + (dikenal ? ' hidden' : '') + '>' +
      '<div class="hint">Logo lain: unggah file PNG/JPG ke folder <code>assets/logo/</code> di GitHub, lalu tulis <code>assets/logo/nama-file.png</code>.</div>';
    h += '<label>Latar logo</label><select data-l="logo.latar"><option value="putih"' + (g.latar !== 'tanpa' ? ' selected' : '') + '>Kotak putih (untuk logo berlatar putih)</option><option value="tanpa"' + (g.latar === 'tanpa' ? ' selected' : '') + '>Tanpa latar (untuk logo bulat/transparan)</option></select>';
    h += '<label>Ukuran di bagian pembuka & penutup</label><select data-l="logo.ukuran">' + [['kecil', 'Kecil'], ['sedang', 'Sedang'], ['besar', 'Besar']].map(function (x) {
      return '<option value="' + x[0] + '"' + ((g.ukuran || 'sedang') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
    }).join('') + '</select></div>';
    h += '<div><label>Tampil di</label>' + cekL('logo.di_header', 'Header (kiri atas, di samping nama penyelenggara)') + cekL('logo.di_hero', 'Bagian pembuka (di atas judul besar)') +
      cekL('logo.di_penutup', 'Bagian penutup (di atas kalimat penutup)') + cekL('logo.di_footer', 'Footer (paling bawah)') +
      '<label>Pratinjau</label><div class="logo-pratinjau"><img id="lLogoGambar" src="' + esc(fileLogo) + '" alt="Pratinjau logo"></div>' +
      '<div class="hint">Kosongkan nama penyelenggara di bagian 1 jika header cukup menampilkan logo saja.</div></div></div></div>';

    h += '<div class="card"><h2>1. Header & pembuka</h2><div class="grid2">';
    h += '<div>' + teks('header.organisasi', 'Nama penyelenggara (kiri atas)') + '</div><div>' + teks('header.label', 'Label di samping nama', 'Misalnya SQUAD 23') + '</div>';
    var LABEL_LOGO = [['', 'Tidak (pakai tulisan label)'], ['assets/logo/logo-squad23.png', 'Logo Squad 23']];
    var labelLogo = L.header.label_logo || '';
    var labelDikenal = LABEL_LOGO.some(function (x) { return x[0] === labelLogo; });
    h += '<div><label>Logo pengganti label</label><select id="lLabelPilih">' + LABEL_LOGO.map(function (x) {
      return '<option value="' + x[0] + '"' + (x[0] === labelLogo ? ' selected' : '') + '>' + x[1] + '</option>';
    }).join('') + '<option value="__lain"' + (labelDikenal ? '' : ' selected') + '>Logo lain (tulis alamat file)…</option></select>' +
      '<input type="text" id="lLabelFile" data-l="header.label_logo" value="' + esc(labelLogo) + '" placeholder="assets/logo/nama-file.png" style="margin-top:8px"' + (labelDikenal ? ' hidden' : '') + '>' +
      '<div class="hint">Jika dipilih, gambar ini tampil menggantikan tulisan label di header. Tulisan label tetap dipakai sebagai keterangan gambar.</div></div>';
    h += '<div><label>Pratinjau logo label</label><div class="logo-pratinjau tanpa-latar" id="lLabelPratinjau"><img id="lLabelGambar" alt="Pratinjau logo label"></div></div>';
    h += '<div>' + teks('hero.lencana', 'Lencana', 'Lencana merah EARLY BIRD muncul otomatis selama masa early bird') + '</div><div>' + teks('header.tombol', 'Tombol di header') + '</div></div>';
    h += teks('hero.judul', 'Judul besar') + teks('hero.kutipan', 'Kutipan (huruf miring emas)') + teks('hero.deskripsi', 'Deskripsi singkat', '', true);
    h += '<div class="grid2"><div>' + teks('hero.tombol', 'Tombol utama', 'Membawa pengunjung ke bagian harga') + '</div><div>' + teks('hero.tanya', 'Teks tautan tanya via WhatsApp', 'Menuju kontak pertama di bagian penutup') + '</div>';
    h += '<div>' + teks('hero.foto', 'Foto utama', 'Nama file di folder <code>assets/</code> GitHub (mis. <code>assets/pembicara.jpg</code>) atau alamat https://') + '</div><div>' + teks('hero.foto_alt', 'Keterangan foto (untuk pembaca layar)') + '</div></div></div>';

    h += '<div class="card"><h2>2. Pernahkah merasakan ini?</h2>' + teks('masalah.label', 'Label kecil') + teks('masalah.judul', 'Judul') +
      baris('masalah.poin', 'Poin kegelisahan') + teks('masalah.paragraf', 'Paragraf penjelasan', '', true) + teks('masalah.penutup', 'Kalimat penutup (tebal)') + '</div>';

    h += '<div class="card"><h2>3. Manfaat</h2>' + teks('manfaat.judul', 'Judul') + teks('manfaat.deskripsi', 'Deskripsi', '', true) +
      pasang('manfaat.kartu', 'judul,isi', 'Kartu manfaat', 'Judul | Isi') +
      '<div class="grid2"><div>' + teks('manfaat.bawa_judul', 'Judul daftar kiri') + baris('manfaat.bawa', 'Isi daftar kiri') + '</div>' +
      '<div>' + teks('manfaat.cocok_judul', 'Judul daftar kanan') + baris('manfaat.cocok', 'Isi daftar kanan') + '</div></div></div>';

    h += '<div class="card"><h2>4. Pembicara</h2><div class="grid2"><div>' + teks('pembicara.label', 'Label kecil') + '</div><div>' + teks('pembicara.nama', 'Nama pembicara', 'Kosongkan untuk menyembunyikan bagian ini') + '</div></div>' +
      teks('pembicara.bio', 'Bio singkat', '', true) + teks('pembicara.foto', 'Foto (dibuat bulat)', 'Boleh sama dengan foto utama') +
      pasang('pembicara.statistik', 'angka,label', 'Angka pencapaian', 'Angka | Keterangan') +
      teks('pembicara.testimoni', 'Testimoni', '', true) + teks('pembicara.testimoni_oleh', 'Nama pemberi testimoni') + '</div>';

    var opsiSorot = '<option value="">Tidak ada (semua kartu putih)</option>' + S.landing.tiket.map(function (t) {
      return '<option value="' + esc(t.id) + '"' + (L.harga.sorot === t.id ? ' selected' : '') + '>' + esc(t.nama) + (t.aktif ? '' : ' (nonaktif)') + '</option>';
    }).join('');
    h += '<div class="card"><h2>5. Harga</h2><p class="hint">Kartu harga dibuat otomatis dari semua jenis tiket yang <b>aktif</b> di Pengaturan Acara, lengkap dengan harga early bird, sisa kuota, dan status buka/tutup. Tiket ' + esc(A.teksVip()) + ' otomatis berwarna hijau tua.</p>' +
      teks('harga.judul', 'Judul bagian') + '<label>Kartu yang ditonjolkan (warna merah)</label><select data-l="harga.sorot">' + opsiSorot + '</select>' +
      teks('harga.catatan', 'Catatan di bawah kartu (merah)') + '</div>';

    h += '<div class="card"><h2>6. Pita rangkaian acara</h2><p class="hint">Kosongkan judul untuk menyembunyikan pita kuning ini.</p><div class="grid2"><div>' + teks('rangkaian.label', 'Label kecil') + '</div><div>' + teks('rangkaian.judul', 'Judul') + '</div></div>' +
      teks('rangkaian.isi', 'Isi', '', true) + '<div class="grid2"><div>' + teks('rangkaian.link_teks', 'Teks tautan') + '</div><div>' + teks('rangkaian.link_url', 'Alamat tautan (https://…)', 'Kosongkan jika belum ada') + '</div></div></div>';

    h += '<div class="card"><h2>7. Pertanyaan yang sering muncul (FAQ)</h2><div id="lFaq"></div><button class="btn sekunder kecil" type="button" id="lTambahFaq" style="margin-top:10px">+ Tambah pertanyaan</button></div>';

    h += '<div class="card"><h2>8. Penutup & kontak</h2><div class="grid2"><div>' + teks('penutup.judul1', 'Judul baris 1') + '</div><div>' + teks('penutup.judul2', 'Judul baris 2 (emas)') + '</div></div>' +
      teks('penutup.deskripsi', 'Kalimat di bawah judul') + pasang('penutup.kontak', 'nama,wa', 'Kontak WhatsApp', 'Nama | Nomor WA') +
      teks('penutup.pesan_wa', 'Pesan pembuka WhatsApp', 'Otomatis terisi saat pengunjung mengklik "Tanya dulu via WhatsApp" atau kartu kontak. Bisa memakai <code>{nama_kontak}</code> (nama kontak yang diklik), <code>{nama_acara}</code>, <code>{tanggal}</code>, <code>{jam}</code>, <code>{lokasi}</code>. Kosongkan jika tidak perlu pesan pembuka.', true) +
      teks('footer', 'Teks footer') +
      '<label class="cek" style="margin-top:14px"><input type="checkbox" id="lAhad"' + (L.ahad ? ' checked' : '') + '> <span>Tulis hari Minggu sebagai <b>Ahad</b></span></label></div>';

    h += '<div class="card" style="position:sticky;bottom:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn" id="lSimpan">Simpan landing page</button><button class="btn sekunder" id="lPratinjau">Pratinjau</button><span class="hint" id="lPesan"></span></div>';
    $('#lIsi').innerHTML = h;
    var pilihLogo = $('#lLogoPilih'), isiLogo = $('#lLogoFile'), gambarLogo = $('#lLogoGambar');
    var perbaruiLogo = function () {
      if (pilihLogo.value !== '__lain') isiLogo.value = pilihLogo.value;
      isiLogo.hidden = pilihLogo.value !== '__lain';
      gambarLogo.src = isiLogo.value;
      gambarLogo.parentNode.classList.toggle('tanpa-latar', $('[data-l="logo.latar"]').value === 'tanpa');
    };
    var pilihLabel = $('#lLabelPilih'), isiLabel = $('#lLabelFile');
    var perbaruiLabel = function () {
      if (pilihLabel.value !== '__lain') isiLabel.value = pilihLabel.value;
      isiLabel.hidden = pilihLabel.value !== '__lain';
      $('#lLabelGambar').src = isiLabel.value || '';
      $('#lLabelPratinjau').hidden = !isiLabel.value;
    };
    pilihLabel.addEventListener('change', perbaruiLabel);
    isiLabel.addEventListener('change', perbaruiLabel);
    perbaruiLabel();
    pilihLogo.addEventListener('change', perbaruiLogo);
    isiLogo.addEventListener('change', perbaruiLogo);
    $('[data-l="logo.latar"]').addEventListener('change', perbaruiLogo);
    perbaruiLogo();
    renderFaq(L.faq || []);
    $('#lTambahFaq').addEventListener('click', function () { var f = kumpulkanFaq(); f.push({ t: '', j: '' }); renderFaq(f); });
    $('#lSimpan').addEventListener('click', simpanLanding);
    $('#lPratinjau').addEventListener('click', function () {
      A.simpan('ws_pratinjau_landing', kumpulkanLanding());
      window.open('index.html?pratinjau=landing', '_blank');
    });
  }

  function renderFaq(list) {
    $('#lFaq').innerHTML = list.map(function (q, i) {
      return '<div class="faq-baris"><div class="baris-isi"><input type="text" class="fT" placeholder="Pertanyaan" value="' + esc(q.t) + '">' +
        '<button class="btn sekunder kecil fHapus" type="button" data-i="' + i + '">Hapus</button></div>' +
        '<textarea class="fJ" placeholder="Jawaban" style="margin-top:6px;min-height:64px">' + esc(q.j) + '</textarea></div>';
    }).join('') || '<p class="muted">Belum ada pertanyaan.</p>';
    $$('#lFaq .fHapus').forEach(function (b) {
      b.addEventListener('click', function () { var f = kumpulkanFaq(); f.splice(+b.getAttribute('data-i'), 1); renderFaq(f); });
    });
  }
  function kumpulkanFaq() {
    return $$('#lFaq .faq-baris').map(function (r) { return { t: r.querySelector('.fT').value.trim(), j: r.querySelector('.fJ').value.trim() }; });
  }

  function kumpulkanLanding() {
    var L = JSON.parse(JSON.stringify(S.landing.landing));
    $$('#lIsi [data-l]').forEach(function (el) { setelJalur(L, el.getAttribute('data-l'), el.value.trim()); });
    $$('#lIsi [data-l-baris]').forEach(function (el) {
      setelJalur(L, el.getAttribute('data-l-baris'), el.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean));
    });
    $$('#lIsi [data-l-pasang]').forEach(function (el) {
      var kunci = el.getAttribute('data-kunci').split(',');
      setelJalur(L, el.getAttribute('data-l-pasang'), el.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) {
        var bag = x.split('|'), o = {};
        kunci.forEach(function (k, i) { o[k] = i === kunci.length - 1 ? bag.slice(i).join('|').trim() : (bag[i] || '').trim(); });
        return o;
      }));
    });
    $$('#lIsi [data-l-bool]').forEach(function (el) { setelJalur(L, el.getAttribute('data-l-bool'), el.checked); });
    L.faq = kumpulkanFaq().filter(function (q) { return q.t; });
    L.ahad = $('#lAhad').checked;
    return L;
  }

  function simpanLanding() {
    var btn = $('#lSimpan'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    apiA('simpanLanding', { aktif: $('#lAktif').checked, landing: kumpulkanLanding() }).then(function (r) {
      A.toast(r.pesan); $('#lPesan').textContent = r.pesan; muatLanding();
    }).catch(function (e) {
      A.toast(e.message, true);
      $('#lPesan').innerHTML = '<span style="color:var(--danger)">' + esc(e.message) + '</span>';
      btn.disabled = false; btn.textContent = 'Simpan landing page';
    });
  }

  // ---------------- Sponsor ----------------
  var LABEL_SP = { baru: 'Baru', dihubungi: 'Sudah dihubungi', deal: 'Deal', batal: 'Batal' };
  var URUTAN_SP = ['baru', 'dihubungi', 'deal', 'batal'];
  var TINGKAT = [['platinum', 'Platinum'], ['gold', 'Gold'], ['silver', 'Silver'], ['bronze', 'Bronze'], ['lain', 'Lainnya']];
  S.sp = { data: [], filter: 'semua', cari: '', mode: 'daftar', atur: null, termuat: false };

  function bukaSponsor() {
    var koor = S.admin && S.admin.peran === 'koordinator';
    $('#spMode').hidden = !koor;
    $('#spMode').innerHTML = [['daftar', 'Calon sponsor'], ['atur', 'Pengaturan halaman sponsor']].map(function (m) {
      return '<button class="chip' + (S.sp.mode === m[0] ? ' aktif' : '') + '" data-m="' + m[0] + '">' + m[1] + '</button>';
    }).join('');
    $('#spDaftar').hidden = S.sp.mode !== 'daftar';
    $('#spAtur').hidden = S.sp.mode !== 'atur';
    if (S.sp.mode === 'atur') muatAturSponsor();
    else if (!S.sp.termuat) muatSponsor();
    else renderSponsor();
  }
  $('#spMode').addEventListener('click', function (e) {
    var m = e.target.getAttribute('data-m');
    if (m) { S.sp.mode = m; bukaSponsor(); }
  });

  function muatSponsor() {
    $('#tbSponsor').innerHTML = '<tr><td colspan="6">' + A.memuat() + '</td></tr>';
    apiA('sponsorList').then(function (r) { S.sp.data = r.sponsor; S.sp.termuat = true; renderSponsor(); })
      .catch(function (e) { $('#tbSponsor').innerHTML = '<tr><td colspan="6"><div class="banner danger">' + esc(e.message) + '</div></td></tr>'; });
  }
  $('#spMuat').addEventListener('click', muatSponsor);
  $('#spCari').addEventListener('input', function (e) { S.sp.cari = e.target.value; renderSponsor(); });
  $('#spChips').addEventListener('click', function (e) {
    var f = e.target.getAttribute('data-f');
    if (f) { S.sp.filter = f; renderSponsor(); }
  });

  function badgeSp(st) { return '<span class="badge sp-st-' + st + '">' + esc(LABEL_SP[st] || st) + '</span>'; }

  function renderSponsor() {
    var d = S.sp.data, c = { semua: d.length };
    URUTAN_SP.forEach(function (s) { c[s] = d.filter(function (x) { return x.status === s; }).length; });
    $('#spStat').innerHTML = URUTAN_SP.map(function (s) {
      return '<div class="stat"><div class="angka">' + c[s] + '</div><div class="lbl">' + LABEL_SP[s] + '</div></div>';
    }).join('');
    $('#spChips').innerHTML = ['semua'].concat(URUTAN_SP).map(function (s) {
      return '<button class="chip' + (S.sp.filter === s ? ' aktif' : '') + '" data-f="' + s + '">' + (s === 'semua' ? 'Semua' : LABEL_SP[s]) + ' (' + c[s] + ')</button>';
    }).join('');
    var q = S.sp.cari.toLowerCase().trim();
    var tampil = d.filter(function (x) {
      if (S.sp.filter !== 'semua' && x.status !== S.sp.filter) return false;
      var qWA = /^[+\d][\d\s-]*$/.test(q) ? q.replace(/[^\d]/g, '').replace(/^0/, '62') : '';
      return !q || (qWA.length >= 5 && String(x.wa).indexOf(qWA) >= 0) || [x.instansi, x.nama, x.wa, x.paket, x.email, x.id].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    $('#tbSponsor').innerHTML = tampil.length ? tampil.map(function (x) {
      return '<tr><td><small>' + A.fmtWaktu(x.waktu) + '</small></td><td><b>' + esc(x.paket) + '</b></td>' +
        '<td>' + esc(x.instansi) + '<br><small class="muted">' + esc(x.nama) + '</small></td>' +
        '<td><small>+' + esc(x.wa) + (x.email ? '<br>' + esc(x.email) : '') + '</small></td>' +
        '<td>' + badgeSp(x.status) + (x.catatan ? '<br><small class="muted">' + esc(x.catatan.length > 60 ? x.catatan.slice(0, 60) + '…' : x.catatan) + '</small>' : '') + '</td>' +
        '<td><button class="btn sekunder kecil" data-sp="' + esc(x.id) + '">Detail</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="muted">' + (d.length ? 'Tidak ada yang cocok.' : 'Belum ada calon sponsor yang mengisi formulir.') + '</td></tr>';
    $$('#tbSponsor [data-sp]').forEach(function (b) { b.addEventListener('click', function () { detailSponsor(b.getAttribute('data-sp')); }); });
  }

  function pesanSponsor(x) {
    return 'Halo ' + x.nama + ', terima kasih atas minat ' + x.instansi + ' untuk menjadi sponsor ' + (S.acara.nama_acara || 'acara kami') +
      '. Saya ' + (S.admin.nama || '') + ' dari tim kemitraan. Boleh kami jelaskan lebih lanjut mengenai paket ' + x.paket + '?';
  }

  function detailSponsor(id) {
    var x = S.sp.data.filter(function (y) { return y.id === id; })[0];
    if (!x) return;
    var h = '<h2>' + esc(x.instansi) + '</h2><p class="muted" style="margin-top:-4px">' + esc(x.id) + ' · masuk ' + A.fmtWaktu(x.waktu) + '</p><dl class="dl">';
    h += '<dt>Paket</dt><dd><b>' + esc(x.paket) + '</b></dd><dt>Nama</dt><dd>' + esc(x.nama) + '</dd>';
    h += '<dt>WhatsApp</dt><dd>+' + esc(x.wa) + '</dd><dt>Email</dt><dd>' + (x.email ? '<a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a>' : '-') + '</dd>';
    h += '<dt>Pesan</dt><dd style="white-space:pre-line">' + esc(x.pesan || '-') + '</dd>';
    if (x.diubah_oleh) h += '<dt>Terakhir diubah</dt><dd>' + esc(x.diubah_oleh) + ', ' + A.fmtWaktu(x.diubah_waktu) + '</dd>';
    h += '</dl><div class="btn-grup" style="margin:14px 0"><a class="btn wa" target="_blank" rel="noopener" href="' + esc(A.linkWA(x.wa, pesanSponsor(x))) + '">Hubungi via WhatsApp</a>';
    if (x.email) h += '<a class="btn sekunder" href="mailto:' + esc(x.email) + '?subject=' + encodeURIComponent('Kemitraan ' + (S.acara.nama_acara || '')) + '">Kirim email</a>';
    h += '</div><label for="spStatus">Status follow-up</label><select id="spStatus">' + URUTAN_SP.map(function (s) {
      return '<option value="' + s + '"' + (x.status === s ? ' selected' : '') + '>' + LABEL_SP[s] + '</option>';
    }).join('') + '</select>';
    h += '<label for="spCatatan">Catatan panitia</label><textarea id="spCatatan" maxlength="1000" placeholder="Misalnya: sudah kirim proposal, tunggu jawaban Senin">' + esc(x.catatan || '') + '</textarea>';
    h += '<div class="btn-grup" style="margin-top:14px"><button class="btn" id="spSimpanStatus">Simpan</button></div>';
    bukaModal(h);
    $('#spSimpanStatus').addEventListener('click', function () {
      var btn = this; btn.disabled = true; btn.textContent = 'Menyimpan…';
      apiA('sponsorUbah', { id: x.id, status: $('#spStatus').value, catatan: $('#spCatatan').value }).then(function (r) {
        S.sp.data = S.sp.data.map(function (y) { return y.id === x.id ? r.sponsor : y; });
        renderSponsor(); tutupModal(); A.toast('Status tersimpan.');
      }).catch(function (e) { A.toast(e.message, true); btn.disabled = false; btn.textContent = 'Simpan'; });
    });
  }

  $('#spCsv').addEventListener('click', function () {
    var baris = [['Kode', 'Masuk', 'Paket', 'Nama', 'Instansi', 'WhatsApp', 'Email', 'Pesan', 'Status', 'Catatan', 'Diubah oleh']];
    S.sp.data.forEach(function (x) {
      baris.push([x.id, A.fmtWaktu(x.waktu), x.paket, x.nama, x.instansi, '+' + x.wa, x.email, x.pesan, LABEL_SP[x.status], x.catatan, x.diubah_oleh]);
    });
    A.unduh('calon-sponsor.csv', A.csv(baris), 'text/csv');
  });

  // ----- Pengaturan halaman sponsor (koordinator) -----
  function muatAturSponsor() {
    $('#spAtur').innerHTML = A.memuat('Memuat pengaturan sponsor…');
    apiA('getSponsor').then(function (r) { S.sp.atur = r; renderAturSponsor(); })
      .catch(function (e) { $('#spAtur').innerHTML = '<div class="banner danger">' + esc(e.message) + '</div>'; });
  }

  function renderAturSponsor() {
    S.belumDisimpan = false;
    var P = S.sp.atur.sponsor;
    var teks = function (jalur, label, hint, panjang) {
      var v = ambilJalur(P, jalur) || '';
      return '<label>' + label + '</label>' + (panjang ? '<textarea data-s="' + jalur + '">' + esc(v) + '</textarea>'
        : '<input type="text" data-s="' + jalur + '" value="' + esc(v) + '">') + (hint ? '<div class="hint">' + hint + '</div>' : '');
    };
    var pasang = function (jalur, kunci, label, contoh) {
      return '<label>' + label + ' <span class="opsional">(satu per baris, format: ' + contoh + ')</span></label><textarea data-s-pasang="' + jalur + '" data-kunci="' + kunci + '" style="min-height:110px">' +
        esc((ambilJalur(P, jalur) || []).map(function (x) { return kunci.split(',').map(function (k) { return x[k] || ''; }).join(' | '); }).join('\n')) + '</textarea>';
    };
    var cek = function (jalur, label) { return '<label class="cek" style="margin:6px 0"><input type="checkbox" data-s-bool="' + jalur + '"' + (ambilJalur(P, jalur) ? ' checked' : '') + '> <span>' + label + '</span></label>'; };
    var urlHalaman = A.halaman('sponsorship.html');
    var h = '<div class="card"><h2>Halaman sponsor</h2>';
    h += cek('aktif', '<b>Tampilkan halaman sponsor dan formulir minat</b>. Jika dimatikan, bilah bawah dan bagian kemitraan di landing page ikut hilang (logo sponsor tetap tampil).');
    h += '<p class="hint">Alamat halaman: <a href="' + esc(urlHalaman) + '" target="_blank" rel="noopener">' + esc(urlHalaman) + '</a></p>';
    h += teks('notif_email', 'Email penerima notifikasi', 'Setiap ada calon sponsor baru, email berisi datanya dikirim ke sini. Pisahkan dengan koma untuk lebih dari satu alamat.' +
      (S.sp.atur.kuota_email !== null && S.sp.atur.kuota_email !== undefined ? ' Sisa kuota email hari ini: <b>' + S.sp.atur.kuota_email + '</b>.' : ''));
    h += '</div>';

    h += '<div class="card"><h2>1. Ajakan di landing page</h2><div class="grid2"><div>' +
      cek('bilah.aktif', '<b>Bilah yang menempel di bawah layar</b>') + teks('bilah.teks', 'Teks bilah') + teks('bilah.tombol', 'Teks tombol bilah') +
      '<div class="hint">Muncul setelah pengunjung menggeser melewati bagian pembuka, dan bisa ditutup pengunjung.</div></div><div>' +
      cek('bagian.aktif', '<b>Bagian "Peluang kemitraan"</b> sebelum penutup') + teks('bagian.judul', 'Judul') + teks('bagian.isi', 'Isi', '', true) + teks('bagian.tombol', 'Teks tombol') + '</div></div></div>';

    h += '<div class="card"><h2>2. Pembuka halaman sponsor</h2>' + teks('hero.label', 'Label kecil') + teks('hero.judul', 'Judul besar') + teks('hero.deskripsi', 'Deskripsi', '', true) +
      pasang('angka', 'angka,label', 'Angka kunci', 'Angka | Keterangan') + '</div>';

    h += '<div class="card"><h2>3. Tujuan, audiens & promosi</h2>' + teks('tujuan.judul', 'Judul tujuan') + teks('tujuan.isi', 'Isi tujuan', '', true) +
      '<div class="grid2"><div>' + teks('audiens.judul', 'Judul audiens') + pasang('audiens.poin', 'judul,isi', 'Poin audiens', 'Judul | Isi') + '</div>' +
      '<div>' + teks('promosi.judul', 'Judul promosi') + pasang('promosi.poin', 'judul,isi', 'Jalur promosi', 'Kanal | Isi') + '</div></div></div>';

    h += '<div class="card"><h2>4. Paket kemitraan</h2><p class="hint">Paket <b>utama</b> tampil sebagai kartu besar (paket pertama berwarna hijau), paket <b>lain</b> sebagai kartu kecil di bawahnya. Paket berstatus <b>penuh</b> tampil abu-abu dan tidak bisa dipilih di formulir.</p><div id="spPaket"></div>' +
      '<button class="btn sekunder kecil" type="button" id="spTambahPaket" style="margin-top:10px">+ Tambah paket</button></div>';

    h += '<div class="card"><h2>5. Penempatan brand & linimasa</h2>' + teks('penempatan.judul', 'Judul') + teks('penempatan.deskripsi', 'Deskripsi') +
      pasang('penempatan.poin', 'judul,isi', 'Titik penempatan', 'Tempat | Paket') +
      '<div style="margin-top:14px">' + cek('linimasa.aktif', '<b>Tampilkan linimasa kemitraan</b>') + '</div>' + teks('linimasa.judul', 'Judul linimasa') +
      pasang('linimasa.poin', 'tanggal,isi', 'Tanggal penting', 'Tanggal | Keterangan') + '</div>';

    h += '<div class="card"><h2>6. Proposal, formulir & kontak</h2><div class="grid2"><div>' +
      teks('proposal.file', 'File proposal (PDF)', 'File ada di <code>assets/proposal-sponsor.pdf</code>. Untuk mengganti, unggah PDF baru ke GitHub dengan nama yang sama. Kosongkan untuk menyembunyikan tombol unduh.') +
      teks('proposal.tombol', 'Teks tombol unduh') + '</div><div>' + teks('form.judul', 'Judul formulir') + teks('form.deskripsi', 'Keterangan formulir', '', true) + '</div></div>' +
      teks('form.sukses', 'Pesan setelah formulir terkirim', '', true) +
      '<div class="grid2"><div>' + teks('pic.judul', 'Judul kontak') + pasang('pic.kontak', 'nama,wa', 'PIC sponsor', 'Nama | Nomor WA') + '</div><div>' +
      teks('pic.email', 'Email kemitraan (ditampilkan)') + teks('pic.pesan_wa', 'Pesan pembuka WhatsApp', 'Bisa memakai <code>{nama_kontak}</code> dan <code>{nama_acara}</code>.', true) + '</div></div></div>';

    h += '<div class="card"><h2>7. Logo sponsor</h2><p class="hint">Tambahkan logo setelah sponsor deal. Logo tampil di bagian <b>Didukung oleh</b> landing page (Platinum paling besar, lalu Gold, lalu sisanya), dan di <b>e-tiket peserta</b> bila dicentang (proposal: Tiket QR untuk Platinum).</p>' +
      '<div class="grid2"><div>' + cek('logo.di_landing', 'Tampilkan logo di landing page') + teks('logo.judul', 'Judul bagian logo') + '</div><div>' + teks('logo.judul_tiket', 'Judul logo di e-tiket') + '</div></div>' +
      '<div id="spLogo" style="margin-top:12px"></div><button class="btn sekunder kecil" type="button" id="spTambahLogo" style="margin-top:10px">+ Tambah logo sponsor</button></div>';

    h += '<div class="card" style="position:sticky;bottom:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn" id="spSimpan">Simpan pengaturan sponsor</button><button class="btn sekunder" id="spPratinjau">Pratinjau halaman</button><span class="hint" id="spPesan"></span></div>';
    $('#spAtur').innerHTML = h;
    renderPaketSp(P.paket || []);
    renderLogoSp(P.logo.daftar || []);
    $('#spTambahPaket').addEventListener('click', function () {
      var p = kumpulkanPaketSp(); p.push({ kode: '', nama: '', harga: '', slot: '', kelompok: 'utama', status: 'tersedia', penanda: '', manfaat: [] }); renderPaketSp(p);
    });
    $('#spTambahLogo').addEventListener('click', function () {
      var l = kumpulkanLogoSp(); l.push({ nama: '', file: '', tingkat: 'gold', tautan: '', di_tiket: false }); renderLogoSp(l);
    });
    $('#spSimpan').addEventListener('click', simpanAturSponsor);
    $('#spPratinjau').addEventListener('click', function () {
      A.simpan('ws_pratinjau_sponsor', kumpulkanAturSponsor());
      window.open('sponsorship.html?pratinjau=1', '_blank');
    });
  }

  function renderPaketSp(list) {
    var pilih = function (kelas, nilai, opsi) {
      return '<select class="' + kelas + '">' + opsi.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === nilai ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
    };
    $('#spPaket').innerHTML = list.map(function (p, i) {
      return '<div class="jt-kartu sp-paket-edit' + (p.status === 'penuh' ? ' jt-abu' : '') + '" data-kode="' + esc(p.kode || '') + '"><div class="jt-grid">' +
        '<div><label>Nama paket</label><input type="text" class="pNama" value="' + esc(p.nama) + '"></div>' +
        '<div><label>Harga (teks)</label><input type="text" class="pHarga" value="' + esc(p.harga) + '" placeholder="Rp25 jt"></div>' +
        '<div><label>Slot</label><input type="text" class="pSlot" value="' + esc(p.slot) + '" placeholder="2–3 slot"></div>' +
        '<div><label>Penanda</label><input type="text" class="pPenanda" value="' + esc(p.penanda) + '" placeholder="Sisa 1 slot"></div>' +
        '<div><label>Tampil sebagai</label>' + pilih('pKelompok', p.kelompok, [['utama', 'Kartu utama'], ['lain', 'Kartu kecil (lain)']]) + '</div>' +
        '<div><label>Status</label>' + pilih('pStatus', p.status, [['tersedia', 'Tersedia'], ['penuh', 'Penuh']]) + '</div>' +
        '<div class="jt-lebar"><label>Manfaat <span class="opsional">(satu per baris)</span></label><textarea class="pManfaat" style="min-height:90px">' + esc((p.manfaat || []).join('\n')) + '</textarea></div>' +
        '</div><div class="btn-grup" style="margin-top:8px">' + (i > 0 ? '<button class="btn sekunder kecil pNaik" type="button" data-i="' + i + '">↑ Naikkan</button>' : '') +
        '<button class="btn sekunder kecil pHapus" type="button" data-i="' + i + '">Hapus paket</button></div></div>';
    }).join('') || '<p class="muted">Belum ada paket.</p>';
    $$('#spPaket .pHapus').forEach(function (b) { b.addEventListener('click', function () { var p = kumpulkanPaketSp(); p.splice(+b.getAttribute('data-i'), 1); renderPaketSp(p); }); });
    $$('#spPaket .pNaik').forEach(function (b) {
      b.addEventListener('click', function () { var p = kumpulkanPaketSp(), i = +b.getAttribute('data-i'); var x = p[i]; p[i] = p[i - 1]; p[i - 1] = x; renderPaketSp(p); });
    });
  }
  function kumpulkanPaketSp() {
    return $$('#spPaket .sp-paket-edit').map(function (k) {
      var v = function (c) { return k.querySelector(c).value.trim(); };
      return { kode: k.getAttribute('data-kode') || '', nama: v('.pNama'), harga: v('.pHarga'), slot: v('.pSlot'), penanda: v('.pPenanda'), kelompok: v('.pKelompok'), status: v('.pStatus'),
        manfaat: v('.pManfaat').split('\n').map(function (x) { return x.trim(); }).filter(Boolean) };
    });
  }

  function renderLogoSp(list) {
    $('#spLogo').innerHTML = list.map(function (l, i) {
      return '<div class="faq-baris sp-logo-baris"><div class="sp-logo-grid">' +
        '<div class="logo-pratinjau tanpa-latar sp-logo-pratinjau"><img class="lGambar" src="' + esc(l.file) + '" alt=""' + (l.file ? '' : ' hidden') + '></div>' +
        '<div><label>Nama sponsor</label><input type="text" class="lNama" value="' + esc(l.nama) + '">' +
        '<label>Tingkat</label><select class="lTingkat">' + TINGKAT.map(function (t) { return '<option value="' + t[0] + '"' + (l.tingkat === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
        '<label class="cek" style="margin-top:10px"><input type="checkbox" class="lTiket"' + (l.di_tiket ? ' checked' : '') + '> <span>Tampil di e-tiket peserta</span></label></div>' +
        '<div><label>File logo</label><input type="text" class="lFile" value="' + esc(l.file) + '" placeholder="https://… atau assets/sponsor/nama.png">' +
        '<input type="file" class="lUnggah" accept="image/png,image/jpeg,image/webp" style="margin-top:8px"><div class="hint lStatus">Pilih gambar untuk diunggah ke Google Drive (PNG transparan paling bagus).</div>' +
        '<label>Tautan saat logo diklik <span class="opsional">(opsional)</span></label><input type="text" class="lTautan" value="' + esc(l.tautan) + '" placeholder="https://situs-sponsor.com"></div>' +
        '</div><div class="btn-grup" style="margin-top:8px"><button class="btn sekunder kecil lHapus" type="button" data-i="' + i + '">Hapus logo</button></div></div>';
    }).join('') || '<p class="muted">Belum ada logo sponsor.</p>';
    $$('#spLogo .sp-logo-baris').forEach(function (b, i) {
      var file = b.querySelector('.lFile'), img = b.querySelector('.lGambar');
      var segar = function () { img.src = file.value.trim(); img.hidden = !file.value.trim(); };
      file.addEventListener('change', segar);
      b.querySelector('.lTingkat').addEventListener('change', function () { if (this.value === 'platinum') b.querySelector('.lTiket').checked = true; });
      b.querySelector('.lHapus').addEventListener('click', function () { var l = kumpulkanLogoSp(); l.splice(i, 1); renderLogoSp(l); });
      b.querySelector('.lUnggah').addEventListener('change', function () {
        var f = this.files[0], status = b.querySelector('.lStatus'), input = this;
        if (!f) return;
        status.textContent = 'Mengunggah…'; input.disabled = true;
        siapkanLogo(f).then(function (x) {
          return apiA('unggahLogoSponsor', { mime: x.mime, data: x.data, nama: b.querySelector('.lNama').value || f.name.replace(/\.\w+$/, '') });
        }).then(function (r) {
          file.value = r.url; segar();
          status.innerHTML = '<span style="color:var(--ok)">Terunggah. Jangan lupa klik Simpan pengaturan sponsor.</span>';
        }).catch(function (e) {
          status.innerHTML = '<span style="color:var(--danger)">' + esc(e.message) + '</span>';
        }).then(function () { input.disabled = false; input.value = ''; });
      });
    });
  }
  function kumpulkanLogoSp() {
    return $$('#spLogo .sp-logo-baris').map(function (b) {
      return { nama: b.querySelector('.lNama').value.trim(), file: b.querySelector('.lFile').value.trim(), tingkat: b.querySelector('.lTingkat').value,
        tautan: b.querySelector('.lTautan').value.trim(), di_tiket: b.querySelector('.lTiket').checked };
    });
  }

  /** Logo diperkecil (maks. lebar 1000 px) tanpa menghilangkan latar transparan */
  function siapkanLogo(file) {
    return new Promise(function (resolve, reject) {
      if (['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) < 0) return reject(new Error('Format logo harus PNG, JPG, atau WEBP.'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var bacaAsli = function () {
          var fr = new FileReader();
          fr.onload = function () { resolve({ mime: file.type, data: String(fr.result).split(',')[1] }); };
          fr.onerror = function () { reject(new Error('File tidak terbaca.')); };
          fr.readAsDataURL(file);
        };
        if (img.naturalWidth <= 1000 && file.size <= 1.4 * 1024 * 1024) return bacaAsli();
        var skala = Math.min(1, 1000 / img.naturalWidth), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * skala); c.height = Math.round(img.naturalHeight * skala);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var data = c.toDataURL('image/png');
        if (data.length * 0.75 > 1.4 * 1024 * 1024) data = c.toDataURL('image/webp', 0.9);
        resolve({ mime: data.slice(5, data.indexOf(';')), data: data.split(',')[1] });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Gambar tidak terbaca.')); };
      img.src = url;
    });
  }

  function kumpulkanAturSponsor() {
    var P = JSON.parse(JSON.stringify(S.sp.atur.sponsor));
    $$('#spAtur [data-s]').forEach(function (el) { setelJalur(P, el.getAttribute('data-s'), el.value.trim()); });
    $$('#spAtur [data-s-pasang]').forEach(function (el) {
      var kunci = el.getAttribute('data-kunci').split(',');
      setelJalur(P, el.getAttribute('data-s-pasang'), el.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) {
        var bag = x.split('|'), o = {};
        kunci.forEach(function (k, i) { o[k] = i === kunci.length - 1 ? bag.slice(i).join('|').trim() : (bag[i] || '').trim(); });
        return o;
      }));
    });
    $$('#spAtur [data-s-bool]').forEach(function (el) { setelJalur(P, el.getAttribute('data-s-bool'), el.checked); });
    P.paket = kumpulkanPaketSp().filter(function (p) { return p.nama; });
    P.logo.daftar = kumpulkanLogoSp().filter(function (l) { return l.file; });
    return P;
  }

  function simpanAturSponsor() {
    var btn = $('#spSimpan'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    apiA('simpanSponsor', { sponsor: kumpulkanAturSponsor() }).then(function (r) {
      A.toast(r.pesan); muatAturSponsor();
    }).catch(function (e) {
      A.toast(e.message, true);
      $('#spPesan').innerHTML = '<span style="color:var(--danger)">' + esc(e.message) + '</span>';
      btn.disabled = false; btn.textContent = 'Simpan pengaturan sponsor';
    });
  }

  // ---------------- Pembaruan otomatis versi ----------------
  // Dashboard boleh memuat versi baru sendiri, kecuali ada jendela detail terbuka atau isian pengaturan belum disimpan
  S.belumDisimpan = false;
  ['#tPengaturan', '#tLanding', '#spAtur'].forEach(function (sel) {
    var el = $(sel);
    var tandai = function (e) { if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) S.belumDisimpan = true; };
    if (el) { el.addEventListener('input', tandai); el.addEventListener('change', tandai); }
  });
  A.aturSibuk(function () { return $('#modal').classList.contains('tampil') || S.belumDisimpan; });

  // ---------------- Mode pemeliharaan ----------------
  function renderBannerPemeliharaan() {
    var el = $('#bannerPemeliharaan'), aktif = S.pemeliharaan && S.pemeliharaan.aktif;
    el.hidden = !aktif;
    $('#btnPemeliharaan').textContent = aktif ? 'Pemeliharaan: AKTIF' : 'Pemeliharaan';
    if (!aktif) { el.innerHTML = ''; return; }
    el.innerHTML = '<span>Mode pemeliharaan AKTIF: pengunjung tidak bisa mendaftar, mengunggah bukti, atau mengisi formulir sponsor. E-tiket tetap bisa dibuka.</span>' +
      (S.admin.peran === 'koordinator' ? '<button class="btn kecil" id="matikanCepat">Matikan sekarang</button>' : '');
    var m = $('#matikanCepat');
    if (m) m.addEventListener('click', function () { setPemeliharaan(false, null, m); });
  }

  function setPemeliharaan(aktif, pesan, btn) {
    if (btn) { btn.disabled = true; }
    var data = { aktif: aktif };
    if (pesan !== null && pesan !== undefined) data.pesan = pesan;
    return apiA('setPemeliharaan', data).then(function (r) {
      S.pemeliharaan = r.pemeliharaan; renderBannerPemeliharaan();
      if (!aktif) setTimeout(A.cekVersi, 1500); // pembaruan selesai: pindah ke versi baru bila ada
      A.toast(aktif ? 'Mode pemeliharaan dinyalakan. Pengunjung melihat layar pembaruan paling lambat 30 detik lagi.' : 'Mode pemeliharaan dimatikan. Situs kembali normal.');
      if ($('#modal').classList.contains('tampil') && $('#pmPesan')) tutupModal();
    }).catch(function (e) { A.toast(e.message, true); if (btn) btn.disabled = false; });
  }

  $('#btnPemeliharaan').addEventListener('click', function () {
    var P = S.pemeliharaan || {};
    var h = '<h2>Mode pemeliharaan ' + (P.aktif ? '<span class="badge st-ditolak">AKTIF</span>' : '<span class="badge">mati</span>') + '</h2>';
    h += '<p>Nyalakan saat memperbarui situs (mengunggah file baru ke GitHub atau memasang Code.gs baru). Selama aktif:</p><ul style="margin:0 0 12px;padding-left:20px;line-height:1.7">' +
      '<li>Pengunjung melihat layar <b>"Sedang ada pembaruan"</b> dengan pesan di bawah, dan halaman terbuka sendiri setelah dimatikan.</li>' +
      '<li>Pendaftaran, unggah bukti, dan formulir sponsor ditutup sementara. Data yang sudah masuk aman.</li>' +
      '<li><b>E-tiket tetap bisa dibuka</b>, dan dashboard serta check-in tetap berjalan.</li>' +
      '<li>Anda dan panitia yang <b>sedang login di browser yang sama</b> tetap bisa membuka semua halaman untuk uji coba.</li></ul>';
    h += '<label for="pmPesan">Pesan untuk pengunjung</label><textarea id="pmPesan" maxlength="300" placeholder="' + esc(P.bawaan || '') + '">' + esc(P.pesan || '') + '</textarea>';
    h += '<div class="hint">Kosongkan untuk memakai pesan bawaan.</div>';
    h += '<div class="btn-grup" style="margin-top:16px">' + (P.aktif
      ? '<button class="btn" id="pmMatikan">Matikan pemeliharaan</button><button class="btn sekunder" id="pmSimpan">Simpan pesan saja</button>'
      : '<button class="btn bahaya" id="pmNyalakan">Nyalakan pemeliharaan</button>') + '</div>';
    h += '<p class="hint" style="margin-top:14px">Jika dashboard tidak bisa dibuka saat pembaruan, gunakan menu <b>Tiket Workshop → Mode pemeliharaan</b> di Google Sheet.</p>';
    bukaModal(h);
    var pesan = function () { return $('#pmPesan').value; };
    if ($('#pmNyalakan')) $('#pmNyalakan').addEventListener('click', function () { setPemeliharaan(true, pesan(), this); });
    if ($('#pmMatikan')) $('#pmMatikan').addEventListener('click', function () { setPemeliharaan(false, pesan(), this); });
    if ($('#pmSimpan')) $('#pmSimpan').addEventListener('click', function () { setPemeliharaan(true, pesan(), this); });
  });

  // ---------------- Log ----------------
  function muatLog() {
    $('#tbLog').innerHTML = '<tr><td colspan="5">' + A.memuat() + '</td></tr>';
    apiA('log').then(function (r) {
      $('#tbLog').innerHTML = r.log.length ? r.log.map(function (l) {
        return '<tr><td><small>' + A.fmtWaktu(l.waktu) + '</small></td><td>' + esc(l.admin) + '</td><td>' + (l.aksi === 'unggah_gagal' ? '<span class="badge st-ditolak">gagal unggah</span>' : esc(l.aksi)) + '</td><td>' + esc(l.kode) + '</td><td style="white-space:pre-line"><small>' + esc(l.detail) + '</small></td></tr>';
      }).join('') : '<tr><td colspan="5" class="muted">Belum ada log.</td></tr>';
    }).catch(function (e) { A.toast(e.message, true); });
  }
  $('#btnLog').addEventListener('click', muatLog);

  mulai();
})();
