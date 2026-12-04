import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { AuthStore, hashPassword, verifyPassword } from './authStore';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinescope-auth-test-'));
const storeFile = path.join(tmpDir, 'auth.json');

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('AuthStore end-to-end persistence & cryptographic security', () => {
  it('hashes passwords with unique per-user scrypt salts and verifies safely', async () => {
    const h1 = await hashPassword('C1nema!Midnight99');
    const h2 = await hashPassword('C1nema!Midnight99');
    assert.notEqual(h1, h2);
    assert.ok(h1.startsWith('scrypt$'));
    assert.equal(await verifyPassword('C1nema!Midnight99', h1), true);
    assert.equal(await verifyPassword('WrongPassword!99', h1), false);
  });

  it('handles full account lifecycle: signup, verify, session persistence, password change, email change, reset, and deletion', async () => {
    const store = new AuthStore(storeFile);

    // 1. Signup
    const signup = await store.createUser({
      displayName: 'Meera Nair',
      email: 'Meera@Example.com',
      password: 'C1nema!Midnight99',
      preferredCity: 'Chennai',
    });
    assert.equal(signup.ok, true);
    if (!signup.ok) return;
    assert.equal(signup.user.email, 'meera@example.com');
    assert.equal(signup.user.emailVerified, false);

    // Verify raw password and raw token are NOT stored on disk
    const rawDisk = fs.readFileSync(storeFile, 'utf-8');
    assert.equal(rawDisk.includes('C1nema!Midnight99'), false);
    assert.equal(rawDisk.includes(signup.verificationToken), false);

    // 2. Duplicate email rejected
    const dup = await store.createUser({
      displayName: 'Other User',
      email: 'meera@example.com',
      password: 'C1nema!Midnight99',
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.code, 'EMAIL_EXISTS');

    // 3. Email verification token works once and sets emailVerified = true
    const verified = store.verifyEmailToken(signup.verificationToken);
    assert.equal(verified.status, 'verified');
    assert.equal(verified.user?.emailVerified, true);

    const verifiedAgain = store.verifyEmailToken(signup.verificationToken);
    assert.equal(verifiedAgain.status, 'already_verified');

    // 4. Session creation & reload persistence from disk
    const ses1 = store.createSession({
      userId: signup.user.id,
      rememberMe: true,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/130.0',
    });
    const ses2 = store.createSession({
      userId: signup.user.id,
      rememberMe: false,
      userAgent: 'Mozilla/5.0 (iPhone) Safari/604.1',
    });

    const reloadedStore = new AuthStore(storeFile);
    const resolved = reloadedStore.resolveSession(ses1.rawToken);
    assert.ok(resolved);
    assert.equal(resolved?.user.id, signup.user.id);
    assert.equal(reloadedStore.listSessionsForUser(signup.user.id, ses1.session.id).length, 2);

    // 5. Change password revokes other sessions while preserving current session
    const pwChanged = await reloadedStore.changePassword({
      userId: signup.user.id,
      currentPassword: 'C1nema!Midnight99',
      newPassword: 'Pr0jector#Gold2027!',
      keepSessionId: ses1.session.id,
    });
    assert.equal(pwChanged.ok, true);
    if (pwChanged.ok) assert.equal(pwChanged.revokedOtherSessions, 1);
    assert.equal(reloadedStore.resolveSession(ses2.rawToken), null);
    assert.ok(reloadedStore.resolveSession(ses1.rawToken));

    // 6. Change email requires verification before switching
    const emailReq = await reloadedStore.requestEmailChange({
      userId: signup.user.id,
      currentPassword: 'Pr0jector#Gold2027!',
      newEmail: 'meera.cinema@example.com',
    });
    assert.equal(emailReq.ok, true);
    if (!emailReq.ok) return;
    assert.equal(emailReq.user.email, 'meera@example.com');
    assert.equal(emailReq.user.pendingEmail, 'meera.cinema@example.com');

    const emailConfirmed = reloadedStore.confirmEmailChangeToken(emailReq.rawToken);
    assert.equal(emailConfirmed.status, 'confirmed');
    assert.equal(emailConfirmed.user?.email, 'meera.cinema@example.com');

    // 7. Forgot & Reset password revokes ALL sessions and invalidates token after single use
    const resetReq = reloadedStore.createPasswordResetTokenByEmail('meera.cinema@example.com');
    assert.equal(resetReq.found, true);
    assert.ok(resetReq.rawToken);

    const resetDone = await reloadedStore.consumePasswordResetToken(
      resetReq.rawToken!,
      'D0lby!Atmos#9942',
    );
    assert.equal(resetDone.ok, true);
    assert.equal(reloadedStore.resolveSession(ses1.rawToken), null);

    const replayReset = await reloadedStore.consumePasswordResetToken(
      resetReq.rawToken!,
      'An0ther!Pass#9942',
    );
    assert.equal(replayReset.ok, false);

    // 8. Authenticate with reset password & permanently delete account
    const loginOk = await reloadedStore.authenticateUser({
      email: 'meera.cinema@example.com',
      password: 'D0lby!Atmos#9942',
    });
    assert.equal(loginOk.ok, true);

    const delBad = await reloadedStore.deleteUserAccount({
      userId: signup.user.id,
      currentPassword: 'D0lby!Atmos#9942',
      confirmPhrase: 'NOPE',
    });
    assert.equal(delBad.ok, false);

    const delOk = await reloadedStore.deleteUserAccount({
      userId: signup.user.id,
      currentPassword: 'D0lby!Atmos#9942',
      confirmPhrase: 'DELETE',
    });
    assert.equal(delOk.ok, true);

    const loginAfterDelete = await reloadedStore.authenticateUser({
      email: 'meera.cinema@example.com',
      password: 'D0lby!Atmos#9942',
    });
    assert.equal(loginAfterDelete.ok, false);
  });
});
