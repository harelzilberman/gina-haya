import type { Manual, ManualStep, ManualWidget } from '../types/manual';
/** A step's widgets in display order: `widget`, then `widgets`. */
export declare function stepWidgets(step: Pick<ManualStep, 'widget' | 'widgets'>): ManualWidget[];
/** Every widget of a type in the manual, in step order. */
export declare function manualWidgetsOfType<T extends ManualWidget['type']>(manual: Pick<Manual, 'steps'>, type: T): Array<Extract<ManualWidget, {
    type: T;
}>>;
//# sourceMappingURL=manualWidgets.d.ts.map