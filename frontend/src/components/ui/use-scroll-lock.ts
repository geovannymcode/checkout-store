import { useEffect } from 'react';

/** Prevents the page behind an overlay from scrolling. */
export const useScrollLock = (locked: boolean) => {
  useEffect(() => {
    if (!locked) {
      return undefined;
    }
    document.body.classList.add('scroll-locked');
    return () => document.body.classList.remove('scroll-locked');
  }, [locked]);
};
