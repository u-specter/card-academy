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
export const SUPABASE_URL = 'https://qchxwswbpgjxhruwbhce.supabase.co';
export const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjaHh3c3dicGdqeGhydXdiaGNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzNDA0MTYsImV4cCI6MjEwMDkxNjQxNn0.DXZ1JTN9t89M_BGDtTKt8qnznj96U0EXaReo5xEy9lc';
