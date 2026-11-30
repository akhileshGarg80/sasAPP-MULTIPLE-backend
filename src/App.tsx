import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AccountPortalPage } from './components/AccountPortalPage.tsx';
import { ApiDocsPage } from './components/ApiDocsPage.tsx';
import { ArchitecturePage } from './components/ArchitecturePage.tsx';
import { AuthPortalPage } from './components/AuthPortalPage.tsx';
import { DeveloperConsolePage } from './components/DeveloperConsolePage.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OAuthPlaygroundPage } from './components/OAuthPlaygroundPage.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import {
  WorkspaceSidebar,
  WorkspaceTopBar,
  type ConsoleSection,
  type NavTab,
} from './components/TopNav.tsx';
import { platformApi } from './lib/api.ts';
import { auth } from './lib/firebase.ts';
import type { UserProfile } from './types/platform.ts';

interface OAuthRequestParams {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  scope?: string;
  state?: string;
  nonce?: string;
  code_challenge?: string;
  code_challenge_method?: 'S256' | 'plain' | '';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [consoleSection, setConsoleSection] = useState<ConsoleSection>('applications');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [storageMode, setStorageMode] = useState<'mongodb' | 'memory'>('memory');
  const [oauthParams, setOauthParams] = useState<OAuthRequestParams | null>(null);
  const [callbackCode, setCallbackCode] = useState<string | null>(null);
  const [callbackState, setCallbackState] = useState<string | null>(null);
  const [playgroundClientId, setPlaygroundClientId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const syncCurrentUser = useCallback(async () => {
    if (!auth.currentUser) {
      setUser(null);
      setSyncError(null);
      return;
    }
    try {
      const res = await platformApi.syncSession();
      setUser(res.user);
      setSyncError(null);
    } catch (err) {
      setUser(null);
      setSyncError(err instanceof Error ? err.message : 'Unable to sync session with backend.');
    }
  }, []);

  // Parse initial URL routes (/oauth/authorize or /oauth/callback)
  useEffect(() => {
    const { pathname, search } = window.location;
    const params = new URLSearchParams(search);

    if (pathname === '/oauth/authorize' && params.get('client_id') && params.get('redirect_uri')) {
      setOauthParams({
        client_id: params.get('client_id') || '',
        redirect_uri: params.get('redirect_uri') || '',
        response_type: params.get('response_type') || 'code',
        scope: params.get('scope') || 'openid profile email',
        state: params.get('state') || undefined,
        nonce: params.get('nonce') || undefined,
        code_challenge: params.get('code_challenge') || undefined,
        code_challenge_method: (params.get('code_challenge_method') as 'S256' | 'plain') || undefined,
      });
      setActiveTab('auth');
    } else if (pathname === '/oauth/callback' && params.get('code')) {
      setCallbackCode(params.get('code'));
      setCallbackState(params.get('state'));
      setActiveTab('playground');
    }

    platformApi
      .getHealth()
      .then((h) => setStorageMode(h.storageMode))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        await syncCurrentUser();
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [syncCurrentUser]);

  const handleNavigate = (tab: NavTab, section?: ConsoleSection) => {
    setActiveTab(tab);
    if (section) {
      setConsoleSection(section);
    }
    if (tab !== 'auth') {
      setOauthParams(null);
    }
  };

  const handleOAuthRedirect = (redirectUrl: string) => {
    try {
      const target = new URL(redirectUrl);
      if (target.origin === window.location.origin && target.pathname === '/oauth/callback') {
        const code = target.searchParams.get('code');
        const state = target.searchParams.get('state');
        window.history.replaceState({}, '', `/oauth/callback${target.search}`);
        setCallbackCode(code);
        setCallbackState(state);
        setOauthParams(null);
        setActiveTab('playground');
        return;
      }
      window.location.assign(redirectUrl);
    } catch {
      window.location.assign(redirectUrl);
    }
  };

  const renderPageContent = () => {
    if (!authReady) {
      return (
        <div className="max-w-7xl mx-auto px-6 py-16 text-sm text-slate-500">
          Initializing platform identity session...
        </div>
      );
    }

    return (
      <>
        {activeTab === 'overview' && (
          <OverviewPage user={user} storageMode={storageMode} onNavigate={handleNavigate} />
        )}

        {activeTab === 'auth' && (
          <AuthPortalPage
            user={user}
            oauthParams={oauthParams}
            onAuthenticated={syncCurrentUser}
            onOAuthSuccessRedirect={handleOAuthRedirect}
            onDone={() => {
              if (oauthParams?.redirect_uri) {
                try {
                  const back = new URL(oauthParams.redirect_uri);
                  back.searchParams.set('error', 'access_denied');
                  if (oauthParams.state) back.searchParams.set('state', oauthParams.state);
                  window.location.assign(back.toString());
                  return;
                } catch {
                  // fallback below
                }
              }
              handleNavigate('console', 'applications');
            }}
          />
        )}

        {activeTab === 'account' && user && (
          <AccountPortalPage
            user={user}
            onProfileUpdated={syncCurrentUser}
            onSignedOut={() => {
              setUser(null);
              handleNavigate('overview');
            }}
          />
        )}

        {activeTab === 'console' && (
          <DeveloperConsolePage
            user={user}
            activeSection={consoleSection}
            onSectionChange={setConsoleSection}
            onNavigate={handleNavigate}
            onLaunchPlaygroundWithClient={(cid) => {
              setPlaygroundClientId(cid);
              handleNavigate('playground');
            }}
          />
        )}

        {activeTab === 'playground' && (
          <OAuthPlaygroundPage
            user={user}
            initialClientId={playgroundClientId}
            callbackCode={callbackCode}
            callbackState={callbackState}
            onStartAuthorize={(params) => {
              setOauthParams(params);
              setActiveTab('auth');
            }}
            onClearCallback={() => {
              setCallbackCode(null);
              setCallbackState(null);
              window.history.replaceState({}, '', '/');
            }}
          />
        )}

        {activeTab === 'docs' && <ApiDocsPage user={user} />}

        {activeTab === 'architecture' && <ArchitecturePage storageMode={storageMode} />}
      </>
    );
  };

  // Distraction-free external OAuth login screen without platform navigation
  if (oauthParams) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen bg-slate-50 text-slate-900">{renderPageContent()}</div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 text-slate-900 flex">
        <WorkspaceSidebar
          activeTab={activeTab}
          consoleSection={consoleSection}
          onNavigate={handleNavigate}
          user={user}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <WorkspaceTopBar
            activeTab={activeTab}
            consoleSection={consoleSection}
            onNavigate={handleNavigate}
            user={user}
            onOpenMobile={() => setMobileSidebarOpen(true)}
          />

          {syncError && (
            <div className="max-w-7xl w-full mx-auto px-6 pt-4">
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-center justify-between gap-4">
                <span>Session sync issue: {syncError}</span>
                <button
                  type="button"
                  onClick={() => setSyncError(null)}
                  className="font-medium underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="flex-1">{renderPageContent()}</div>
        </div>
      </div>
    </ErrorBoundary>
  );
}
