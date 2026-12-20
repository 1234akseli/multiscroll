/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SupportedLang, translate } from '../utils/i18n';
import { useAutoTranslatedText } from '../utils/contentTranslator';

interface AutoTranslatedTextProps {
  text: string;
  targetLang: SupportedLang;
  enabled?: boolean;
  className?: string;
  showToggle?: boolean;
}

export const AutoTranslatedText: React.FC<AutoTranslatedTextProps> = ({
  text,
  targetLang,
  enabled = true,
  className = '',
  showToggle = false,
}) => {
  const { text: display, isTranslated, showOriginal, toggleOriginal } = useAutoTranslatedText(
    text,
    targetLang,
    enabled
  );

  if (!text) return null;

  if (!showToggle || !isTranslated) {
    return <span className={className}>{display}</span>;
  }

  return (
    <span className={className}>
      <span>{display}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggleOriginal();
        }}
        className="ml-1.5 inline-flex items-center text-[10px] font-semibold underline decoration-dotted opacity-75 hover:opacity-100 cursor-pointer"
      >
        {showOriginal
          ? translate(targetLang, 'showTranslatedShort')
          : translate(targetLang, 'showOriginalShort')}
      </button>
    </span>
  );
};
