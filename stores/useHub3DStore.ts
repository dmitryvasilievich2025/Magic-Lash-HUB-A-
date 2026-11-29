import { create } from 'zustand';
import {
  AriMood,
  HUB_ZONES,
  HubUserRole,
  HubZoneId,
} from '../types/hub3d.types';

interface Hub3DState {
  role: HubUserRole;
  activeZone: HubZoneId;
  hoveredZone: HubZoneId | null;
  ariMood: AriMood;
  ariMessage: string;
  isDrawerOpen: boolean;
  isDockCollapsed: boolean;
  isTransitioning: boolean;
  selectedStandInfo: { title: string; detail: string } | null;

  setRole: (role: HubUserRole) => void;
  navigateToZone: (zoneId: HubZoneId) => void;
  setHoveredZone: (zoneId: HubZoneId | null) => void;
  setAriMood: (mood: AriMood) => void;
  setAriMessage: (message: string) => void;
  setDrawerOpen: (isOpen: boolean) => void;
  toggleDock: () => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setTransitioning: (active: boolean) => void;
  selectStandInfo: (info: { title: string; detail: string } | null) => void;
}

export const useHub3DStore = create<Hub3DState>((set, get) => ({
  role: 'guest',
  activeZone: 'welcome_hall',
  hoveredZone: null,
  ariMood: 'greeting',
  ariMessage: HUB_ZONES.welcome_hall.ariWelcomeHint.guest,
  isDrawerOpen: false,
  isDockCollapsed: false,
  isTransitioning: true,
  selectedStandInfo: null,

  setRole: (newRole) => {
    if (get().role === newRole) return;
    const currentZone = get().activeZone;
    const zoneConfig = HUB_ZONES[currentZone];
    // Якщо нова роль не має доступу до поточної зони — повертаємо в центральний хол
    const nextZone: HubZoneId = zoneConfig.allowedRoles.includes(newRole)
      ? currentZone
      : 'welcome_hall';

    set({
      role: newRole,
      activeZone: nextZone,
      ariMood: 'greeting',
      ariMessage: HUB_ZONES[nextZone].ariWelcomeHint[newRole],
      isTransitioning: nextZone !== currentZone,
      selectedStandInfo: null,
      isDrawerOpen: nextZone !== currentZone ? false : get().isDrawerOpen,
    });
  },

  navigateToZone: (zoneId) => {
    const { role } = get();
    const targetZone = HUB_ZONES[zoneId];

    if (!targetZone || !targetZone.allowedRoles.includes(role)) {
      set({
        ariMood: 'listening',
        ariMessage:
          'Ця зона доступна лише для відповідної ролі у Magic Lash HUB. Давай я покажу доступні локації!',
      });
      return;
    }

    set({
      activeZone: zoneId,
      ariMood: 'guiding',
      ariMessage: targetZone.ariWelcomeHint[role] || targetZone.subtitle,
      isDrawerOpen: true,
      isTransitioning: true,
      selectedStandInfo: null,
    });
  },

  setHoveredZone: (zoneId) => set({ hoveredZone: zoneId }),
  setAriMood: (mood) => set({ ariMood: mood }),
  setAriMessage: (message) => set({ ariMessage: message }),
  setDrawerOpen: (isOpen) => set({ isDrawerOpen: isOpen }),
  toggleDock: () => set((state) => ({ isDockCollapsed: !state.isDockCollapsed })),
  setDockCollapsed: (isDockCollapsed) => set({ isDockCollapsed }),
  setTransitioning: (isTransitioning) => set({ isTransitioning }),
  selectStandInfo: (selectedStandInfo) => set({ selectedStandInfo }),
}));
