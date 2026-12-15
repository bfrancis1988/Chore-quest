import { CORE_PACK } from './pack.generated';
import type { EventLoops } from '../eventLoops';
import type { StoryPack } from './story';

/** The story tree from the core content pack (validated with the rest of the pack on load). */
export const STORY: StoryPack = CORE_PACK.story;

/** The daily and weekly event loops from the core content pack. */
export const EVENT_LOOPS: EventLoops = CORE_PACK.loops;
