/**
 * Moved to src/engine/incompleteAutopsy.ts (2026-12-15) so engine/ never imports features/
 * (Unidirectional Dependency). This re-export keeps the two callers that a parallel PR is
 * editing (App.tsx, BattlefieldView.tsx) untouched; import from the engine path in new code
 * and delete this file once those imports move.
 */
export * from '../../engine/incompleteAutopsy';
