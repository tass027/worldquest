/**
 * Account (optional): sign in to sync saves across devices and appear on the leaderboard. Sign-up
 * requires explicit consent to the privacy notice; signed-in players can export or delete everything.
 */
import { t } from '../../core/i18n';
import { go } from '../../core/router';
import { ApiError, deleteAccount, exportData, isLoggedIn, login, logout, register, username } from '../../core/api';
import { engine } from '../../scenes/engine';
import { button, h, modal, toast } from '../dom';
import { hud } from '../hud';
import { assetUrl } from '../ds/assets';

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return t('account.err_credentials');
    if (e.status === 429) return t('account.err_throttled');
    const body = e.body as Record<string, string[]> | null;
    if (body?.username?.includes('taken')) return t('account.err_taken');
    if (body?.consent) return t('account.err_consent');
    if (body?.password || body?.non_field_errors) return t('account.err_password');
    return t('account.err_generic');
  }
  return t('common.offline');
}

export default function accountScreen(root: HTMLElement): () => void {
  engine.hide();
  const top = hud({ title: t('account.title'), back: '/home' });
  const body = h('div', { class: 'panel account-card' });
  // Painted arena gate (spec 08) crowns the sign-in card: the online arena starts here.
  const gateUrl = assetUrl('ui/arena_gate');
  const gate = gateUrl ? h('img', { class: 'ac-gate', src: gateUrl, alt: '', draggable: 'false' }) : null;
  root.append(h('section', { class: 'screen account' }, top.el, h('div', { class: 'scroll center-col' }, gate, body)));

  const render = () => (isLoggedIn() ? renderSignedIn() : renderForm('login'));

  function renderSignedIn(): void {
    body.replaceChildren(
      h('h2', { class: 'title md' }, t('account.signed_in', { name: username() ?? '' })),
      h('p', { class: 'muted' }, t('account.sync_on')),
      h('div', { class: 'col' },
        button(t('menu.leaderboard'), () => go('/leaderboard'), 'primary'),
        button(t('account.export'), async () => {
          try {
            const data = await exportData();
            const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'worldquest-account.json' });
            a.click();
          } catch (e) { toast(errorText(e), 'danger'); }
        }),
        button(t('account.logout'), () => { logout(); toast(t('account.logged_out')); render(); }),
        button(t('account.delete'), () => {
          const close = modal(h('div', { class: 'col' }, h('h2', { class: 'title md' }, t('account.delete_title')), h('p', {}, t('account.delete_body')),
            h('div', { class: 'row' }, h('div', { class: 'grow' }), button(t('common.cancel'), () => close()),
              button(t('account.delete_confirm'), async () => {
                try { await deleteAccount(); close(); toast(t('account.deleted'), 'success'); render(); } catch (e) { toast(errorText(e), 'danger'); }
              }, 'danger'))));
        }, 'danger')));
  }

  function renderForm(mode: 'login' | 'register'): void {
    const user = h('input', { type: 'text', autocomplete: 'username', required: true, minLength: 3, maxLength: 20, pattern: '[A-Za-z0-9_.\\-]{3,20}' }) as HTMLInputElement;
    const pass = h('input', { type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minLength: 8 }) as HTMLInputElement;
    const email = h('input', { type: 'email', autocomplete: 'email' }) as HTMLInputElement;
    const consent = h('input', { type: 'checkbox', class: 'switch' }) as HTMLInputElement;
    const err = h('p', { class: 'danger', role: 'alert' });
    const submit = async (e: Event) => {
      e.preventDefault();
      err.textContent = '';
      try {
        if (mode === 'register') {
          if (!consent.checked) { err.textContent = t('account.err_consent'); return; }
          await register(user.value.trim(), pass.value, email.value.trim(), true);
        } else await login(user.value.trim(), pass.value);
        toast(t('account.welcome', { name: user.value.trim() }), 'success');
        render();
      } catch (ex) { err.textContent = errorText(ex); }
    };
    body.replaceChildren(h('form', { class: 'col', on: { submit } },
      h('div', { class: 'segmented' },
        button(t('account.login'), () => renderForm('login'), mode === 'login' ? 'selected' : '', { type: 'button' }),
        button(t('account.register'), () => renderForm('register'), mode === 'register' ? 'selected' : '', { type: 'button' })),
      h('p', { class: 'muted' }, t('account.why')),
      h('label', { class: 'field' }, h('span', {}, t('account.username')), user),
      h('label', { class: 'field' }, h('span', {}, t('account.password')), pass),
      mode === 'register' ? h('label', { class: 'field' }, h('span', {}, t('account.email_optional')), email) : null,
      mode === 'register' ? h('label', { class: 'row consent' }, consent, h('span', {}, t('account.consent'))) : null,
      mode === 'register' ? h('p', { class: 'muted small' }, t('account.privacy')) : null,
      err,
      h('button', { type: 'submit', class: 'btn primary lg' }, t(mode === 'login' ? 'account.login' : 'account.register'))));
  }

  render();
  return () => top.dispose();
}
