import React from 'react';
import { X, Shield, Mail, Lock, Check, Loader2, LogIn, Globe, Zap } from 'lucide-react';

interface AuthModalProps {
    isRegistering: boolean;
    setIsRegistering: (val: boolean) => void;
    isLoggingIn: boolean;
    authForm: any;
    setAuthForm: (val: any) => void;
    rememberMe: boolean;
    setRememberMe: (val: boolean) => void;
    handleEmailLogin: (e: React.FormEvent) => void;
    handleGoogleAuth: () => void;
    handleAnonAdmin: () => void;
    loginError: { message: string } | null;
    onClose: () => void;
}

const AuthModal: React.FC<AuthModalProps> = ({
    isRegistering, setIsRegistering, isLoggingIn, authForm, setAuthForm,
    rememberMe, setRememberMe, handleEmailLogin, handleGoogleAuth,
    handleAnonAdmin, loginError, onClose
}) => {
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in fade-in p-6" role="dialog" aria-modal="true">
            <div className="bg-[#12141C] border border-[#1F232B] max-w-lg w-full rounded-[2.5rem] p-10 shadow-2xl relative animate-in zoom-in-95 flex flex-col">
                <button
                    onClick={onClose}
                    className="absolute top-6 right-6 p-2 bg-[#0A0C10] rounded-full text-gray-500 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white/20"
                    aria-label="Закрити"
                    title="Закрити"
                >
                    <X size={20} />
                </button>

                <div className="text-center space-y-4 mb-6">
                    <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-[1.5rem] flex items-center justify-center text-white mx-auto mb-2 shadow-lg shadow-purple-500/20">
                        <Shield size={32} />
                    </div>
                    <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                        {isRegistering ? 'Створити акаунт' : 'Вхід у HUB'}
                    </h3>
                </div>

                <form onSubmit={handleEmailLogin} className="space-y-4">
                    {isRegistering && (
                        <input
                            required
                            className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-purple-500/30"
                            placeholder="Ваше Ім'я"
                            aria-label="Ваше Ім'я"
                            value={authForm.name}
                            onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                        />
                    )}
                    <input
                        required
                        type="email"
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-purple-500/30"
                        placeholder="Email"
                        aria-label="Email адреса"
                        value={authForm.email}
                        onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                    />
                    <input
                        required
                        type="password"
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-purple-500/30"
                        placeholder="Пароль"
                        aria-label="Пароль"
                        value={authForm.password}
                        onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    />

                    <div className="flex items-center px-2">
                        <label className="flex items-center gap-3 cursor-pointer group">
                            <input
                                type="checkbox"
                                className="sr-only"
                                checked={rememberMe}
                                onChange={() => setRememberMe(!rememberMe)}
                            />
                            <div
                                className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all duration-300 ${rememberMe ? 'bg-purple-600 border-purple-600' : 'border-[#1F232B] group-hover:border-purple-500/50'}`}
                            >
                                {rememberMe && <Check size={14} className="text-white" />}
                            </div>
                            <span className="text-[10px] font-black uppercase text-gray-500 tracking-[0.2em]">Запам'ятати мене</span>
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={isLoggingIn}
                        className="w-full py-5 bg-purple-600 text-white rounded-2xl text-xs font-black uppercase tracking-[0.2em] shadow-xl flex items-center justify-center gap-3 active:scale-[0.98] transition-all focus:outline-none focus:ring-4 focus:ring-purple-500/20"
                    >
                        {isLoggingIn ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}
                        {isLoggingIn ? 'Обробка...' : (isRegistering ? 'Зареєструватися' : 'Увійти')}
                    </button>
                </form>

                <button onClick={() => setIsRegistering(!isRegistering)} className="mt-6 text-xs font-bold text-gray-500 hover:text-white uppercase transition-colors">
                    {isRegistering ? 'Вже є акаунт? Увійти' : 'Немає акаунту? Реєстрація'}
                </button>

                <div className="my-6 flex items-center gap-4"><div className="h-px bg-[#1F232B] flex-1" /><span className="text-[10px] font-black text-gray-600">АБО</span><div className="h-px bg-[#1F232B] flex-1" /></div>

                <div className="grid grid-cols-2 gap-4">
                    <button onClick={handleGoogleAuth} title="Увійти через Google" className="py-4 bg-[#0A0C10] border border-[#1F232B] rounded-2xl text-[10px] font-black uppercase text-white flex items-center justify-center gap-2 hover:bg-white/5 transition-all focus:outline-none focus:ring-2 focus:ring-white/10"><Globe size={14} /> Google</button>
                    <button onClick={handleAnonAdmin} title="Увійти як анонімний адмін" className="py-4 bg-[#1F232B] border border-orange-500/20 rounded-2xl text-[9px] font-black uppercase text-orange-400 flex items-center justify-center gap-2 hover:bg-orange-500/10 transition-all focus:outline-none focus:ring-2 focus:ring-orange-500/30"><Zap size={14} /> Анонімний Admin</button>
                </div>

                {loginError && <p className="mt-4 text-xs text-red-400 font-bold uppercase text-center animate-bounce">{loginError.message}</p>}
            </div>
        </div>
    );
};

export default AuthModal;
