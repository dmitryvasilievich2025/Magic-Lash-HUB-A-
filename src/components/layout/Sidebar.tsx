import React from 'react';
import { Layout, Eye } from 'lucide-react';
import { TabType, UserRole } from '../../types';

interface SidebarProps {
    isSidebarOpen: boolean;
    setIsSidebarOpen: (val: boolean) => void;
    activeTab: TabType;
    setActiveTab: (tab: TabType) => void;
    sidebarItems: any[];
    role: UserRole;
    setRole: (role: UserRole) => void;
    realRole: UserRole;
    user: any;
    roleMeta: any;
}

const Sidebar: React.FC<SidebarProps> = ({
    isSidebarOpen, setIsSidebarOpen, activeTab, setActiveTab, sidebarItems,
    role, setRole, realRole, user, roleMeta
}) => {
    return (
        <aside
            className={`${isSidebarOpen ? 'w-80' : 'w-24'} bg-[#12141C] border-r border-[#1F232B] flex flex-col transition-all duration-300 z-20 shadow-2xl relative`}
            aria-label="Навігація сайту"
        >
            <div className="p-6 border-b border-[#1F232B] flex items-center justify-between shrink-0">
                {isSidebarOpen && (
                    <div className="flex items-center gap-3 animate-in fade-in slide-in-from-left-2">
                        <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl flex items-center justify-center font-black">M</div>
                        <span className="font-black text-[11px] uppercase tracking-[0.2em] text-purple-400">Magic Lash HUB</span>
                    </div>
                )}
                <button
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    className="p-2.5 hover:bg-[#1F232B] rounded-xl text-gray-500 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                    aria-label={isSidebarOpen ? "Згорнути панель" : "Розгорнути панель"}
                >
                    <Layout size={20} />
                </button>
            </div>

            <nav className="p-4 space-y-2 flex-1 overflow-y-auto custom-scrollbar" role="menubar">
                {sidebarItems.map((item) => (
                    <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id as TabType)}
                        className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all relative group focus:outline-none focus:ring-2 focus:ring-purple-500/50 ${activeTab === item.id ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg' : 'hover:bg-[#1F232B] text-gray-400'}`}
                        role="menuitem"
                        aria-label={item.label}
                        aria-current={activeTab === item.id ? 'page' : undefined}
                    >
                        <item.icon size={22} className="shrink-0" />
                        {isSidebarOpen ? (
                            <span className="text-[11px] font-black uppercase tracking-[0.15em] truncate animate-in fade-in slide-in-from-left-1">{item.label}</span>
                        ) : (
                            <div className="absolute left-full ml-4 px-3 py-2 bg-[#1F232B] text-white text-[10px] font-black uppercase tracking-widest rounded-xl opacity-0 translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all z-50 shadow-2xl whitespace-nowrap backdrop-blur-md border border-white/5">
                                {item.label}
                                <div className="absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-2 bg-[#1F232B] rotate-45 border-l border-b border-white/5" />
                            </div>
                        )}
                    </button>
                ))}
            </nav>

            {realRole === 'admin' && isSidebarOpen && (
                <div className="px-4 mb-4 animate-in fade-in slide-in-from-bottom-2">
                    <div className="bg-[#1F232B]/50 border border-dashed border-purple-500/30 rounded-2xl p-3">
                        <div className="flex items-center gap-2 mb-2 text-[10px] font-black text-purple-400 uppercase tracking-widest"><Eye size={12} /> View Mode</div>
                        <div className="grid grid-cols-4 gap-1">
                            {(['guest', 'student', 'specialist', 'admin'] as UserRole[]).map((r) => (
                                <button
                                    key={r}
                                    onClick={() => { setRole(r); if (r === 'guest') setActiveTab('showcase'); else if (r === 'student') setActiveTab('my-courses'); else setActiveTab('specialist-dashboard'); }}
                                    className={`p-2 rounded-lg flex items-center justify-center transition-all focus:outline-none focus:ring-1 focus:ring-purple-500/50 ${role === r ? 'bg-purple-600 text-white shadow-lg' : 'bg-white/5 text-gray-500 hover:text-white'}`}
                                    aria-label={`Переглянути як ${roleMeta[r].label}`}
                                >
                                    {React.createElement(roleMeta[r].icon, { size: 14 })}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            <div className="p-6 border-t border-[#1F232B]">
                <div className="bg-[#0A0C10] p-4 rounded-3xl border border-[#1F232B] flex items-center gap-4 group transition-all">
                    <div className="w-12 h-12 bg-[#12141C] border border-[#1F232B] rounded-2xl flex items-center justify-center overflow-hidden shrink-0">
                        {user?.photoURL ? <img src={user.photoURL} className="w-full h-full object-cover" alt="" /> : React.createElement(roleMeta[role].icon, { size: 24, className: roleMeta[role].color })}
                    </div>
                    {isSidebarOpen && (
                        <div className="text-left overflow-hidden animate-in fade-in">
                            <p className="text-[9px] font-black uppercase text-gray-600 tracking-widest leading-none mb-1 truncate">{user?.displayName || (role === 'admin' ? 'Адмін' : 'Гість')}</p>
                            <p className="text-[11px] font-black text-gray-200 uppercase">{roleMeta[role].label}</p>
                        </div>
                    )}
                </div>
            </div>
        </aside>
    );
};

export default Sidebar;
