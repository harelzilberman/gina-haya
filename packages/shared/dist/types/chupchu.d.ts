export interface ChupChuMessage {
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    recognition_id?: string;
    recognition_photo_key?: string | null;
    is_retry?: boolean;
    user_hint?: string | null;
    summary?: string;
}
export interface ChupChuContext {
    gardenName: string | null;
    locationRegion: string | null;
    /** Garden display location (city picker), e.g. 'Berlin, Germany'. */
    gardenLocationName?: string | null;
    /** Garden IANA timezone. */
    gardenTimezone?: string | null;
    /** Derived from garden latitude: >= 0 north, < 0 south, null → unknown. */
    hemisphere?: 'north' | 'south' | 'unknown';
    soilType: string | null;
    plants: string[];
    todayCalendar: {
        ascendingDescending: string;
        ascendingDescendingHe?: string;
        nodeActive: boolean;
        nodeBlackoutEnd: string | null;
        dayType: string;
        dayTypeHe?: string;
        moonSign: string;
        moonSignHe?: string;
        moonPhaseNameHe?: string;
        plantingScore: number;
        scoreColour: string;
        prep500Recommended: boolean;
        prep501Recommended: boolean;
        perigeeActive: boolean;
        dayTypeChangeTime?: string | null;
        monDailySummary?: string;
        monDailySummaryEn?: string | null;
    } | null;
    userLanguage: 'he' | 'en';
    /** The signed-in user is ADMIN_EMAIL (sees draft guided manuals). */
    viewerIsAdmin?: boolean;
    gardenMap?: {
        hasMap: boolean;
        northAngle: number;
        objectCount: number;
        bedCount: number;
        treeCount: number;
        fruitTrees: string[];
        plantCount: number;
        plantNames: string[];
    } | null;
    weather?: {
        tempMax: number;
        tempMin: number;
        tempCurrent: number;
        humidity: number;
        windSpeed: number;
        uvIndex: number;
        precipitationMm: number;
        willRainToday: boolean;
        willRainTomorrow: boolean;
        sunrise: string;
        sunset: string;
        moonrise: string;
        moonset: string;
        weatherDescription: string;
        weatherDescriptionHe: string;
        locationRegion: string;
        isExactLocation?: boolean;
        timezone?: string;
    } | null;
}
/**
 * A calendar task attached to a chat message ("ask Chupchu about this task").
 * POST /api/chupchu/chat { taskContext }. The server trusts only `id`: it
 * re-reads the task (owner-checked) and recomputes the day info and related
 * content; the other fields are for display and debugging.
 */
export interface ChupChuTaskContext {
    id: string;
    title: string;
    date: string;
    type: string;
    category?: string | null;
    status: string;
    description?: string | null;
    source?: string | null;
    relatedSlugs?: Array<{
        type: 'manual' | 'article';
        slug: string;
    }>;
}
//# sourceMappingURL=chupchu.d.ts.map