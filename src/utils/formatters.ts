import type { AdminOrgType, LocaleCode, UserRoleLabel } from '../types/cognitive';
import type { IqAgeBand } from '../types/iq';

/**
 * Formats an integer with the proper ordinal suffix:
 * EN: 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 11 -> "11th", 82 -> "82nd".
 * HI: 82 -> "82वां" (natural Hindi percentile rank label).
 */
export function formatOrdinal(n: number, locale: LocaleCode = 'en'): string {
  if (!Number.isFinite(n)) return '—';
  const rounded = Math.round(n);
  if (locale === 'hi') {
    return `${rounded}वां`;
  }
  const abs = Math.abs(rounded);
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${rounded}th`;
  }
  switch (abs % 10) {
    case 1:
      return `${rounded}st`;
    case 2:
      return `${rounded}nd`;
    case 3:
      return `${rounded}rd`;
    default:
      return `${rounded}th`;
  }
}

export interface AgeBandOption {
  value: IqAgeBand;
  label: string;
  shortLabel: string;
  description: string;
}

export const AGE_BAND_OPTIONS: ReadonlyArray<AgeBandOption> = [
  {
    value: '8-15',
    label: 'Kids (8–15 yrs)',
    shortLabel: 'Kids (8–15)',
    description: 'Fun star tiers, visual prompts & gentle optional timer',
  },
  {
    value: '16-17',
    label: 'Teen (16–17 yrs)',
    shortLabel: 'Teen (16–17)',
    description: 'Youth reasoning calibration',
  },
  {
    value: '18-50',
    label: 'Adult (18–50 yrs)',
    shortLabel: 'Adult (18–50)',
    description: 'Standard adult benchmark',
  },
  {
    value: '51-60',
    label: 'Mature (51–60 yrs)',
    shortLabel: 'Mature (51–60)',
    description: 'Age-adjusted benchmark',
  },
  {
    value: '61+',
    label: 'Senior (61+ yrs)',
    shortLabel: 'Senior (61+)',
    description: 'Senior wellness calibration',
  },
];

export const AGE_BAND_OPTIONS_HI: ReadonlyArray<AgeBandOption> = [
  {
    value: '8-15',
    label: 'बच्चे (8–15 वर्ष)',
    shortLabel: 'बच्चे (8–15)',
    description: 'मज़ेदार स्टार बैज, आसान सवाल और बिना टाइमर का विकल्प',
  },
  {
    value: '16-17',
    label: 'किशोर (16–17 वर्ष)',
    shortLabel: 'किशोर (16–17)',
    description: 'किशोर छात्रों के लिए आकलन',
  },
  {
    value: '18-50',
    label: 'वयस्क (18–50 वर्ष)',
    shortLabel: 'वयस्क (18–50)',
    description: 'मानक वयस्क स्तर',
  },
  {
    value: '51-60',
    label: 'परिपक्व (51–60 वर्ष)',
    shortLabel: 'परिपक्व (51–60)',
    description: 'उम्र के अनुसार आकलन',
  },
  {
    value: '61+',
    label: 'वरिष्ठ (61+ वर्ष)',
    shortLabel: 'वरिष्ठ (61+)',
    description: 'वरिष्ठ नागरिकों के लिए आकलन',
  },
];

export function getAgeBandOptions(locale: LocaleCode = 'en'): ReadonlyArray<AgeBandOption> {
  return locale === 'hi' ? AGE_BAND_OPTIONS_HI : AGE_BAND_OPTIONS;
}

export function isKidsAgeBand(ageBand?: IqAgeBand | null): boolean {
  return ageBand === '8-15';
}

export function getAgeBandLabel(ageBand?: IqAgeBand | null, locale: LocaleCode = 'en'): string {
  const opts = getAgeBandOptions(locale);
  const found = opts.find((opt) => opt.value === ageBand);
  return found ? found.label : locale === 'hi' ? 'वयस्क (18–50 वर्ष)' : 'Adult (18–50 yrs)';
}

export type TierTone = 'gold' | 'emerald' | 'teal' | 'sky' | 'indigo';

export interface TierBadgeInfo {
  label: string;
  stars: 1 | 2 | 3 | 4 | 5;
  tone: TierTone;
  badgeCls: string;
  darkBadgeCls: string;
}

/**
 * Encouraging tiered score badges (never uses "Poor"):
 * - EN: Starter / Average (or Developing) / Good / Great / Gold Grandmaster
 * - HI: शुरुआती / औसत (या प्रगतिशील) / अच्छा / बेहतरीन / गोल्ड ग्रैंडमास्टर
 */
export function getTierBadge(params: {
  score: number | null;
  hasGrandmaster?: boolean;
  isKidsMode?: boolean;
  locale?: LocaleCode;
}): TierBadgeInfo {
  const hi = params.locale === 'hi';

  if (params.hasGrandmaster) {
    return {
      label: hi ? 'गोल्ड ग्रैंडमास्टर' : 'Gold Grandmaster',
      stars: 5,
      tone: 'gold',
      badgeCls: 'border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-50 text-amber-900',
      darkBadgeCls: 'border-amber-300/60 bg-amber-400/20 text-amber-200',
    };
  }

  const score = params.score ?? 0;
  if (score >= 82) {
    return {
      label: hi ? 'बेहतरीन' : 'Great',
      stars: 4,
      tone: 'emerald',
      badgeCls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      darkBadgeCls: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200',
    };
  }
  if (score >= 66) {
    return {
      label: hi ? 'अच्छा' : 'Good',
      stars: 3,
      tone: 'teal',
      badgeCls: 'border-teal-200 bg-teal-50 text-teal-800',
      darkBadgeCls: 'border-teal-400/40 bg-teal-500/20 text-teal-200',
    };
  }
  if (score >= 45) {
    return {
      label: hi
        ? params.isKidsMode
          ? 'प्रगतिशील'
          : 'औसत'
        : params.isKidsMode
          ? 'Developing'
          : 'Average',
      stars: 2,
      tone: 'sky',
      badgeCls: 'border-sky-200 bg-sky-50 text-sky-800',
      darkBadgeCls: 'border-sky-400/40 bg-sky-500/20 text-sky-200',
    };
  }
  return {
    label: hi ? 'शुरुआती' : 'Starter',
    stars: 1,
    tone: 'indigo',
    badgeCls: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    darkBadgeCls: 'border-indigo-300/40 bg-white/15 text-indigo-100',
  };
}

export interface OrgTypeOption {
  value: AdminOrgType;
  label: string;
  badge: string;
  defaultUserRole: UserRoleLabel;
  defaultUserTag: string;
}

export const ORG_TYPE_OPTIONS: ReadonlyArray<OrgTypeOption> = [
  {
    value: 'teacher',
    label: 'Class Teacher / Educator',
    badge: 'TEACHER',
    defaultUserRole: 'student',
    defaultUserTag: 'Student',
  },
  {
    value: 'doctor',
    label: 'Doctor / Clinician',
    badge: 'DOCTOR',
    defaultUserRole: 'patient',
    defaultUserTag: 'Patient',
  },
  {
    value: 'coach',
    label: 'Cognitive / Sports Coach',
    badge: 'COACH',
    defaultUserRole: 'member',
    defaultUserTag: 'Member',
  },
  {
    value: 'family',
    label: 'Family Administrator',
    badge: 'FAMILY',
    defaultUserRole: 'member',
    defaultUserTag: 'Family',
  },
  {
    value: 'other',
    label: 'Other Organization',
    badge: 'ORG ADMIN',
    defaultUserRole: 'member',
    defaultUserTag: 'Member',
  },
];

export const ORG_TYPE_OPTIONS_HI: ReadonlyArray<OrgTypeOption> = [
  {
    value: 'teacher',
    label: 'कक्षा शिक्षक / अध्यापक',
    badge: 'शिक्षक',
    defaultUserRole: 'student',
    defaultUserTag: 'छात्र',
  },
  {
    value: 'doctor',
    label: 'डॉक्टर / क्लिनिक',
    badge: 'डॉक्टर',
    defaultUserRole: 'patient',
    defaultUserTag: 'मरीज़',
  },
  {
    value: 'coach',
    label: 'कोच / प्रशिक्षक',
    badge: 'कोच',
    defaultUserRole: 'member',
    defaultUserTag: 'सदस्य',
  },
  {
    value: 'family',
    label: 'परिवार प्रमुख',
    badge: 'परिवार',
    defaultUserRole: 'member',
    defaultUserTag: 'सदस्य',
  },
  {
    value: 'other',
    label: 'अन्य संस्थान / स्कूल',
    badge: 'संस्थान',
    defaultUserRole: 'member',
    defaultUserTag: 'सदस्य',
  },
];

export function getOrgTypeOptions(locale: LocaleCode = 'en'): ReadonlyArray<OrgTypeOption> {
  return locale === 'hi' ? ORG_TYPE_OPTIONS_HI : ORG_TYPE_OPTIONS;
}

export function getOrgTypeMeta(orgType?: AdminOrgType, locale: LocaleCode = 'en'): OrgTypeOption {
  const opts = getOrgTypeOptions(locale);
  return opts.find((o) => o.value === orgType) ?? opts[4]!;
}
