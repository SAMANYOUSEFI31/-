/**
 * The one stored note of a season-end review (ADR-042 §4): each answer under its own question, a
 * blank line between answers. Nothing is cut here; every field has its own ceiling on screen and
 * `cycleEndNoteMaxChars` holds all four at their ceiling.
 */
export interface CycleEndAnswer {
  question: string;
  answer: string;
}

/** «چه اتفاقی افتاد؟ (اختیاری)» → «چه اتفاقی افتاد؟» */
export function questionWithoutOptional(question: string): string {
  return question.replace(/\s*\(اختیاری\)\s*$/, '');
}

export function composeCycleEndNote(answers: readonly CycleEndAnswer[]): string {
  return answers
    .filter(({ answer }) => answer.trim())
    .map(({ question, answer }) => `${questionWithoutOptional(question)}\n${answer.trim()}`)
    .join('\n\n');
}
