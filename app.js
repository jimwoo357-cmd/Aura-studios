(() => {
  'use strict';

  // ==================== CONFIGURAÇÕES FIXAS ====================
  const ADMIN_PASSWORD = 'aura2026';
  const STORAGE_KEY = 'aura_studios_data_v1';
  const IDB_NAME = 'aura_studios_media_db';
  const IDB_VERSION = 1;
  const IDB_STORE = 'files';
  const BG_BLOB_KEY = '__apk_background__';

  const CONTACT = {
    pix: '44991848428',
    whatsappDisplay: '044991848428',
    whatsappIntl: '5544991848428',
    email: 'aurastudios91@gmail.com'
  };

  function createDefaultData() {
    return {
      customBgBlob: false,
      categories: [
        {
          id: 'gifs',
          name: 'PACK DE GIFS',
          icon: '🎁',
          typeLabel: 'GIF',
          price: 12.0,
          promo: null,
          items: [
            {
              id: 'gif_1',
              title: 'GIF Aura 1',
              fileName: 'gif_aura_1.gif',
              type: 'gif',
              promo: null,
              hasCustomBlob: false
            },
            {
              id: 'gif_2',
              title: 'GIF Aura 2',
              fileName: 'gif_aura_2.gif',
              type: 'gif',
              promo: null,
              hasCustomBlob: false
            }
          ]
        },
        {
          id: 'banners',
          name: 'BANNERS, MONTAGENS E IMAGENS',
          icon: '🖼️',
          typeLabel: 'Imagem',
          price: 20.0,
          promo: null,
          items: [
            {
              id: 'banner_1',
              title: 'Banner 1',
              fileName: 'banner1.jpg',
              type: 'image',
              promo: null,
              hasCustomBlob: false
            },
            {
              id: 'banner_2',
              title: 'Banner 2',
              fileName: 'banner2.jpg',
              type: 'image',
              promo: null,
              hasCustomBlob: false
            }
          ]
        },
        {
          id: 'videos',
          name: 'VÍDEOS',
          icon: '🎬',
          typeLabel: 'Vídeo IA',
          price: 25.0,
          promo: null,
          items: [
            {
              id: 'video_1',
              title: 'Vídeo Aura 1',
              fileName: 'video_aura_1.mp4',
              type: 'video',
              promo: null,
              hasCustomBlob: false
            },
            {
              id: 'video_2',
              title: 'Vídeo Aura 2',
              fileName: 'video_aura_2.mp4',
              type: 'video',
              promo: null,
              hasCustomBlob: false
            }
          ]
        }
      ]
    };
  }

  // ==================== ESTADO ====================
  let appData = loadData();
  let isAdminAuthenticated = false;
  let currentCategoryId = null;
  let currentItemIndex = 0;
  let pixContext = null; // { categoryId, itemId }
  let promoContext = null;
  let fileContext = null;
  let toastTimer = null;
  const blobUrlCache = new Map();
  let idbPromise = null;

  // ==================== PERSISTÊNCIA (localStorage) ====================
  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultData();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.categories) || parsed.categories.length === 0) {
        return createDefaultData();
      }
      // Garante emojis atualizados estilo bot
      const iconMap = { gifs: '🎁', banners: '🖼️', videos: '🎬' };
      parsed.categories.forEach((c) => {
        if (iconMap[c.id]) c.icon = iconMap[c.id];
      });
      return parsed;
    } catch {
      return createDefaultData();
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch {
      showToast('Aviso: não foi possível salvar no aparelho.');
    }
  }

  // ==================== PERSISTÊNCIA DE ARQUIVOS (IndexedDB) ====================
  function openMediaDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB indisponível'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return idbPromise;
  }

  async function saveBlobToDB(key, blob) {
    const db = await openMediaDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => {
        if (blobUrlCache.has(key)) URL.revokeObjectURL(blobUrlCache.get(key));
        blobUrlCache.set(key, URL.createObjectURL(blob));
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getBlobFromDB(key) {
    try {
      const db = await openMediaDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function deleteBlobFromDB(key) {
    try {
      const db = await openMediaDB();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignora
    }
    if (blobUrlCache.has(key)) {
      URL.revokeObjectURL(blobUrlCache.get(key));
      blobUrlCache.delete(key);
    }
  }

  async function clearAllBlobsDB() {
    try {
      const db = await openMediaDB();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignora
    }
    for (const url of blobUrlCache.values()) {
      URL.revokeObjectURL(url);
    }
    blobUrlCache.clear();
  }

  function applyHomeBannerSrc(src) {
    const img = document.getElementById('home-banner-img');
    const fb = document.getElementById('home-banner-fallback');
    if (!img || !fb) return;
    img.hidden = false;
    fb.hidden = true;
    img.src = src;
  }

  async function preloadSavedBlobs() {
    if (appData.customBgBlob) {
      const bgBlob = await getBlobFromDB(BG_BLOB_KEY);
      if (bgBlob) {
        const url = URL.createObjectURL(bgBlob);
        blobUrlCache.set(BG_BLOB_KEY, url);
        applyHomeBannerSrc(url);
      }
    }
    for (const cat of appData.categories) {
      for (const item of cat.items) {
        if (item.hasCustomBlob) {
          const blob = await getBlobFromDB(item.id);
          if (blob) {
            blobUrlCache.set(item.id, URL.createObjectURL(blob));
          } else {
            item.hasCustomBlob = false;
          }
        }
      }
    }
    saveData();
    renderHome();
  }

  function getMediaSrc(item) {
    if (item.hasCustomBlob && blobUrlCache.has(item.id)) {
      return blobUrlCache.get(item.id);
    }
    return `assets/${item.fileName}`;
  }

  // ==================== UTILITÁRIOS DE PREÇO / PROMOÇÃO ====================
  function formatBRL(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 'R$ 0,00';
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatInputBRL(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '';
    return num.toFixed(2).replace('.', ',');
  }

  function parseBRL(raw) {
    if (raw === null || raw === undefined) return NaN;
    let s = String(raw).trim().replace(/R\$/gi, '').replace(/\s+/g, '');
    if (!s) return NaN;
    if (s.includes(',') && s.includes('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
      s = s.replace(',', '.');
    }
    const num = Number(s);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
  }

  function isValidPromo(promo) {
    return Boolean(
      promo &&
      Number.isFinite(Number(promo.oldPrice)) &&
      Number.isFinite(Number(promo.newPrice)) &&
      Number(promo.oldPrice) > Number(promo.newPrice) &&
      Number(promo.newPrice) > 0
    );
  }

  function calcDiscountPercent(oldPrice, newPrice) {
    if (!oldPrice || oldPrice <= newPrice) return 0;
    return Math.max(1, Math.min(99, Math.round(((oldPrice - newPrice) / oldPrice) * 100)));
  }

  function getCategory(categoryId) {
    return appData.categories.find((c) => c.id === categoryId) || null;
  }

  function getItem(categoryId, itemId) {
    const cat = getCategory(categoryId);
    if (!cat) return null;
    return cat.items.find((i) => i.id === itemId) || null;
  }

  function getCategoryPriceInfo(cat) {
    if (isValidPromo(cat.promo)) {
      const oldPrice = Number(cat.promo.oldPrice);
      const newPrice = Number(cat.promo.newPrice);
      return {
        isPromo: true,
        oldPrice,
        currentPrice: newPrice,
        discount: calcDiscountPercent(oldPrice, newPrice)
      };
    }
    return {
      isPromo: false,
      oldPrice: null,
      currentPrice: Number(cat.price),
      discount: 0
    };
  }

  function getItemPriceInfo(cat, item) {
    if (item && isValidPromo(item.promo)) {
      const oldPrice = Number(item.promo.oldPrice);
      const newPrice = Number(item.promo.newPrice);
      return {
        isPromo: true,
        isOwnPromo: true,
        oldPrice,
        currentPrice: newPrice,
        discount: calcDiscountPercent(oldPrice, newPrice)
      };
    }
    return { ...getCategoryPriceInfo(cat), isOwnPromo: false };
  }

  function renderPriceHTML(priceInfo, large = false, center = false) {
    const cls = center ? 'price-block price-block-center' : 'price-block';
    if (priceInfo.isPromo) {
      return `
        <div class="${cls}">
          <span class="promo-badge">PROMOÇÃO</span>
          <span class="price-old">${formatBRL(priceInfo.oldPrice)}</span>
          <span class="price-new ${large ? 'price-new-lg' : ''}">${formatBRL(priceInfo.currentPrice)}</span>
          <span class="discount-pill">-${priceInfo.discount}%</span>
        </div>
      `;
    }
    return `
      <div class="${cls}">
        <span class="price-normal">${formatBRL(priceInfo.currentPrice)}</span>
      </div>
    `;
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildWhatsAppUrl(label, priceInfo) {
    const priceText = priceInfo.isPromo
      ? `${formatBRL(priceInfo.currentPrice)} (PROMOÇÃO - de ${formatBRL(priceInfo.oldPrice)}, -${priceInfo.discount}%)`
      : formatBRL(priceInfo.currentPrice);
    const msg = `Olá! Vim pelo bot Aura Studios.\nProduto: ${label}\nValor: ${priceText}`;
    return `https://wa.me/${CONTACT.whatsappIntl}?text=${encodeURIComponent(msg)}`;
  }

  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch {
      showToast(`Chave Pix: ${text}`);
    }
    document.body.removeChild(ta);
  }

  // ==================== NAVEGAÇÃO (TROCA A MENSAGEM INTEIRA) ====================
  function showView(viewId) {
    stopCategoryVideos();
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    const target = document.getElementById(viewId);
    if (target) target.classList.add('active');

    const badge = document.getElementById('tg-header-badge');
    const status = document.getElementById('tg-bot-status');
    if (badge) {
      badge.textContent = isAdminAuthenticated && viewId === 'view-admin' ? 'ADMIN' : '';
      badge.classList.toggle('show', isAdminAuthenticated && viewId === 'view-admin');
    }
    if (status) {
      const statusMap = {
        'view-home': 'bot • online',
        'view-category': 'bot • visualizando pacote',
        'view-pix': 'bot • pagamento via Pix',
        'view-contact': 'bot • atendimento',
        'view-admin-login': 'bot • acesso restrito',
        'view-admin': 'bot • painel admin ativo',
        'view-exit': 'bot • até breve'
      };
      status.textContent = statusMap[viewId] || 'bot • online';
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function stopCategoryVideos() {
    document.querySelectorAll('#category-bubble video').forEach((vid) => {
      vid.pause();
      vid.currentTime = 0;
    });
  }

  function openHome() {
    currentCategoryId = null;
    currentItemIndex = 0;
    pixContext = null;
    renderHome();
    showView('view-home');
  }

  function openCategory(categoryId, itemIndex = 0) {
    const cat = getCategory(categoryId);
    if (!cat) return;
    currentCategoryId = categoryId;
    currentItemIndex = Math.max(0, Math.min(itemIndex, cat.items.length - 1));
    renderCategory(cat, currentItemIndex);
    showView('view-category');
  }

  function openPixView(categoryId, itemId = null) {
    const cat = getCategory(categoryId);
    if (!cat) return;
    pixContext = { categoryId, itemId };
    renderPix(cat, itemId ? getItem(categoryId, itemId) : null);
    showView('view-pix');
  }

  function openAdminLogin() {
    const input = document.getElementById('admin-password-input');
    const err = document.getElementById('admin-login-error');
    if (input) input.value = '';
    if (err) err.textContent = '';
    showView('view-admin-login');
    setTimeout(() => input && input.focus(), 80);
  }

  function exitAdmin() {
    isAdminAuthenticated = false;
    promoContext = null;
    fileContext = null;
    closeModal('modal-promo');
    closeModal('modal-file');
    openHome();
    showToast('Você saiu da Área do Admin.');
  }

  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  }

  // ==================== RENDERIZAÇÃO: MENU PRINCIPAL (BOT) ====================
  function renderHome(){
    const container = document.getElementById('home-buttons');
    if (!container) return;

    const catButtonsHTML = appData.categories.filter(c=>c.id!='gifs').map((cat) => {
      const priceInfo = getCategoryPriceInfo(cat);
      if (priceInfo.isPromo) {
        return `
          <button type="button" class="tg-btn is-promo" data-open-category="${escapeHTML(cat.id)}">
            <span class="tg-btn-line">
              <span class="tg-emoji">${escapeHTML(cat.icon)}</span>
              <span>${escapeHTML(cat.name)}</span>
            </span>
            ${renderPriceHTML(priceInfo, false, true)}
          </button>
        `;
      }
      return `
        <button type="button" class="tg-btn" data-open-category="${escapeHTML(cat.id)}">
          <span class="tg-btn-line">
            <span class="tg-emoji">${escapeHTML(cat.icon)}</span>
            <span>${escapeHTML(cat.name)} - ${formatBRL(priceInfo.currentPrice)}</span>
          </span>
        </button>
      `;
    }).join('');

    container.innerHTML = `
      ${catButtonsHTML}
      <button type="button" class="tg-btn" data-action="open-contact">
        <span class="tg-btn-line"><span class="tg-emoji">📞</span> Entrar em Contato</span>
      </button>
      <button type="button" class="tg-btn" data-action="open-admin-login">
        <span class="tg-btn-line"><span class="tg-emoji">🔐</span> Área do Admin</span>
      </button>
      <button type="button" class="tg-btn tg-btn-danger-outline" data-action="open-exit">
        <span class="tg-btn-line"><span class="tg-emoji">❌</span> Sair</span>
      </button>
    `;
  }

  // ==================== RENDERIZAÇÃO: PACOTE (BOT) ====================
  function renderCategory(cat, idx) {
    const bubble = document.getElementById('category-bubble');
    const keyboard = document.getElementById('category-keyboard');
    if (!bubble || !keyboard) return;

    const item = cat.items[idx] || cat.items[0];
    const priceInfo = getItemPriceInfo(cat, item);
    const src = getMediaSrc(item);

    let mediaHTML = '';
    if (item.type === 'video') {
      mediaHTML = `
        <video
          class="tg-media-video"
          src="${escapeHTML(src)}"
          controls
          autoplay
          loop
          playsinline
          data-fallback-title="${escapeHTML(item.title)}"
          data-fallback-file="assets/${escapeHTML(item.fileName)}"
          data-fallback-icon="🎬"
        ></video>
      `;
    } else {
      const icon = item.type === 'gif' ? '🎁' : '🖼️';
      mediaHTML = `
        <img
          class="tg-media-img"
          src="${escapeHTML(src)}"
          alt="${escapeHTML(item.title)}"
          data-fallback-title="${escapeHTML(item.title)}"
          data-fallback-file="assets/${escapeHTML(item.fileName)}"
          data-fallback-icon="${icon}"
        />
      `;
    }

    const switcherHTML = cat.items.length > 1
      ? `<div class="tg-file-switcher">
          ${cat.items.map((it, i) => `
            <button type="button" class="tg-chip-btn ${i === idx ? 'active' : ''}" data-select-item-idx="${i}">
              ${it.type === 'video' ? '🎬' : (it.type === 'gif' ? '✨' : '🖼️')} ${escapeHTML(it.title)}
            </button>
          `).join('')}
        </div>`
      : '';

    bubble.innerHTML = `
      <div class="tg-media-box tg-viewer-media-box">
        ${mediaHTML}
      </div>
      ${switcherHTML}
      <div class="tg-text">
        <div class="tg-title">${escapeHTML(cat.icon)} ${escapeHTML(cat.name)}</div>
        <div class="tg-paragraph">Arquivo: <strong>${escapeHTML(item.title)}</strong> (${escapeHTML(item.fileName)})</div>
        ${renderPriceHTML(priceInfo, true, false)}
      </div>
      <div class="tg-meta-time">bot</div>
    `;

    attachMediaFallbacks(bubble);

    const waUrl = buildWhatsAppUrl(`${cat.name} (${item.title})`, priceInfo);
    keyboard.innerHTML = `
      <button type="button" class="tg-btn tg-btn-primary" data-open-pix-cat="${escapeHTML(cat.id)}" data-open-pix-item="${escapeHTML(item.id)}">
        <span class="tg-btn-line"><span class="tg-emoji">💳</span> Comprar pelo Pix</span>
      </button>
      <a class="tg-btn tg-btn-green" href="${waUrl}" target="_blank" rel="noopener">
        <span class="tg-btn-line"><span class="tg-emoji">📞</span> Entrar em Contato</span>
      </a>
      <button type="button" class="tg-btn tg-btn-back" data-action="go-home">
        <span class="tg-btn-line"><span class="tg-emoji">⬅️</span> Voltar</span>
      </button>
    `;
  }

  // ==================== RENDERIZAÇÃO: PAGAMENTO VIA PIX (BOT) ====================
  function renderPix(cat, item) {
    const bubble = document.getElementById('pix-bubble');
    const keyboard = document.getElementById('pix-keyboard');
    if (!bubble || !keyboard) return;

    const label = item ? `${cat.name} — ${item.title}` : cat.name;
    const priceInfo = item ? getItemPriceInfo(cat, item) : getCategoryPriceInfo(cat);
    const waUrl = buildWhatsAppUrl(`JÁ PAGUEI / COMPROVANTE PIX — ${label}`, priceInfo);

    bubble.innerHTML = `
      <div class="tg-text">
        <div class="tg-title">💳 Pagamento via Pix</div>
        <div class="tg-paragraph">Produto: <strong>${escapeHTML(label)}</strong></div>
        ${renderPriceHTML(priceInfo, true, false)}
        <div class="tg-pix-box">
          <div class="tg-pix-label">Chave Pix</div>
          <div class="tg-pix-key">${CONTACT.pix}</div>
        </div>
        <div class="tg-info-lines">
          <div>📱 <strong>WhatsApp:</strong> ${CONTACT.whatsappDisplay}</div>
          <div>✉️ <strong>E-mail:</strong> ${CONTACT.email}</div>
        </div>
      </div>
      <div class="tg-meta-time">bot</div>
    `;

    keyboard.innerHTML = `
      <button type="button" class="tg-btn tg-btn-primary" data-action="copy-pix">
        <span class="tg-btn-line"><span class="tg-emoji">📋</span> Copiar Pix</span>
      </button>
      <a class="tg-btn tg-btn-green" href="${waUrl}" target="_blank" rel="noopener">
        <span class="tg-btn-line"><span class="tg-emoji">✅</span> Já Paguei / Enviar Comprovante</span>
      </a>
      <button type="button" class="tg-btn tg-btn-back" data-action="back-from-pix">
        <span class="tg-btn-line"><span class="tg-emoji">⬅️</span> Voltar</span>
      </button>
    `;
  }

  function attachMediaFallbacks(container) {
    container.querySelectorAll('img[data-fallback-file], video[data-fallback-file]').forEach((el) => {
      el.addEventListener('error', () => {
        const title = el.getAttribute('data-fallback-title') || 'Arquivo';
        const filePath = el.getAttribute('data-fallback-file') || 'assets/';
        const icon = el.getAttribute('data-fallback-icon') || '📁';
        const fb = document.createElement('div');
        fb.className = 'tg-media-fallback';
        fb.innerHTML = `
          <div class="fb-icon">${escapeHTML(icon)}</div>
          <div class="fb-title">${escapeHTML(title)}</div>
          <div class="fb-path">Nenhuma mídia adicionada ainda.<br>Você pode subir direto em <strong>Área do Admin</strong><br>ou colocar em <strong>${escapeHTML(filePath)}</strong></div>
        `;
        el.replaceWith(fb);
      }, { once: true });
    });
  }

  // ==================== RENDERIZAÇÃO: PAINEL ADMIN ====================
  function renderAdmin() {
    if (!isAdminAuthenticated) return;
    const container = document.getElementById('admin-categories-list');
    if (!container) return;

    const bgCardHTML = `
      <div class="admin-card">
        <div class="admin-card-head">
          <div class="admin-card-title">🖼️ Banner do Menu Principal</div>
        </div>
        <div class="admin-item-file">
          ${appData.customBgBlob ? 'Usando imagem trocada pelo Admin' : 'assets/fundo_aura_apk.jpg'}
        </div>
        <div class="admin-btn-grid">
          <label class="admin-sm-btn save" style="cursor:pointer;">
            Trocar Banner
            <input type="file" accept="image/*" id="admin-bg-upload" style="display:none;" />
          </label>
          <button type="button" class="admin-sm-btn remove" data-action="reset-bg" ${appData.customBgBlob ? '' : 'disabled'}>
            Usar Padrão
          </button>
        </div>
      </div>
    `;

    const catsHTML = appData.categories.map((cat) => {
      const catPrice = getCategoryPriceInfo(cat);
      const itemsHTML = cat.items.map((item) => {
        const itemOwnPromo = isValidPromo(item.promo);
        const effInfo = getItemPriceInfo(cat, item);
        return `
          <div class="admin-item-box">
            <div class="admin-item-title">${escapeHTML(cat.typeLabel)} • ${escapeHTML(item.title)}</div>
            <div class="admin-item-file">
              ${item.hasCustomBlob ? 'Arquivo salvo no app' : `assets/${escapeHTML(item.fileName)}`}
            </div>
            ${renderPriceHTML(effInfo, false, false)}
            <div class="admin-btn-grid">
              <button type="button" class="admin-sm-btn promo" data-promo-open="${escapeHTML(cat.id)}" data-promo-item="${escapeHTML(item.id)}">
                Colocar em Promoção
              </button>
              <button type="button" class="admin-sm-btn remove" data-promo-remove="${escapeHTML(cat.id)}" data-promo-item="${escapeHTML(item.id)}" ${itemOwnPromo ? '' : 'disabled'}>
                Tirar Promoção
              </button>
              <button type="button" class="admin-sm-btn" data-file-edit="${escapeHTML(cat.id)}" data-file-item="${escapeHTML(item.id)}">
                Trocar Arquivo
              </button>
              ${cat.items.length > 1 ? `
                <button type="button" class="admin-sm-btn danger" data-file-delete="${escapeHTML(cat.id)}" data-file-item="${escapeHTML(item.id)}">
                  Remover
                </button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="admin-card">
          <div class="admin-card-head">
            <div class="admin-card-title">${escapeHTML(cat.icon)} ${escapeHTML(cat.name)}</div>
            ${catPrice.isPromo ? '<span class="promo-badge">PROMOÇÃO</span>' : ''}
          </div>
          ${renderPriceHTML(catPrice, false, false)}
          <div class="admin-row">
            <div class="admin-price-field">
              <label class="tg-label" for="price-input-${escapeHTML(cat.id)}">Preço Normal (R$)</label>
              <input id="price-input-${escapeHTML(cat.id)}" class="tg-input" type="text" inputmode="decimal" value="${formatInputBRL(cat.price)}" />
            </div>
            <button type="button" class="admin-sm-btn save" data-save-cat-price="${escapeHTML(cat.id)}">
              Salvar Preço
            </button>
          </div>
          <div class="admin-btn-grid">
            <button type="button" class="admin-sm-btn promo" data-promo-open="${escapeHTML(cat.id)}">
              Colocar em Promoção
            </button>
            <button type="button" class="admin-sm-btn remove" data-promo-remove="${escapeHTML(cat.id)}" ${catPrice.isPromo ? '' : 'disabled'}>
              Tirar Promoção
            </button>
          </div>
          <button type="button" class="admin-sm-btn" data-file-add="${escapeHTML(cat.id)}">
            + Adicionar Arquivo
          </button>
          ${itemsHTML}
        </div>
      `;
    }).join('');

    container.innerHTML = bgCardHTML + catsHTML;

    const bgUpload = document.getElementById('admin-bg-upload');
    if (bgUpload) {
      bgUpload.addEventListener('change', async (e) => {
        if (!isAdminAuthenticated) return;
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          await saveBlobToDB(BG_BLOB_KEY, file);
          appData.customBgBlob = true;
          saveData();
          applyHomeBannerSrc(blobUrlCache.get(BG_BLOB_KEY));
          renderAdmin();
          showToast('Banner principal salvo!');
        } catch {
          showToast('Não foi possível salvar a imagem.');
        }
      });
    }
  }

  // ==================== MODAL DE PROMOÇÃO (ADMIN) ====================
  function openPromoModal(categoryId, itemId = null) {
    if (!isAdminAuthenticated) return;
    const cat = getCategory(categoryId);
    if (!cat) return;
    const item = itemId ? getItem(categoryId, itemId) : null;

    promoContext = { categoryId, itemId };
    const currentPromo = item ? item.promo : cat.promo;
    const defaultOld = isValidPromo(currentPromo) ? currentPromo.oldPrice : cat.price;
    const defaultNew = isValidPromo(currentPromo) ? currentPromo.newPrice : '';

    document.getElementById('promo-target-name').textContent = item
      ? `${cat.name} — ${item.title} (${cat.typeLabel})`
      : cat.name;
    document.getElementById('promo-old-price').value = formatInputBRL(defaultOld);
    document.getElementById('promo-new-price').value = defaultNew !== '' ? formatInputBRL(defaultNew) : '';
    document.getElementById('promo-error').textContent = '';

    updatePromoPreview();
    openModal('modal-promo');
    setTimeout(() => document.getElementById('promo-new-price')?.focus(), 80);
  }

  function updatePromoPreview() {
    const oldVal = parseBRL(document.getElementById('promo-old-price')?.value);
    const newVal = parseBRL(document.getElementById('promo-new-price')?.value);
    const preview = document.getElementById('promo-preview-box');
    if (!preview) return;

    if (!Number.isFinite(oldVal) || !Number.isFinite(newVal) || oldVal <= 0 || newVal <= 0) {
      preview.innerHTML = 'Digite o <strong>Preço Antigo</strong> e o <strong>Preço Novo</strong> para ver o desconto calculado.';
      return;
    }
    if (newVal >= oldVal) {
      preview.innerHTML = '<span style="color:#fda4af;">O Preço Novo deve ser menor que o Preço Antigo.</span>';
      return;
    }
    const discount = calcDiscountPercent(oldVal, newVal);
    preview.innerHTML = `
      <div>Prévia para o cliente:</div>
      ${renderPriceHTML({ isPromo: true, oldPrice: oldVal, currentPrice: newVal, discount }, false, false)}
    `;
  }

  function handleSavePromo(e) {
    e.preventDefault();
    if (!isAdminAuthenticated || !promoContext) return;

    const oldVal = parseBRL(document.getElementById('promo-old-price')?.value);
    const newVal = parseBRL(document.getElementById('promo-new-price')?.value);
    const errEl = document.getElementById('promo-error');

    if (!Number.isFinite(oldVal) || oldVal <= 0) {
      errEl.textContent = 'Digite um Preço Antigo válido (ex: 29,90).';
      return;
    }
    if (!Number.isFinite(newVal) || newVal <= 0) {
      errEl.textContent = 'Digite um Preço Novo válido (ex: 14,90).';
      return;
    }
    if (newVal >= oldVal) {
      errEl.textContent = 'O Preço Novo deve ser menor que o Preço Antigo.';
      return;
    }

    const cat = getCategory(promoContext.categoryId);
    if (!cat) return;

    const promoObj = { oldPrice: oldVal, newPrice: newVal };
    if (promoContext.itemId) {
      const item = getItem(promoContext.categoryId, promoContext.itemId);
      if (item) item.promo = promoObj;
    } else {
      cat.promo = promoObj;
    }

    saveData();
    closeModal('modal-promo');
    promoContext = null;
    renderHome();
    renderAdmin();
    showToast(`Promoção salva: -${calcDiscountPercent(oldVal, newVal)}%`);
  }

  function removePromo(categoryId, itemId = null) {
    if (!isAdminAuthenticated) return;
    const cat = getCategory(categoryId);
    if (!cat) return;

    if (itemId) {
      const item = getItem(categoryId, itemId);
      if (item) item.promo = null;
    } else {
      cat.promo = null;
    }

    saveData();
    renderHome();
    renderAdmin();
    showToast('Promoção removida! Voltou só o preço normal.');
  }

  // ==================== MODAL DE ARQUIVO (ADMIN) ====================
  function openFileModal(categoryId, itemId = null) {
    if (!isAdminAuthenticated) return;
    const cat = getCategory(categoryId);
    if (!cat) return;

    const isNew = !itemId;
    const item = itemId ? getItem(categoryId, itemId) : null;
    fileContext = { categoryId, itemId, isNew };

    const accept = cat.id === 'videos' ? 'video/*' : (cat.id === 'gifs' ? 'image/gif,image/*' : 'image/*');
    const uploadInput = document.getElementById('file-upload-input');
    uploadInput.value = '';
    uploadInput.setAttribute('accept', accept);
    document.getElementById('file-error').textContent = '';

    if (isNew) {
      document.getElementById('file-modal-title').textContent = '➕ Adicionar Arquivo';
      document.getElementById('file-target-info').textContent = `Pacote: ${cat.name}`;
      document.getElementById('file-display-title').value = '';
      document.getElementById('file-asset-name').value =
        cat.id === 'videos' ? 'video_aura_3.mp4' : (cat.id === 'gifs' ? 'gif_aura_3.gif' : 'banner3.jpg');
      document.getElementById('file-upload-status').textContent = 'Envie um arquivo ou informe o nome em assets/.';
    } else if (item) {
      document.getElementById('file-modal-title').textContent = '📁 Trocar Arquivo';
      document.getElementById('file-target-info').textContent = `${cat.name} — ${item.title}`;
      document.getElementById('file-display-title').value = item.title;
      document.getElementById('file-asset-name').value = item.fileName;
      document.getElementById('file-upload-status').textContent = item.hasCustomBlob
        ? 'Usando arquivo salvo no app.'
        : `Lendo de assets/${item.fileName}`;
    }

    openModal('modal-file');
  }

  async function handleSaveFile(e) {
    e.preventDefault();
    if (!isAdminAuthenticated || !fileContext) return;

    const cat = getCategory(fileContext.categoryId);
    if (!cat) return;

    const title = document.getElementById('file-display-title').value.trim();
    const fileName = document.getElementById('file-asset-name').value.trim().replace(/^assets[\\/]/i, '');
    const pickedFile = document.getElementById('file-upload-input').files?.[0];
    const errEl = document.getElementById('file-error');

    if (!title) {
      errEl.textContent = 'Digite o nome exibido no bot.';
      return;
    }
    if (!fileName && !pickedFile) {
      errEl.textContent = 'Informe o nome do arquivo ou escolha um arquivo do aparelho.';
      return;
    }

    const type = cat.id === 'videos' ? 'video' : (cat.id === 'gifs' ? 'gif' : 'image');

    if (fileContext.isNew) {
      const newId = `${cat.id}_${Date.now()}`;
      const newItem = {
        id: newId,
        title,
        fileName: fileName || pickedFile.name,
        type,
        promo: null,
        hasCustomBlob: false
      };
      if (pickedFile) {
        try {
          await saveBlobToDB(newId, pickedFile);
          newItem.hasCustomBlob = true;
        } catch {
          errEl.textContent = 'Não foi possível salvar o arquivo.';
          return;
        }
      }
      cat.items.push(newItem);
    } else {
      const item = getItem(fileContext.categoryId, fileContext.itemId);
      if (!item) return;
      const fileNameChanged = item.fileName !== fileName;
      item.title = title;
      item.fileName = fileName || item.fileName;

      if (pickedFile) {
        try {
          await saveBlobToDB(item.id, pickedFile);
          item.hasCustomBlob = true;
        } catch {
          errEl.textContent = 'Não foi possível salvar o novo arquivo.';
          return;
        }
      } else if (fileNameChanged && item.hasCustomBlob) {
        await deleteBlobFromDB(item.id);
        item.hasCustomBlob = false;
      }
    }

    saveData();
    closeModal('modal-file');
    fileContext = null;
    renderHome();
    renderAdmin();
    showToast('Arquivo salvo!');
  }

  // ==================== EVENTOS ====================
  function bindEvents() {
    // Fallback bonito do banner principal (assets/fundo_aura_apk.jpg)
    const homeBannerImg = document.getElementById('home-banner-img');
    const homeBannerFb = document.getElementById('home-banner-fallback');
    if (homeBannerImg && homeBannerFb) {
      homeBannerImg.addEventListener('error', () => {
        homeBannerImg.hidden = true;
        homeBannerFb.hidden = false;
      });
      homeBannerImg.addEventListener('load', () => {
        homeBannerImg.hidden = false;
        homeBannerFb.hidden = true;
      });
      if (homeBannerImg.complete && homeBannerImg.naturalWidth === 0 && !appData.customBgBlob) {
        homeBannerImg.hidden = true;
        homeBannerFb.hidden = false;
      }
    }

    document.addEventListener('click', async (e) => {
      const target = e.target.closest('button, a');
      if (!target) return;

      const action = target.getAttribute('data-action');
      if (action === 'go-home') {
        openHome();
        return;
      }
      if (action === 'open-contact') {
        showView('view-contact');
        return;
      }
      if (action === 'open-exit') {
        showView('view-exit');
        return;
      }
      if (action === 'confirm-exit-app') {
        isAdminAuthenticated = false;
        if (window.navigator && typeof window.navigator.app?.exitApp === 'function') {
          window.navigator.app.exitApp();
        } else {
          window.close();
          showToast('Tudo salvo! Você pode fechar a janela.');
        }
        return;
      }
      if (action === 'copy-pix') {
        copyText(CONTACT.pix, `Pix copiado: ${CONTACT.pix}`);
        return;
      }
      if (action === 'open-admin-login') {
        openAdminLogin();
        return;
      }
      if (action === 'exit-admin') {
        exitAdmin();
        return;
      }
      if (action === 'back-from-pix') {
        if (pixContext?.categoryId) {
          openCategory(pixContext.categoryId, currentItemIndex);
        } else {
          openHome();
        }
        return;
      }
      if (action === 'close-promo-modal') {
        promoContext = null;
        closeModal('modal-promo');
        return;
      }
      if (action === 'close-file-modal') {
        fileContext = null;
        closeModal('modal-file');
        return;
      }
      if (action === 'reset-bg') {
        if (!isAdminAuthenticated) return;
        await deleteBlobFromDB(BG_BLOB_KEY);
        appData.customBgBlob = false;
        saveData();
        applyHomeBannerSrc('assets/fundo_aura_apk.jpg');
        renderAdmin();
        showToast('Voltou a usar assets/fundo_aura_apk.jpg!');
        return;
      }
      if (action === 'reset-defaults') {
        if (!isAdminAuthenticated) return;
        if (!confirm('Restaurar preços, promoções e arquivos padrão?')) return;
        await clearAllBlobsDB();
        appData = createDefaultData();
        saveData();
        applyHomeBannerSrc('assets/fundo_aura_apk.jpg');
        renderHome();
        renderAdmin();
        showToast('Padrão restaurado.');
        return;
      }

      const openCatId = target.getAttribute('data-open-category');
      if (openCatId) {
        openCategory(openCatId, 0);
        return;
      }

      const selectIdx = target.getAttribute('data-select-item-idx');
      if (selectIdx !== null && currentCategoryId) {
        openCategory(currentCategoryId, Number(selectIdx));
        return;
      }

      const pixCatId = target.getAttribute('data-open-pix-cat');
      if (pixCatId) {
        openPixView(pixCatId, target.getAttribute('data-open-pix-item') || null);
        return;
      }

      // Admin actions
      const savePriceCatId = target.getAttribute('data-save-cat-price');
      if (savePriceCatId) {
        if (!isAdminAuthenticated) return;
        const cat = getCategory(savePriceCatId);
        const val = parseBRL(document.getElementById(`price-input-${savePriceCatId}`)?.value);
        if (!cat || !Number.isFinite(val) || val <= 0) {
          showToast('Digite um preço válido (ex: 12,00).');
          return;
        }
        cat.price = val;
        saveData();
        renderHome();
        renderAdmin();
        showToast(`Preço atualizado para ${formatBRL(val)}!`);
        return;
      }

      const promoOpenCatId = target.getAttribute('data-promo-open');
      if (promoOpenCatId) {
        openPromoModal(promoOpenCatId, target.getAttribute('data-promo-item') || null);
        return;
      }

      const promoRemoveCatId = target.getAttribute('data-promo-remove');
      if (promoRemoveCatId) {
        removePromo(promoRemoveCatId, target.getAttribute('data-promo-item') || null);
        return;
      }

      const fileEditCatId = target.getAttribute('data-file-edit');
      if (fileEditCatId) {
        openFileModal(fileEditCatId, target.getAttribute('data-file-item'));
        return;
      }

      const fileAddCatId = target.getAttribute('data-file-add');
      if (fileAddCatId) {
        openFileModal(fileAddCatId, null);
        return;
      }

      const fileDelCatId = target.getAttribute('data-file-delete');
      if (fileDelCatId) {
        if (!isAdminAuthenticated) return;
        const cat = getCategory(fileDelCatId);
        const itemId = target.getAttribute('data-file-item');
        if (!cat || cat.items.length <= 1) return;
        if (!confirm('Remover este arquivo?')) return;
        await deleteBlobFromDB(itemId);
        cat.items = cat.items.filter((i) => i.id !== itemId);
        saveData();
        renderHome();
        renderAdmin();
        showToast('Arquivo removido.');
      }
    });

    // Login Admin (senha: aura2026)
    document.getElementById('admin-login-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('admin-password-input');
      const err = document.getElementById('admin-login-error');
      if ((input?.value || '').trim() === ADMIN_PASSWORD) {
        isAdminAuthenticated = true;
        input.value = '';
        err.textContent = '';
        renderAdmin();
        showView('view-admin');
        showToast('Área do Admin liberada!');
      } else {
        isAdminAuthenticated = false;
        if (input) input.value = '';
        err.textContent = 'Senha incorreta.';
      }
    });

    // Promoção
    document.getElementById('promo-form')?.addEventListener('submit', handleSavePromo);
    document.getElementById('promo-old-price')?.addEventListener('input', updatePromoPreview);
    document.getElementById('promo-new-price')?.addEventListener('input', updatePromoPreview);

    // Arquivo
    document.getElementById('file-form')?.addEventListener('submit', handleSaveFile);

    // Fechar modal clicando fora
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          if (backdrop.id === 'modal-promo') promoContext = null;
          if (backdrop.id === 'modal-file') fileContext = null;
          backdrop.classList.remove('open');
        }
      });
    });

    // ESC
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('modal-promo');
        closeModal('modal-file');
        promoContext = null;
        fileContext = null;
      }
    });
  }

  // ==================== INICIALIZAÇÃO ====================
  renderHome();
  bindEvents();
  preloadSavedBlobs();
})();

// ===== GIFS DE MEME (GIPHY) =====
const GIPHY_KEY = `'ml9evRovqHCBgNXAGuxeMN2yqC4MLpWc'`

const btnGifs = document.createElement('button');
btnGifs.textContent = '🎭 GIFs de Meme';
btnGifs.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:9998;padding:14px 18px;border:none;border-radius:999px;background:#7c3aed;color:#fff;font-weight:bold;font-size:16px;box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:pointer';
document.body.appendChild(btnGifs);

const telaGifs = document.createElement('div');
telaGifs.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#111;color:#fff;display:none;flex-direction:column;padding:14px;box-sizing:border-box';
telaGifs.innerHTML = `
  <div style="display:flex;gap:8px">
    <input id="busca-gif" placeholder="Pesquisar meme... ex: gato, risada" style="flex:1;padding:12px;border-radius:10px;border:none;font-size:16px">
    <button id="fechar-gifs" style="padding:12px 16px;border:none;border-radius:10px;background:#333;color:#fff;font-weight:bold">✕</button>
  </div>
  <div id="grade-gifs" style="margin-top:12px;overflow-y:auto;display:grid;grid-template-columns:1fr 1fr;gap:10px"></div>
  <p style="text-align:center;opacity:.6;font-size:12px">Powered by GIPHY</p>`;
document.body.appendChild(telaGifs);

async function buscarGifs(termo) {
  const grade = document.getElementById('grade-gifs');
  grade.innerHTML = '<p>Carregando...</p>';
  const url = termo
    ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_KEY}&q=${encodeURIComponent(termo)}&limit=30&rating=pg-13&lang=pt`
    : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_KEY}&limit=30&rating=pg-13`;
  const dados = await (await fetch(url)).json();
  grade.innerHTML = '';
  dados.data.forEach(gif => {
    const caixa = document.createElement('div');
    caixa.innerHTML = `
      <img src="${gif.images.fixed_width_small.url}" style="width:100%;border-radius:10px;display:block">
      <button style="width:100%;margin-top:6px;padding:10px;border:none;border-radius:10px;background:#7c3aed;color:#fff;font-weight:bold">⬇ Baixar pra galeria</button>`;
    caixa.querySelector('button').onclick = async () => {
      const arquivo = await (await fetch(gif.images.original.url)).blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(arquivo);
      link.download = (gif.slug || 'meme') + '.gif';
      link.click();
      URL.revokeObjectURL(link.href);
    };
    grade.appendChild(caixa);
  });
}

btnGifs.onclick = () => { telaGifs.style.display = 'flex'; buscarGifs('meme'); };
document.getElementById('fechar-gifs').onclick = () => telaGifs.style.display = 'none';
let espera;
document.getElementById('busca-gif').oninput = e => {
  clearTimeout(espera);
  espera = setTimeout(() => buscarGifs(e.target.value.trim()), 600);
};
