import { useEffect, useState } from 'react';

export type Feedback = { ok: boolean; text: string };

const FADE_AFTER_MS = 2500;
const CLEAR_AFTER_MS = 3100;

/** Feedback state whose success messages fade out on their own; errors stay until replaced. */
export function useFadingFeedback() {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    setFading(false);
    if (!feedback?.ok) return;
    const fade = setTimeout(() => setFading(true), FADE_AFTER_MS);
    const clear = setTimeout(() => setFeedback(null), CLEAR_AFTER_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(clear);
    };
  }, [feedback]);

  return { feedback, fading, setFeedback };
}
