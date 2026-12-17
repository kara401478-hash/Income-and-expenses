const fmt = n => (n < 0 ? '-¥' : '¥') + Math.abs(Math.round(n)).toLocaleString('ja-JP');

// ===== 保存まわり =====
const STORAGE_KEY = 'zandaka-dashboard-v1';
const NISA_NAME = '確定拠出掛金(NISA)';

function defaultState(){
  return {
    v: 2,
    balance: 127516,
    cards: [
      {
        id: 'c1',
        name: '固定費',
        itemPresets: ['家賃', NISA_NAME, 'その他(自由入力)'],
        entries: [
          { id: 'e1', name: '家賃',        amount: 70330, day: 27 },
          { id: 'e2', name: '美容',        amount: 9300,  day: 27 },
          { id: 'e3', name: 'みずほカードローン', amount: 10000, day: 10 },
          { id: 'e4', name: '県民共済',      amount: 2500,  day: 15 },
          { id: 'e5', name: NISA_NAME,   amount: 5000,  day: 26 },
        ]
      },
      {
        id: 'c2',
        name: 'クレカ',
        itemPresets: [
          'オリコカード',
          '楽天カード',
          'アメリカンエキスプレス',
          'ENEOSカード',
          '三井住友カード',
          'イオンカード',
          'JCBカード',
          'その他(自由入力)'
        ],
        entries: [
          { id: 'e6', name: 'ra', amount: 0,     day: 27 },
          { id: 'e7', name: 'o',  amount: 12256, day: 27 },
          { id: 'e8', name: 'V',  amount: 5000,  day: 28 },
        ]
      }
    ]
  };
}

function loadState(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.balance !== 'number' || !Array.isArray(data.cards)) return null;
    return migrate(data);
  } catch (e) {
    return null; // 壊れたデータ・保存不可の環境では初期データを使う
  }
}

// 保存済みデータを新しい内容に合わせる(v2: 株 → 確定拠出掛金(NISA)、プリセット追加)
function migrate(data){
  if ((data.v || 1) >= 2) return data;

  const fixed = data.cards.find(c => c.id === 'c1');
  if (fixed){
    // プリセットに追加(「その他」の手前)
    if (!Array.isArray(fixed.itemPresets)) fixed.itemPresets = [];
    if (!fixed.itemPresets.includes(NISA_NAME)){
      const i = fixed.itemPresets.indexOf('その他(自由入力)');
      if (i >= 0) fixed.itemPresets.splice(i, 0, NISA_NAME);
      else fixed.itemPresets.push(NISA_NAME);
    }

    // 「株」を確定拠出掛金(NISA)に置き換え。どちらも無ければ追加
    const stock = fixed.entries.find(e => e.name === '株');
    const hasNisa = fixed.entries.some(e => e.name.includes('確定拠出'));
    if (stock && !hasNisa){
      stock.name = NISA_NAME;
      stock.amount = 5000;
      stock.day = 26;
    } else if (stock && hasNisa){
      fixed.entries = fixed.entries.filter(e => e !== stock);
    } else if (!stock && !hasNisa){
      fixed.entries.push({ id: 'e' + nextIdCounter(data), name: NISA_NAME, amount: 5000, day: 26 });
    }
  }

  data.v = 2;
  return data;
}

function saveState(){
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // 保存できない環境(プライベートモード等)でも画面は動かす
  }
}

// 保存データ内の最大ID番号の次から採番(リロード後のID重複を防ぐ)
function nextIdCounter(s){
  let max = 99;
  const scan = id => {
    const m = /(\d+)$/.exec(String(id));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  };
  s.cards.forEach(c => {
    scan(c.id);
    (c.entries || []).forEach(e => scan(e.id));
  });
  return max + 1;
}

let state = loadState() || defaultState();
let idCounter = nextIdCounter(state);
const newId = prefix => prefix + (idCounter++);

const today = new Date();
const todayDay = today.getDate();

function isUpcoming(day){
  return day > todayDay;
}

function cardFutureTotal(card){
  return card.entries.reduce((sum, e) => sum + (isUpcoming(e.day) ? e.amount : 0), 0);
}

function render(){
  saveState();

  document.getElementById('balanceInput').value = state.balance.toLocaleString('ja-JP');
  document.getElementById('asOf').textContent =
    today.getFullYear() + '年' + (today.getMonth()+1) + '月' + today.getDate() + '日 時点';

  const totalFuture = state.cards.reduce((s, c) => s + cardFutureTotal(c), 0);
  const projected = state.balance - totalFuture;

  document.getElementById('futureTotal').textContent = fmt(totalFuture);
  const amountEl = document.getElementById('projectedAmount');
  amountEl.textContent = fmt(projected);
  amountEl.classList.toggle('negative', projected < 0);

  const container = document.getElementById('cardsContainer');
  container.innerHTML = '';

  state.cards.forEach(card => {
    const cardEl = document.createElement('div');
    cardEl.className = 'card';

    const total = cardFutureTotal(card);

    cardEl.innerHTML = `
      <div class="card-head">
        <input class="card-name" data-card="${card.id}" value="${card.name}">
        <div class="card-total"><span class="lbl">今後の予定</span>${fmt(total)}</div>
      </div>
      <div class="col-headers">
        <span>項目名</span><span>金額</span><span>引落日</span><span>状態</span><span></span>
      </div>
    `;

    card.entries.forEach(entry => {
      const row = document.createElement('div');
      row.className = 'entry-row';
      const upcoming = isUpcoming(entry.day);
      row.innerHTML = `
        <input type="text" value="${entry.name}" data-card="${card.id}" data-entry="${entry.id}" data-field="name">
        <input type="text" class="amount" value="${entry.amount}" data-card="${card.id}" data-entry="${entry.id}" data-field="amount" inputmode="numeric">
        <input type="text" class="day" value="${entry.day}" data-card="${card.id}" data-entry="${entry.id}" data-field="day" inputmode="numeric" maxlength="2">
        <span class="status ${upcoming ? 'upcoming' : 'done'}">${upcoming ? '予定' : '済'}</span>
        <button class="del-btn" data-card="${card.id}" data-entry="${entry.id}" title="削除">×</button>
      `;
      cardEl.appendChild(row);
    });

    const foot = document.createElement('div');
    foot.className = 'card-foot';

    if (card.itemPresets && card.itemPresets.length){
      foot.innerHTML = `
        <div class="add-item-row">
          <select class="item-preset-select" data-card="${card.id}">
            <option value="">項目を選んで追加...</option>
            ${card.itemPresets.map(name =>
              `<option value="${name === 'その他(自由入力)' ? 'custom' : name}">${name}</option>`
            ).join('')}
          </select>
          <input type="text" class="item-custom-input" data-card="${card.id}" placeholder="項目名を入力" style="display:none;">
          <button class="add-entry-btn" data-card="${card.id}">+ 追加</button>
        </div>
      `;
    } else {
      foot.innerHTML = `<button class="add-entry-btn" data-card="${card.id}" data-blank="1">+ 項目を追加</button>`;
    }
    cardEl.appendChild(foot);

    container.appendChild(cardEl);
  });

  attachEvents();
}

function attachEvents(){
  document.getElementById('balanceInput').onchange = e => {
    const v = parseInt(e.target.value.replace(/[^0-9-]/g, ''), 10);
    state.balance = isNaN(v) ? 0 : v;
    render();
  };

  document.querySelectorAll('.card-name').forEach(el => {
    el.onchange = e => {
      const card = state.cards.find(c => c.id === e.target.dataset.card);
      card.name = e.target.value;
      render();
    };
  });

  document.querySelectorAll('.entry-row input').forEach(el => {
    el.onchange = e => {
      const card = state.cards.find(c => c.id === e.target.dataset.card);
      const entry = card.entries.find(en => en.id === e.target.dataset.entry);
      const field = e.target.dataset.field;
      if (field === 'amount'){
        const v = parseInt(e.target.value.replace(/[^0-9-]/g, ''), 10);
        entry.amount = isNaN(v) ? 0 : v;
      } else if (field === 'day'){
        let v = parseInt(e.target.value.replace(/[^0-9]/g, ''), 10);
        if (isNaN(v)) v = 1;
        v = Math.min(31, Math.max(1, v));
        entry.day = v;
      } else {
        entry.name = e.target.value;
      }
      render();
    };
  });

  document.querySelectorAll('.del-btn').forEach(el => {
    el.onclick = e => {
      const card = state.cards.find(c => c.id === e.target.dataset.card);
      card.entries = card.entries.filter(en => en.id !== e.target.dataset.entry);
      render();
    };
  });

  // Preset item selects (per-card): toggle custom text input
  document.querySelectorAll('.item-preset-select').forEach(el => {
    el.onchange = e => {
      const cardId = e.target.dataset.card;
      const customInput = document.querySelector(`.item-custom-input[data-card="${cardId}"]`);
      customInput.style.display = e.target.value === 'custom' ? 'block' : 'none';
      if (e.target.value === 'custom') customInput.focus();
    };
  });

  // Add-entry buttons: either preset-based (with select) or blank
  document.querySelectorAll('.add-entry-btn').forEach(el => {
    el.onclick = e => {
      const cardId = e.target.dataset.card;
      const card = state.cards.find(c => c.id === cardId);

      if (e.target.dataset.blank){
        card.entries.push({ id: newId('e'), name: '新規項目', amount: 0, day: todayDay + 1 > 31 ? 31 : todayDay + 1 });
        render();
        return;
      }

      const select = document.querySelector(`.item-preset-select[data-card="${cardId}"]`);
      const customInput = document.querySelector(`.item-custom-input[data-card="${cardId}"]`);

      let name;
      if (select.value === 'custom'){
        name = customInput.value.trim();
        if (!name) { customInput.focus(); return; }
      } else if (select.value){
        name = select.value;
      } else {
        return; // nothing selected
      }

      card.entries.push({ id: newId('e'), name, amount: 0, day: todayDay + 1 > 31 ? 31 : todayDay + 1 });
      render();
    };
  });

  document.getElementById('addCardBtn').onclick = () => {
    const input = document.getElementById('newCardNameInput');
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    state.cards.push({ id: newId('c'), name, entries: [] });
    input.value = '';
    render();
  };
}

// 「初期データに戻す」ボタン(index.htmlを変更しなくて済むようJSで1回だけ追加)
function setupResetButton(){
  if (document.getElementById('resetBtn')) return;
  const container = document.getElementById('cardsContainer');
  const btn = document.createElement('button');
  btn.id = 'resetBtn';
  btn.type = 'button';
  btn.textContent = '初期データに戻す';
  btn.style.cssText = 'display:block;margin:24px auto 8px;padding:8px 16px;font-size:13px;cursor:pointer;';
  btn.onclick = () => {
    if (!confirm('保存したデータを消して、初期データに戻します。よろしいですか?')) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    state = defaultState();
    idCounter = nextIdCounter(state);
    render();
  };
  container.insertAdjacentElement('afterend', btn);
}

// スマホ幅で項目名の列が潰れるのを防ぐ(金額・日付・状態の列を細くして、項目名に幅を回す)
function injectMobileStyle(){
  if (document.getElementById('mobileFixStyle')) return;
  const style = document.createElement('style');
  style.id = 'mobileFixStyle';
  style.textContent = `
    @media (max-width: 520px){
      .col-headers, .entry-row{
        display: grid !important;
        grid-template-columns: minmax(0, 1fr) 68px 34px 42px 20px !important;
        column-gap: 4px !important;
        padding-left: 12px !important;
        padding-right: 12px !important;
      }
      .col-headers span{ white-space: nowrap !important; }
      .entry-row input{
        min-width: 0 !important;
        width: 100% !important;
        box-sizing: border-box !important;
        padding-left: 4px !important;
        padding-right: 4px !important;
        text-overflow: ellipsis;
      }
      .entry-row .status{
        font-size: 11px !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
        text-align: center !important;
      }
      .entry-row .del-btn{ padding: 0 !important; }
    }
  `;
  document.head.appendChild(style);
}

injectMobileStyle();
setupResetButton();
render();
