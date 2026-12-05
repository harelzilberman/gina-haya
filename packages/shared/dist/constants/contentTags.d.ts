import type { PrepCode } from './bdPrepRules';
export declare const CONTENT_TAGS: {
    readonly bd500: {
        readonly he: "פרפרט 500";
        readonly en: "BD 500";
        readonly keywords: readonly ["500", "פרפרט 500", "זבל קרן", "קרן זבל", "bd500", "bd 500", "horn manure"];
    };
    readonly bd501: {
        readonly he: "פרפרט 501";
        readonly en: "BD 501";
        readonly keywords: readonly ["501", "פרפרט 501", "צורן", "סיליקה", "קרן סיליקה", "קוורץ", "bd501", "bd 501", "horn silica", "quartz"];
    };
    readonly bd508: {
        readonly he: "פרפרט 508";
        readonly en: "BD 508";
        readonly keywords: readonly ["508", "שבטבט", "טחב", "קימחון", "מחלות פטרייתיות", "מחלה פטרייתית", "bd508", "bd 508", "horsetail", "equisetum", "fungal disease", "fungal diseases"];
    };
    readonly cpp: {
        readonly he: "קומפוסט בור פרה (CPP)";
        readonly en: "Cow pat pit (CPP)";
        readonly keywords: readonly ["cpp", "פרפרט cpp", "בור זבל", "בור פרה", "קומפוסט חבית", "cow pat", "barrel compost"];
    };
    readonly compost: {
        readonly he: "קומפוסט";
        readonly en: "Compost";
        readonly keywords: readonly ["קומפוסט", "ערימה", "ערימת קומפוסט", "רקבובית", "ורמיקומפוסט", "תולעים", "קומפוסטר", "compost", "composting", "vermicompost"];
    };
    readonly pests: {
        readonly he: "מזיקים";
        readonly en: "Pests";
        readonly keywords: readonly ["מזיקים", "מזיק", "הדברה", "כנימות", "כנימה", "חרקים", "שבלולים", "חילזונות", "זבוב לבן", "נים", "תרסיס שום", "פייחת", "טל דבש", "אקריות", "תריפסים", "כנימות עש", "זחלים", "קימחון", "pests", "pest", "aphids", "pest control", "garlic spray", "sooty mold", "honeydew", "caterpillars", "powdery mildew"];
    };
    readonly fertilizer: {
        readonly he: "דישון";
        readonly en: "Fertilizing";
        readonly keywords: readonly ["דשן", "דישון", "לדשן", "הזנה", "תה קומפוסט", "אצות", "fertilizer", "fertilizing", "feed", "feeding"];
    };
    readonly 'companion-planting': {
        readonly he: "צמחים מלווים";
        readonly en: "Companion planting";
        readonly keywords: readonly ["צמחים מלווים", "צמחי מלווים", "צמח מלווה", "שילוב צמחים", "שכנים טובים", "companion", "companion planting"];
    };
    readonly sowing: {
        readonly he: "זריעה ושתילה";
        readonly en: "Sowing & planting";
        readonly keywords: readonly ["זריעה", "לזרוע", "זרעים", "שתילה", "לשתול", "שתילים", "sowing", "sow", "seeds", "planting", "transplant"];
    };
    readonly transplanting: {
        readonly he: "העברת שתילים";
        readonly en: "Transplanting";
        readonly keywords: readonly ["שתילה", "לשתול", "העברה לגינה", "transplant", "transplanting"];
    };
    readonly pruning: {
        readonly he: "גיזום";
        readonly en: "Pruning";
        readonly keywords: readonly ["גיזום", "לגזום", "גזם", "pruning", "prune"];
    };
    readonly soil: {
        readonly he: "קרקע";
        readonly en: "Soil";
        readonly keywords: readonly ["קרקע", "אדמה", "חיפוי", "חיפוי קרקע", "מבנה קרקע", "ערוגה", "ערוגות", "ערוגה חדשה", "הכנת ערוגה", "הכנת קרקע", "עיבוד קרקע", "עיבוד אדמה", "אוורור", "קלשון", "soil", "mulch", "mulching", "garden bed", "new bed", "bed prep", "broadfork"];
    };
    readonly watering: {
        readonly he: "השקיה";
        readonly en: "Watering";
        readonly keywords: readonly ["השקיה", "להשקות", "השקאה", "טפטוף", "עציצים", "watering", "water", "irrigation"];
    };
    readonly calendar: {
        readonly he: "הלוח הביודינמי";
        readonly en: "Biodynamic calendar";
        readonly keywords: readonly ["לוח ביודינמי", "הלוח הביודינמי", "יום שורש", "יום פרי", "יום עלה", "יום פרח", "biodynamic calendar", "root day", "fruit day", "leaf day", "flower day"];
    };
};
export type ContentTag = keyof typeof CONTENT_TAGS;
export declare const CONTENT_TAG_SLUGS: ContentTag[];
export declare function isContentTag(v: unknown): v is ContentTag;
/** Prep code → its tag. */
export declare const PREP_CONTENT_TAG: Record<PrepCode, ContentTag>;
/** garden_tasks.category → tag (task categories from Chupchu's create_tasks and the manuals). */
export declare const TASK_CATEGORY_TAG: Record<string, ContentTag>;
//# sourceMappingURL=contentTags.d.ts.map