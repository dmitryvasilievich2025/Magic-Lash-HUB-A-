import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { HubCanvas } from './HubCanvas';
import { useHub3DStore } from '../../store/useHub3DStore';
import { HUB_ZONES, HubUserRole } from '../../types/hub3d.types';
import { askAriGemini, AriChatTurn } from '../../services/ariGemini';

interface Hub3DPageProps {
  initialRole?: HubUserRole;
  allowRoleSwitch?: boolean;
}

const ROLE_LABELS: Record<HubUserRole, string> = {
  guest: 'Гість (Лід)',
  student: 'Студент',
  instructor: 'Викладач',
  admin: 'Адміністратор',
};

export const Hub3DPage: React.FC<Hub3DPageProps> = ({
  initialRole = 'guest',
  allowRoleSwitch = false,
}) => {
  const {
    role,
    activeZone,
    ariMessage,
    setRole,
    navigateToZone,
    setAriMessage,
    setAriMood,
  } = useHub3DStore();
  const [ariInput, setAriInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [history, setHistory] = useState<AriChatTurn[]>([]);
  const prevInitialRoleRef = useRef<HubUserRole | null>(null);

  useEffect(() => {
    if (prevInitialRoleRef.current === initialRole) return;
    prevInitialRoleRef.current = initialRole;
    if (useHub3DStore.getState().role !== initialRole) {
      setRole(initialRole);
    }
  }, [initialRole, setRole]);

  const currentZoneConfig = HUB_ZONES[activeZone];

  const handleAskAri = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = ariInput.trim();
    if (!prompt || isAsking) return;

    setAriInput('');
    setIsAsking(true);
    setAriMood('listening');

    const userTurn: AriChatTurn = { id: `u-${Date.now()}`, sender: 'user', text: prompt };
    const res = await askAriGemini({ prompt, role, activeZone, history });

    if (res.targetZone) {
      navigateToZone(res.targetZone);
    }
    setAriMessage(res.replyText);
    setAriMood(res.mood);

    const ariTurn: AriChatTurn = { id: `a-${Date.now()}`, sender: 'ari', text: res.replyText };
    setHistory((prev) => [...prev.slice(-10), userTurn, ariTurn]);
    setIsAsking(false);
  };

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col bg-[#f5f1eb]">
      {/* Фіксований верхній HUD поза WebGL-канвасом */}
      <header className="z-20 w-full bg-white/95 border-b border-stone-200 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <span className="text-[11px] uppercase tracking-widest text-amber-700 font-semibold">
            Magic Lash HUB • 3D Space
          </span>
          <h1 className="text-sm sm:text-base font-bold text-stone-900">
            {currentZoneConfig.title}
          </h1>
        </div>

        {allowRoleSwitch ? (
          <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl">
            {(Object.keys(ROLE_LABELS) as HubUserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  role === r
                    ? 'bg-stone-900 text-amber-300 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>
        ) : (
          <span className="px-3 py-1 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold">
            {ROLE_LABELS[role]}
          </span>
        )}
      </header>

      {/* Основна 3D-сцена */}
      <main className="relative flex-1 w-full min-h-0">
        <HubCanvas />

        {/* Нижня картка комунікації з ARI */}
        <aside className="z-20 absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md bg-neutral-900/95 text-white rounded-2xl p-4 shadow-xl border border-amber-400/30 space-y-3">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="text-xs font-bold tracking-wide text-amber-300">
                ARI • Помічник Magic Lash HUB
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-200 leading-relaxed">
              {ariMessage}
            </p>
          </div>
          <form onSubmit={handleAskAri} className="flex items-center gap-2">
            <input
              type="text"
              value={ariInput}
              onChange={(e) => setAriInput(e.target.value)}
              disabled={isAsking}
              placeholder="Запитай ARI або перейди до зони..."
              className="flex-1 min-w-0 rounded-xl bg-stone-950/90 border border-stone-700 focus:border-amber-400 px-3 py-2 text-xs text-stone-100 placeholder-stone-500 outline-none"
            />
            <button
              type="submit"
              disabled={!ariInput.trim() || isAsking}
              aria-label="Надіслати"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 disabled:opacity-40 transition"
            >
              {isAsking ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            </button>
          </form>
        </aside>
      </main>
    </div>
  );
};

export default Hub3DPage;
