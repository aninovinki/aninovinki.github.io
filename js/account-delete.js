import { deleteOwnAccount, getAccountDeleteProviders, verifyAccountForDeletion } from './auth.js?v=117';
import { exportListJSON } from './storage.js?v=117';

const dialog = document.getElementById('delete-account-dialog');
const byId = id => document.getElementById(`delete-account-${id}`);
const form = byId('form');
const provider = byId('provider');
const password = byId('password');
const phrase = byId('phrase');
const next = byId('next');
const back = byId('back');
const message = byId('error');
const steps = [
  ['Удалить аккаунт?', 'Вы начали процедуру удаления. До последнего подтверждения вы можете отменить её.'],
  ['Проверьте, что будет удалено', 'Вход в аккаунт, облачный профиль, списки, оценки, заметки и тир-листы будут удалены. Отправленные обращения сохранятся.'],
  ['Сохраните списки', 'Если хотите оставить себе копию списков, скачайте её перед продолжением.'],
  ['Подтвердите вход', 'Для продолжения подтвердите, что это ваш аккаунт.'],
  ['Окончательное подтверждение', 'Введите слово «УДАЛИТЬ». После нажатия кнопки восстановить аккаунт будет невозможно.'],
];

let uid;
let onDeleted;
let step = 0;
let busy = false;

function showError(text = '') {
  message.textContent = text;
  message.hidden = !text;
}

function updateButtons() {
  next.disabled = busy || (step === 3 && (!provider.value || (provider.value === 'password' && !password.value)))
    || (step === 4 && phrase.value.trim().toUpperCase() !== 'УДАЛИТЬ');
  back.disabled = busy;
  byId('close').disabled = busy;
  provider.disabled = busy;
  password.disabled = busy;
  phrase.disabled = busy;
  next.classList.toggle('btn-danger', step === 4);
  next.classList.toggle('btn-primary', step !== 4);
  next.textContent = busy ? 'Подождите…' : step === 4 ? 'Удалить мой аккаунт' : step === 3 ? 'Подтвердить вход' : 'Продолжить';
}

function updateProvider() {
  const needsPassword = step === 3 && provider.value === 'password';
  byId('password-row').hidden = !needsPassword;
  password.required = needsPassword;
  if (!needsPassword) password.value = '';
  updateButtons();
}

function showStep(nextStep) {
  step = nextStep;
  showError();
  byId('stage').textContent = `Этап ${step + 1} из ${steps.length}`;
  byId('title').textContent = steps[step][0];
  byId('desc').textContent = steps[step][1];
  byId('provider-row').hidden = step !== 3;
  byId('phrase-row').hidden = step !== 4;
  byId('export').hidden = step !== 2;
  byId('restore-hint').hidden = step !== 2;
  back.textContent = step ? 'Назад' : 'Отмена';
  phrase.value = '';
  password.value = '';
  updateProvider();
  if (step === 3 && !provider.value) showError('Для удаления войдите через Google или электронную почту с паролем.');
  if (step === 4) phrase.focus();
  else if (step === 3) (password.required ? password : provider).focus();
  else back.focus();
}

export function openAccountDeletion(accountUid, finished) {
  if (!accountUid || dialog.open) return;
  uid = accountUid;
  onDeleted = finished;
  const methods = getAccountDeleteProviders();
  provider.replaceChildren();
  if (methods.includes('password')) provider.add(new Option('Электронная почта и пароль', 'password'));
  if (methods.includes('google.com')) provider.add(new Option('Google', 'google.com'));
  dialog.showModal();
  showStep(0);
}

dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
dialog.addEventListener('click', event => { if (event.target === dialog && !busy) dialog.close(); });
dialog.addEventListener('close', () => {
  password.value = '';
  phrase.value = '';
  uid = null;
  onDeleted = null;
});
provider.addEventListener('change', updateProvider);
password.addEventListener('input', updateButtons);
phrase.addEventListener('input', updateButtons);
back.addEventListener('click', () => { if (step) showStep(step - 1); else dialog.close(); });
byId('export').addEventListener('click', exportListJSON);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!uid || next.disabled) return;
  if (step < 3) { showStep(step + 1); return; }
  busy = true;
  updateButtons();
  showError();
  try {
    if (step === 3) {
      await verifyAccountForDeletion(uid, provider.value, password.value);
      showStep(4);
    } else {
      await deleteOwnAccount(uid);
      const callback = onDeleted;
      dialog.close();
      callback?.();
    }
  } catch (error) {
    if (error.cause === 'reauth') showStep(3);
    showError(error.message);
  } finally {
    busy = false;
    updateButtons();
    if (dialog.open && step === 4) phrase.focus();
  }
});
