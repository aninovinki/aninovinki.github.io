// Вставьте сюда конфиг вашего бесплатного проекта Firebase (см. FIREBASE_SETUP.md).
// После заполнения на сайте автоматически заработает регистрация (Email / Google)
// и облачная синхронизация «Моих списков» между всеми устройствами.
export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export function isFirebaseConfigured() {
  return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.authDomain);
}
