import type { Manual, ManualStep, ManualWidget } from '../types/manual';

/** A step's widgets in display order: `widget`, then `widgets`. */
export function stepWidgets(step: Pick<ManualStep, 'widget' | 'widgets'>): ManualWidget[] {
  return [...(step.widget ? [step.widget] : []), ...(step.widgets ?? [])];
}

/** Every widget of a type in the manual, in step order. */
export function manualWidgetsOfType<T extends ManualWidget['type']>(
  manual: Pick<Manual, 'steps'>,
  type: T,
): Array<Extract<ManualWidget, { type: T }>> {
  return manual.steps.flatMap(s => stepWidgets(s).filter((w): w is Extract<ManualWidget, { type: T }> => w.type === type));
}
