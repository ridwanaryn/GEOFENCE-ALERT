import { CreateZoneInput } from '../db/store.js';
import { buildSeedHazardZones } from '../db/seeds/seedData.js';

export type DemoScenarioName = 'MERAPI_AWAS' | 'SEMERU_VEN' | 'YOGYA_QUAKE_M62' | 'RESET';

export function getMockHazardFixtures(): CreateZoneInput[] {
  return buildSeedHazardZones();
}

export function buildDemoScenarioZones(scenario: DemoScenarioName): CreateZoneInput[] {
  const now = new Date().toISOString();
  switch (scenario) {
    case 'MERAPI_AWAS':
      return [
        {
          id: 'volcano:MER',
          source: 'DEMO_MOCK',
          hazardType: 'VOLCANO',
          name: 'Gunung Merapi (SIMULASI AWAS)',
          alertLevel: 4,
          alertTier: 'CRITICAL',
          lat: -7.5407,
          lng: 110.4457,
          defaultRadiusM: 7000,
          officialSummary: 'SIMULASI: Level IV (Awas) — Awan panas guguran teramati menuju barat daya.',
          rekomendasiId:
            'Segera evakuasi ke luar radius 7 km dari puncak Gunung Merapi. Gunakan masker dan ikuti arahan BPBD.',
          rekomendasiEn:
            'Evacuate outside the 7 km radius from Mount Merapi summit immediately. Wear a mask and follow BPBD guidance.',
          isActive: true,
          eventOccurredAt: now,
        },
      ];
    case 'SEMERU_VEN':
      return [
        {
          id: 'demo:ven:SMR',
          source: 'DEMO_MOCK',
          hazardType: 'VOLCANO_VEN',
          name: 'Erupsi Gunung Semeru (VEN)',
          alertLevel: 4,
          alertTier: 'CRITICAL',
          lat: -8.108,
          lng: 112.92,
          defaultRadiusM: 10000,
          officialSummary: 'SIMULASI VEN: Letusan teramati kolom abu 1.500 m di atas puncak.',
          rekomendasiId:
            'Jangan beraktivitas di sektor tenggara Besuk Kobokan sejauh 13 km dan radius 10 km dari kawah.',
          rekomendasiEn:
            'Avoid the southeastern Besuk Kobokan sector up to 13 km and stay outside a 10 km radius of the crater.',
          isActive: true,
          eventOccurredAt: now,
          expiresAt: new Date(Date.now() + 6 * 3_600_000).toISOString(),
        },
      ];
    case 'YOGYA_QUAKE_M62':
      return [
        {
          id: 'demo:quake:YOGYA62',
          source: 'DEMO_MOCK',
          hazardType: 'EARTHQUAKE',
          name: 'Gempa M 6.2 · Bantul DIY (SIMULASI)',
          alertLevel: 62,
          alertTier: 'CRITICAL',
          lat: -7.95,
          lng: 110.35,
          defaultRadiusM: 50000,
          magnitude: 6.2,
          depthKm: 12,
          tsunamiPotential: false,
          officialSummary: 'SIMULASI: Gempa bumi dangkal M 6.2 kedalaman 12 km, tidak berpotensi tsunami.',
          rekomendasiId:
            'Keluar ke ruang terbuka aman dari bangunan retak dan waspadai gempa susulan.',
          rekomendasiEn:
            'Move to an open area away from damaged structures and remain alert for aftershocks.',
          isActive: true,
          eventOccurredAt: now,
          expiresAt: new Date(Date.now() + 24 * 3_600_000).toISOString(),
        },
      ];
    case 'RESET':
      return [];
  }
}

export function buildMockMyLocationPayload(lat: number, lng: number) {
  // Simulate high landslide susceptibility around Majalengka (-6.83.. -7.05, 108.1..108.4)
  const inMajalengka = lat >= -7.1 && lat <= -6.7 && lng >= 108.0 && lng <= 108.5;
  return {
    success: true,
    data: {
      provinsi: inMajalengka ? 'JAWA BARAT' : 'DI YOGYAKARTA',
      kab_kota: inMajalengka ? 'MAJALENGKA' : 'SLEMAN',
      volcano: inMajalengka
        ? null
        : {
            namobj: 'MERAPI',
            remark: 'Kawasan Rawan Bencana III Gunung Merapi',
            indga: 3,
          },
      ground_movement: {
        unsur: inMajalengka ? 'Tinggi' : 'Rendah',
        keterangan: inMajalengka
          ? 'Zona kerentanan gerakan tanah tinggi terutama saat curah hujan intensitas tinggi.'
          : 'Zona kerentanan gerakan tanah rendah.',
      },
      earthquake: {
        kelas: 'Kawasan Rawan Bencana Gempabumi Menengah',
        namobj: 'Skala intensitas VI-VII MMI',
      },
    },
  };
}
