import { ShoppingBag, Sparkles, LayoutDashboard, UserCircle, Mic, BookOpen, DollarSign, Users, Database } from 'lucide-react';
import { UserRole } from '../types';

export const getSidebarItems = (t: any, role: UserRole) => {
    const allItems = [
        { id: 'showcase', icon: ShoppingBag, label: t.showcase, roles: ['guest', 'student', 'admin', 'specialist'] },
        { id: 'guest-chat', icon: Sparkles, label: t.guestChat, roles: ['guest'] },
        { id: 'specialist-dashboard', icon: LayoutDashboard, label: t.specialistHub, roles: ['admin', 'specialist'] },
        { id: 'my-courses', icon: UserCircle, label: t.myDashboard, roles: ['student'] },
        { id: 'live-assistant', icon: Mic, label: t.aiCoach, roles: ['student', 'admin', 'specialist'] },
        { id: 'courses-admin', icon: BookOpen, label: t.content, roles: ['admin', 'specialist'] },
        { id: 'knowledge-base', icon: Database, label: t.knowledgeBase, roles: ['admin', 'specialist'] },
        { id: 'ai-lab', icon: Sparkles, label: t.aiLab, roles: ['admin'] },
        { id: 'finance', icon: DollarSign, label: t.finance, roles: ['student', 'specialist', 'admin'] },
        { id: 'staff', icon: Users, label: t.staff, roles: ['admin', 'specialist'] },
    ];
    return allItems.filter(item => item.roles.includes(role));
};
