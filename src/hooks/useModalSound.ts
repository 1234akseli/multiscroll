/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { sound } from '../utils/audioEngine';

/**
 * Triggers subtle WebAudio open/close feedback when a modal's `isOpen` state changes.
 * Ignores initial mount when closed so initial page render remains silent.
 */
export function useModalSound(isOpen: boolean) {
  const prevOpenRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (prevOpenRef.current === null) {
      prevOpenRef.current = isOpen;
      if (isOpen) {
        sound.playUiSound('modalOpen');
      }
      return;
    }
    if (prevOpenRef.current !== isOpen) {
      prevOpenRef.current = isOpen;
      sound.playUiSound(isOpen ? 'modalOpen' : 'modalClose');
    }
  }, [isOpen]);
}
