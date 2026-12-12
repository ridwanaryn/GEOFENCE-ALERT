import bcrypt from 'bcryptjs';
import { HazardZone, SafetyGuideline, UserRecord } from '../types.js';

export function buildSeedUsers(): UserRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'admin@bpbd.demo',
      passwordHash: bcrypt.hashSync('admin123', 8),
      fullName: 'Petugas BPBD Sleman (Admin)',
      role: 'BPBD_ADMIN',
      agencyName: 'BPBD DIY / Pusat',
      createdAt: now,
    },
    {
      id: '00000000-0000-4000-8000-000000000002',
      email: 'relawan@bpbd.demo',
      passwordHash: bcrypt.hashSync('relawan123', 8),
      fullName: 'Siti Rahma (Relawan SAR)',
      role: 'VOLUNTEER',
      agencyName: 'Relawan Kebencanaan',
      createdAt: now,
    },
  ];
}

export function buildSeedGuidelines(): SafetyGuideline[] {
  const now = new Date().toISOString();
  return [
    {
      id: '10000000-0000-4000-8000-000000000001',
      hazardType: 'VOLCANO',
      titleId: 'Panduan Keselamatan Erupsi Gunung Api',
      titleEn: 'Volcanic Eruption Safety Guidelines',
      dosId: [
        'Segera menjauh keluar dari radius bahaya yang ditetapkan PVMBG / Badan Geologi.',
        'Gunakan masker atau kain basah untuk melindungi pernapasan dari abu vulkanik.',
        'Gunakan kacamata pelindung dan pakaian lengan panjang saat hujan abu.',
        'Pantau arahan resmi BPBD dan Badan Geologi melalui aplikasi.',
      ],
      dontsId: [
        'Jangan memasuki kawasan rawan bencana (KRB) dan radius sektoral kawah.',
        'Jangan beraktivitas di lembah atau tepi sungai yang berhulu di puncak saat hujan (bahaya lahar).',
        'Jangan memercayai berita hoaks; verifikasi melalui MAGMA Indonesia / BPBD.',
      ],
      dosEn: [
        'Immediately evacuate outside the danger radius declared by PVMBG / Badan Geologi.',
        'Wear a mask or damp cloth over your nose and mouth to protect against volcanic ash.',
        'Wear protective goggles and long sleeves during ashfall.',
        'Follow official instructions from BPBD and Badan Geologi.',
      ],
      dontsEn: [
        'Do not enter designated restricted hazard zones (KRB) or crater radii.',
        'Do not stay near river valleys originating from the summit during rain (lahar risk).',
        'Do not spread unverified rumors; verify via MAGMA Indonesia / BPBD.',
      ],
      sourceLabel: 'Badan Geologi (PVMBG)',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      hazardType: 'EARTHQUAKE',
      titleId: 'Panduan Keselamatan Gempa Bumi',
      titleEn: 'Earthquake Safety Guidelines',
      dosId: [
        'Lakukan DROP, COVER, HOLD ON: merunduk, lindungi kepala/leher di bawah meja kokoh.',
        'Setelah guncangan berhenti, keluar menuju ruang terbuka yang aman dari tiang listrik dan kaca.',
        'Periksa kondisi struktur bangunan sebelum masuk kembali; waspadai gempa susulan.',
      ],
      dontsId: [
        'Jangan menggunakan lift saat atau segera setelah gempa bumi.',
        'Jangan berdiri di dekat jendela kaca, lemari tinggi, atau tebing curam.',
        'Jangan menyalakan api terbuka jika mencium bau kebocoran gas.',
      ],
      dosEn: [
        'DROP, COVER, and HOLD ON under a sturdy table away from windows.',
        'Once shaking stops, evacuate calmly to an open area clear of power lines and buildings.',
        'Inspect structural damage before re-entering and stay alert for aftershocks.',
      ],
      dontsEn: [
        'Do not use elevators during or immediately after an earthquake.',
        'Do not stand near glass windows, tall shelves, or steep unstable slopes.',
        'Do not light open flames if you smell a gas leak.',
      ],
      sourceLabel: 'Badan Geologi (PVMBG) / BMKG',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      hazardType: 'TSUNAMI',
      titleId: 'Panduan Keselamatan Potensi Tsunami',
      titleEn: 'Tsunami Potential Safety Guidelines',
      dosId: [
        'Jika gempa terasa kuat atau lama di pantai, segera evakuasi ke dataran tinggi tanpa menunggu sirine.',
        'Ikuti jalur rambu evakuasi tsunami menuju titik aman minimal ketinggian > 10-20 meter.',
        'Tetap di tempat tinggi hingga otoritas resmi menyatakan peringatan berakhir.',
      ],
      dontsId: [
        'Jangan kembali ke pantai untuk mengambil barang atau melihat air laut surut.',
        'Jangan berkendara memadati jalan sempit jika evakuasi berjalan kaki lebih cepat.',
      ],
      dosEn: [
        'If strong or prolonged shaking occurs near the coast, move inland to high ground immediately.',
        'Follow official tsunami evacuation signs to elevation > 10-20 meters.',
        'Stay on high ground until authorities issue an official all-clear.',
      ],
      dontsEn: [
        'Do not return to the shoreline to retrieve belongings or watch receding water.',
        'Do not block narrow coastal roads with vehicles if walking is faster.',
      ],
      sourceLabel: 'Badan Geologi / BMKG',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000004',
      hazardType: 'LANDSLIDE',
      titleId: 'Panduan Keselamatan Gerakan Tanah / Longsor',
      titleEn: 'Landslide / Ground Movement Guidelines',
      dosId: [
        'Waspada saat hujan deras berkepanjangan di lereng curam atau tebing.',
        'Segera mengungsi jika muncul retakan tanah baru, air keruh dari lereng, atau pohon/tiang miring.',
        'Laporkan tanda awal retakan tanah kepada perangkat desa atau BPBD.',
      ],
      dontsId: [
        'Jangan bertahan di kaki tebing atau di dekat alur sungai saat hujan lebat.',
        'Jangan melintasi jalan dengan material longsoran aktif tanpa pengamanan petugas.',
      ],
      dosEn: [
        'Stay alert during heavy prolonged rainfall on steep slopes or cliffs.',
        'Evacuate immediately if new ground cracks, muddy spring water, or tilting trees appear.',
        'Report early slope crack signs to local officials or BPBD.',
      ],
      dontsEn: [
        'Do not remain at the base of steep cliffs or river channels during heavy rain.',
        'Do not cross roads covered by active landslide debris without official clearance.',
      ],
      sourceLabel: 'Badan Geologi (PVMBG)',
      updatedAt: now,
    },
  ];
}

export function buildSeedHazardZones(): HazardZone[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'volcano:MER',
      source: 'DEMO_MOCK',
      hazardType: 'VOLCANO',
      name: 'Gunung Merapi',
      alertLevel: 4,
      alertTier: 'CRITICAL',
      lat: -7.5407,
      lng: 110.4457,
      defaultRadiusM: 7000,
      overrideRadiusM: null,
      effectiveRadiusM: 7000,
      customPolygon: null,
      magnitude: null,
      depthKm: null,
      tsunamiPotential: false,
      officialSummary: 'Level IV (Awas) — Potensi guguran lava dan awan panas guguran.',
      rekomendasiId:
        'Masyarakat agar tidak melakukan kegiatan apapun di daerah potensi bahaya radius 7 km dari puncak Gunung Merapi dan mewaspadai bahaya lahar di sungai berhulu puncak.',
      rekomendasiEn:
        'Do not conduct any activities within the 7 km hazard radius from Mount Merapi summit and stay alert for lahar flows along summit-fed rivers.',
      isActive: true,
      eventOccurredAt: now,
      expiresAt: null,
      updatedAt: now,
    },
    {
      id: 'volcano:SMR',
      source: 'DEMO_MOCK',
      hazardType: 'VOLCANO',
      name: 'Gunung Semeru',
      alertLevel: 3,
      alertTier: 'CRITICAL',
      lat: -8.108,
      lng: 112.92,
      defaultRadiusM: 5000,
      overrideRadiusM: null,
      effectiveRadiusM: 5000,
      customPolygon: null,
      magnitude: null,
      depthKm: null,
      tsunamiPotential: false,
      officialSummary: 'Level III (Siaga) — Erupsi strombolian & awan panas Besuk Kobokan.',
      rekomendasiId:
        'Tidak beraktivitas dalam radius 5 km dari kawah/puncak Gunung Api Semeru karena rawan lontaran batu pijar dan menjauhi Besuk Kobokan sejauh 13 km.',
      rekomendasiEn:
        'Avoid all activity within 5 km of the Mount Semeru crater due to incandescent rock ejecta and stay 13 km clear of the Besuk Kobokan sector.',
      isActive: true,
      eventOccurredAt: now,
      expiresAt: null,
      updatedAt: now,
    },
    {
      id: 'volcano:KRA',
      source: 'DEMO_MOCK',
      hazardType: 'VOLCANO',
      name: 'Gunung Anak Krakatau',
      alertLevel: 3,
      alertTier: 'CRITICAL',
      lat: -6.102,
      lng: 105.423,
      defaultRadiusM: 5000,
      overrideRadiusM: null,
      effectiveRadiusM: 5000,
      customPolygon: null,
      magnitude: null,
      depthKm: null,
      tsunamiPotential: false,
      officialSummary: 'Level III (Siaga) — Aktivitas vulkanik Selat Sunda.',
      rekomendasiId:
        'Masyarakat/wisatawan tidak diperbolehkan mendekati Gunung Anak Krakatau dalam radius 5 km dari kawah aktif.',
      rekomendasiEn:
        'Public and tourists must not approach Anak Krakatau within a 5 km radius of the active crater.',
      isActive: true,
      eventOccurredAt: now,
      expiresAt: null,
      updatedAt: now,
    },
    {
      id: 'volcano:BRO',
      source: 'DEMO_MOCK',
      hazardType: 'VOLCANO',
      name: 'Gunung Bromo',
      alertLevel: 2,
      alertTier: 'ADVISORY',
      lat: -7.942,
      lng: 112.953,
      defaultRadiusM: 3000,
      overrideRadiusM: null,
      effectiveRadiusM: 3000,
      customPolygon: null,
      magnitude: null,
      depthKm: null,
      tsunamiPotential: false,
      officialSummary: 'Level II (Waspada) — Hembusan asap kawah putih tipis hingga sedang.',
      rekomendasiId:
        'Masyarakat dan wisatawan diimbau tidak memasuki radius 3 km dari kawah aktif Gunung Bromo.',
      rekomendasiEn:
        'Visitors and residents are advised not to enter a 3 km radius around the active Mount Bromo crater.',
      isActive: true,
      eventOccurredAt: now,
      expiresAt: null,
      updatedAt: now,
    },
  ];
}
