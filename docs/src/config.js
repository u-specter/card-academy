/* Адрес игрового сервера.
   Локально — localhost; на проде — значение ниже (заполняется после деплоя сервера).
   Можно переопределить: localStorage.setItem('academyServerUrl','wss://...') */
const PROD_SERVER = ''; // TODO: 'wss://<имя>.onrender.com' после деплоя на Render

export const SERVER_URL =
  location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? 'ws://localhost:8787'
    : (localStorage.getItem('academyServerUrl') || PROD_SERVER);
