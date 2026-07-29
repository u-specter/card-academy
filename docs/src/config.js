/* Адрес игрового сервера.
   Локально — localhost; на проде — значение ниже (заполняется после деплоя сервера).
   Можно переопределить: localStorage.setItem('academyServerUrl','wss://...') */
const PROD_SERVER = 'wss://card-academy.onrender.com';

export const SERVER_URL =
  location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? 'ws://localhost:8787'
    : (localStorage.getItem('academyServerUrl') || PROD_SERVER);

/* Supabase (аккаунты + синхронизация прогресса).
   Оба значения публичные — заполняются после создания проекта на supabase.com */
export const SUPABASE_URL = '';  // TODO: 'https://<id>.supabase.co'
export const SUPABASE_ANON = ''; // TODO: anon public key (Settings → API)
