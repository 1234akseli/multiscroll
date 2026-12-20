import React from 'react';
import { MessageCircle, MessageSquareOff, Wand2, Ban } from 'lucide-react';
import { SupportedLang, translate } from '../utils/i18n';
import { sound } from '../utils/audioEngine';

interface PublishInteractionTogglesProps {
  allowComments: boolean;
  onChangeAllowComments: (next: boolean) => void;
  allowRemix?: boolean;
  onChangeAllowRemix?: (next: boolean) => void;
  showRemixToggle?: boolean;
  currentLang?: SupportedLang;
}

export const PublishInteractionToggles: React.FC<PublishInteractionTogglesProps> = ({
  allowComments,
  onChangeAllowComments,
  allowRemix = true,
  onChangeAllowRemix,
  showRemixToggle = false,
  currentLang = 'fr',
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => {
          sound.playSFX('coin');
          onChangeAllowComments(!allowComments);
        }}
        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
          allowComments
            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
            : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {allowComments ? (
            <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <MessageSquareOff className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span className="text-[11px] font-semibold truncate">
            {translate(currentLang, 'allowCommentsLabel')}
          </span>
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
            allowComments
              ? 'bg-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/30 text-rose-200'
          }`}
        >
          {allowComments ? 'ON' : 'OFF'}
        </span>
      </button>

      {showRemixToggle && onChangeAllowRemix && (
        <button
          type="button"
          onClick={() => {
            sound.playSFX('coin');
            onChangeAllowRemix(!allowRemix);
          }}
          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
            allowRemix
              ? 'bg-orange-500/15 border-orange-400/50 text-orange-100'
              : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {allowRemix ? (
              <Wand2 className="w-4 h-4 text-orange-400 shrink-0" />
            ) : (
              <Ban className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="text-[11px] font-semibold truncate">
              {translate(currentLang, 'allowRemixLabel')}
            </span>
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
              allowRemix
                ? 'bg-orange-500/30 text-orange-200'
                : 'bg-rose-500/30 text-rose-200'
            }`}
          >
            {allowRemix ? 'ON' : 'OFF'}
          </span>
        </button>
      )}
    </div>
  );
};
