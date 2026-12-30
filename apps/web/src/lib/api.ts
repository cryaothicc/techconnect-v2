import type { AppType } from '@techconnect/api';
import { hc } from 'hono/client';

// The development server proxies /api to the Hono service.
export const api = hc<AppType>('');
