/**
 * «ادامهٔ فصل»: the one request that opens a season's next month (ADR-047 §1). Online only and never
 * optimistic: the server decides which months open and writes the last open day itself.
 */
import type { Cycle } from '../../shared/types';

export type ContinueSeasonResult =
  | { status: 'opened'; cycle: Partial<Cycle> & { endDate: string } }
  | { status: 'pass_required' }
  | { status: 'auth_required' }
  /** Nothing changed; the sentence says why. `stale`: this device's picture of the season is old. */
  | { status: 'refused'; messageFa: string; stale: boolean };

export const CONTINUE_UNREACHABLE_FA = 'فصل ادامه پیدا نکرد، چون سرور در دسترس نبود. ثبت روزها باز است؛ وقتی وصل شدی دوباره بزن.';
export const CONTINUE_NOT_SYNCED_FA = 'این فصل هنوز به سرور نرسیده است. چند لحظه بعد دوباره بزن.';

export async function continueSeason(
  cycle: Pick<Cycle, 'id' | 'endDate'>,
  authToken: string,
  fetchFn: typeof fetch = fetch
): Promise<ContinueSeasonResult> {
  try {
    const res = await fetchFn(`/api/cycles/${encodeURIComponent(cycle.id)}/continue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      // The open end the user saw: a second tap or another device never spends a second month.
      body: JSON.stringify({ knownEndDate: cycle.endDate }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && typeof body?.cycle?.endDate === 'string') return { status: 'opened', cycle: body.cycle };
    if (res.status === 402) return { status: 'pass_required' };
    if (res.status === 401) return { status: 'auth_required' };
    if (res.status === 404) return { status: 'refused', messageFa: CONTINUE_NOT_SYNCED_FA, stale: true };
    if (res.status === 409 && typeof body?.messageFa === 'string') {
      return { status: 'refused', messageFa: body.messageFa, stale: true };
    }
  } catch {
    // Offline or cut off: said below.
  }
  return { status: 'refused', messageFa: CONTINUE_UNREACHABLE_FA, stale: false };
}
