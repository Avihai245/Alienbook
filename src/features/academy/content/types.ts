export type LessonVisual = { type: string; caption: string | null; arms?: number };

/** One lesson of editorial course content. `id` is the stable key stored in lesson_progress.lesson_key. */
export type Lesson = { id: string; title: string; body: string; visual: LessonVisual | null };

/** A course from the design's academy modules (text only). */
export type Course = { key: string; designTitle: string; source: string; lessons: Lesson[] };
