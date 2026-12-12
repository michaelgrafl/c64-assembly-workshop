// Web worker entry: one C64 per worker. Created by createWorkerClient() in client.ts.
import type { Port } from './protocol';
import { fetchRoms } from './roms';
import { serve } from './serve';

serve(self as unknown as Port, { loadRoms: ({ romBase }) => fetchRoms(romBase) });
