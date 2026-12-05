"use strict";
// Hebrew-aware word splitting, shared by content matching and crop search.
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanWords = cleanWords;
const FINAL_LETTERS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
/**
 * Text → words, nothing dropped from them: lowercased; niqqud / cantillation,
 * geresh, gershayim and apostrophes removed; other punctuation → spaces; final
 * letters mapped to their base form.
 */
function cleanWords(text) {
    if (!text)
        return [];
    return text
        .toLowerCase()
        .replace(/[֑-ׇ]/g, '') // niqqud + cantillation
        .replace(/[׳״'"`’‘”“]/g, '') // geresh, gershayim, quotes
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .replace(/[ךםןףץ]/g, ch => FINAL_LETTERS[ch])
        .split(' ')
        .filter(Boolean);
}
//# sourceMappingURL=textWords.js.map