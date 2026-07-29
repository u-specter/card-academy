/* Тонкий WebSocket-клиент с JSON-сообщениями. */
export class Net {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.onMsg = null;
    this.onClose = null;
  }
  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        this.ws = new WebSocket(this.url);
      } catch (e) { reject(e); return; }
      this.ws.onopen = () => { settled = true; resolve(); };
      this.ws.onerror = () => { if (!settled) { settled = true; reject(new Error('connect failed')); } };
      this.ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (this.onMsg) this.onMsg(m);
      };
      this.ws.onclose = () => { if (this.onClose) this.onClose(); };
    });
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  close() {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }
}
