/* Дурак (переводной) — авторитетный движок для двух игроков.
   Сервер — судья: клиенты присылают действия, движок валидирует. */

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = [6, 7, 8, 9, 10, 11, 12, 13, 14];
const HAND = 6;

const cid = (c) => c.r + c.s;
const sameC = (a, b) => a.r === b.r && a.s === b.s;
const beats = (a, d, t) => (d.s === a.s ? d.r > a.r : d.s === t && a.s !== t);

function makeDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ r, s });
  for (let i = d.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export class DurakGame {
  constructor() {
    this.deck = makeDeck();
    this.trumpCard = this.deck[0];
    this.trump = this.trumpCard.s;
    this.hands = [[], []];
    for (let i = 0; i < HAND; i++) {
      this.hands[0].push(this.deck.pop());
      this.hands[1].push(this.deck.pop());
    }
    const low = (h) => {
      const t = h.filter((c) => c.s === this.trump);
      return t.length ? Math.min(...t.map((c) => c.r)) : 99;
    };
    this.attacker = low(this.hands[0]) <= low(this.hands[1]) ? 0 : 1;
    this.table = []; // [{a, d|null}]
    this.taking = false;
    this.boutLimit = HAND;
    this.discardCount = 0;
    this.over = null; // null | 0 | 1 | 'draw'
    this.log = [];
  }

  get defender() { return this.attacker === 0 ? 1 : 0; }
  open() { return this.table.filter((p) => !p.d); }
  slots() { return Math.max(0, this.boutLimit - this.table.length); }
  ranksOn() {
    const s = new Set();
    this.table.forEach((p) => { s.add(p.a.r); if (p.d) s.add(p.d.r); });
    return s;
  }
  handCard(p, card) {
    return card && this.hands[p].find((c) => c.r === card.r && c.s === card.s);
  }
  rm(p, card) {
    const i = this.hands[p].findIndex((c) => sameC(c, card));
    if (i >= 0) this.hands[p].splice(i, 1);
  }

  transferRank() {
    if (!this.table.length) return null;
    if (this.table.some((p) => p.d)) return null;
    const r = this.table[0].a.r;
    if (this.table.some((p) => p.a.r !== r)) return null;
    return r;
  }

  /* действие игрока p; возвращает null (ок) или строку-ошибку */
  act(p, m) {
    if (this.over !== null) return 'Партия окончена';
    const att = this.attacker, def = this.defender;
    switch (m.t) {
      case 'lay': {
        if (p !== att) return 'Сейчас не твоя атака';
        const c = this.handCard(p, m.card);
        if (!c) return 'Нет такой карты';
        if (this.table.length === 0) {
          this.boutLimit = Math.min(HAND, this.hands[def].length);
        } else {
          if (this.slots() <= 0) return 'Лимит подкидывания';
          if (!this.ranksOn().has(c.r)) return 'Такого ранга нет на столе';
        }
        this.rm(p, c);
        this.table.push({ a: c, d: null });
        if (this.taking && this.slots() <= 0) this.endBout(true);
        return null;
      }
      case 'cover': {
        if (p !== def) return 'Ты не защищаешься';
        if (this.taking) return 'Ты уже берёшь';
        const c = this.handCard(p, m.card);
        if (!c) return 'Нет такой карты';
        const pr = this.table[m.idx];
        if (!pr || pr.d) return 'Эта карта уже бита';
        if (!beats(pr.a, c, this.trump)) return 'Эта карта не бьёт';
        this.rm(p, c);
        pr.d = c;
        return null;
      }
      case 'transfer': {
        if (p !== def) return 'Переводит только защитник';
        if (this.taking) return 'Ты уже берёшь';
        const r = this.transferRank();
        if (r === null) return 'Перевод сейчас невозможен';
        const c = this.handCard(p, m.card);
        if (!c || c.r !== r) return 'Для перевода нужна карта того же ранга';
        if (this.table.length + 1 > Math.min(HAND, this.hands[att].length))
          return 'У соперника не хватит карт на отбой';
        this.rm(p, c);
        this.table.push({ a: c, d: null });
        this.attacker = p; // роли меняются
        this.boutLimit = Math.min(HAND, this.hands[this.defender].length);
        return null;
      }
      case 'take': {
        if (p !== def) return 'Берёт только защитник';
        if (!this.open().length) return 'Нечего брать — всё бито';
        this.taking = true;
        if (this.slots() <= 0) this.endBout(true);
        return null;
      }
      case 'bito': {
        if (p !== att) return 'Бито объявляет атакующий';
        if (this.taking) { this.endBout(true); return null; } // «Забирай»
        if (!this.table.length) return 'Стол пуст';
        if (this.open().length) return 'Не все карты биты';
        this.endBout(false);
        return null;
      }
      default:
        return 'Неизвестное действие';
    }
  }

  endBout(took) {
    const cards = [];
    this.table.forEach((p) => { cards.push(p.a); if (p.d) cards.push(p.d); });
    const def = this.defender;
    if (took) this.hands[def].push(...cards);
    else this.discardCount += cards.length;
    this.log.unshift(took ? `Игрок ${def + 1} забрал ${cards.length}` : 'Бито');
    this.table = [];
    this.taking = false;
    // добор: атакующий первым
    const order = [this.attacker, def];
    for (const w of order)
      while (this.hands[w].length < HAND && this.deck.length)
        this.hands[w].push(this.deck.pop());
    if (!took) this.attacker = def;
    this.boutLimit = Math.min(HAND, this.hands[this.defender].length);
    if (!this.deck.length) {
      const e0 = !this.hands[0].length, e1 = !this.hands[1].length;
      if (e0 && e1) this.over = 'draw';
      else if (e0) this.over = 0;
      else if (e1) this.over = 1;
    }
  }

  view(p) {
    const opp = p === 0 ? 1 : 0;
    return {
      hand: this.hands[p],
      oppCount: this.hands[opp].length,
      table: this.table,
      deckCount: this.deck.length,
      trumpCard: this.deck.length ? this.trumpCard : null,
      trump: this.trump,
      youAttack: this.attacker === p,
      taking: this.taking,
      boutLimit: this.boutLimit,
      discardCount: this.discardCount,
      transferRank: this.attacker !== p ? this.transferRank() : null,
      over: this.over === null ? null : this.over === 'draw' ? 'draw' : this.over === p ? 'win' : 'lose',
      log: this.log.slice(0, 5),
    };
  }
}
