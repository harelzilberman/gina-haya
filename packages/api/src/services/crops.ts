import type { Crop, CropData } from '@gina-haya/shared';
import cropData from '../../../shared/data/crops.json';

/** The home-garden crop list (packages/shared/data/crops.json). */
export const CROPS: Crop[] = (cropData as unknown as CropData).crops;
