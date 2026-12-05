"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stepWidgets = stepWidgets;
exports.manualWidgetsOfType = manualWidgetsOfType;
/** A step's widgets in display order: `widget`, then `widgets`. */
function stepWidgets(step) {
    return [...(step.widget ? [step.widget] : []), ...(step.widgets ?? [])];
}
/** Every widget of a type in the manual, in step order. */
function manualWidgetsOfType(manual, type) {
    return manual.steps.flatMap(s => stepWidgets(s).filter((w) => w.type === type));
}
//# sourceMappingURL=manualWidgets.js.map