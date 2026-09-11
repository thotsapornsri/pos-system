import type { ReactNode } from 'react';
import { usePos } from '../store/PosContext';
import { ImageSlot } from './ui/ImageSlot';

function AlertBox({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      style={{
        fontSize: 11.5,
        color: 'var(--danger)',
        background: 'var(--danger-bg)',
        padding: '9px 12px',
        borderRadius: 8,
        marginBottom: 14,
      }}
    >
      {children}
    </div>
  );
}

function LoginForm() {
  const pos = usePos();
  const { t } = pos;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        pos.login();
      }}
    >
      <h1 className="display" style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>
        {t.loginTitle}
      </h1>
      <p style={{ fontSize: 12.5, color: '#8a8a9a', margin: 0, marginBottom: 22 }}>{t.loginSubtitle}</p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 10 }}>
        <label style={{ display: 'block' }}>
          <span className="field-label" style={{ display: 'block' }}>
            {t.username}
          </span>
          <input
            className="input"
            type="email"
            autoComplete="username"
            required
            disabled={pos.loginBusy}
            value={pos.loginEmail}
            onChange={(e) => pos.set({ loginEmail: e.target.value, loginError: false, sessionError: false })}
          />
        </label>
        <label style={{ display: 'block' }}>
          <span className="field-label" style={{ display: 'block' }}>
            {t.password}
          </span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            disabled={pos.loginBusy}
            value={pos.loginPassword}
            onChange={(e) => pos.set({ loginPassword: e.target.value, loginError: false, sessionError: false })}
          />
        </label>
        <button
          type="button"
          className="link-action"
          style={{ alignSelf: 'flex-end', fontSize: 11.5 }}
          onClick={() => pos.set({ forgotMode: true, loginError: false, sessionError: false })}
        >
          {t.forgotPassword}
        </button>
      </div>

      {pos.loginError ? (
        <AlertBox>{t.loginFailed}</AlertBox>
      ) : pos.sessionError ? (
        <AlertBox>{t.sessionLoadFailed}</AlertBox>
      ) : (
        <div style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 20 }}>{t.loginHint}</div>
      )}

      <button type="submit" className="btn btn--primary btn--block" disabled={pos.loginBusy}>
        {pos.loginBusy ? t.loginBusy : t.loginButton}
      </button>
    </form>
  );
}

function ForgotPasswordForm() {
  const pos = usePos();
  const { t } = pos;

  if (pos.resetSent) {
    return (
      <div>
        <h1 className="display" style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>
          {t.resetPasswordTitle}
        </h1>
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0, marginBottom: 22 }}>
          {t.resetSentMsg(pos.loginEmail.trim())}
        </p>
        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={() => pos.set({ forgotMode: false, resetSent: false, resetError: null })}
        >
          {t.backToLogin}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        pos.requestPasswordReset();
      }}
    >
      <h1 className="display" style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>
        {t.resetPasswordTitle}
      </h1>
      <p style={{ fontSize: 12.5, color: '#8a8a9a', margin: 0, marginBottom: 22 }}>{t.resetPasswordSubtitle}</p>

      <label style={{ display: 'block', marginBottom: 14 }}>
        <span className="field-label" style={{ display: 'block' }}>
          {t.username}
        </span>
        <input
          className="input"
          type="email"
          autoComplete="username"
          required
          disabled={pos.resetBusy}
          value={pos.loginEmail}
          onChange={(e) => pos.set({ loginEmail: e.target.value, resetError: null })}
        />
      </label>

      {pos.resetError && <AlertBox>{pos.resetError}</AlertBox>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="submit" className="btn btn--primary btn--block" disabled={pos.resetBusy}>
          {pos.resetBusy ? t.resetSending : t.sendResetLink}
        </button>
        <button
          type="button"
          className="btn btn--neutral btn--block"
          onClick={() => pos.set({ forgotMode: false, resetError: null })}
        >
          {t.backToLogin}
        </button>
      </div>
    </form>
  );
}

export function Login() {
  const pos = usePos();
  const { t } = pos;

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at 20% 20%, #1c2e3a 0%, #0f1a22 60%)',
        padding: 20,
      }}
    >
      <div
        style={{
          width: 420,
          maxWidth: '100%',
          background: '#fff',
          borderRadius: 20,
          padding: 36,
          boxShadow: '0 30px 80px rgba(0,0,0,.4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 26 }}>
          <div style={{ width: 38, height: 38 }}>
            <ImageSlot id="store-logo" shape="rounded" radius={10} placeholder="Logo" fontSize={10} />
          </div>
          <div>
            <div className="display" style={{ fontSize: 16 }}>
              {pos.storeSettings.name}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{t.tagline}</div>
          </div>
        </div>

        {pos.forgotMode ? <ForgotPasswordForm /> : <LoginForm />}
      </div>
    </div>
  );
}
