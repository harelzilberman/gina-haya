"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MANUAL_ACTIVITY_LABELS = exports.MANUAL_ACTIVITY_CODES = void 0;
exports.isPrepCode = isPrepCode;
exports.isManualActivityCode = isManualActivityCode;
const bdPrepRules_1 = require("./bdPrepRules");
exports.MANUAL_ACTIVITY_CODES = [...bdPrepRules_1.PREP_CODES, 'SOIL_WORK'];
exports.MANUAL_ACTIVITY_LABELS = {
    ...bdPrepRules_1.PREP_LABELS,
    SOIL_WORK: { he: 'עבודת אדמה', en: 'soil work' },
};
function isPrepCode(code) {
    return !!code && bdPrepRules_1.PREP_CODES.includes(code);
}
function isManualActivityCode(v) {
    return typeof v === 'string' && exports.MANUAL_ACTIVITY_CODES.includes(v);
}
//# sourceMappingURL=manualActivities.js.map