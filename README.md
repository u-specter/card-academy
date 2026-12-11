# Карточная академия

Обучающая платформа карточных игр: дурак, козёл, тысяча, бура.
Позиционирование: «Duolingo для карточных игр» — тренер, 30 принципов, счёт карт, квизы.

**Прод:** https://u-specter.github.io/card-academy/ (GitHub Pages из `/docs`)

## Структура

```
docs/                  — клиент (PWA, нативные ES-модули, без сборки)
  index.html
  manifest.webmanifest — PWA-манифест
  sw.js                — service worker (офлайн)
  icons/               — иконки приложения
  src/
    styles.css         — все стили
    cards.js           — примитивы карт (колода, сравнение)
    curriculum.js      — учебные программы: 30 принципов, 4 игры
    app.js             — состояние, профиль (localStorage), реестр движков
    ui.js              — карты, тренер-панель, шапка игры
    screens.js         — хаб, академия, общие модалки
    render.js          — рендер-цикл + планировщик ботов
    main.js            — события, инициализация, регистрация SW
    engines/           — движки игр (каждый: start/html/onAction/isBotTurn/botStep)
      durak.js         — подкидной/переводной + тренер + квизы
      bura.js          — дуэль до 31
      kozel.js         — 2×2 команды, 14 постоянных козырей
      tysiacha.js      — торговля, прикуп, марьяжи
server/                — Node-сервер (Render): комнаты PvP, ИИ-прокси, пропуск премиума
supabase/              — SQL-схемы; применять по порядку в Dashboard → SQL Editor
```

## Дорожная карта

1. ✅ Фундамент: модули, PWA, офлайн
2. ✅ Мультиплеер: дурак с другом по коду комнаты (сервер-судья)
3. ✅ Аккаунты и синхронизация (Supabase)
4. ✅ ИИ-тренер (OpenAI через серверный прокси, лимиты)
5. ✅ Тарифы (премиум-план; платёжный провайдер — на этапе магазинов)
6. ⬜ Play Market (PWABuilder), затем App Store

## Премиум

- Источник правды — `profiles.plan` в Supabase; клиент менять его не может (column grants).
  В браузере тариф живёт только в памяти, localStorage ему не источник.
- Офлайн премиум держится на **пропуске**: сервер (`POST /entitlement`) подписывает
  `{sub, plan, iat, exp}` ключом ECDSA P-256, клиент проверяет подпись публичным ключом
  из `docs/src/config.js` (`ENTITLEMENT_PUBKEY`). Срок — 3 дня, онлайн обновляется.
  Закрытый ключ — env `ENTITLEMENT_KEY` на Render (PKCS#8 DER в base64). Сменили ключ —
  поменять и `ENTITLEMENT_PUBKEY`.
- Демо платных игр (1 матч в день): вошедшим считает Supabase (`claim_demo`,
  `supabase/schema-v3-demo.sql`), гостям — браузер.
- Ограничение: игры исполняются в браузере, поэтому от правки самого JS это не защищает.

## Локальная разработка

```bash
cd docs && python3 -m http.server 8644
# открыть http://localhost:8644
```

Тесты (Playwright, Supabase и сервер подменяются моками):

```bash
cd docs && python3 -m http.server 8644 &      # статика
cd tests/e2e && npm install && npm test       # премиум, демо, офлайн-пропуск, смоук 4 игр
```
Для подписи тестовых пропусков нужен закрытый ключ `~/.config/card-academy/entitlement-key.txt`.

Деплой: push в `main` — Pages отдаёт `/docs` автоматически.
