/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { Plus, Box } from 'lucide-react';
import { StoryItem } from '../types/feed';
import { UserAccount } from '../utils/storage';
import { SupportedLang, translate } from '../utils/i18n';
import { sanitizeAvatar } from '../utils/avatars';
import { sound } from '../utils/audioEngine';

export interface StoryAuthorGroup {
  username: string;
  name: string;
  avatar: string;
  has3dFilter: boolean;
  stories: StoryItem[];
}

interface StoryBarProps {
  stories: StoryItem[];
  currentUser: UserAccount;
  currentLang: SupportedLang;
  onAddStory: () => void;
  onOpenStoryGroup: (group: StoryAuthorGroup, allGroups: StoryAuthorGroup[]) => void;
}

export const StoryBar: React.FC<StoryBarProps> = ({
  stories,
  currentUser,
  currentLang,
  onAddStory,
  onOpenStoryGroup,
}) => {
  const groups = useMemo<StoryAuthorGroup[]>(() => {
    const now = Date.now();
    const map = new Map<string, StoryAuthorGroup>();
    for (const s of stories) {
      if (new Date(s.expiresAt).getTime() <= now) continue;
      const key = (s.author?.username || 'creator').toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.stories.push(s);
        if (s.mediaType === 'filter_3d') existing.has3dFilter = true;
      } else {
        map.set(key, {
          username: s.author?.username || 'creator',
          name: s.author?.name || 'Creator',
          avatar: sanitizeAvatar(s.author?.avatar),
          has3dFilter: s.mediaType === 'filter_3d',
          stories: [s],
        });
      }
    }
    return Array.from(map.values());
  }, [stories]);

  return (
    <div
      aria-label={translate(currentLang, 'storiesTitle')}
      className="w-full flex items-center gap-3 overflow-x-auto no-scrollbar py-2 px-3 bg-neutral-950/75 border-b border-white/10 backdrop-blur-md shrink-0"
    >
      {/* Add Story Button */}
      <button
        type="button"
        onClick={() => {
          sound.playSFX('coin');
          onAddStory();
        }}
        className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer min-w-[58px]"
      >
        <div className="relative w-12 h-12 rounded-full p-0.5 bg-gradient-to-tr from-orange-500 to-amber-400 shadow-md shadow-orange-500/20 group-hover:scale-105 transition-transform">
          <img
            src={sanitizeAvatar(currentUser.avatar, currentUser.provider)}
            alt={currentUser.name}
            referrerPolicy="no-referrer"
            className="w-full h-full rounded-full object-cover bg-neutral-900 border-2 border-black"
          />
          <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-orange-500 text-black flex items-center justify-center border-2 border-black shadow">
            <Plus className="w-3 h-3 stroke-[3]" />
          </span>
        </div>
        <span className="text-[11px] font-semibold text-neutral-200 max-w-[66px] truncate">
          {translate(currentLang, 'addStoryBtn')}
        </span>
      </button>

      {/* Active Author Story Groups */}
      {groups.length === 0 ? (
        <span className="text-xs text-neutral-400 px-2 truncate">
          {translate(currentLang, 'noActiveStories')}
        </span>
      ) : (
        groups.map((grp) => (
          <button
            key={grp.username}
            type="button"
            onClick={() => {
              sound.playSFX('laser');
              onOpenStoryGroup(grp, groups);
            }}
            className="flex flex-col items-center gap-1 shrink-0 group cursor-pointer min-w-[58px]"
          >
            <div
              className={`relative w-12 h-12 rounded-full p-0.5 shadow-md group-hover:scale-105 transition-transform ${
                grp.has3dFilter
                  ? 'bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-500 shadow-cyan-500/25'
                  : 'bg-gradient-to-tr from-orange-500 via-rose-500 to-amber-400 shadow-orange-500/20'
              }`}
            >
              <img
                src={grp.avatar}
                alt={grp.name}
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-full object-cover bg-neutral-900 border-2 border-black"
              />
              {grp.has3dFilter && (
                <span
                  title="3D"
                  className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-cyan-500 text-black flex items-center justify-center border-2 border-black"
                >
                  <Box className="w-3 h-3 stroke-[2.5]" />
                </span>
              )}
            </div>
            <span
              title={`${grp.name} (@${grp.username})`}
              className="text-[11px] font-medium text-neutral-200 max-w-[66px] truncate"
            >
              {grp.name || `@${grp.username}`}
            </span>
          </button>
        ))
      )}
    </div>
  );
};
