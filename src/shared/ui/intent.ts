/**
 * DS v6 intents (ADR-033). Data and components name a MEANING, never a hue; this maps a meaning to the
 * product role classes in src/styles/tokens.css. Every intent travels with a fixed icon and a word.
 *
 *   emphasis: brand · feedback: danger, success, info · progress: reward (10/10, score, Cycle Pass),
 *   streak (consecutive days), resolved (case closed).
 */
export type Intent = 'brand' | 'danger' | 'success' | 'info' | 'reward' | 'streak' | 'resolved';

/** Icon or emphasized number in the intent color. */
export function intentTextClass(intent: Intent): string {
  return `text-${intent}`;
}
