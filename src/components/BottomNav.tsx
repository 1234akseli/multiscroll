import React from 'react';
import { Home, Compass, Plus, MessageSquare, User } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import { FeedTab } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate } from '../utils/i18n';
import { DeviceProfile } from '../hooks/useDeviceProfile';

interface BottomNavProps {
  currentTab: FeedTab;
  onSelectTab: (tab: FeedTab) => void;
  onOpenCreationHub: () => void;
  onOpenChatFriends: () => void;
  onOpenExplore: () => void;
  onOpenProfile: () => void;
  currentLang?: SupportedLang;
  deviceProfile?: DeviceProfile;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenCreationHub,
  onOpenChatFriends,
  onOpenExplore,
  onOpenProfile,
  currentLang = 'fr',
}) => {
  const itemBtnClass = (active: boolean) =>
    `relative min-h-[42px] flex flex-col items-center justify-center transition-colors cursor-pointer px-1.5 rounded-2xl ${
      active ? 'text-orange-400' : 'text-neutral-300 hover:text-white'
    }`;

  const labelClass = 'text-[10.5px] font-semibold tracking-tight mt-0.5 truncate max-w-full leading-none';
  const indicatorTransition = { type: 'spring' as const, stiffness: 460, damping: 34 };

  const isFeedActive = currentTab === 'foryou';
  const isExploreActive = currentTab !== 'foryou' && currentTab !== 'favorites';
  const isProfileActive = currentTab === 'favorites';

  return (
    <nav
      aria-label={translate(currentLang, 'navFeed')}
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
      className="fixed bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.25rem)] max-w-md rounded-[26px] aero-glass backdrop-blur-2xl border border-orange-500/25 px-2.5 py-1.5 transition-all shadow-[0_14px_40px_rgba(0,0,0,0.78)]"
    >
      <LayoutGroup id="bottom-nav-tabs">
        <div className="grid grid-cols-5 items-center h-11">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              sound.playUiSound('tab');
              onSelectTab('foryou');
            }}
            className={itemBtnClass(isFeedActive)}
          >
            {isFeedActive && (
              <motion.span
                layoutId="bottomNavActiveIndicator"
                transition={indicatorTransition}
                className="absolute -top-0.5 w-6 h-0.5 rounded-full bg-orange-400"
              />
            )}
            <Home className="w-[18px] h-[18px] shrink-0" />
            <span className={labelClass}>{translate(currentLang, 'navFeed')}</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              sound.playUiSound('modalOpen');
              onOpenExplore();
            }}
            className={itemBtnClass(isExploreActive)}
          >
            {isExploreActive && (
              <motion.span
                layoutId="bottomNavActiveIndicator"
                transition={indicatorTransition}
                className="absolute -top-0.5 w-6 h-0.5 rounded-full bg-orange-400"
              />
            )}
            <Compass className="w-[18px] h-[18px] shrink-0" />
            <span className={labelClass}>{translate(currentLang, 'navExplore')}</span>
          </motion.button>

          <div className="flex items-center justify-center">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                sound.playUiSound('modalOpen');
                onOpenCreationHub();
              }}
              aria-label={translate(currentLang, 'createHubTitle')}
              className="min-w-[46px] min-h-[38px] rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 flex items-center justify-center text-black shadow-lg shadow-orange-500/30 hover:scale-105 transition-transform cursor-pointer group"
            >
              <Plus className="w-[19px] h-[19px] stroke-[2.8] group-hover:rotate-90 transition-transform duration-200 shrink-0" />
            </motion.button>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              sound.playUiSound('modalOpen');
              onOpenChatFriends();
            }}
            className={itemBtnClass(false)}
          >
            <MessageSquare className="w-[18px] h-[18px] shrink-0" />
            <span className={labelClass}>{translate(currentLang, 'navFriends')}</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              sound.playUiSound('modalOpen');
              onOpenProfile();
            }}
            className={itemBtnClass(isProfileActive)}
          >
            {isProfileActive && (
              <motion.span
                layoutId="bottomNavActiveIndicator"
                transition={indicatorTransition}
                className="absolute -top-0.5 w-6 h-0.5 rounded-full bg-orange-400"
              />
            )}
            <User className="w-[18px] h-[18px] shrink-0" />
            <span className={labelClass}>{translate(currentLang, 'navProfile')}</span>
          </motion.button>
        </div>
      </LayoutGroup>
    </nav>
  );
};
