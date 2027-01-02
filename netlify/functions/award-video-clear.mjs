/**
 * award-video-clear — every day, lets go of the award videos made before
 * yesterday: they carry players' names (award-video-store).
 */

import { clearOld } from './award-video-store.mjs';

export const config = { schedule: '@daily' };

export default () => clearOld();
