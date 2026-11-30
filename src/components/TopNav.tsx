import React, { useState } from 'react';
import {
  Activity,
  AppWindow,
  BookOpen,
  Check,
  Copy,
  Globe,
  Key,
  Layers,
  LayoutDashboard,
  Lock,
  MapPin,
  Menu,
  Package,
  Terminal,
  UserCircle,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/platform.ts';

export type NavTab =
  | 'overview'
  | 'console'
  | 'playground'
  | 'docs'
  | 'architecture'
  | 'auth'
  | 'account';

export type ConsoleSection = 'applications' | 'products' | 'maps' | 'sites' | 'api-keys' | 'analytics';

interface WorkspaceShellNavProps {
  activeTab: NavTab;
  consoleSection: ConsoleSection;
  onNavigate: (tab: NavTab, section?: ConsoleSection) => void;
  user: UserProfile | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PUBLIC_RENDER_URL = 'https://sasapp-multiple-backend.onrender.com';

const BREADCRUMB_LABELS: Record<NavTab, string> = {
  overview: 'Platform Overview',
  console: 'Developer Console',
  playground: 'OAuth 2.0 Playground',
  docs: 'API Reference & URLs',
  architecture: 'Architecture & Schemas',
  auth: 'Sign In',
  account: 'Account Settings',
};

const CONSOLE_SECTION_LABELS: Record<ConsoleSection, string> = {
  applications: 'Applications & Client IDs',
  products: 'Products, ImgBB & 2 HTML Sites',
  maps: 'OpenStreetMap & Geo API',
  sites: 'Published Sites & Subdomains',
  'api-keys': 'Scoped API Keys',
  analytics: 'Usage & Audit Logs',
};

export const WorkspaceSidebar: React.FC<WorkspaceShellNavProps> = ({
  activeTab,
  consoleSection,
  onNavigate,
  user,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleSelect = (tab: NavTab, section?: ConsoleSection) => {
    onNavigate(tab, section);
    onCloseMobile();
  };

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
      isActive
        ? 'bg-slate-900 text-white'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
    }`;

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 select-none">
      {/* Brand Lockup */}
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <span className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            VanguardAuth
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Primary Sidebar">
        <div className="space-y-1">
          <div className="px-3 pb-1.5 text-xs font-medium text-slate-400">Platform</div>
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className={navItemClass(activeTab === 'overview')}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">Overview</span>
          </button>
        </div>

        <div className="space-y-1">
          <div className="px-3 pb-1.5 text-xs font-medium text-slate-400">Developer Console</div>
          <button
            type="button"
            onClick={() => handleSelect('console', 'applications')}
            className={navItemClass(activeTab === 'console' && consoleSection === 'applications')}
          >
            <AppWindow className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">Applications</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('console', 'products')}
            className={navItemClass(activeTab === 'console' && consoleSection === 'products')}
          >
            <Package className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">Products &amp; 2 HTML Sites</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('console', 'maps')}
            className={navItemClass(activeTab === 'console' && consoleSection === 'maps')}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">OpenStreetMap &amp; Geo API</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('console', 'sites')}
            className={navItemClass(activeTab === 'console' && consoleSection === 'sites')}
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">Publish HTML &amp; Subdomains</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('console', 'api-keys')}
            className={navItemClass(activeTab === 'console' && consoleSection === 'api-keys')}
          >
            <Key className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">API Keys</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('console', 'analytics')}
            className={navItemClass(activeTab === 'console' && consoleSection === 'analytics')}
          >
            <Activity className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">Usage &amp; Audit Logs</span>
          </button>
        </div>

        <div className="space-y-1">
          <div className="px-3 pb-1.5 text-xs font-medium text-slate-400">Integration &amp; APIs</div>
          <button
            type="button"
            onClick={() => handleSelect('docs')}
            className={navItemClass(activeTab === 'docs')}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">API Reference &amp; URLs</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('playground')}
            className={navItemClass(activeTab === 'playground')}
          >
            <Terminal className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">OAuth Playground</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelect('architecture')}
            className={navItemClass(activeTab === 'architecture')}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate">Architecture &amp; DB</span>
          </button>
        </div>
      </nav>

      {/* Bottom Account Footer */}
      <div className="p-3 border-t border-slate-200 shrink-0">
        {user ? (
          <button
            type="button"
            onClick={() => handleSelect('account')}
            className={`w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-colors cursor-pointer ${
              activeTab === 'account' ? 'bg-slate-100' : 'hover:bg-slate-50'
            }`}
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Account'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleSelect('auth')}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserCircle className="w-4 h-4" />
            <span>Sign In / Register</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen z-20">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarBody}</div>
        </div>
      )}
    </>
  );
};

interface WorkspaceTopBarProps {
  activeTab: NavTab;
  consoleSection: ConsoleSection;
  onNavigate: (tab: NavTab, section?: ConsoleSection) => void;
  user: UserProfile | null;
  onOpenMobile: () => void;
}

export const WorkspaceTopBar: React.FC<WorkspaceTopBarProps> = ({
  activeTab,
  consoleSection,
  onNavigate,
  user,
  onOpenMobile,
}) => {
  const [copiedBase, setCopiedBase] = useState(false);

  const apiBaseUrl =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-')
      ? PUBLIC_RENDER_URL
      : typeof window !== 'undefined'
        ? window.location.origin
        : PUBLIC_RENDER_URL;

  const handleCopyBaseUrl = async () => {
    await navigator.clipboard.writeText(apiBaseUrl);
    setCopiedBase(true);
    setTimeout(() => setCopiedBase(false), 1800);
  };

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="text-slate-500 hover:text-slate-900 cursor-pointer whitespace-nowrap hidden sm:inline"
          >
            VanguardAuth
          </button>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <span className="font-medium text-slate-900 truncate whitespace-nowrap">
            {BREADCRUMB_LABELS[activeTab]}
          </span>
          {activeTab === 'console' && (
            <>
              <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate whitespace-nowrap hidden md:inline">
                {CONSOLE_SECTION_LABELS[consoleSection]}
              </span>
            </>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={handleCopyBaseUrl}
          title={`Copy Base API URL: ${apiBaseUrl}`}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copiedBase ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span className="max-w-[200px] truncate">
            {copiedBase ? 'Copied Base URL' : apiBaseUrl.replace(/^https?:\/\//, '')}
          </span>
        </button>

        {user ? (
          <button
            type="button"
            onClick={() => onNavigate(activeTab === 'console' ? 'docs' : 'console', 'applications')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activeTab === 'console' ? 'API & Endpoints' : 'Open Console'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        )}
      </div>
    </header>
  );
};
