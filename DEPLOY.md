# Как бесплатно выложить сайт «АниНовинки» в интернет

Проект не требует сервера или сборки (`npm build`) — это чистые статические файлы. Его можно опубликовать бесплатно за 1–3 минуты любым из трёх способов ниже.

---

## Способ 1. Netlify Drop — самый быстрый (30 секунд, без Git)

1. Откройте [https://app.netlify.com/drop](https://app.netlify.com/drop).
2. Перетащите **всю папку `aninovinki`** прямо в пунктирную область на странице.
3. Через ~10 секунд Netlify выдаст готовую HTTPS-ссылку (`https://что-то.netlify.app`).
4. Чтобы сайт не удалился через час, нажмите **Sign up** (бесплатный аккаунт через Email или GitHub) — после этого в **Site configuration → Change site name** можно выбрать красивое имя, например `aninovinki-catalog.netlify.app`.

---

## Способ 2. Cloudflare Pages — безлимитный трафик и быстрый CDN

1. Зарегистрируйтесь или войдите на [https://dash.cloudflare.com](https://dash.cloudflare.com) (бесплатный тариф).
2. В левом меню выберите **Workers & Pages** → **Create** → вкладка **Pages** → **Upload assets**.
3. Введите имя проекта (например, `aninovinki`) — адрес будет `https://aninovinki.pages.dev`.
4. Перетащите папку `aninovinki` и нажмите **Deploy site**.

---

## Способ 3. GitHub Pages — вечный бесплатный хостинг

1. Создайте бесплатный аккаунт на [https://github.com](https://github.com) (если его ещё нет).
2. Создайте новый публичный репозиторий: [https://github.com/new](https://github.com/new), назовите его `aninovinki`.
3. На странице репозитория нажмите **uploading an existing file** (или **Add file → Upload files**) и перетащите **содержимое папки `aninovinki`** (`index.html`, `manifest.webmanifest`, папки `css`, `js`, `assets`). Нажмите **Commit changes**.
4. Откройте в репозитории вкладку **Settings** → слева **Pages**.
5. В разделе **Build and deployment** выберите:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`, папка `/ (root)` → нажмите **Save**.
6. Через 1–2 минуты сверху появится готовая ссылка вида `https://<ваш-логин>.github.io/aninovinki/`.

---

## Совет
Файл `start-local.bat` нужен только для локального запуска на вашем компьютере — перед загрузкой на хостинг его можно оставить или удалить (он ничему не мешает).
