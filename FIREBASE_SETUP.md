# Подключение бесплатного облачного аккаунта (Firebase)

Весь код регистрации (Email + пароль, Google) и автосинхронизации списков уже встроен в сайт (`js/auth.js`). Чтобы активировать его на `https://aninovinki.github.io/`, создайте бесплатный проект Firebase за 2 минуты:

1. Откройте [https://console.firebase.google.com](https://console.firebase.google.com) и нажмите **Create a project** (назовите, например, `aninovinki`, Google Analytics можно выключить).
2. В левом меню откройте **Build → Authentication → Get started**:
   - Включите **Email/Password** → Save.
   - *(По желанию)* Включите **Google** → Save.
   - Во вкладке **Settings → Authorized domains** добавьте домен `aninovinki.github.io`.
3. В левом меню откройте **Build → Firestore Database → Create database** (тариф Free / Spark, режим Production) → во вкладке **Rules** поставьте безопасные правила (каждый пользователь видит только свои списки):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
4. Откройте **Project settings** (шестерёнка слева сверху) → внизу нажмите значок **`</>` (Web)** → задайте любое имя и скопируйте блок `firebaseConfig`.
5. Вставьте значения в файл `js/firebase-config.js` (или просто пришлите этот `firebaseConfig` мне в чат — я вставлю и сразу обновлю сайт).
