import { useState } from 'react';
import { usePos } from '../store/PosContext';

/** Shown instead of Login/Shell when the app loads from a password-recovery
 * email link (Supabase signs the user in with a temporary session and fires
 * a PASSWORD_RECOVERY auth event — see PosContext.tsx). */
export function ResetPassword() {
  const pos = usePos();
  const { t } = pos;
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (password.length < 6) {
            setFormError(t.passwordTooShort);
            return;
          }
          if (password !== confirm) {
            setFormError(t.passwordMismatch);
            return;
          }
          setFormError(null);
          pos.updatePassword(password);
        }}
        style={{
          width: 420,
          maxWidth: '100%',
          background: '#fff',
          borderRadius: 20,
          padding: 36,
          boxShadow: '0 30px 80px rgba(0,0,0,.4)',
        }}
      >
        <h1 className="display" style={{ fontSize: 20, margin: 0, marginBottom: 4 }}>
          {t.setNewPasswordTitle}
        </h1>
        <p style={{ fontSize: 12.5, color: '#8a8a9a', margin: 0, marginBottom: 22 }}>{t.setNewPasswordSubtitle}</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 14 }}>
          <label style={{ display: 'block' }}>
            <span className="field-label" style={{ display: 'block' }}>
              {t.newPasswordLabel}
            </span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              disabled={pos.updatePasswordBusy}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFormError(null);
              }}
            />
          </label>
          <label style={{ display: 'block' }}>
            <span className="field-label" style={{ display: 'block' }}>
              {t.confirmPasswordLabel}
            </span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              disabled={pos.updatePasswordBusy}
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                setFormError(null);
              }}
            />
          </label>
        </div>

        {(formError || pos.updatePasswordError) && (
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
            {formError || pos.updatePasswordError}
          </div>
        )}

        <button type="submit" className="btn btn--primary btn--block" disabled={pos.updatePasswordBusy}>
          {pos.updatePasswordBusy ? t.updatingPassword : t.updatePasswordButton}
        </button>
      </form>
    </div>
  );
}
