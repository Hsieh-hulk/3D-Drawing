import type { DetailedHTMLProps, HTMLAttributes } from 'react';

// <release-notice> is a custom element loaded from public/release-notice.js (see index.html).
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'release-notice': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        theme?: 'auto' | 'dark' | 'light';
      };
    }
  }
}
