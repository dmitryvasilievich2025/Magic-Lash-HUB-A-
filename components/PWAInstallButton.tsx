import { useState } from 'react';
import { Download, Share, X, Check } from 'lucide-react';
import { Language } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  lang: Language;
}

const PWAInstallButton = ({ lang }: Props) => {
  const { canInstall, hasNativePrompt, isIOS, isInstalled, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || !canInstall) return null;

  const t = {
    uk: {
      install: 'Встановити',
      iosTitle: 'Встановити Magic Lash HUB',
      iosSubtitle: 'Додайте застосунок на головний екран iPhone або iPad:',
      iosSteps: [
        'Натисніть кнопку «Поділитися» у нижній панелі Safari.',
        'Прогорніть вниз та оберіть «На початковий екран».',
        'Натисніть «Додати» у верхньому правому куті.',
      ],
      gotIt: 'Зрозуміло',
    },
    en: {
      install: 'Install App',
      iosTitle: 'Install Magic Lash HUB',
      iosSubtitle: 'Add this app to your iPhone or iPad home screen:',
      iosSteps: [
        'Tap the Share button in Safari.',
        'Scroll down and choose "Add to Home Screen".',
        'Tap "Add" in the top right corner.',
      ],
      gotIt: 'Got it',
    },
  }[lang];

  const handleClick = async () => {
    if (hasNativePrompt) {
      await install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#1A1D28] hover:bg-[#232736] border border-white/10 text-xs font-bold text-gray-200 transition-colors whitespace-nowrap shrink-0"
      >
        <Download size={14} className="text-purple-400" />
        <span className="hidden sm:inline">{t.install}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-6 bg-black/85 backdrop-blur-md animate-in fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#12141C] border border-[#1F232B] max-w-md w-full rounded-3xl p-6 space-y-5 shadow-2xl text-left">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-black text-white">{t.iosTitle}</h3>
                <p className="text-xs text-gray-400">{t.iosSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close"
                className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5"
              >
                <X size={16} />
              </button>
            </div>
            <ol className="space-y-3 text-xs text-gray-300">
              {t.iosSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-purple-600/20 border border-purple-500/30 text-purple-300 font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="pt-1 leading-relaxed flex items-center gap-1.5">
                    {idx === 0 && <Share size={13} className="text-purple-400 shrink-0" />}
                    {step}
                  </span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Check size={14} />
              <span>{t.gotIt}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default PWAInstallButton;
