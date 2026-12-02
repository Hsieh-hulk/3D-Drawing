import { useEffect, useState } from 'react';

/** `existingId`: the message is about an object that is already there, and offers to jump to it. */
export type Feedback = { ok: boolean; text: string; existingId?: string };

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
