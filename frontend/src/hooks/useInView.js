import { useEffect, useRef, useState } from 'react';

/**
 * Returns [ref, inView]: inView turns true once the element comes within `rootMargin`
 * of the viewport and then stays true, so heavy content can wait until it is needed.
 */
export function useInView({ rootMargin = '200px' } = {}) {
  const ref = useRef(null);
  // Without IntersectionObserver (old browsers, jsdom) there is nothing to wait for.
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (inView || !ref.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return [ref, inView];
}
