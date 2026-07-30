/* ИИ-тренер: клиентская часть. Ходит на наш сервер (/ai), ключей тут нет. */
import {SERVER_URL} from './config.js';
import {cloud} from './cloud.js';

const AI_URL = SERVER_URL ? SERVER_URL.replace(/^ws/, 'http') + '/ai' : '';

export const aiEnabled = () => !!AI_URL;

export async function askAI(payload) {
  if (!AI_URL) throw new Error('ИИ-тренер не подключён.');
  let res;
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (cloud.accessToken) headers.Authorization = `Bearer ${cloud.accessToken}`;
    res = await fetch(AI_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error('Нет связи с сервером. Если он спал — подожди полминуты и повтори.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ИИ-тренер недоступен.');
  return data.text;
}
