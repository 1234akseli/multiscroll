/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RefObject, useEffect, useRef, useState } from 'react';

interface UseIntersectionLazyLoadOptions<T extends Element> {
  elementRef: RefObject<T | null>;
  rootRef?: RefObject<Element | null>;
  rootMargin?: string;
  threshold?: number | number[];
  enabled?: boolean;
  initialIntersecting?: boolean;
  resetKey?: string | number;
}

export function useIntersectionLazyLoad<T extends Element>({
  elementRef,
  rootRef,
  rootMargin = '0px',
  threshold = 0.01,
  enabled = true,
  initialIntersecting = false,
  resetKey,
}: UseIntersectionLazyLoadOptions<T>) {
  const [isIntersecting, setIsIntersecting] = useState<boolean>(
    !enabled || initialIntersecting
  );
  const [hasIntersected, setHasIntersected] = useState<boolean>(
    !enabled || initialIntersecting
  );
  const prevResetKeyRef = useRef<string | number | undefined>(resetKey);

  useEffect(() => {
    const keyChanged = prevResetKeyRef.current !== resetKey;
    prevResetKeyRef.current = resetKey;

    if (!enabled || initialIntersecting) {
      setIsIntersecting(true);
      setHasIntersected(true);
      if (!enabled) return;
    } else if (keyChanged) {
      setIsIntersecting(false);
      setHasIntersected(false);
    }

    const targetEl = elementRef.current;
    if (!targetEl) return;

    if (typeof window === 'undefined' || typeof window.IntersectionObserver === 'undefined') {
      setIsIntersecting(true);
      setHasIntersected(true);
      return;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const visible = entry.isIntersecting || entry.intersectionRatio > 0;
          setIsIntersecting(visible || initialIntersecting);
          if (visible) {
            setHasIntersected(true);
          }
        }
      },
      {
        root: rootRef?.current ?? null,
        rootMargin,
        threshold,
      }
    );

    observer.observe(targetEl);
    return () => {
      observer.disconnect();
    };
  }, [elementRef, rootRef, rootMargin, threshold, enabled, initialIntersecting, resetKey]);

  return {
    isIntersecting: initialIntersecting || isIntersecting,
    hasIntersected: initialIntersecting || hasIntersected,
  };
}
