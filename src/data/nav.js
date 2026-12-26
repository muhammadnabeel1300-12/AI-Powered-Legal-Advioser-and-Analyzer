import { Bot, Bell, LayoutDashboard, BarChart3, Users, Scale, Briefcase, Cpu, Library, FileBarChart, ScrollText, Settings, FolderOpen, MessageSquare, Inbox, UserRound, FileCheck2, CalendarDays, Flag, UserCog, Home, MessageCircle, SearchCheck, FileText, Wallet, Star, UserCheck, Activity, ClipboardCheck, MessageSquareWarning, Database } from 'lucide-react'

export const PORTALS = {
  user: { label: 'Citizen Portal', role: 'Citizen' },
  lawyer: { label: 'Lawyer Portal', role: 'Lawyer' },
  admin: { label: 'Admin Portal', role: 'Administrator' },
}

// Sidebar items follow the reference picture. Items with side: false are left out of the sidebar
// but still open from the search (Ctrl + K), the top bar and links on the pages.
export const NAV = {
  user: [
    { group: 'Main', items: [
      { to: 'dashboard', label: 'Dashboard', icon: Home },
      { to: 'chat', label: 'AI Legal Chat', icon: MessageCircle },
      { to: 'advisor', label: 'Ask AI Assistant', icon: Bot },
      { to: 'cases', label: 'Track Case', icon: SearchCheck },
      { to: 'lawyers', label: 'Find Lawyer', icon: Users },
      { to: 'documents', label: 'My Documents', icon: FileText },
      { to: 'settings', label: 'Profile', icon: UserRound },
      { to: 'messages', label: 'Messages', icon: MessageSquare, side: false },
      { to: 'notifications', label: 'Notifications', icon: Bell, side: false },
      { to: 'appointments', label: 'My Appointments', icon: CalendarDays, side: false },
      { to: 'payments', label: 'Payment History', icon: Wallet, side: false },
      { to: 'complaints', label: 'Help and complaints', icon: MessageSquareWarning, side: false },
    ] },
  ],
  lawyer: [
    { group: 'Practice', items: [
      { to: 'dashboard', label: 'Dashboard', icon: Home },
      { to: 'chat', label: 'AI Legal Chat', icon: MessageCircle },
      { to: 'profile', label: 'My Profile', icon: UserRound },
      { to: 'cases', label: 'My Cases', icon: Briefcase },
      { to: 'appointments', label: 'Appointments', icon: CalendarDays },
      { to: 'earnings', label: 'Earnings', icon: Wallet },
      { to: 'reviews', label: 'Reviews', icon: Star },
      { to: 'settings', label: 'Settings', icon: Settings },
      { to: 'requests', label: 'Consultation Requests', icon: Inbox, side: false },
      { to: 'clients', label: 'Clients', icon: Users, side: false },
      { to: 'messages', label: 'Messages', icon: MessageSquare, side: false },
      { to: 'notifications', label: 'Notifications', icon: Bell, side: false },
      { to: 'calendar', label: 'Calendar', icon: CalendarDays, side: false },
      { to: 'analytics', label: 'Analytics', icon: BarChart3, side: false },
      { to: 'documents', label: 'Documents', icon: FileCheck2, side: false },
      { to: 'complaints', label: 'Help and complaints', icon: MessageSquareWarning, side: false },
    ] },
  ],
  admin: [
    { group: 'Main', items: [
      { to: 'dashboard', label: 'Dashboard', icon: Home },
      { to: 'users', label: 'Users', icon: Users, mod: 'users' },
      { to: 'lawyers', label: 'Lawyers', icon: UserCheck, mod: 'lawyers' },
      { to: 'cases', label: 'Cases', icon: FolderOpen, mod: 'cases' },
      { to: 'reports', label: 'Reports', icon: FileBarChart, mod: 'reports' },
      { to: 'settings', label: 'Settings', icon: Settings },
      { to: 'admins', label: 'Admin Management', icon: UserCog, mod: 'admins' },
      { to: 'activity', label: 'Admin Activity Log', icon: Activity, mod: 'admins' },
      { to: 'lawyer-decisions', label: 'Lawyer Approvals', icon: ClipboardCheck, mod: 'admins' },
      { to: 'analytics', label: 'Analytics', icon: BarChart3, mod: 'reports', side: false },
      { to: 'moderation', label: 'Moderation', icon: Flag, mod: 'moderation', side: false },
      { to: 'ai-monitoring', label: 'AI Monitoring', icon: Cpu, mod: 'ai', side: false },
      { to: 'knowledge-base', label: 'Legal Knowledge Base', icon: Library, mod: 'kb', side: false },
      { to: 'audit-log', label: 'Audit Log', icon: ScrollText, mod: 'audit', side: false },
      { to: 'complaints', label: 'Complaints', icon: MessageSquareWarning, mod: 'complaints', side: false },
      { to: 'documents', label: 'Documents', icon: FileText, mod: 'documents', side: false },
      { to: 'system', label: 'System', icon: Database, mod: 'admins', side: false },
      { to: 'notifications', label: 'Notifications', icon: Bell, side: false },
    ] },
  ],
}

// readable names for breadcrumbs and page titles
export const CRUMBS = {
  dashboard: 'Dashboard', complaints: 'Complaints', system: 'System', advisor: 'Ask AI Assistant', chat: 'AI Legal Chat', cases: 'Cases', lawyers: 'Lawyers', notifications: 'Notifications', settings: 'Settings',
  laws: 'View Laws', messages: 'Messages', analytics: 'Analytics', users: 'Users', moderation: 'Moderation', 'ai-monitoring': 'AI Monitoring',
  'knowledge-base': 'Legal Knowledge Base', reports: 'Reports', 'audit-log': 'Audit Log', requests: 'Consultation Requests', clients: 'Clients',
  calendar: 'Calendar', profile: 'My Profile', documents: 'Documents', admins: 'Admin Management', appointments: 'Appointments', activity: 'Admin Activity Log', 'lawyer-decisions': 'Lawyer Approvals', earnings: 'Earnings', reviews: 'Reviews',
}
export const CRUMBS_USER = { cases: 'Track Case', lawyers: 'Find Lawyer', settings: 'Profile', documents: 'My Documents', appointments: 'My Appointments', payments: 'Payment History' }
