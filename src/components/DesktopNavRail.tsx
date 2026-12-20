/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Home,
  Compass,
  Search,
  Box,
  Plus,
  MessageSquare,
  Bookmark,
  Bell,
  User,
  Users,
  ShieldCheck,
  Monitor,
  Tablet,
} from 'lucide-react';
import { FeedTab } from '../types/feed';
import { SupportedLang, translate } from '../utils/i18n';
import { DeviceProfile } from '../hooks/useDeviceProfile';
import { UserAccount } from '../utils/storage';
import { sanitizeAvatar } from '../utils/avatars';
import { sound } from '../utils/audioEngine';

interface DesktopNavRailProps {
  device: DeviceProfile;
  currentTab: FeedTab;
  onSelectTab: (tab: FeedTab) => void;
  onOpenExplore: () => void;
  onOpen3dFilters: () => void;
  onOpenCreationHub: () => void;
  onOpenChatFriends: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onOpenPrivacy: () => void;
  unreadNotificationsCount?: number;
  currentUser: UserAccount;
  currentLang: SupportedLang;
}

export const DesktopNavRail: React.FC<DesktopNavRailProps> = ({
  device,
  currentTab,
  onSelectTab,
  onOpenExplore,
  onOpen3dFilters,
  onOpenCreationHub,
  onOpenChatFriends,
  onOpenNotifications,
  onOpenProfile,
  onOpenPrivacy,
  unreadNotificationsCount = 0,
  currentUser,
  currentLang,
}) => {
  if (device.isMobile) return null;

  const compact = device.isTablet;

  const navItemClass = (active: boolean) =>
    `w-full min-h-[44px] px-3 py-2.5 rounded-2xl flex items-center ${
      compact ? 'justify-center' : 'justify-start gap-3'
    } text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
      active
        ? 'bg-orange-500/20 text-orange-300 border border-orange-400/45 shadow-sm shadow-orange-500/10'
        : 'text-neutral-300 hover:text-white hover:bg-white/10 border border-transparent'
    }`;

  return (
    <aside
      aria-label={translate(currentLang, 'mainNavAria')}
      className={`${
        compact ? 'w-[74px] px-2' : 'w-56 xl:w-60 px-3'
      } shrink-0 h-full aero-glass border-r border-orange-500/15 py-4 flex flex-col justify-between gap-4 select-none z-30`}
    >
      <div className="flex flex-col gap-1.5 overflow-y-auto no-scrollbar">
        <button
          type="button"
          onClick={() => {
            sound.playUiSound('tab');
            onSelectTab('foryou');
          }}
          title={translate(currentLang, 'tabForYou')}
          className={navItemClass(currentTab === 'foryou')}
        >
          <Home className="w-5 h-5 shrink-0 text-orange-400" />
          {!compact && <span className="truncate">{translate(currentLang, 'tabForYou')}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('tab');
            onSelectTab('following');
          }}
          title={translate(currentLang, 'tabFollowing')}
          className={navItemClass(currentTab === 'following')}
        >
          <Users className="w-5 h-5 shrink-0 text-cyan-300" />
          {!compact && <span className="truncate">{translate(currentLang, 'tabFollowing')}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenExplore();
          }}
          title={translate(currentLang, 'navExplore')}
          className={navItemClass(currentTab !== 'foryou' && currentTab !== 'following' && currentTab !== 'favorites')}
        >
          <Compass className="w-5 h-5 shrink-0 text-orange-400" />
          {!compact && <span className="truncate">{translate(currentLang, 'navExplore')}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenExplore();
          }}
          title={translate(currentLang, 'searchBtnLabel')}
          className={navItemClass(false)}
        >
          <Search className="w-5 h-5 shrink-0 text-neutral-300" />
          {!compact && <span className="truncate">{translate(currentLang, 'searchBtnLabel')}</span>}
        </button>

        {/* Dedicated 3D Filters CTA */}
        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpen3dFilters();
          }}
          title={translate(currentLang, 'btn3dFilters')}
          className={`w-full min-h-[44px] px-3 py-2.5 rounded-2xl flex items-center ${
            compact ? 'justify-center' : 'justify-between gap-2'
          } text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 hover:from-cyan-500/30 hover:to-indigo-500/30 text-cyan-200 border border-cyan-400/45 shadow-md shadow-cyan-500/10`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <Box className="w-5 h-5 shrink-0 text-cyan-300" />
            {!compact && <span className="truncate">{translate(currentLang, 'btn3dFilters')}</span>}
          </span>
          {!compact && (
            <span className="text-[10px] font-mono font-bold text-cyan-300">WebGL</span>
          )}
        </button>

        {/* Primary Create CTA */}
        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenCreationHub();
          }}
          title={translate(currentLang, 'navCreate')}
          className={`w-full min-h-[44px] px-3 py-2.5 mt-1 rounded-2xl flex items-center ${
            compact ? 'justify-center' : 'justify-center gap-2'
          } text-sm font-extrabold bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black shadow-lg shadow-orange-500/25 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0`}
        >
          <Plus className="w-5 h-5 stroke-[2.6] shrink-0" />
          {!compact && <span>{translate(currentLang, 'navCreate')}</span>}
        </button>

        <div className="my-2 border-t border-white/10" />

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenChatFriends();
          }}
          title={translate(currentLang, 'navChat')}
          className={navItemClass(false)}
        >
          <MessageSquare className="w-5 h-5 shrink-0 text-neutral-300" />
          {!compact && <span className="truncate">{translate(currentLang, 'navChat')}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('tab');
            onSelectTab('favorites');
          }}
          title={translate(currentLang, 'tabFavorites')}
          className={navItemClass(currentTab === 'favorites')}
        >
          <Bookmark className="w-5 h-5 shrink-0 text-neutral-300" />
          {!compact && <span className="truncate">{translate(currentLang, 'tabFavorites')}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenNotifications();
          }}
          title={translate(currentLang, 'notificationsTitle')}
          className={navItemClass(false)}
        >
          <div className="relative shrink-0">
            <Bell className="w-5 h-5 text-neutral-300" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadNotificationsCount}
              </span>
            )}
          </div>
          {!compact && <span className="truncate">{translate(currentLang, 'notificationsTitle')}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenProfile();
          }}
          title={translate(currentLang, 'navProfile')}
          className={navItemClass(false)}
        >
          {currentUser.avatar ? (
            <img
              src={sanitizeAvatar(currentUser.avatar, currentUser.provider)}
              alt={currentUser.name}
              className="w-5 h-5 rounded-full object-cover border border-orange-400/50 shrink-0"
            />
          ) : (
            <User className="w-5 h-5 shrink-0 text-neutral-300" />
          )}
          {!compact && <span className="truncate">{translate(currentLang, 'navProfile')}</span>}
        </button>
      </div>

      {/* Bottom utility links + passive auto-detected layout info (never clickable switcher) */}
      <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onOpenPrivacy();
          }}
          title={translate(currentLang, 'privacyPolicyShort')}
          className={navItemClass(false)}
        >
          <ShieldCheck className="w-4 h-4 shrink-0 text-orange-400" />
          {!compact && (
            <span className="text-xs truncate">{translate(currentLang, 'privacyPolicyShort')}</span>
          )}
        </button>

        <div
          className={`px-3 py-1.5 flex items-center ${
            compact ? 'justify-center' : 'justify-between'
          } text-[11px] text-neutral-400`}
        >
          <span className="flex items-center gap-1.5 truncate">
            {device.isTablet ? (
              <Tablet className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            ) : (
              <Monitor className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            )}
            {!compact && (
              <span>
                {device.isTablet
                  ? translate(currentLang, 'deviceTabletLabel')
                  : translate(currentLang, 'deviceDesktopLabel')}
              </span>
            )}
          </span>
        </div>
      </div>
    </aside>
  );
};
