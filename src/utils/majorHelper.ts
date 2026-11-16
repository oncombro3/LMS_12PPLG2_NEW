import { INITIAL_MAJORS } from '../data/schoolData';
import { ClassRoom, MajorItem } from '../types';

export interface ResolvedProgramKeahlian {
  majorCode: string;
  majorName: string;
  formatted: string;
  isAll?: boolean;
}

const MAJOR_ALIASES: Array<{ keywords: string[]; code: string; fallbackName: string }> = [
  {
    keywords: ['pplg', 'rpl', 'pengembangan perangkat lunak', 'rekayasa perangkat lunak'],
    code: 'PPLG',
    fallbackName: 'Pengembangan Perangkat Lunak & Gim',
  },
  {
    keywords: ['tjkt', 'tkj', 'teknik jaringan komputer', 'teknik komputer'],
    code: 'TJKT',
    fallbackName: 'Teknik Jaringan Komputer dan Telekomunikasi',
  },
  {
    keywords: ['dkv', 'mm', 'multimedia', 'desain komunikasi visual'],
    code: 'DKV',
    fallbackName: 'Desain Komunikasi Visual',
  },
  {
    keywords: ['pm', 'bdp', 'pemasaran', 'bisnis daring'],
    code: 'PM',
    fallbackName: 'Pemasaran',
  },
  {
    keywords: ['ph', 'perhotelan', 'akomodasi perhotelan', 'hospitality'],
    code: 'PH',
    fallbackName: 'Perhotelan',
  },
  {
    keywords: ['mplb', 'otkp', 'manajemen perkantoran', 'otomatisasi tata kelola perkantoran'],
    code: 'MPLB',
    fallbackName: 'Manajemen Perkantoran dan Layanan Bisnis',
  },
];

/**
 * Normalisasi angka Romawi tingkat kelas (X/XI/XII <-> 10/11/12) untuk pencocokan nama rombel.
 */
export function normalizeRombelKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^xii\b/, '12')
    .replace(/^xi\b/, '11')
    .replace(/^x\b/, '10');
}

function buildFormattedLabel(majorName: string, majorCode: string): string {
  const cleanName = majorName.trim();
  const cleanCode = majorCode.trim().toUpperCase();

  if (!cleanName && !cleanCode) return 'Umum / Lintas Jurusan';
  if (!cleanName) return cleanCode;
  if (!cleanCode) return cleanName;
  if (cleanName.toUpperCase() === cleanCode) return cleanName;
  if (cleanName.toUpperCase().includes(`(${cleanCode})`)) return cleanName;
  return `${cleanName} (${cleanCode})`;
}

function findMajorInCatalog(
  majorsList: MajorItem[],
  codeHint?: string,
  nameHint?: string
): { code: string; name: string } | null {
  const cleanCode = (codeHint || '').trim().toLowerCase();
  const cleanName = (nameHint || '').trim().toLowerCase();

  if (cleanCode) {
    const byCode = majorsList.find((m) => m.code.trim().toLowerCase() === cleanCode);
    if (byCode) return { code: byCode.code.toUpperCase(), name: byCode.name };
  }

  if (cleanName) {
    const byName = majorsList.find((m) => {
      const mName = m.name.trim().toLowerCase();
      return (
        mName === cleanName ||
        mName.includes(cleanName) ||
        cleanName.includes(mName)
      );
    });
    if (byName) return { code: byName.code.toUpperCase(), name: byName.name };
  }

  // Cek alias standar (mis. "Pengembangan Perangkat Lunak & Gim" -> PPLG, "Pemasaran" -> PM, "RPL" -> PPLG)
  const combined = `${cleanCode} ${cleanName}`.trim();
  if (combined) {
    for (const alias of MAJOR_ALIASES) {
      if (alias.keywords.some((kw) => combined === kw || new RegExp(`\\b${kw}\\b`, 'i').test(combined) || combined.includes(kw))) {
        const fromCatalog = majorsList.find((m) => m.code.toUpperCase() === alias.code);
        return {
          code: alias.code,
          name: fromCatalog?.name || alias.fallbackName,
        };
      }
    }
  }

  return null;
}

/**
 * Menentukan Program Keahlian & singkatannya secara dinamis dari nama Rombel / Kelas yang dipilih.
 * Contoh:
 * - "12 PPLG 2" -> Pengembangan Perangkat Lunak & Gim (PPLG)
 * - "11 TJKT 2" -> Teknik Jaringan Komputer dan Telekomunikasi (TJKT)
 * - "10 PM 1"   -> Pemasaran (PM)
 */
export function resolveProgramKeahlian(
  rombelOrClass?: string,
  classes: ClassRoom[] = [],
  majors: MajorItem[] = INITIAL_MAJORS,
  options?: {
    explicitMajorCode?: string;
    explicitMajorName?: string;
    allLabel?: string;
  }
): ResolvedProgramKeahlian {
  const majorsList = majors && majors.length > 0 ? majors : INITIAL_MAJORS;
  const raw = (rombelOrClass || '').trim();
  const lower = raw.toLowerCase();

  if (
    !raw ||
    lower === 'all' ||
    lower.includes('semua rombel') ||
    lower.includes('seluruh rombel') ||
    lower.includes('semua kelas')
  ) {
    const allText = options?.allLabel || 'Semua Program Keahlian';
    return {
      majorCode: 'ALL',
      majorName: allText,
      formatted: allText,
      isAll: true,
    };
  }

  // 1. Cari kecocokan langsung di daftar master Rombel / Kelas
  const normalizedTarget = normalizeRombelKey(raw);
  const matchedClass = classes.find((c) => {
    const cName = (c.name || '').trim();
    return (
      cName.toLowerCase() === lower ||
      normalizeRombelKey(cName) === normalizedTarget
    );
  });

  if (matchedClass) {
    const catalogMatch = findMajorInCatalog(
      majorsList,
      matchedClass.majorCode,
      matchedClass.majorName
    );
    if (catalogMatch) {
      return {
        majorCode: catalogMatch.code,
        majorName: catalogMatch.name,
        formatted: buildFormattedLabel(catalogMatch.name, catalogMatch.code),
      };
    }
    const fallbackCode = (matchedClass.majorCode || '').trim().toUpperCase();
    const fallbackName = (matchedClass.majorName || '').trim();
    if (fallbackCode || fallbackName) {
      return {
        majorCode: fallbackCode || fallbackName,
        majorName: fallbackName || fallbackCode,
        formatted: buildFormattedLabel(fallbackName, fallbackCode),
      };
    }
  }

  // 2. Cek kode / nama jurusan yang terkandung dalam string Rombel (mis. "11 TJKT 2", "10 PM 1", "XI Pemasaran 1")
  const sortedMajors = [...majorsList].sort((a, b) => b.code.length - a.code.length);
  for (const m of sortedMajors) {
    const codeRegex = new RegExp(`(^|[^a-z0-9])${m.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
    if (codeRegex.test(raw) || lower.includes(m.name.trim().toLowerCase())) {
      return {
        majorCode: m.code.toUpperCase(),
        majorName: m.name,
        formatted: buildFormattedLabel(m.name, m.code),
      };
    }
  }

  // 3. Cek alias keyword pada string Rombel
  for (const alias of MAJOR_ALIASES) {
    const matched = alias.keywords.some((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(raw) || lower.includes(kw);
    });
    if (matched) {
      const fromCatalog = majorsList.find((m) => m.code.toUpperCase() === alias.code);
      const majorName = fromCatalog?.name || alias.fallbackName;
      return {
        majorCode: alias.code,
        majorName,
        formatted: buildFormattedLabel(majorName, alias.code),
      };
    }
  }

  // 4. Gunakan explicit hint dari user/profil jika tersedia
  if (options?.explicitMajorCode || options?.explicitMajorName) {
    const explicitMatch = findMajorInCatalog(
      majorsList,
      options.explicitMajorCode,
      options.explicitMajorName
    );
    if (explicitMatch) {
      return {
        majorCode: explicitMatch.code,
        majorName: explicitMatch.name,
        formatted: buildFormattedLabel(explicitMatch.name, explicitMatch.code),
      };
    }
    const c = (options.explicitMajorCode || '').trim().toUpperCase();
    const n = (options.explicitMajorName || '').trim();
    if (c || n) {
      return {
        majorCode: c || n,
        majorName: n || c,
        formatted: buildFormattedLabel(n, c),
      };
    }
  }

  return {
    majorCode: '-',
    majorName: 'Umum / Lintas Jurusan',
    formatted: 'Umum / Lintas Jurusan',
  };
}

/**
 * Format baris Kompetensi Keahlian pada Kop Surat resmi sekolah.
 */
export function formatKopKompetensiLine(
  majors: MajorItem[] = INITIAL_MAJORS,
  mode: 'full' | 'compact' = 'full'
): string {
  const majorsList = majors && majors.length > 0 ? majors : INITIAL_MAJORS;
  if (mode === 'compact') {
    return `Kompetensi Keahlian: ${majorsList.map((m) => m.code).join(' • ')}`;
  }
  return `Kompetensi Keahlian: ${majorsList.map((m) => `${m.name} (${m.code})`).join(' • ')}`;
}
