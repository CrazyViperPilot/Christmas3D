import { i18n } from '../i18n';

/** Replaces the landing page after a failed start. Relies on nothing the game would have set up. */
export function showStartFailure(error: unknown): void {
  console.error('Spielstart gescheitert:', error);

  const title = document.createElement('h1');
  title.textContent = i18n.t.appTitle;
  const message = document.createElement('p');
  message.className = 'start-failure';
  message.setAttribute('role', 'alert');
  message.textContent = i18n.t.startFailed;
  const reload = document.createElement('button');
  reload.id = 'btn-reload';
  reload.className = 'btn btn-primary';
  reload.textContent = i18n.t.btnReload;
  reload.addEventListener('click', () => window.location.reload());

  document.documentElement.lang = i18n.language;
  document.getElementById('overlay')?.classList.remove('hidden');
  const card = document.querySelector('#overlay .card') ?? document.body;
  card.replaceChildren(title, message, reload);
}
