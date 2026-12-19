'use strict';

const button = document.getElementById('fullscreen-toggle');
const status = document.getElementById('fullscreen-status');

function syncButton() {
  const active = document.fullscreenElement === document.documentElement;
  button.textContent = active ? '全画面を終了' : '全画面表示';
  button.setAttribute('aria-pressed', String(active));
}

button.addEventListener('click', async () => {
  status.textContent = '';
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  } catch (error) {
    console.error('Failed to toggle fullscreen mode:', error);
    status.textContent = '全画面表示にできませんでした。ブラウザーの設定をご確認ください。';
  }
});

document.addEventListener('fullscreenchange', syncButton);

if (document.fullscreenEnabled === false
  || typeof document.exitFullscreen !== 'function'
  || typeof document.documentElement.requestFullscreen !== 'function') {
  button.disabled = true;
  status.textContent = 'このブラウザーは全画面表示に対応していません。';
} else {
  syncButton();
}
