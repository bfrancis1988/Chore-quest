// Cost limits for every function. Imported first by index.ts so it applies to all of them.
// With a $2-a-month budget alert, a bug or a traffic spike must not be able to scale without limit:
// each function runs at most MAX_INSTANCES copies at once, with the smallest memory size that fits.
import { setGlobalOptions } from 'firebase-functions/v2';

export const MAX_INSTANCES = 5;

setGlobalOptions({ maxInstances: MAX_INSTANCES, memory: '256MiB', concurrency: 40, cpu: 1 });
