// Remotion CLI config (Studio + `npx remotion render`). The render script
// (scripts/render.ts) passes the same settings programmatically.
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setCodec('h264');
Config.setCrf(26);
Config.setX264Preset('veryfast');
Config.setMuted(true);
