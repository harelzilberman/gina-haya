import type { PrepCode } from './bdPrepRules';

// ── Content tags ─────────────────────────────────────────────────────────────
//
// Stable English slugs on every manual (data/manuals/*.json + index.json) and
// every article (data/articles.json). Used to find the guides that fit a task
// (relatedContentForTask) and for content search. `keywords` are matched after
// normalizeForMatch(), so write them naturally (niqqud, final letters and a
// leading ו/ה/ב/ל/מ/ש/כ don't matter).

export const CONTENT_TAGS = {
  bd500: {
    he: 'פרפרט 500', en: 'BD 500',
    keywords: ['500', 'פרפרט 500', 'זבל קרן', 'קרן זבל', 'bd500', 'bd 500', 'horn manure'],
  },
  bd501: {
    he: 'פרפרט 501', en: 'BD 501',
    keywords: ['501', 'פרפרט 501', 'צורן', 'סיליקה', 'קרן סיליקה', 'קוורץ', 'bd501', 'bd 501', 'horn silica', 'quartz'],
  },
  bd508: {
    he: 'פרפרט 508', en: 'BD 508',
    keywords: ['508', 'שבטבט', 'טחב', 'קימחון', 'מחלות פטרייתיות', 'מחלה פטרייתית', 'bd508', 'bd 508', 'horsetail', 'equisetum',
      'fungal disease', 'fungal diseases'],
  },
  cpp: {
    he: 'קומפוסט בור פרה (CPP)', en: 'Cow pat pit (CPP)',
    keywords: ['cpp', 'פרפרט cpp', 'בור זבל', 'בור פרה', 'קומפוסט חבית', 'cow pat', 'barrel compost'],
  },
  compost: {
    he: 'קומפוסט', en: 'Compost',
    keywords: ['קומפוסט', 'ערימה', 'ערימת קומפוסט', 'רקבובית', 'ורמיקומפוסט', 'תולעים', 'קומפוסטר', 'compost', 'composting', 'vermicompost'],
  },
  pests: {
    he: 'מזיקים', en: 'Pests',
    keywords: ['מזיקים', 'מזיק', 'הדברה', 'כנימות', 'כנימה', 'חרקים', 'שבלולים', 'חילזונות', 'זבוב לבן', 'נים',
      'תרסיס שום', 'פייחת', 'טל דבש', 'אקריות', 'תריפסים', 'כנימות עש', 'זחלים', 'קימחון', 'pests', 'pest', 'aphids', 'pest control',
      'garlic spray', 'sooty mold', 'honeydew', 'caterpillars', 'powdery mildew'],
  },
  fertilizer: {
    he: 'דישון', en: 'Fertilizing',
    keywords: ['דשן', 'דישון', 'לדשן', 'הזנה', 'תה קומפוסט', 'אצות', 'fertilizer', 'fertilizing', 'feed', 'feeding'],
  },
  'companion-planting': {
    he: 'צמחים מלווים', en: 'Companion planting',
    keywords: ['צמחים מלווים', 'צמחי מלווים', 'צמח מלווה', 'שילוב צמחים', 'שכנים טובים', 'companion', 'companion planting'],
  },
  sowing: {
    he: 'זריעה ושתילה', en: 'Sowing & planting',
    keywords: ['זריעה', 'לזרוע', 'זרעים', 'שתילה', 'לשתול', 'שתילים', 'sowing', 'sow', 'seeds', 'planting', 'transplant'],
  },
  transplanting: {
    he: 'העברת שתילים', en: 'Transplanting',
    keywords: ['שתילה', 'לשתול', 'העברה לגינה', 'transplant', 'transplanting'],
  },
  pruning: {
    he: 'גיזום', en: 'Pruning',
    keywords: ['גיזום', 'לגזום', 'גזם', 'pruning', 'prune'],
  },
  soil: {
    he: 'קרקע', en: 'Soil',
    keywords: ['קרקע', 'אדמה', 'חיפוי', 'חיפוי קרקע', 'מבנה קרקע', 'ערוגה', 'ערוגות', 'ערוגה חדשה', 'הכנת ערוגה',
      'הכנת קרקע', 'עיבוד קרקע', 'עיבוד אדמה', 'אוורור', 'קלשון', 'soil', 'mulch', 'mulching', 'garden bed', 'new bed',
      'bed prep', 'broadfork'],
  },
  watering: {
    he: 'השקיה', en: 'Watering',
    keywords: ['השקיה', 'להשקות', 'השקאה', 'טפטוף', 'עציצים', 'watering', 'water', 'irrigation'],
  },
  calendar: {
    he: 'הלוח הביודינמי', en: 'Biodynamic calendar',
    keywords: ['לוח ביודינמי', 'הלוח הביודינמי', 'יום שורש', 'יום פרי', 'יום עלה', 'יום פרח', 'biodynamic calendar', 'root day', 'fruit day', 'leaf day', 'flower day'],
  },
} as const satisfies Record<string, { he: string; en: string; keywords: readonly string[] }>;

export type ContentTag = keyof typeof CONTENT_TAGS;

export const CONTENT_TAG_SLUGS = Object.keys(CONTENT_TAGS) as ContentTag[];

export function isContentTag(v: unknown): v is ContentTag {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(CONTENT_TAGS, v);
}

/** Prep code → its tag. */
export const PREP_CONTENT_TAG: Record<PrepCode, ContentTag> = {
  BD500: 'bd500',
  BD501: 'bd501',
  CPP: 'cpp',
};

/** garden_tasks.category → tag (task categories from Chupchu's create_tasks and the manuals). */
export const TASK_CATEGORY_TAG: Record<string, ContentTag> = {
  watering: 'watering',
  fertilizing: 'fertilizer',
  pruning: 'pruning',
  planting: 'sowing',
  pest_control: 'pests',
  composting: 'compost',
};
