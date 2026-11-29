import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, Play } from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import { auth } from '../lib/firebase.ts';

type SdkLang = 'javascript' | 'react' | 'nextjs' | 'nodejs' | 'mobile';

export const ApiDocsPage: React.FC = () => {
  const [spec, setSpec] = useState<Record<string, any> | null>(null);
  const [selectedLang, setSelectedLang] = useState<SdkLang>('javascript');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [copied, setCopied] = useState(false);

  // Live API Tester
  const [testMethod, setTestMethod] = useState<'GET' | 'POST'>('GET');
  const [testPath, setTestPath] = useState('/api/v1/health');
  const [testBody, setTestBody] = useState('{}');
  const [testResponse, setTestResponse] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const origin = window.location.origin;

  useEffect(() => {
    platformApi.getOpenApiSpec().then(setSpec).catch(() => {});
  }, []);

  const codeExamples: Record<SdkLang, string> = {
    javascript: `// Browser / Vanilla JS — OAuth 2.0 Authorization Code + PKCE
const verifier = crypto.randomUUID() + crypto.randomUUID();
const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
  .replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');

sessionStorage.setItem('pkce_verifier', verifier);

const authUrl = new URL('${origin}/oauth/authorize');
authUrl.searchParams.set('client_id', 'YOUR_CLIENT_ID');
authUrl.searchParams.set('redirect_uri', 'https://mywebsite.com/oauth/callback');
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('scope', 'openid profile email');
authUrl.searchParams.set('code_challenge', challenge);
authUrl.searchParams.set('code_challenge_method', 'S256');
window.location.assign(authUrl.toString());`,

    react: `// React Hook — Exchange Authorization Code on /oauth/callback
import { useEffect, useState } from 'react';

export function useVanguardCallback() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) return;

    fetch('${origin}/api/v1/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        client_id: 'YOUR_CLIENT_ID',
        redirect_uri: window.location.origin + '/oauth/callback',
        code_verifier: sessionStorage.getItem('pkce_verifier'),
      }),
    })
      .then((r) => r.json())
      .then(setSession);
  }, []);

  return session;
}`,

    nextjs: `// Next.js App Router — /app/api/auth/callback/route.ts
import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('${origin}/.well-known/jwks.json'));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tokenRes = await fetch('${origin}/api/v1/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code: searchParams.get('code'),
      client_id: process.env.VANGUARD_CLIENT_ID,
      client_secret: process.env.VANGUARD_CLIENT_SECRET,
      redirect_uri: process.env.NEXT_PUBLIC_APP_URL + '/api/auth/callback',
    }),
  });
  const tokens = await tokenRes.json();
  const { payload } = await jwtVerify(tokens.id_token, JWKS, {
    audience: process.env.VANGUARD_CLIENT_ID,
  });
  return NextResponse.json({ user: payload });
}`,

    nodejs: `// Node.js / Express Backend — Verify OIDC Access Tokens via JWKS
import express from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('${origin}/.well-known/jwks.json'));

export async function requireVanguardAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Missing token' });

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: '${origin}',
    });
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}`,

    mobile: `// React Native / Expo — AuthSession PKCE Integration
import * as AuthSession from 'expo-auth-session';

const discovery = await AuthSession.fetchDiscoveryAsync('${origin}');
const request = new AuthSession.AuthRequest({
  clientId: 'YOUR_CLIENT_ID',
  scopes: ['openid', 'profile', 'email'],
  redirectUri: AuthSession.makeRedirectUri({ scheme: 'myapp' }),
  usePKCE: true,
});

const result = await request.promptAsync(discovery);
if (result.type === 'success') {
  const tokens = await AuthSession.exchangeCodeAsync(
    {
      clientId: 'YOUR_CLIENT_ID',
      code: result.params.code,
      redirectUri: request.redirectUri,
      extraParams: { code_verifier: request.codeVerifier || '' },
    },
    discovery
  );
}`,
  };

  const handleCopySnippet = async () => {
    await navigator.clipboard.writeText(codeExamples[selectedLang]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRunLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setTestResponse(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
      }
      const res = await fetch(testPath, {
        method: testMethod,
        headers,
        body: testMethod === 'POST' ? testBody : undefined,
      });
      const json = await res.json().catch(() => ({}));
      setTestResponse(`HTTP ${res.status}\n${JSON.stringify(json, null, 2)}`);
    } catch (err) {
      setTestResponse(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setTesting(false);
    }
  };

  const endpointList: Array<{ path: string; method: string; tag: string; summary: string }> = [];
  if (spec?.paths) {
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, details] of Object.entries(methods as Record<string, any>)) {
        endpointList.push({
          path,
          method: method.toUpperCase(),
          tag: details.tags?.[0] || 'General',
          summary: details.summary || '',
        });
      }
    }
  }

  const tags = ['All', ...Array.from(new Set(endpointList.map((e) => e.tag)))];
  const visibleEndpoints =
    selectedTag === 'All' ? endpointList : endpointList.filter((e) => e.tag === selectedTag);

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs text-slate-500">OpenAPI 3.1.0 Specification · Interactive Guides</div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            API Documentation &amp; Integration SDKs
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <span>Open Swagger UI</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            <span>OpenAPI JSON</span>
          </a>
        </div>
      </div>

      {/* Integration Guides */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Copy-Ready Integration Guides
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'javascript', label: 'JavaScript' },
                { id: 'react', label: 'React' },
                { id: 'nextjs', label: 'Next.js' },
                { id: 'nodejs', label: 'Node.js' },
                { id: 'mobile', label: 'Mobile (Expo)' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedLang(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  selectedLang === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative bg-slate-900 rounded-lg p-5">
          <button
            type="button"
            onClick={handleCopySnippet}
            className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copied ? 'Copied' : 'Copy Code'}</span>
          </button>
          <pre className="font-mono text-xs text-slate-100 overflow-x-auto leading-relaxed pr-24">
            {codeExamples[selectedLang]}
          </pre>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Endpoint Reference Table */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              REST &amp; OIDC Endpoints
            </h2>
            <select
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="divide-y divide-slate-100">
            {visibleEndpoints.map((ep) => (
              <button
                key={`${ep.method}:${ep.path}`}
                type="button"
                onClick={() => {
                  setTestMethod(ep.method === 'POST' ? 'POST' : 'GET');
                  setTestPath(ep.path);
                }}
                className="w-full text-left px-6 py-3 hover:bg-slate-50 flex items-start justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-blue-700 w-10">
                      {ep.method}
                    </span>
                    <span className="font-mono text-xs text-slate-900">{ep.path}</span>
                  </div>
                  <div className="text-xs text-slate-500 pl-12">{ep.summary}</div>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{ep.tag}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Interactive Request Tester */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 self-start">
          <h2 className="font-display text-base font-semibold text-slate-900">Live API Tester</h2>
          <p className="text-xs text-slate-500">
            Click any endpoint on the left or enter a path below. Authenticated requests automatically
            attach your current Bearer token.
          </p>
          <form onSubmit={handleRunLiveTest} className="space-y-3">
            <div className="flex gap-2">
              <select
                value={testMethod}
                onChange={(e) => setTestMethod(e.target.value as 'GET' | 'POST')}
                className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
              <input
                type="text"
                value={testPath}
                onChange={(e) => setTestPath(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            {testMethod === 'POST' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">JSON Body</label>
                <textarea
                  rows={4}
                  value={testBody}
                  onChange={(e) => setTestBody(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{testing ? 'Sending...' : 'Send Request'}</span>
            </button>
          </form>

          {testResponse && (
            <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 font-mono text-xs overflow-x-auto max-h-80">
              {testResponse}
            </pre>
          )}
        </section>
      </div>
    </main>
  );
};
