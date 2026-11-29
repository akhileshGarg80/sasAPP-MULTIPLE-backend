import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

describe('Firestore Security Rules Structural & Dirty-Dozen Policy Audit', () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('enforces global default-deny catch-all and rules_version 2', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
  });

  it('isolates PII on users collection and blocks list/delete/self-admin escalation', () => {
    expect(rules).toContain('allow list: if false;');
    expect(rules).toContain("data.role in ['user', 'developer']");
    expect(rules).toContain('allow delete: if false;');
  });

  it('requires verified email and parent ownership for applications and API keys', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('exists(/databases/$(database)/documents/applications/$(incoming().appId))');
    expect(rules).toContain("existing().status != 'revoked'");
  });

  it('enforces immutable audit logs and strict key allowlists', () => {
    expect(rules).toContain('affectedKeys().hasOnly(');
    expect(rules).toContain('match /auditLogs/{logId}');
    expect(rules).toContain('allow update: if false;\n      allow delete: if false;');
  });
});
