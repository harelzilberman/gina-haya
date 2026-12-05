import type React from 'react';
import { Bd500Gather, Bd500Water, Bd500Stir, Bd500Timing, Bd500Spray, Bd500Done } from './bd500';
import {
  BedprepGather, BedprepTiming, BedprepSoiltest, BedprepWeeds, BedprepLoosen, BedprepCompost, BedprepMulch, BedprepDone,
} from './bedprep';
import { Bd501Gather, Bd501Timing, Bd501Dose, Bd501Mist, Bd501Done } from './bd501';
import { SowingDays, SowingChoose, SowingSeeds, SowingDepth, SowingSow, SowingDone } from './sowing';
import {
  TransplantGather, TransplantTiming, TransplantPrepare, TransplantPlant, TransplantWater, TransplantDone,
} from './transplant';
import {
  CompostGather, CompostPlace, CompostRatio, CompostLayers, CompostPreps, CompostCover, CompostCheck, CompostDone,
} from './compost';
import {
  GreenmanureGather, GreenmanureChoose, GreenmanureSow, GreenmanureGrow, GreenmanureCut, GreenmanureDone,
} from './greenmanure';
import { TeaGather, TeaSetup, TeaBrew, TeaApply, TeaDone } from './tea';
import { NettleGather, NettleCut, NettleFerment, NettleUse, NettleDone } from './nettle';
import { HorsetailGather, HorsetailBoil, HorsetailCool, HorsetailApply, HorsetailDone } from './horsetail';
import { CppGather, CppTiming, CppDose, CppApply, CppDone } from './cppapply';
import {
  GarlicGather, GarlicProblem, GarlicSteep, GarlicStrain, GarlicTest, GarlicSpray, GarlicPlan, GarlicDone,
} from './garlic';

/**
 * Clip registry: composition id (= "clip" in the manual JSON) → component.
 * Every clip is 1080×1080, 30 fps, 6 s, and loops seamlessly.
 */
export const CLIPS: Record<string, React.FC> = {
  'bd500-gather': Bd500Gather,
  'bd500-water':  Bd500Water,
  'bd500-stir':   Bd500Stir,
  'bd500-timing': Bd500Timing,
  'bd500-spray':  Bd500Spray,
  'bd500-done':   Bd500Done,
  // bed-prep (step "bd500" reuses bd500-spray)
  'bedprep-gather':   BedprepGather,
  'bedprep-timing':   BedprepTiming,
  'bedprep-soiltest': BedprepSoiltest,
  'bedprep-weeds':    BedprepWeeds,
  'bedprep-loosen':   BedprepLoosen,
  'bedprep-compost':  BedprepCompost,
  'bedprep-mulch':    BedprepMulch,
  'bedprep-done':     BedprepDone,
  // bd501 (horn silica; the stirring step reuses bd500-stir)
  'bd501-gather': Bd501Gather,
  'bd501-timing': Bd501Timing,
  'bd501-dose':   Bd501Dose,
  'bd501-mist':   Bd501Mist,
  'bd501-done':   Bd501Done,
  // sowing-calendar
  'sowing-days':   SowingDays,
  'sowing-choose': SowingChoose,
  'sowing-seeds':  SowingSeeds,
  'sowing-depth':  SowingDepth,
  'sowing-sow':    SowingSow,
  'sowing-done':   SowingDone,
  // transplanting
  'transplant-gather':  TransplantGather,
  'transplant-timing':  TransplantTiming,
  'transplant-prepare': TransplantPrepare,
  'transplant-plant':   TransplantPlant,
  'transplant-water':   TransplantWater,
  'transplant-done':    TransplantDone,
  // compost-pile
  'compost-gather': CompostGather,
  'compost-place':  CompostPlace,
  'compost-ratio':  CompostRatio,
  'compost-layers': CompostLayers,
  'compost-preps':  CompostPreps,
  'compost-cover':  CompostCover,
  'compost-check':  CompostCheck,
  'compost-done':   CompostDone,
  // green-manure
  'greenmanure-gather': GreenmanureGather,
  'greenmanure-choose': GreenmanureChoose,
  'greenmanure-sow':    GreenmanureSow,
  'greenmanure-grow':   GreenmanureGrow,
  'greenmanure-cut':    GreenmanureCut,
  'greenmanure-done':   GreenmanureDone,
  // compost-tea
  'tea-gather': TeaGather,
  'tea-setup':  TeaSetup,
  'tea-brew':   TeaBrew,
  'tea-apply':  TeaApply,
  'tea-done':   TeaDone,
  // nettle-ferment
  'nettle-gather':  NettleGather,
  'nettle-cut':     NettleCut,
  'nettle-ferment': NettleFerment,
  'nettle-use':     NettleUse,
  'nettle-done':    NettleDone,
  // horsetail-tea
  'horsetail-gather': HorsetailGather,
  'horsetail-boil':   HorsetailBoil,
  'horsetail-cool':   HorsetailCool,
  'horsetail-apply':  HorsetailApply,
  'horsetail-done':   HorsetailDone,
  // cpp-apply (the stirring step reuses bd500-stir)
  'cpp-gather': CppGather,
  'cpp-timing': CppTiming,
  'cpp-dose':   CppDose,
  'cpp-apply':  CppApply,
  'cpp-done':   CppDone,
  // garlic-spray
  'garlic-gather':  GarlicGather,
  'garlic-problem': GarlicProblem,
  'garlic-steep':   GarlicSteep,
  'garlic-strain':  GarlicStrain,
  'garlic-test':    GarlicTest,
  'garlic-spray':   GarlicSpray,
  'garlic-plan':    GarlicPlan,
  'garlic-done':    GarlicDone,
};
