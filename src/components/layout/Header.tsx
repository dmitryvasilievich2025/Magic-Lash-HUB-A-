import React from 'react';
import { LogOut, LogIn, Loader2, Bot } from 'lucide-react';
import { Language } from '../../types';

interface HeaderProps {
    language: Language;
    setLanguage: (lang: Language) => void;
    user: any;
    logout: () => void;
    setShowPreLoginModal: (val: boolean) => void;
    syncActive: string;
    loginText: string;
    onOpenAri?: () => void;
}

const Header: React.FC<HeaderProps> = ({
    language, setLanguage, user, logout, setShowPreLoginModal, syncActive, loginText, onOpenAri
}) => {
    return (
        <header className="h-16 bg-[#12141C] border-b border-[#1F232B] flex items-center justify-between px-10 shrink-0 relative z-10 shadow-sm">
            <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_12px_rgba(34,197,94,0.6)] animate-pulse" />
                <span className="text-[10px] font-black uppercase text-gray-500 tracking-[0.25em] font-bold">{syncActive}</span>
            </div>
            <div className="flex items-center gap-4">
                <div className="flex bg-[#0A0C10] p-1.5 rounded-2xl border border-[#1F232B] shadow-inner">
                    {(['uk', 'en'] as const).map((lang) => (
                        <button
                            key={lang}
                            onClick={() => { setLanguage(lang); localStorage.setItem('app_lang', lang); }}
                            className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase transition-all focus:outline-none focus:ring-1 focus:ring-indigo-500/50 ${language === lang ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'}`}
                        >
                            {lang}
                        </button>
                    ))}
                </div>
                {user ? (
                    <div className="flex items-center gap-2">
                        {onOpenAri && (
                        <button onClick={onOpenAri} className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-[10px] font-black uppercase flex items-center gap-2 shadow-[0_0_15px_rgba(147,51,234,0.4)] transition-all">
                            <Bot size={16} /> ARI
                        </button>
                        )}
                        <button onClick={logout} className="p-2.5 text-gray-500 hover:text-red-400 rounded-xl transition-all focus:outline-none focus:ring-2 focus:ring-red-500/30" aria-label="Вийти">
                            <LogOut size={20} />
                        </button>
                    </div>
                ) : (
                    <button
                        onClick={() => setShowPreLoginModal(true)}
                        className="px-6 py-2.5 bg-purple-600 text-white rounded-xl text-[9px] font-black uppercase flex items-center gap-2 shadow-lg active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                    >
                        <LogIn size={16} /> {loginText}
                    </button>
                )}
            </div>
        </header>
    );
};

export default Header;
