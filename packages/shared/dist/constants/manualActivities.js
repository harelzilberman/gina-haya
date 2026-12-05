"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MANUAL_ACTIVITY_LABELS = exports.MANUAL_ACTIVITY_CODES = void 0;
exports.activityNeedsCrop = activityNeedsCrop;
exports.isPrepCode = isPrepCode;
exports.isManualActivityCode = isManualActivityCode;
const bdPrepRules_1 = require("./bdPrepRules");
exports.MANUAL_ACTIVITY_CODES = [...bdPrepRules_1.PREP_CODES, 'SOIL_WORK', 'SOWING', 'TRANSPLANT'];
exports.MANUAL_ACTIVITY_LABELS = {
    ...bdPrepRules_1.PREP_LABELS,
    SOIL_WORK: { he: 'עבודת אדמה', en: 'soil work' },
    SOWING: { he: 'זריעה', en: 'sowing' },
    TRANSPLANT: { he: 'שתילה', en: 'transplanting' },
};
/** Activities whose day check depends on the chosen crop's element. */
function activityNeedsCrop(code) {
    return code === 'SOWING' || code === 'TRANSPLANT';
}
function isPrepCode(code) {
    return !!code && bdPrepRules_1.PREP_CODES.includes(code);
}
function isManualActivityCode(v) {
    return typeof v === 'string' && exports.MANUAL_ACTIVITY_CODES.includes(v);
}
//# sourceMappingURL=manualActivities.js.map