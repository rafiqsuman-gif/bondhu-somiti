// বন্ধু সঞ্চয় সমিতি - App Logic v1.6 (Onetime Deposit + Date Format)
(function () {
  'use strict';

  const STORAGE_KEY = 'bondhu_sanchoy_data_v3';
  const ORG_KEY = 'bondhu_sanchoy_org';

  let data = {
    members: [],
    transactions: [],
    bankAccounts: [],
    bankTransactions: [],
    fdrs: []
  };

  let org = {
    name: 'বন্ধু সঞ্চয় সমিতি',
    address: 'জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম',
    managed: 'জোরারগঞ্জ আদর্শ স্কুল ২০০২ ব্যাচ'
  };

  // ===== Kalpurush font (app, print/PDF windows and canvas images) =====
  const KP_FONT_URL = new URL('kalpurush.ttf', location.href).href;
  let KP_FONT_DATA = null; // font embedded as data URL so print windows never depend on the network
  let KP_LOGO_DATA = null;
  let KP_SIG_DATA = null;
  function kpFaceCss() {
    return "html{font-size:20px}body{font-size:1rem;line-height:1.55;-webkit-text-stroke:0.3px}th,td{font-size:inherit}h1,h2{break-after:avoid;page-break-after:avoid}tr{break-inside:avoid;page-break-inside:avoid}thead{display:table-header-group}" +
      "@page{size:A4;margin:8mm}@media print{body{padding:0!important}}" +
      "@font-face{font-family:'Kalpurush';src:url('" + (KP_FONT_DATA || KP_FONT_URL) + "') format('truetype');font-weight:400;font-style:normal;font-display:block}";
  }
  function kpLogoSrc() { return KP_LOGO_DATA || new URL('logo.png', location.href).href; }
  // print dialog opens only after font AND images are fully loaded
  const KP_PRINT_SCRIPT = '<script>(function(){var d=false;function go(){if(d)return;d=true;window.print();}' +
    'function imgs(){return Promise.all([].map.call(document.images,function(i){return i.complete?1:new Promise(function(r){i.onload=i.onerror=r;});}));}' +
    'var f=document.fonts;if(f&&f.load){Promise.all([f.load("16px Kalpurush"),f.load("bold 16px Kalpurush")]).then(function(){return f.ready;}).then(imgs).then(go,go);setTimeout(go,6000);}else{setTimeout(go,1200);}})()<\/script>';
  function ensureKalpurush() {
    try {
      if (document.fonts && document.fonts.load) {
        return Promise.all([document.fonts.load('16px Kalpurush'), document.fonts.load('bold 16px Kalpurush')]).catch(function () {});
      }
    } catch (e) {}
    return Promise.resolve();
  }
  ensureKalpurush();
  function kpPrepareAssets() {
    try {
      fetch(KP_FONT_URL).then(function (r) { return r.blob(); }).then(function (b) {
        return new Promise(function (res) { const fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.readAsDataURL(b); });
      }).then(function (u) { KP_FONT_DATA = u; }).catch(function () {});
      loadImage('logo.png').then(function (img) {
        if (!img) return;
        const S = 300, c = document.createElement('canvas');
        c.width = S; c.height = S;
        const x = c.getContext('2d');
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.drawImage(downscaleImage(img, S), 0, 0, S, S);
        KP_LOGO_DATA = c.toDataURL('image/jpeg', 0.92);
      });
      loadImage('signature.png').then(function (img) {
        if (!img) return;
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        KP_SIG_DATA = c.toDataURL('image/png');
      });
    } catch (e) {}
  }

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ===== Security / PIN Lock =====
  const PIN_KEY = 'bondhu_sanchoy_pin_hash';
  const SESSION_KEY = 'bondhu_sanchoy_unlocked';

  function hashPin(pin) {
    pin = String(pin || '');
    let h = 5381;
    for (let i = 0; i < pin.length; i++) {
      h = ((h << 5) + h) + pin.charCodeAt(i);
      h = h | 0;
    }
    return 'bs' + Math.abs(h).toString(36) + '_' + pin.length;
  }

  function isPinSet() {
    return !!localStorage.getItem(PIN_KEY);
  }

  function verifyPin(pin) {
    const stored = localStorage.getItem(PIN_KEY);
    if (!stored) return false;
    return hashPin(pin) === stored;
  }

  function setPin(pin) {
    localStorage.setItem(PIN_KEY, hashPin(pin));
  }

  function isUnlocked() {
    try {
      return sessionStorage.getItem(SESSION_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function markUnlocked() {
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
  }

  function markLocked() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  function hideAppShell() {
    if ($('#header')) $('#header').classList.add('hidden');
    if ($('#main')) $('#main').classList.add('hidden');
    if ($('#bottomNav')) $('#bottomNav').classList.add('hidden');
    if ($('#sidebar')) $('#sidebar').classList.remove('open');
    if ($('#overlay')) $('#overlay').classList.remove('show');
  }

  function showAppShell() {
    if ($('#header')) $('#header').classList.remove('hidden');
    if ($('#main')) $('#main').classList.remove('hidden');
    if ($('#bottomNav')) $('#bottomNav').classList.remove('hidden');
  }

  function showLockScreen(mode) {
    // mode: 'login' | 'setup'
    const ls = $('#lockScreen');
    if (!ls) return;
    ls.classList.remove('hidden');
    hideAppShell();
    const isSetup = mode === 'setup' || !isPinSet();
    if ($('#lockSubtitle')) {
      $('#lockSubtitle').textContent = isSetup
        ? 'প্রথমবার — একটি সিকিউরিটি কোড সেট করুন'
        : 'সিকিউরিটি কোড দিয়ে প্রবেশ করুন';
    }
    if ($('#lockLabel')) {
      $('#lockLabel').textContent = isSetup ? 'নতুন সিকিউরিটি কোড (৪–৮ অঙ্ক)' : 'সিকিউরিটি কোড';
    }
    if ($('#lockConfirmGroup')) {
      $('#lockConfirmGroup').style.display = isSetup ? 'block' : 'none';
    }
    if ($('#lockSubmitBtn')) {
      $('#lockSubmitBtn').textContent = isSetup ? 'কোড সেট করুন' : 'প্রবেশ করুন';
    }
    if ($('#lockError')) {
      $('#lockError').style.display = 'none';
      $('#lockError').textContent = '';
    }
    if ($('#lockPinInput')) {
      $('#lockPinInput').value = '';
      setTimeout(function() { try { $('#lockPinInput').focus(); } catch (e) {} }, 200);
    }
    if ($('#lockPinConfirm')) $('#lockPinConfirm').value = '';
    ls.dataset.mode = isSetup ? 'setup' : 'login';
  }

  function hideLockScreen() {
    const ls = $('#lockScreen');
    if (ls) ls.classList.add('hidden');
  }

  function unlockApp() {
    markUnlocked();
    hideLockScreen();
    showAppShell();
    navigate(currentPage || 'dashboard');
    toast('স্বাগতম!');
  }

  function logoutApp() {
    if (!confirm('লগআউট করবেন? অ্যাপ লক হয়ে যাবে।')) return;
    markLocked();
    closeSidebar();
    closeModal();
    showLockScreen('login');
    toast('লগআউট হয়েছে');
  }

  function handleLockSubmit() {
    const mode = ($('#lockScreen') && $('#lockScreen').dataset.mode) || 'login';
    const pin = ($('#lockPinInput') && $('#lockPinInput').value.trim()) || '';
    const err = $('#lockError');
    function showErr(msg) {
      if (err) {
        err.textContent = msg;
        err.style.display = 'block';
      }
    }
    if (!/^\d{4,8}$/.test(pin)) {
      return showErr('কোড ৪ থেকে ৮ অঙ্কের হতে হবে');
    }
    if (mode === 'setup') {
      const conf = ($('#lockPinConfirm') && $('#lockPinConfirm').value.trim()) || '';
      if (pin !== conf) return showErr('দুইবারের কোড মিলছে না');
      setPin(pin);
      unlockApp();
      toast('সিকিউরিটি কোড সেট হয়েছে');
      return;
    }
    if (!verifyPin(pin)) {
      if ($('#lockPinInput')) $('#lockPinInput').value = '';
      return showErr('ভুল সিকিউরিটি কোড');
    }
    unlockApp();
  }

  function changePinFromSettings(e) {
    if (e) e.preventDefault();
    const cur = ($('#pinCurrent') && $('#pinCurrent').value.trim()) || '';
    const neu = ($('#pinNew') && $('#pinNew').value.trim()) || '';
    const conf = ($('#pinNewConfirm') && $('#pinNewConfirm').value.trim()) || '';
    if (!isPinSet()) {
      if (!/^\d{4,8}$/.test(neu)) return toast('নতুন কোড ৪–৮ অঙ্ক দিন');
      if (neu !== conf) return toast('নতুন কোড মিলছে না');
      setPin(neu);
      toast('সিকিউরিটি কোড সেট হয়েছে');
    } else {
      if (!verifyPin(cur)) return toast('বর্তমান কোড ভুল');
      if (!/^\d{4,8}$/.test(neu)) return toast('নতুন কোড ৪–৮ অঙ্ক দিন');
      if (neu !== conf) return toast('নতুন কোড মিলছে না');
      setPin(neu);
      toast('সিকিউরিটি কোড পরিবর্তন হয়েছে');
    }
    if ($('#pinCurrent')) $('#pinCurrent').value = '';
    if ($('#pinNew')) $('#pinNew').value = '';
    if ($('#pinNewConfirm')) $('#pinNewConfirm').value = '';
  }



  /** Authorized signature block for all receipts & reports */
  const SIG_KEY = 'bondhu_sanchoy_signature';

  function getSignatureSrc() {
    try {
      const custom = localStorage.getItem(SIG_KEY);
      if (custom) return custom;
    } catch (e) {}
    return 'signature.png';
  }

  function setCustomSignature(dataUrl) {
    if (dataUrl) localStorage.setItem(SIG_KEY, dataUrl);
    else localStorage.removeItem(SIG_KEY);
  }

  /** Authorized signature block for all receipts & reports */
  function authSignatureHtml(opts) {
    opts = opts || {};
    const align = opts.align || 'right';
    const imgH = opts.imgHeight || 52;
    const small = !!opts.small;
    const style = small
      ? 'text-align:' + align + ';margin-top:18px;font-size:14px'
      : 'text-align:' + align + ';margin-top:28px';
    const rawSig = getSignatureSrc();
    const src = (rawSig === 'signature.png' && KP_SIG_DATA) ? KP_SIG_DATA : rawSig;
    return '<div class="auth-sig" style="' + style + '">' +
      '<img src="' + src + '" alt="Signature" style="height:' + imgH + 'px;max-width:' + (small ? '120' : '180') +
      'px;object-fit:contain;display:block;margin:' + (align === 'right' ? '0 0 2px auto' : align === 'center' ? '0 auto 2px' : '0 0 2px 0') +
      '" onerror="this.style.display=\'none\'">' +
      '<div style="border-top:1px solid #333;padding-top:4px;font-size:' + (small ? '14px' : '0.95rem') +
      ';display:inline-block;min-width:' + (small ? '110px' : '150px') + ';text-align:center">' +
      'Authorized Signature<br>অনুমোদিত স্বাক্ষর</div></div>';
  }



  function printOrgHeaderHtml(size) {
    size = size || 72;
    return '<div style="text-align:center;margin-bottom:8px">' +
      '<img src="' + kpLogoSrc() + '" width="' + size + '" height="' + size + '" style="border-radius:50%;object-fit:cover;display:block;margin:0 auto 6px" onerror="this.style.display=\'none\'">' +
      '<strong style="font-size:1.1rem">' + escapeHtml(org.name || 'বন্ধু সঞ্চয় সমিতি') + '</strong><br>' +
      '<small>' + escapeHtml(org.address || '') + '</small></div>';
  }

  function formatMoney(n) {
    return (Number(n) || 0).toLocaleString('bn-BD') + ' ৳';
  }

  const BN_DIGITS = { '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪', '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯' };
  function toBnDigits(s) {
    return String(s == null ? '' : s).replace(/[0-9]/g, function(c) { return BN_DIGITS[c] || c; });
  }

  // তারিখ দেখানোর একমাত্র ফরম্যাট: বার, দিন-মাস-বছর  (যেমন: মঙ্গলবার, ২৫-০৮-২০২৬)
  function formatDate(d) {
    if (d == null || d === '') return '—';
    let dt;
    if (typeof d === 'string') {
      const s = d.trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
        const parts = s.slice(0, 10).split('-');
        dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      } else if (/^\d{2}-\d{2}-\d{4}/.test(s)) {
        const parts = s.slice(0, 10).split('-');
        dt = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
      } else {
        dt = new Date(s);
      }
    } else if (d instanceof Date) {
      dt = d;
    } else {
      dt = new Date(d);
    }
    if (isNaN(dt.getTime())) return toBnDigits(String(d));
    const weekdays = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = dt.getFullYear();
    return weekdays[dt.getDay()] + ', ' + toBnDigits(day) + '-' + toBnDigits(month) + '-' + toBnDigits(year);
  }

  // মাস-বছর (YYYY-MM) → বাংলা মাসের নাম + বছর
  function formatMonth(ym) {
    if (!ym) return '—';
    const s = String(ym).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(s)) return toBnDigits(s);
    const y = Number(s.slice(0, 4));
    const m = Number(s.slice(5, 7));
    const months = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
      'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
    if (m < 1 || m > 12) return toBnDigits(s);
    return months[m - 1] + ' ' + toBnDigits(y);
  }

  function formatYear(y) {
    if (y == null || y === '') return '—';
    return toBnDigits(String(y)) + ' সাল';
  }


  function isCreditType(type) {
    return type === 'deposit' || type === 'onetime';
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        data = {
          members: parsed.members || [],
          transactions: parsed.transactions || [],
          bankAccounts: parsed.bankAccounts || [],
          bankTransactions: parsed.bankTransactions || [],
          fdrs: parsed.fdrs || []
        };
      }
      // Migrate old v1 data if present (remove loan txs)
      const old = localStorage.getItem('bondhu_sanchoy_data_v1');
      if (old && data.members.length === 0) {
        const o = JSON.parse(old);
        data.members = o.members || [];
        data.transactions = (o.transactions || []).filter(t => t.type === 'deposit' || t.type === 'onetime' || t.type === 'withdraw');
        localStorage.removeItem('bondhu_sanchoy_data_v1');
        saveData();
      }
      const orgRaw = localStorage.getItem(ORG_KEY);
      if (orgRaw) org = JSON.parse(orgRaw);
    } catch (e) {
      console.error('Load error', e);
    }
  }

  function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorage.setItem(ORG_KEY, JSON.stringify(org));
    scheduleCloudPush();
    scheduleDrivePush();
  }

  function toast(msg, duration = 2500) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), duration);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }


  // ===== Firebase Cloud Sync =====
  const firebaseConfig = {
    apiKey: "AIzaSyBx5pDf5NraBv9HnMn-zwJ_IrTAV00xfbI",
    authDomain: "bondhu-79e93.firebaseapp.com",
    projectId: "bondhu-79e93",
    storageBucket: "bondhu-79e93.firebasestorage.app",
    messagingSenderId: "948064202352",
    appId: "1:948064202352:web:f4392bae75a41796b35eb5",
    measurementId: "G-P1HWVK2RWK"
  };

  const CLOUD_SYNC_KEY = 'bondhu_cloud_sync_on';
  const CLOUD_DOC = 'samiti/main';
  const CLOUD_META_KEY = 'bondhu_cloud_updated_at';

  let db = null;
  let cloudUnsub = null;
  let cloudPushTimer = null;
  let cloudApplying = false; // avoid echo loop when applying remote

  function isCloudSyncEnabled() {
    return localStorage.getItem(CLOUD_SYNC_KEY) === '1';
  }

  function setCloudSyncEnabled(on) {
    localStorage.setItem(CLOUD_SYNC_KEY, on ? '1' : '0');
  }

  function initFirebase() {
    try {
      if (typeof firebase === 'undefined') {
        console.warn('Firebase SDK not loaded');
        return false;
      }
      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      db = firebase.firestore();
      return true;
    } catch (e) {
      console.error('Firebase init', e);
      return false;
    }
  }

  function updateCloudStatus(msg) {
    const el = $('#cloudSyncStatus');
    if (el) el.textContent = msg;
  }

  function getLocalPayload() {
    return {
      data: {
        members: data.members,
        transactions: data.transactions,
        bankAccounts: data.bankAccounts,
        bankTransactions: data.bankTransactions,
        fdrs: data.fdrs
      },
      org: org,
      updatedAt: Date.now()
    };
  }

  function applyRemotePayload(payload) {
    if (!payload || !payload.data) return;
    cloudApplying = true;
    try {
      data = {
        members: payload.data.members || [],
        transactions: payload.data.transactions || [],
        bankAccounts: payload.data.bankAccounts || [],
        bankTransactions: payload.data.bankTransactions || [],
        fdrs: payload.data.fdrs || []
      };
      if (payload.org) org = payload.org;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      localStorage.setItem(ORG_KEY, JSON.stringify(org));
      if (payload.updatedAt) {
        localStorage.setItem(CLOUD_META_KEY, String(payload.updatedAt));
      }
      // refresh UI if unlocked
      try {
        if (typeof renderDashboard === 'function') renderDashboard();
        if (typeof renderMembers === 'function') renderMembers();
      } catch (e) {}
    } finally {
      cloudApplying = false;
    }
  }

  async function cloudPush(manual) {
    if (!isCloudSyncEnabled() && !manual) return;
    if (!db && !initFirebase()) {
      if (manual) toast('Firebase লোড হয়নি');
      return;
    }
    if (!navigator.onLine) {
      if (manual) toast('ইন্টারনেট নেই');
      updateCloudStatus('অফলাইন — পরে সিঙ্ক হবে');
      return;
    }
    try {
      updateCloudStatus('আপলোড হচ্ছে...');
      const payload = getLocalPayload();
      await db.doc(CLOUD_DOC).set(payload, { merge: false });
      localStorage.setItem(CLOUD_META_KEY, String(payload.updatedAt));
      const t = new Date(payload.updatedAt);
      updateCloudStatus('সিঙ্ক OK · ' + t.toLocaleString('bn-BD'));
      if (manual) toast('ক্লাউডে আপলোড হয়েছে');
    } catch (e) {
      console.error('cloudPush', e);
      updateCloudStatus('আপলোড ব্যর্থ: ' + (e.message || e));
      if (manual) toast('আপলোড ব্যর্থ — Firestore চালু আছে কি?');
    }
  }

  async function cloudPull(manual) {
    if (!db && !initFirebase()) {
      if (manual) toast('Firebase লোড হয়নি');
      return;
    }
    if (!navigator.onLine) {
      if (manual) toast('ইন্টারনেট নেই');
      return;
    }
    try {
      updateCloudStatus('ডাউনলোড হচ্ছে...');
      const snap = await db.doc(CLOUD_DOC).get();
      if (!snap.exists) {
        updateCloudStatus('ক্লাউডে এখনো ডেটা নেই — আগে আপলোড করুন');
        if (manual) toast('ক্লাউড খালি — আগে আপলোড করুন');
        return;
      }
      const payload = snap.data();
      applyRemotePayload(payload);
      updateCloudStatus('ক্লাউড থেকে নেওয়া হয়েছে · ' + new Date(payload.updatedAt || Date.now()).toLocaleString('bn-BD'));
      if (manual) toast('ক্লাউড ডেটা লোড হয়েছে');
      // re-render current page
      const page = (location.hash || '#dashboard').slice(1) || 'dashboard';
      if (typeof navigate === 'function') navigate(page);
    } catch (e) {
      console.error('cloudPull', e);
      updateCloudStatus('ডাউনলোড ব্যর্থ: ' + (e.message || e));
      if (manual) toast('ডাউনলোড ব্যর্থ');
    }
  }

  function scheduleCloudPush() {
    if (cloudApplying) return;
    if (!isCloudSyncEnabled()) return;
    if (cloudPushTimer) clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(function() {
      cloudPush(false);
    }, 1200);
  }

  function startCloudListener() {
    if (cloudUnsub) {
      cloudUnsub();
      cloudUnsub = null;
    }
    if (!isCloudSyncEnabled()) return;
    if (!db && !initFirebase()) return;
    try {
      cloudUnsub = db.doc(CLOUD_DOC).onSnapshot(function(snap) {
        if (!snap.exists) return;
        const payload = snap.data();
        const remoteAt = Number(payload.updatedAt) || 0;
        const localAt = Number(localStorage.getItem(CLOUD_META_KEY) || 0);
        if (remoteAt > localAt) {
          applyRemotePayload(payload);
          updateCloudStatus('রিমোট আপডেট · ' + new Date(remoteAt).toLocaleString('bn-BD'));
          toast('অন্য ডিভাইস থেকে ডেটা আপডেট হয়েছে');
          const page = (location.hash || '#dashboard').slice(1) || 'dashboard';
          if (typeof navigate === 'function') navigate(page);
        }
      }, function(err) {
        console.error('cloud listener', err);
        updateCloudStatus('লিসেনার সমস্যা: ' + (err.message || err));
      });
      updateCloudStatus('রিয়েল-টাইম সিঙ্ক চালু');
    } catch (e) {
      console.error(e);
    }
  }

  function stopCloudListener() {
    if (cloudUnsub) {
      cloudUnsub();
      cloudUnsub = null;
    }
  }

  function initCloudSyncUI() {
    const toggle = $('#cloudSyncToggle');
    if (toggle) {
      toggle.checked = isCloudSyncEnabled();
      toggle.addEventListener('change', function() {
        setCloudSyncEnabled(toggle.checked);
        if (toggle.checked) {
          initFirebase();
          cloudPull(false).then(function() {
            startCloudListener();
            cloudPush(false);
          });
          toast('ক্লাউড সিঙ্ক চালু');
        } else {
          stopCloudListener();
          updateCloudStatus('সিঙ্ক বন্ধ আছে');
          toast('ক্লাউড সিঙ্ক বন্ধ');
        }
      });
    }
    $('#cloudPushBtn')?.addEventListener('click', function() { cloudPush(true); });
    $('#cloudPullBtn')?.addEventListener('click', function() { cloudPull(true); });

    if (isCloudSyncEnabled()) {
      initFirebase();
      cloudPull(false).then(function() { startCloudListener(); });
    } else {
      updateCloudStatus('সিঙ্ক বন্ধ আছে');
    }
  }


  // ===== Google Drive Backup / Restore =====
  // Google Identity Services (token flow) + Drive API v3, scope: drive.file
  // (শুধু এই অ্যাপের তৈরি ফাইল দেখতে পারে — ড্রাইভের অন্য ফাইলে প্রবেশাধিকার নেই)
  const GDRIVE_CLIENT_ID_DEFAULT = ''; // চাইলে এখানে OAuth Client ID বসিয়ে দিতে পারেন
  const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const GDRIVE_FILE_NAME = 'bondhu-sanchoy-backup.json';
  const GD = {
    client: 'bondhu_gdrive_client_id',
    auto: 'bondhu_gdrive_auto',
    conn: 'bondhu_gdrive_connected',
    token: 'bondhu_gdrive_token',
    fileId: 'bondhu_gdrive_file_id',
    lastMod: 'bondhu_gdrive_last_mod',
    lastAt: 'bondhu_gdrive_last_at',
    pending: 'bondhu_gdrive_pending',
    conflict: 'bondhu_gdrive_conflict'
  };

  let gdTokenClient = null;
  let gdClientForToken = '';
  let gdToken = null;
  let gdTokenExp = 0;
  let gdWaiter = null;
  let gdTimer = null;
  let gdBusy = false;
  let gdDirty = false;
  let gdGisPromise = null;
  let gdClickArmed = false;

  function gdClientId() {
    return (localStorage.getItem(GD.client) || GDRIVE_CLIENT_ID_DEFAULT || '').trim();
  }
  function gdIsConnected() { return localStorage.getItem(GD.conn) === '1'; }
  function gdIsAuto() { return localStorage.getItem(GD.auto) === '1'; }
  function gdTokenValid() { return !!gdToken && Date.now() < gdTokenExp - 60000; }
  function gdFmt(iso) {
    try { return new Date(iso).toLocaleString('bn-BD'); } catch (e) { return String(iso || ''); }
  }

  function gdLoadStoredToken() {
    try {
      const raw = localStorage.getItem(GD.token);
      if (!raw) return;
      const t = JSON.parse(raw);
      if (t && t.token && t.exp && Date.now() < t.exp - 60000) {
        gdToken = t.token;
        gdTokenExp = t.exp;
      } else {
        localStorage.removeItem(GD.token);
      }
    } catch (e) {}
  }

  function gdClearToken() {
    gdToken = null;
    gdTokenExp = 0;
    try { localStorage.removeItem(GD.token); } catch (e) {}
  }

  function gdSetStatus(msg) {
    const el = $('#gdStatus');
    if (el) el.textContent = msg;
  }

  function gdUpdateUI() {
    const connected = gdIsConnected();
    const hasId = !!gdClientId();
    const show = function (sel, on) { const el = $(sel); if (el) el.style.display = on ? '' : 'none'; };
    show('#gdConnectBtn', !connected);
    show('#gdBackupBtn', connected);
    show('#gdRestoreBtn', connected);
    show('#gdDisconnectBtn', connected);
    const auto = $('#gdAutoToggle');
    if (auto) { auto.checked = gdIsAuto(); auto.disabled = !connected; }
    const idInput = $('#gdClientId');
    if (idInput && document.activeElement !== idInput) idInput.value = localStorage.getItem(GD.client) || GDRIVE_CLIENT_ID_DEFAULT || '';

    let msg;
    if (!hasId) {
      msg = 'Client ID সেট করা হয়নি — নিচের "প্রথমবার সেটআপ" অংশ দেখুন।';
    } else if (!connected) {
      msg = 'Google Drive সংযুক্ত নয়।';
    } else if (localStorage.getItem(GD.conflict) === '1') {
      msg = '⚠ Drive-এ অন্য ডিভাইসের নতুন backup আছে — অটো আপডেট থামানো হয়েছে। "Drive থেকে Restore" বা "Drive-এ Backup" (ওভাররাইট নিশ্চিত করে) বেছে নিন।';
    } else if (localStorage.getItem(GD.pending) === '1') {
      msg = '⏳ Drive backup বাকি আছে — অ্যাপে যেকোনো জায়গায় একবার ট্যাপ করলে Google অনুমতি নবায়ন হয়ে আপলোড হবে।';
    } else {
      const last = localStorage.getItem(GD.lastAt);
      msg = '✓ সংযুক্ত' + (gdIsAuto() ? ' · অটো আপডেট চালু' : ' · অটো আপডেট বন্ধ') +
        (last ? ' · সর্বশেষ backup: ' + gdFmt(last) : ' · এখনো backup হয়নি');
    }
    gdSetStatus(msg);
  }

  function gdLoadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gdGisPromise) return gdGisPromise;
    gdGisPromise = new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { gdGisPromise = null; reject(new Error('gis_load_failed')); };
      document.head.appendChild(s);
    });
    return gdGisPromise;
  }

  function gdEnsureTokenClient() {
    const id = gdClientId();
    if (gdTokenClient && gdClientForToken === id) return gdTokenClient;
    gdClientForToken = id;
    gdTokenClient = google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: GDRIVE_SCOPE,
      callback: function (resp) {
        const w = gdWaiter;
        gdWaiter = null;
        if (!w) return;
        if (!resp || resp.error || !resp.access_token) {
          w.reject(new Error((resp && resp.error) || 'auth_failed'));
          return;
        }
        gdToken = resp.access_token;
        gdTokenExp = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
        try { localStorage.setItem(GD.token, JSON.stringify({ token: gdToken, exp: gdTokenExp })); } catch (e) {}
        w.resolve(gdToken);
      },
      error_callback: function (err) {
        const w = gdWaiter;
        gdWaiter = null;
        if (w) w.reject(new Error((err && err.type) || 'popup_error'));
      }
    });
    return gdTokenClient;
  }

  // interactive=false হলে পপআপ খোলার চেষ্টা করা হয় না (ব্রাউজার ব্লক করে) — শুধু বৈধ টোকেন থাকলে চলে
  function gdGetToken(interactive) {
    if (gdTokenValid()) return Promise.resolve(gdToken);
    if (!gdClientId()) return Promise.reject(new Error('no_client'));
    if (!interactive) return Promise.reject(new Error('need_auth'));
    return gdLoadGis().then(function () {
      return new Promise(function (resolve, reject) {
        if (gdWaiter) { try { gdWaiter.reject(new Error('superseded')); } catch (e) {} }
        let waiter = null;
        const timer = setTimeout(function () {
          if (gdWaiter === waiter) gdWaiter = null;
          reject(new Error('auth_timeout'));
        }, 120000);
        waiter = {
          resolve: function (v) { clearTimeout(timer); resolve(v); },
          reject: function (e) { clearTimeout(timer); reject(e); }
        };
        gdWaiter = waiter;
        try {
          gdEnsureTokenClient().requestAccessToken({ prompt: '' });
        } catch (e) {
          gdWaiter = null;
          clearTimeout(timer);
          reject(e);
        }
      });
    });
  }

  async function gdReq(token, url, init) {
    init = init || {};
    init.headers = Object.assign({ Authorization: 'Bearer ' + token }, init.headers || {});
    init.cache = 'no-store';
    const r = await fetch(url, init);
    if (r.status === 401) {
      gdClearToken();
      const e = new Error('auth');
      e.status = 401;
      throw e;
    }
    if (!r.ok) {
      let msg = '';
      try { const j = await r.json(); msg = (j.error && j.error.message) || ''; } catch (e) {}
      const err = new Error(msg || ('HTTP ' + r.status));
      err.status = r.status;
      throw err;
    }
    return r;
  }

  async function gdWithToken(interactive, fn) {
    let token = await gdGetToken(interactive);
    try {
      return await fn(token);
    } catch (e) {
      if (e && e.status === 401) {
        token = await gdGetToken(interactive);
        return await fn(token);
      }
      throw e;
    }
  }

  const GD_API = 'https://www.googleapis.com/drive/v3/files';
  const GD_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

  async function gdFindFile(token) {
    const q = "name='" + GDRIVE_FILE_NAME + "' and trashed=false";
    const url = GD_API + '?q=' + encodeURIComponent(q) +
      '&fields=' + encodeURIComponent('files(id,name,modifiedTime)') +
      '&orderBy=' + encodeURIComponent('modifiedTime desc') + '&pageSize=5&spaces=drive';
    const r = await gdReq(token, url);
    const j = await r.json();
    return (j.files && j.files[0]) || null;
  }

  // সংরক্ষিত id আগে দেখে, না পেলে নাম দিয়ে খোঁজে
  async function gdResolveFile(token) {
    const id = localStorage.getItem(GD.fileId);
    if (id) {
      try {
        const r = await gdReq(token, GD_API + '/' + encodeURIComponent(id) + '?fields=' + encodeURIComponent('id,modifiedTime,trashed'));
        const j = await r.json();
        if (j && !j.trashed) return { id: j.id, modifiedTime: j.modifiedTime };
      } catch (e) {
        if (!e || e.status !== 404) throw e;
      }
      localStorage.removeItem(GD.fileId);
    }
    const f = await gdFindFile(token);
    if (f) localStorage.setItem(GD.fileId, f.id);
    return f ? { id: f.id, modifiedTime: f.modifiedTime } : null;
  }

  async function gdPatchFile(token, id, json) {
    const r = await gdReq(token, GD_UPLOAD + '/' + encodeURIComponent(id) + '?uploadType=media&fields=' + encodeURIComponent('id,modifiedTime'), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: json
    });
    return await r.json();
  }

  async function gdCreateFile(token, json) {
    const boundary = 'bs_' + Math.random().toString(36).slice(2);
    const meta = JSON.stringify({
      name: GDRIVE_FILE_NAME,
      mimeType: 'application/json',
      description: 'বন্ধু সঞ্চয় সমিতি — অটো backup'
    });
    const body =
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n' +
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + json + '\r\n' +
      '--' + boundary + '--';
    const r = await gdReq(token, GD_UPLOAD + '?uploadType=multipart&fields=' + encodeURIComponent('id,modifiedTime'), {
      method: 'POST',
      headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
      body: body
    });
    return await r.json();
  }

  // force=false হলে: Drive-এর ফাইল এই ডিভাইসের শেষ জানা অবস্থার চেয়ে নতুন হলে ওভাররাইট করে না (conflict)
  async function gdUploadJson(token, json, force) {
    const remote = await gdResolveFile(token);
    let res;
    if (remote) {
      const last = localStorage.getItem(GD.lastMod) || '';
      if (!force && (!last || remote.modifiedTime > last)) {
        const e = new Error('conflict');
        e.code = 'conflict';
        e.remote = remote;
        throw e;
      }
      res = await gdPatchFile(token, remote.id, json);
    } else {
      res = await gdCreateFile(token, json);
    }
    localStorage.setItem(GD.fileId, res.id);
    localStorage.setItem(GD.lastMod, res.modifiedTime || new Date().toISOString());
    localStorage.setItem(GD.lastAt, new Date().toISOString());
    return res;
  }

  function gdErrorMessage(e) {
    const m = (e && e.message) || '';
    if (m === 'no_client') return 'Client ID সেট করা নেই';
    if (m === 'need_auth') return 'Google অনুমতি নবায়ন দরকার';
    if (m === 'offline') return 'ইন্টারনেট নেই';
    if (m === 'gis_load_failed') return 'Google লগইন স্ক্রিপ্ট লোড হয়নি (ইন্টারনেট দেখুন)';
    if (m === 'popup_closed') return 'Google উইন্ডো বন্ধ করা হয়েছে';
    if (m === 'popup_failed_to_open') return 'Google পপআপ খুলতে পারেনি — পপআপ অনুমতি দিন';
    if (m === 'access_denied') return 'অনুমতি দেওয়া হয়নি';
    if (e && e.status === 403) return 'Drive API বন্ধ বা অনুমতি নেই — Google Cloud-এ Drive API চালু করুন (' + m + ')';
    return m || 'অজানা ত্রুটি';
  }

  function gdIsAuthIssue(e) {
    const m = (e && e.message) || '';
    return m === 'need_auth' || m === 'auth' || (e && e.status === 401);
  }

  function gdArmClickRetry() {
    if (gdClickArmed) return;
    gdClickArmed = true;
    gdLoadGis().catch(function () {});
    document.addEventListener('click', function handler() {
      document.removeEventListener('click', handler, true);
      gdClickArmed = false;
      if (localStorage.getItem(GD.pending) === '1' && gdIsConnected() && gdIsAuto()) {
        gdRunBackup(false, true);
      }
    }, true);
  }

  function gdCounts(payload) {
    const c = payload.counts;
    return c.members + c.transactions + c.bankAccounts + c.bankTransactions + c.fdrs;
  }

  async function gdRunBackup(manual, interactive) {
    if (gdBusy) { gdDirty = true; return; }
    gdBusy = true;
    gdDirty = false; // এই রান চলাকালীন নতুন সেভ হলে আবার true হবে
    let retryLater = false;
    try {
      const payload = buildBackupPayload();
      if (gdCounts(payload) === 0) {
        // খালি ডেটা দিয়ে Drive-এর ভালো backup মুছে ফেলা যাবে না
        if (!manual) return;
        if (!confirm('ডেটাবেস খালি। খালি backup Drive-এ পাঠালে আগের backup বদলে যেতে পারে। তবুও চালাবেন?')) return;
      }
      const json = JSON.stringify(payload);
      try {
        const v = JSON.parse(json);
        if (!v.data || v.counts.members !== v.data.members.length) throw new Error('verify');
      } catch (e) {
        if (manual) toast('Backup তৈরিতে সমস্যা — Drive-এ পাঠানো হয়নি');
        return;
      }
      if (!navigator.onLine) throw new Error('offline');
      gdSetStatus('Drive-এ আপলোড হচ্ছে...');

      let forceNext = false;
      let res = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await gdWithToken(!!(manual || interactive), function (token) {
            return gdUploadJson(token, json, forceNext);
          });
          break;
        } catch (e) {
          if (e && e.code === 'conflict' && manual && !forceNext) {
            const ok = confirm(
              'Drive-এ থাকা backup (' + gdFmt(e.remote.modifiedTime) + ') এই ডিভাইসের শেষ সিঙ্কের পরে বদলেছে — অন্য ডিভাইস থেকে হতে পারে।\n\n' +
              'ওভাররাইট করলে সেই নতুন ডেটা হারাতে পারে।\n\nতবুও এই ডিভাইসের ডেটা দিয়ে ওভাররাইট করবেন?\n(না চাপলে "Drive থেকে Restore" ব্যবহার করুন)'
            );
            if (!ok) { gdUpdateUI(); return; }
            forceNext = true;
            continue;
          }
          throw e;
        }
      }
      if (!res) return;
      localStorage.removeItem(GD.pending);
      localStorage.removeItem(GD.conflict);
      gdUpdateUI();
      if (manual) toast('Google Drive-এ backup হয়েছে (' + payload.counts.members + ' সদস্য, ' + payload.counts.transactions + ' লেনদেন)');
    } catch (e) {
      console.error('Drive backup', e);
      if (e && e.code === 'conflict') {
        localStorage.setItem(GD.conflict, '1');
        localStorage.removeItem(GD.pending);
        gdUpdateUI();
        toast('Drive-এ নতুন backup আছে — অটো আপডেট থামানো হয়েছে', 4500);
      } else if (manual) {
        gdUpdateUI();
        toast('Drive backup ব্যর্থ: ' + gdErrorMessage(e), 4500);
      } else {
        localStorage.setItem(GD.pending, '1');
        gdUpdateUI();
        if (gdIsAuthIssue(e)) retryLater = true;
        else if (e && e.message !== 'no_client') gdSetStatus('Drive backup ব্যর্থ: ' + gdErrorMessage(e) + ' — পরে আবার চেষ্টা হবে');
      }
    } finally {
      gdBusy = false;
      if (retryLater) gdArmClickRetry();
      if (gdDirty && localStorage.getItem(GD.conflict) !== '1') scheduleDrivePush();
    }
  }

  function scheduleDrivePush() {
    if (!gdIsConnected() || !gdIsAuto()) return;
    if (localStorage.getItem(GD.conflict) === '1') return;
    gdDirty = true;
    if (gdTimer) clearTimeout(gdTimer);
    gdTimer = setTimeout(function () { gdRunBackup(false, false); }, 4000);
  }

  async function gdConnect() {
    if (!gdClientId()) {
      const d = $('#gdSetup');
      if (d) { d.open = true; try { d.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
      toast('আগে Client ID সেট করুন (প্রথমবার সেটআপ)');
      return;
    }
    if (!navigator.onLine) return toast('ইন্টারনেট নেই');
    try {
      await gdGetToken(true);
      localStorage.setItem(GD.conn, '1');
      if (localStorage.getItem(GD.auto) === null) localStorage.setItem(GD.auto, '1');
      localStorage.removeItem(GD.conflict);
      gdUpdateUI();
      const remote = await gdWithToken(true, function (t) { return gdResolveFile(t); });
      if (remote) {
        gdSetStatus('✓ সংযুক্ত — Drive-এ আগের backup আছে (' + gdFmt(remote.modifiedTime) + '). ডেটা মিলিয়ে "Drive থেকে Restore" বা "Drive-এ Backup" বেছে নিন।');
        toast('Drive সংযুক্ত — আগের backup পাওয়া গেছে', 4500);
      } else {
        toast('Google Drive সংযুক্ত হয়েছে');
        gdRunBackup(false, true);
      }
    } catch (e) {
      console.error('Drive connect', e);
      toast('সংযোগ ব্যর্থ: ' + gdErrorMessage(e), 4500);
      gdUpdateUI();
    }
  }

  function gdDisconnect() {
    if (!confirm('Google Drive সংযোগ বিচ্ছিন্ন করবেন? Drive-এ থাকা backup ফাইল মুছবে না।')) return;
    try {
      if (gdToken && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(gdToken, function () {});
    } catch (e) {}
    gdClearToken();
    [GD.conn, GD.auto, GD.fileId, GD.lastMod, GD.pending, GD.conflict].forEach(function (k) { localStorage.removeItem(k); });
    gdUpdateUI();
    toast('Google Drive সংযোগ বিচ্ছিন্ন');
  }

  async function gdRestoreFromDrive() {
    if (!navigator.onLine) return toast('ইন্টারনেট নেই');
    try {
      toast('Drive থেকে backup খোঁজা হচ্ছে...');
      const res = await gdWithToken(true, async function (token) {
        const f = await gdFindFile(token);
        if (!f) return null;
        const r = await gdReq(token, GD_API + '/' + encodeURIComponent(f.id) + '?alt=media');
        return { file: f, text: await r.text() };
      });
      if (!res) return toast('Drive-এ কোনো backup পাওয়া যায়নি');
      let parsed;
      try { parsed = JSON.parse(res.text); } catch (e) { return toast('Drive-এর backup ফাইল পড়া যায়নি'); }
      const validated = validateBackup(parsed);
      if (!validated.ok) return toast('Drive backup অবৈধ: ' + validated.error, 4500);
      localStorage.setItem(GD.fileId, res.file.id);
      // Restore নিশ্চিত হলে এই ডিভাইস Drive-এর সর্বশেষ অবস্থার সাথে মিলে যাবে (lastMod আপডেট হয়)
      showRestorePreview(validated, 'Google Drive · ' + gdFmt(res.file.modifiedTime), res.file.modifiedTime);
    } catch (e) {
      console.error('Drive restore', e);
      toast('Drive restore ব্যর্থ: ' + gdErrorMessage(e), 4500);
    }
  }

  function initDriveUI() {
    gdLoadStoredToken();
    $('#gdConnectBtn')?.addEventListener('click', gdConnect);
    $('#gdBackupBtn')?.addEventListener('click', function () { gdRunBackup(true, true); });
    $('#gdRestoreBtn')?.addEventListener('click', gdRestoreFromDrive);
    $('#gdDisconnectBtn')?.addEventListener('click', gdDisconnect);
    $('#gdAutoToggle')?.addEventListener('change', function (ev) {
      localStorage.setItem(GD.auto, ev.target.checked ? '1' : '0');
      if (ev.target.checked) scheduleDrivePush();
      gdUpdateUI();
    });
    $('#gdSaveClientBtn')?.addEventListener('click', function () {
      const v = (($('#gdClientId') || {}).value || '').trim();
      if (v && !/\.apps\.googleusercontent\.com$/.test(v)) {
        return toast('Client ID সঠিক নয় — শেষে .apps.googleusercontent.com থাকতে হবে', 4000);
      }
      if (v) localStorage.setItem(GD.client, v); else localStorage.removeItem(GD.client);
      gdTokenClient = null;
      gdClearToken();
      gdUpdateUI();
      toast(v ? 'Client ID সংরক্ষিত' : 'Client ID মুছে ফেলা হয়েছে');
    });

    window.addEventListener('online', function () {
      if (localStorage.getItem(GD.pending) === '1' && gdIsConnected() && gdIsAuto()) gdRunBackup(false, false);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && localStorage.getItem(GD.pending) === '1' && gdIsConnected() && gdIsAuto()) {
        gdRunBackup(false, false);
      }
    });

    gdUpdateUI();
    if (gdIsConnected() && gdIsAuto() && localStorage.getItem(GD.pending) === '1') {
      setTimeout(function () { gdRunBackup(false, false); }, 3000);
    }
  }

  // ===== Member Savings =====
  function getMemberSavings(memberId) {
    const m = data.members.find(x => x.id === memberId);
    const opening = Number(m && m.previousBalance) || 0;
    return opening + data.transactions
      .filter(t => t.memberId === memberId)
      .reduce((sum, t) => {
        if (isCreditType(t.type)) return sum + t.amount;
        if (t.type === 'withdraw') return sum - t.amount;
        return sum;
      }, 0);
  }

  /** নির্দিষ্ট তারিখ পর্যন্ত (inclusive) সদস্যের মোট সঞ্চয় */
  function getMemberSavingsAsOf(memberId, asOfDate) {
    const m = data.members.find(x => x.id === memberId);
    let bal = Number(m && m.previousBalance) || 0;
    data.transactions
      .filter(function(t) {
        return t.memberId === memberId && t.date && (!asOfDate || t.date <= asOfDate);
      })
      .forEach(function(t) {
        if (isCreditType(t.type)) bal += Number(t.amount) || 0;
        else if (t.type === 'withdraw') bal -= Number(t.amount) || 0;
      });
    return bal;
  }

  /**
   * মিনি স্টেটমেন্টের স্থিতি (বছর Y এর শুরুতে)
   * - কিস্তি/এককালীন: যে বছরের জন্য জমা, সেই বছর ধরে হিসাব (তারিখ নয়)
   * - তাই বিগত বছরের বকেয়া এই বছর জমা দিলেও Y সালের স্থিতিতে যোগ হয়
   * - উত্তোলন ও তারিখ-ভিত্তিক জমা: তারিখ অনুযায়ী
   */
  function getMemberYearEndBalance(memberId, year) {
    const y = normalizeYearStr(year);
    const yNum = parseInt(y, 10);
    if (!yNum || yNum < 2001) {
      return Number((data.members.find(function(x) { return x.id === memberId; }) || {}).previousBalance) || 0;
    }
    const cutoff = (yNum - 1) + '-12-31';
    const yearStart = y + '-01';
    const m = data.members.find(function(x) { return x.id === memberId; });
    let bal = Number(m && m.previousBalance) || 0;

    data.transactions.filter(function(t) { return t.memberId === memberId; }).forEach(function(t) {
      const amt = Number(t.amount) || 0;
      if (!amt) return;

      if (t.type === 'withdraw') {
        if (t.date && String(t.date).slice(0, 10) <= cutoff) bal -= amt;
        return;
      }

      if (t.type === 'onetime') {
        const oy = normalizeYearStr(t.onetimeYear);
        if (oy && oy.length === 4) {
          if (parseInt(oy, 10) < yNum) bal += amt;
        } else if (t.date && String(t.date).slice(0, 10) <= cutoff) {
          bal += amt;
        }
        return;
      }

      if (t.type === 'deposit') {
        if (t.installmentFrom || t.installmentTo || t.installmentMonth) {
          const set = new Set();
          expandMonthRange(
            t.installmentFrom || t.installmentMonth,
            t.installmentTo || t.installmentFrom || t.installmentMonth,
            set
          );
          const all = Array.from(set);
          if (!all.length) {
            if (t.date && String(t.date).slice(0, 10) <= cutoff) bal += amt;
            return;
          }
          let prevCount = 0;
          all.forEach(function(ym) {
            if (String(ym) < yearStart) prevCount++;
          });
          if (prevCount > 0) bal += amt * (prevCount / all.length);
        } else if (t.date && String(t.date).slice(0, 10) <= cutoff) {
          bal += amt;
        }
      }
    });
    return bal;
  }

  function nextReceiptNo() {
    const nums = data.transactions.map(t => {
      const n = parseInt(String(t.receiptNo || '').replace(/\D/g, ''), 10);
      return isNaN(n) ? 0 : n;
    });
    const max = nums.length ? Math.max(...nums) : 0;
    return 'R-' + String(max + 1).padStart(5, '0');
  }

  // Amount in Bengali words (Taka)
  function amountInWordsBn(num) {
    num = Math.floor(Number(num) || 0);
    if (num === 0) return 'শূন্য টাকা';
    const ones = ['', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়', 'দশ',
      'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোল', 'সতেরো', 'আঠারো', 'উনিশ'];
    const tens = ['', '', 'বিশ', 'ত্রিশ', 'চল্লিশ', 'পঞ্চাশ', 'ষাট', 'সত্তর', 'আশি', 'নব্বই'];
    const specials = {20:'বিশ',21:'একুশ',22:'বাইশ',23:'তেইশ',24:'চব্বিশ',25:'পঁচিশ',26:'ছাব্বিশ',27:'সাতাশ',28:'আটাশ',29:'উনত্রিশ',
      30:'ত্রিশ',31:'একত্রিশ',32:'বত্রিশ',33:'তেত্রিশ',34:'চৌত্রিশ',35:'পঁয়ত্রিশ',36:'ছত্রিশ',37:'সাঁইত্রিশ',38:'আটত্রিশ',39:'উনচল্লিশ',
      40:'চল্লিশ',41:'একচল্লিশ',42:'বিয়াল্লিশ',43:'তেতাল্লিশ',44:'চুয়াল্লিশ',45:'পঁয়তাল্লিশ',46:'ছেচল্লিশ',47:'সাতচল্লিশ',48:'আটচল্লিশ',49:'উনপঞ্চাশ',
      50:'পঞ্চাশ',51:'একান্ন',52:'বাহান্ন',53:'তিপ্পান্ন',54:'চুয়ান্ন',55:'পঞ্চান্ন',56:'ছাপ্পান্ন',57:'সাতান্ন',58:'আটান্ন',59:'উনষাট',
      60:'ষাট',61:'একষট্টি',62:'বাষট্টি',63:'তেষট্টি',64:'চৌষট্টি',65:'পঁয়ষট্টি',66:'ছেষট্টি',67:'সাতষট্টি',68:'আটষট্টি',69:'উনসত্তর',
      70:'সত্তর',71:'একাত্তর',72:'বাহাত্তর',73:'তিয়াত্তর',74:'চুয়াত্তর',75:'পঁচাত্তর',76:'ছিয়াত্তর',77:'সাতাত্তর',78:'আটাত্তর',79:'উনআশি',
      80:'আশি',81:'একাশি',82:'বিরাশি',83:'তিরাশি',84:'চুরাশি',85:'পঁচাশি',86:'ছিয়াশি',87:'সাতাশি',88:'আটাশি',89:'উননব্বই',
      90:'নব্বই',91:'একানব্বই',92:'বিরানব্বই',93:'তিরানব্বই',94:'চুরানব্বই',95:'পঁচানব্বই',96:'ছিয়ানব্বই',97:'সাতানব্বই',98:'আটানব্বই',99:'নিরানব্বই'};
    function under100(n) {
      if (n < 20) return ones[n];
      if (specials[n]) return specials[n];
      return tens[Math.floor(n/10)] + (n%10 ? ' ' + ones[n%10] : '');
    }
    function under1000(n) {
      if (n < 100) return under100(n);
      const h = Math.floor(n/100), r = n%100;
      return ones[h] + ' শত' + (r ? ' ' + under100(r) : '');
    }
    let result = '';
    const crore = Math.floor(num / 10000000);
    num %= 10000000;
    const lakh = Math.floor(num / 100000);
    num %= 100000;
    const thousand = Math.floor(num / 1000);
    num %= 1000;
    if (crore) result += under1000(crore) + ' কোটি ';
    if (lakh) result += under1000(lakh) + ' লাখ ';
    if (thousand) result += under1000(thousand) + ' হাজার ';
    if (num) result += under1000(num);
    return result.trim() + ' টাকা মাত্র';
  }

  function expandMonthRange(fromYm, toYm, intoSet) {
    if (!fromYm) return;
    toYm = toYm || fromYm;
    let y = parseInt(String(fromYm).slice(0, 4), 10);
    let mo = parseInt(String(fromYm).slice(5, 7), 10);
    const endY = parseInt(String(toYm).slice(0, 4), 10);
    const endMo = parseInt(String(toYm).slice(5, 7), 10);
    if (isNaN(y) || isNaN(mo) || isNaN(endY) || isNaN(endMo)) return;
    let guard = 0;
    while (guard < 240 && (y < endY || (y === endY && mo <= endMo))) {
      intoSet.add(y + '-' + String(mo).padStart(2, '0'));
      mo += 1;
      if (mo > 12) { mo = 1; y += 1; }
      guard++;
    }
  }

  function prevMonthYm(ym) {
    let y = parseInt(ym.slice(0, 4), 10);
    let m = parseInt(ym.slice(5, 7), 10) - 1;
    if (m < 1) { m = 12; y -= 1; }
    return y + '-' + String(m).padStart(2, '0');
  }

  function nextMonthYm(ym) {
    let y = parseInt(ym.slice(0, 4), 10);
    let m = parseInt(ym.slice(5, 7), 10) + 1;
    if (m > 12) { m = 1; y += 1; }
    return y + '-' + String(m).padStart(2, '0');
  }

  function monthsBetweenInclusive(fromYm, toYm) {
    const set = new Set();
    expandMonthRange(fromYm, toYm, set);
    return Array.from(set).sort();
  }

  function sortMembersByCode(list) {
    return list.slice().sort(function(a, b) {
      const na = parseInt(String(a.memberCode || '').replace(/\D/g, ''), 10);
      const nb = parseInt(String(b.memberCode || '').replace(/\D/g, ''), 10);
      const va = isNaN(na) ? Number.MAX_SAFE_INTEGER : na;
      const vb = isNaN(nb) ? Number.MAX_SAFE_INTEGER : nb;
      if (va !== vb) return va - vb;
      return String(a.memberCode || '').localeCompare(String(b.memberCode || ''), 'bn');
    });
  }

  function getMemberPaidMonths(memberId) {
    const months = new Set();
    data.transactions
      .filter(t => t.memberId === memberId && t.type === 'deposit')
      .forEach(t => {
        if (t.installmentFrom || t.installmentTo) {
          expandMonthRange(t.installmentFrom || t.installmentMonth, t.installmentTo || t.installmentFrom || t.installmentMonth, months);
        } else if (t.installmentMonth) {
          months.add(t.installmentMonth);
        }
      });
    const m = data.members.find(x => x.id === memberId);
    if (m && Array.isArray(m.paidMonths)) {
      m.paidMonths.forEach(pm => months.add(pm));
    }
    if (m && m.installmentFrom) {
      expandMonthRange(m.installmentFrom, m.installmentTo || m.installmentFrom, months);
    }
    return Array.from(months).sort();
  }

  function getMemberOnetimeYears(memberId) {
    const years = new Set();
    data.transactions
      .filter(t => t.memberId === memberId && t.type === 'onetime' && t.onetimeYear)
      .forEach(t => years.add(String(t.onetimeYear)));
    return Array.from(years).sort();
  }

  function getExpectedAnnualAmount(memberId) {
    const m = data.members.find(x => x.id === memberId);
    if (m && Number(m.annualAmount) > 0) return Number(m.annualAmount);
    // last onetime amount as estimate
    const txs = data.transactions
      .filter(t => t.memberId === memberId && t.type === 'onetime')
      .sort((a, b) => String(b.onetimeYear || '').localeCompare(String(a.onetimeYear || '')));
    if (txs.length) return Number(txs[0].amount) || 0;
    return 0;
  }

  /** বকেয়া হিসাব: সর্বশেষ পরিশোধিত কিস্তির পর → চলতি মাসের আগের মাস + এককালীন */
  function calcMemberDues(memberId) {
    const m = data.members.find(x => x.id === memberId);
    if (!m) return null;
    if ((m.status || 'active') === 'inactive') {
      return {
        member: m,
        monthlyAmount: Number(m.monthlyAmount) || 0,
        dueMonths: [],
        monthlyDue: 0,
        monthlyDesc: 'Inactive সদস্য',
        onetimeYears: [],
        onetimeDue: 0,
        onetimeDesc: '—',
        totalDue: 0
      };
    }

    const paid = getMemberPaidMonths(memberId);
    const currentYm = today().slice(0, 7);
    const endYm = prevMonthYm(currentYm); // চলতি মাসের পূর্ববর্তী মাস

    // start: month after last paid, or join month
    let startYm;
    if (paid.length) {
      startYm = nextMonthYm(paid[paid.length - 1]);
    } else if (m.joinDate) {
      startYm = String(m.joinDate).slice(0, 7);
    } else {
      startYm = '2024-01';
    }

    let dueMonths = [];
    if (startYm <= endYm) {
      const candidates = monthsBetweenInclusive(startYm, endYm);
      const paidSet = {};
      paid.forEach(function(p) { paidSet[p] = true; });
      dueMonths = candidates.filter(function(ym) { return !paidSet[ym]; });
    }

    const monthlyAmount = Number(m.monthlyAmount) || 0;
    const monthlyDue = monthlyAmount * dueMonths.length;
    let monthlyDesc = 'কোনো মাসিক বকেয়া নেই';
    if (dueMonths.length) {
      monthlyDesc = formatMonth(dueMonths[0]) + (dueMonths.length > 1 ? ' থেকে ' + formatMonth(dueMonths[dueMonths.length - 1]) : '') +
        ' (' + toBnDigits(dueMonths.length) + ' মাস)';
    }

    // এককালীন: ২০২৪ সাল থেকে → চলতি বছর সহ
    const currentYear = parseInt(today().slice(0, 4), 10);
    const lastDueYear = currentYear; // চলতি বছর অন্তর্ভুক্ত
    const paidYears = getMemberOnetimeYears(memberId);
    const paidYearSet = {};
    paidYears.forEach(function(y) { paidYearSet[String(y)] = true; });
    const onetimeYears = [];
    for (let y = 2024; y <= lastDueYear; y++) {
      if (!paidYearSet[String(y)]) onetimeYears.push(String(y));
    }
    const annualAmt = getExpectedAnnualAmount(memberId);
    const onetimeDue = annualAmt * onetimeYears.length;
    let onetimeDesc = 'কোনো এককালীন বকেয়া নেই';
    if (onetimeYears.length) {
      onetimeDesc = onetimeYears.map(function(y) { return formatYear(y); }).join(', ');
      if (!annualAmt) onetimeDesc += ' (এককালীন পরিমাণ নির্ধারিত নয়)';
    }

    return {
      member: m,
      monthlyAmount: monthlyAmount,
      dueMonths: dueMonths,
      monthlyDue: monthlyDue,
      monthlyDesc: monthlyDesc,
      onetimeYears: onetimeYears,
      onetimeDue: onetimeDue,
      onetimeDesc: onetimeDesc,
      totalDue: monthlyDue + onetimeDue
    };
  }

  function getAllDues() {
    return sortMembersByCode(data.members)
      .map(function(m) { return calcMemberDues(m.id); })
      .filter(function(d) { return d && d.totalDue > 0; });
  }


  function getMemberDeposits(memberId) {
    return data.transactions
      .filter(t => t.memberId === memberId && isCreditType(t.type))
      .reduce((s, t) => s + t.amount, 0);
  }

  function getMemberWithdrawals(memberId) {
    return data.transactions
      .filter(t => t.memberId === memberId && t.type === 'withdraw')
      .reduce((s, t) => s + t.amount, 0);
  }

  function nextMemberCode() {
    const codes = data.members.map(m => {
      const n = parseInt(String(m.memberCode || '').replace(/\D/g, ''), 10);
      return isNaN(n) ? 0 : n;
    });
    const max = codes.length ? Math.max(...codes) : 0;
    return 'BSS-' + String(max + 1).padStart(4, '0');
  }

  function getTotalSavings() {
    return data.members
      .filter(m => (m.status || 'active') === 'active')
      .reduce((s, m) => s + getMemberSavings(m.id), 0);
  }

  function currentMonthPrefix() {
    return today().slice(0, 7);
  }

  function getMonthMemberDeposits(monthPrefix) {
    monthPrefix = monthPrefix || currentMonthPrefix();
    return data.transactions
      .filter(t => t.date && t.date.startsWith(monthPrefix) && isCreditType(t.type))
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  }

  function getMonthTransactions(monthPrefix) {
    monthPrefix = monthPrefix || currentMonthPrefix();
    return data.transactions
      .filter(t => t.date && t.date.startsWith(monthPrefix))
      .sort((a, b) => new Date(b.date + 'T' + (b.time || '00:00')) - new Date(a.date + 'T' + (a.time || '00:00')));
  }

  function getTodayTxCount() {
    const t = today();
    return data.transactions.filter(tx => tx.date === t).length +
           data.bankTransactions.filter(tx => tx.date === t).length;
  }

  // ===== Bank Balance (auto calculated) =====
  // Current Balance = Opening Balance + deposits + transfer_in - withdrawals - transfer_out
  function getAccountBalance(accountId) {
    const acc = data.bankAccounts.find(a => a.id === accountId);
    if (!acc) return 0;
    const opening = Number(acc.openingBalance) || 0;
    let delta = 0;
    data.bankTransactions
      .filter(t => t.accountId === accountId)
      .forEach(t => {
        if (t.type === 'deposit' || t.type === 'transfer_in') delta += Number(t.amount) || 0;
        else if (t.type === 'withdrawal' || t.type === 'transfer_out' || t.type === 'transfer') delta -= Number(t.amount) || 0;
      });
    return opening + delta;
  }

  function getTotalBankBalance() {
    return data.bankAccounts.reduce((s, a) => s + getAccountBalance(a.id), 0);
  }

  // ===== Navigation =====
  var pageHistory = [];
  var currentPage = 'dashboard';
  var PAGE_TITLES = {
    dashboard: 'ড্যাশবোর্ড',
    members: 'সদস্য তালিকা',
    dues: 'বকেয়া রিপোর্ট',
    transactions: 'সঞ্চয় যোগ করুন',
    bank: 'ব্যাংক হিসাব',
    fdr: 'FDR ব্যবস্থাপনা',
    reports: 'রিপোর্ট',
    mini: 'মিনি স্টেটমেন্ট',
    backup: 'Backup / Restore',
    settings: 'সেটিংস'
  };
  var VALID_PAGES = Object.keys(PAGE_TITLES);

  function updateBackBtn() {
    const btn = $('#backBtn');
    if (!btn) return;
    if (currentPage === 'dashboard' || pageHistory.length === 0) {
      btn.style.display = 'none';
    } else {
      btn.style.display = 'inline-flex';
    }
  }

  function goBack() {
    if (pageHistory.length === 0) {
      navigate('dashboard', true);
      return;
    }
    const prev = pageHistory.pop();
    navigate(prev || 'dashboard', true);
  }

  function navigate(page, isBack) {
    if (!page || page === 'more') {
      if (page === 'more') openSidebar();
      return;
    }
    if (VALID_PAGES.indexOf(page) < 0) page = 'dashboard';

    // push history when moving forward to a different page
    if (!isBack && currentPage && currentPage !== page) {
      pageHistory.push(currentPage);
      // keep history reasonable
      if (pageHistory.length > 30) pageHistory.shift();
    }
    currentPage = page;

    $$('.page').forEach(function(p) { p.classList.remove('active'); });
    $$('.nav-item, .bottom-item').forEach(function(n) { n.classList.remove('active'); });

    const pageEl = $('#page-' + page);
    if (pageEl) pageEl.classList.add('active');

    $$('[data-page="' + page + '"]').forEach(function(n) { n.classList.add('active'); });

    if ($('#pageTitle')) $('#pageTitle').textContent = PAGE_TITLES[page] || 'বন্ধু সঞ্চয়';
    closeSidebar();
    updateBackBtn();

    if (page === 'dashboard') renderDashboard();
    else if (page === 'members') renderMembers();
    else if (page === 'dues') renderDuesPage();
    else if (page === 'transactions') renderTransactions();
    else if (page === 'bank') renderBank();
    else if (page === 'fdr') renderFdr();
    else if (page === 'reports') { renderReportsPage(); renderDuesPage(); }
    else if (page === 'mini') renderMiniPage();
    else if (page === 'backup') { gdUpdateUI(); }
    else if (page === 'settings') renderSettings();
  }

  function openSidebar() {
    $('#sidebar').classList.add('open');
    $('#overlay').classList.add('show');
  }
  function closeSidebar() {
    $('#sidebar').classList.remove('open');
    $('#overlay').classList.remove('show');
  }

  function openModal(title, bodyHtml) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHtml;
    $('#modal').classList.add('show');
  }
  function closeModal() {
    $('#modal').classList.remove('show');
  }

  // ===== Dashboard =====
  function renderDashboard() {
    $('#totalSavings').textContent = formatMoney(getTotalSavings());
    $('#totalMembers').textContent = data.members.length.toLocaleString('bn-BD');
    $('#totalBankBalance').textContent = formatMoney(getTotalBankBalance());
    const monthDep = getMonthMemberDeposits();
    $('#todayTx').textContent = formatMoney(monthDep);

    const monthTxs = getMonthTransactions();
    const list = $('#recentTxList');
    list.innerHTML = monthTxs.length === 0
      ? '<div class="empty-state">এই মাসে কোনো লেনদেন নেই</div>'
      : monthTxs.map(tx => renderMemberTxItem(tx)).join('');
    list.querySelectorAll('.tx-editable').forEach(item => {
      item.addEventListener('click', function() {
        const tx = data.transactions.find(t => t.id === item.dataset.txid);
        if (tx) showTxDetail(tx);
      });
    });

    const bankEl = $('#bankSummaryList');
    if (data.bankAccounts.length === 0) {
      bankEl.innerHTML = '<div class="empty-state">কোনো ব্যাংক হিসাব নেই</div>';
    } else {
      bankEl.innerHTML = data.bankAccounts.map(a => {
        const bal = getAccountBalance(a.id);
        return `
          <div class="tx-item">
            <div class="tx-icon deposit">🏦</div>
            <div class="tx-details">
              <h4>${escapeHtml(a.bankName)} — ${escapeHtml(a.accountName)}</h4>
              <p>${escapeHtml(a.branch || '')} · ${escapeHtml(a.accountNumber || '')}</p>
            </div>
            <div class="tx-amount ${bal >= 0 ? 'plus' : 'minus'}">${formatMoney(bal)}</div>
          </div>
        `;
      }).join('');
    }

    renderDashFdrAlerts();
  }

  function renderMemberTxItem(tx) {
    const member = data.members.find(m => m.id === tx.memberId);
    const icons = { deposit: '⬇️', onetime: '📅', withdraw: '⬆️' };
    const labels = { deposit: 'মাসিক জমা', onetime: 'এককালীন জমা', withdraw: 'উত্তোলন' };
    const isPlus = isCreditType(tx.type);
    let extra = '';
    if (tx.receiptNo) extra += ' · ' + escapeHtml(tx.receiptNo);
    if (tx.type === 'onetime' && tx.onetimeYear) {
      extra += ' · ' + formatYear(tx.onetimeYear);
    }
    if (tx.installmentFrom && tx.installmentTo) {
      extra += ' · কিস্তি: ' + formatMonth(tx.installmentFrom) + ' → ' + formatMonth(tx.installmentTo);
    } else if (tx.installmentMonth) {
      extra += ' · কিস্তি: ' + tx.installmentMonth;
    }
    if (tx.note) extra += ' · ' + escapeHtml(tx.note);
    const iconClass = tx.type === 'onetime' ? 'deposit' : tx.type;
    return '<div class="tx-item tx-editable" data-txid="' + tx.id + '" style="cursor:pointer">' +
      '<div class="tx-icon ' + iconClass + '">' + (icons[tx.type] || '💰') + '</div>' +
      '<div class="tx-details"><h4>' + (labels[tx.type] || tx.type) + ' — ' + escapeHtml(member ? member.name : 'অজানা') + '</h4>' +
      '<p>' + formatDate(tx.date) + extra + '</p></div>' +
      '<div class="tx-amount ' + (isPlus ? 'plus' : 'minus') + '">' + (isPlus ? '+' : '−') + formatMoney(tx.amount) + '</div></div>';
  }

  /** Profile deposit card with Send Receipt button under amount */
  function renderProfileDepositItem(tx) {
    const labels = { deposit: 'মাসিক জমা', onetime: 'এককালীন জমা', withdraw: 'উত্তোলন' };
    let extra = '';
    if (tx.receiptNo) extra += ' · ' + escapeHtml(tx.receiptNo);
    if (tx.type === 'onetime' && tx.onetimeYear) extra += ' · ' + formatYear(tx.onetimeYear);
    if (tx.installmentFrom && tx.installmentTo) {
      extra += ' · কিস্তি: ' + formatMonth(tx.installmentFrom) + ' → ' + formatMonth(tx.installmentTo);
    } else if (tx.installmentMonth) {
      extra += ' · কিস্তি: ' + formatMonth(tx.installmentMonth);
    }
    const iconClass = tx.type === 'onetime' ? 'deposit' : 'deposit';
    return '<div class="tx-item tx-profile-dep" data-txid="' + tx.id + '" style="cursor:pointer;align-items:flex-start">' +
      '<div class="tx-icon deposit">' + (tx.type === 'onetime' ? '📅' : '⬇️') + '</div>' +
      '<div class="tx-details" style="min-width:0;flex:1">' +
      '<h4>' + (labels[tx.type] || tx.type) + '</h4>' +
      '<p>' + formatDate(tx.date) + extra + '</p></div>' +
      '<div class="tx-amount-col">' +
      '<div class="tx-amount plus">+' + formatMoney(tx.amount) + '</div>' +
      '<button type="button" class="btn-send-receipt" data-send-txid="' + tx.id + '">Send Receipt</button>' +
      '</div></div>';
  }

  function normalizeWhatsAppPhone(phone) {
    if (!phone) return '';
    let p = String(phone).replace(/[^0-9+]/g, '');
    if (p.startsWith('+')) p = p.slice(1);
    if (p.startsWith('00')) p = p.slice(2);
    // BD local 01XXXXXXXXX
    if (p.length === 11 && p.startsWith('01')) p = '88' + p;
    if (p.length === 10 && p.startsWith('1')) p = '880' + p;
    return p;
  }

  function loadImage(src) {
    return new Promise(function(resolve) {
      const img = new Image();
      // same-origin relative paths — crossOrigin can taint canvas on some hosts
      img.onload = function() { resolve(img); };
      img.onerror = function() { resolve(null); };
      img.src = src.indexOf('data:') === 0 ? src : src + (src.indexOf('?') >= 0 ? '&' : '?') + 'v=1';
    });
  }

  // step-wise halving so big logos stay sharp when drawn small (single big downscale looks blurry/aliased)
  function downscaleImage(img, target) {
    let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    let src = img;
    while (w / 2 >= target) {
      const c = document.createElement('canvas');
      w = Math.round(w / 2); h = Math.round(h / 2);
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(src, 0, 0, w, h);
      src = c;
    }
    return src;
  }

  /** Thermal-style receipt drawn on canvas → PNG Blob */
  async function generateThermalReceiptBlob(tx, member) {
    await ensureKalpurush();
    const labels = { deposit: 'মাসিক জমা (Deposit)', onetime: 'এককালীন জমা (One-time)', withdraw: 'উত্তোলন (Withdrawal)' };
    const payLabels = { cash: 'নগদ', bank: 'ব্যাংক', mobile: 'মোবাইল ব্যাংকিং', other: 'অন্যান্য' };
    const bal = member ? getMemberSavings(member.id) : 0;
    const words = amountInWordsBn(tx.amount);
    let instLine = '';
    if (tx.type === 'onetime' && tx.onetimeYear) instLine = 'এককালীন — ' + formatYear(tx.onetimeYear);
    else if (tx.installmentFrom && tx.installmentTo) instLine = formatMonth(tx.installmentFrom) + ' → ' + formatMonth(tx.installmentTo);
    else if (tx.installmentMonth) instLine = formatMonth(tx.installmentMonth);

    const W = 400;
    const pad = 20;
    // Estimate height
    const lines = 18 + (instLine ? 1 : 0);
    const H = 690;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    let y = 16;
    const logo = await loadImage('logo.png');
    if (logo) {
      const s = 64;
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, y + s / 2, s / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(downscaleImage(logo, s), W / 2 - s / 2, y, s, s);
      ctx.restore();
      y += s + 28;
    }

    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.font = 'bold 23px Kalpurush, sans-serif';
    ctx.fillText('বন্ধু সঞ্চয় সমিতি', W / 2, y);
    y += 24;
    ctx.font = '16px Kalpurush, sans-serif';
    ctx.fillStyle = '#555';
    ctx.fillText('জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম', W / 2, y);
    y += 18;

    // Dashed line
    ctx.strokeStyle = '#333';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(W - pad, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 22;

    ctx.fillStyle = '#111';
    ctx.font = 'bold 19px Kalpurush, sans-serif';
    const title = tx.type === 'onetime' ? 'এককালীন জমার রসিদ' : (tx.type === 'deposit' ? 'মাসিক জমার রসিদ' : 'উত্তোলনের রসিদ');
    ctx.fillText(title, W / 2, y);
    y += 12;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(W - pad, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 28;

    function row(label, value) {
      ctx.textAlign = 'left';
      ctx.font = '17px Kalpurush, sans-serif';
      ctx.fillStyle = '#444';
      ctx.fillText(label, pad, y);
      ctx.textAlign = 'right';
      ctx.font = 'bold 17px Kalpurush, sans-serif';
      ctx.fillStyle = '#111';
      // wrap long values
      const maxVW = W / 2 - pad + 20;
      let v = String(value || '—');
      while (ctx.measureText(v).width > maxVW && v.length > 3) v = v.slice(0, -1);
      ctx.fillText(v, W - pad, y);
      y += 27;
    }

    row('Receipt No', tx.receiptNo || '—');
    row('Date', formatDate(tx.date));
    row('Member', member ? member.name : '—');
    row('Member ID', member && member.memberCode ? member.memberCode : '—');
    row('Type', labels[tx.type] || tx.type);
    row('Amount', formatMoney(tx.amount));
    row('Payment', payLabels[tx.paymentMethod] || tx.paymentMethod || 'নগদ');
    if (instLine) row('কিস্তি', instLine);
    row('Current Balance', formatMoney(bal));

    y += 6;
    ctx.textAlign = 'left';
    ctx.font = 'italic 16px Kalpurush, sans-serif';
    ctx.fillStyle = '#333';
    // Word wrap amount in words
    const wordsText = words || '';
    const maxW = W - pad * 2;
    let line = '';
    const parts = wordsText.split(' ');
    for (let i = 0; i < parts.length; i++) {
      const test = line ? line + ' ' + parts[i] : parts[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, pad, y);
        y += 21;
        line = parts[i];
      } else line = test;
    }
    if (line) { ctx.fillText(line, pad, y); y += 24; }

    // Signature
    const sig = await loadImage(getSignatureSrc());
    y = Math.max(y + 10, H - 125);
    if (sig) {
      const sw = 120, sh = 40;
      ctx.drawImage(sig, W - pad - sw, y, sw, sh);
      y += sh + 4;
    }
    ctx.strokeStyle = '#333';
    ctx.beginPath();
    ctx.moveTo(W - pad - 130, y);
    ctx.lineTo(W - pad, y);
    ctx.stroke();
    y += 16;
    ctx.textAlign = 'center';
    ctx.font = '14px Kalpurush, sans-serif';
    ctx.fillStyle = '#111';
    ctx.fillText('Authorized Signature', W - pad - 65, y);
    y += 17;
    ctx.fillText('অনুমোদিত স্বাক্ষর', W - pad - 65, y);

    y = H - 24;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#555';
    ctx.font = '16px Kalpurush, sans-serif';
    ctx.fillText('ধন্যবাদ', W / 2, y);

    return new Promise(function(resolve, reject) {
      try {
        canvas.toBlob(function(blob) {
          if (!blob) reject(new Error('toBlob returned null'));
          else resolve(blob);
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });
  }

  async function sendReceiptWhatsApp(txId) {
    const tx = data.transactions.find(t => t.id === txId);
    if (!tx) return toast('লেনদেন পাওয়া যায়নি');
    const member = data.members.find(m => m.id === tx.memberId);
    if (!member) return toast('সদস্য পাওয়া যায়নি');
    const phone = normalizeWhatsAppPhone(member.phone);
    if (!phone || phone.length < 11) {
      return toast('সদস্যের WhatsApp নম্বর নেই। প্রোফাইলে মোবাইল নম্বর যোগ করুন।');
    }

    toast('রসিদ প্রস্তুত হচ্ছে...');
    try {
      const blob = await generateThermalReceiptBlob(tx, member);
      if (!blob) return toast('রসিদ তৈরি ব্যর্থ');
      const fileName = 'receipt-' + (tx.receiptNo || tx.id) + '.png';
      const file = new File([blob], fileName, { type: 'image/png' });
      const msg = 'বন্ধু সঞ্চয় সমিতি — রসিদ\n' +
        'সদস্য: ' + (member.name || '') + '\n' +
        'রসিদ নং: ' + (tx.receiptNo || '—') + '\n' +
        'পরিমাণ: ' + formatMoney(tx.amount) + '\n' +
        'তারিখ: ' + formatDate(tx.date);

      // Prefer native share (WhatsApp on phone)
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'বন্ধু সঞ্চয় রসিদ',
            text: msg
          });
          toast('শেয়ার মেনু খোলা হয়েছে — WhatsApp বেছে নিন');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      // Fallback: download image + open WhatsApp chat
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function() { URL.revokeObjectURL(url); }, 4000);

      const wa = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(
        msg + '\n\n(রসিদের ছবি ডাউনলোড হয়েছে — WhatsApp-এ Attach/Gallery থেকে পাঠান)'
      );
      window.open(wa, '_blank');
      toast('রসিদ ডাউনলোড + WhatsApp খোলা হয়েছে');
    } catch (e) {
      console.error('sendReceiptWhatsApp', e);
      toast('রসিদ পাঠাতে সমস্যা: ' + (e && e.message ? e.message : 'অজানা'));
    }
  }


  // ===== Members =====
  function renderMembers(filter) {
    filter = filter !== undefined ? filter : (($('#memberSearch') && $('#memberSearch').value) || '');
    const statusFilter = ($('#memberStatusFilter') && $('#memberStatusFilter').value) || 'all';
    const list = $('#membersList');
    let members = data.members.slice();
    if (filter) {
      const q = filter.toLowerCase().trim();
      members = members.filter(m =>
        (m.name && m.name.toLowerCase().includes(q)) ||
        (m.phone && m.phone.includes(q)) ||
        (m.memberCode && String(m.memberCode).toLowerCase().includes(q)) ||
        (m.fatherName && m.fatherName.toLowerCase().includes(q)) ||
        (m.address && m.address.toLowerCase().includes(q))
      );
    }
    if (statusFilter !== 'all') {
      members = members.filter(m => (m.status || 'active') === statusFilter);
    }
    members = sortMembersByCode(members);

    if (members.length === 0) {
      list.innerHTML = '<div class="empty-state">কোনো সদস্য নেই। নতুন সদস্য যোগ করুন।</div>';
      return;
    }

    list.innerHTML = members.map(m => {
      const savings = getMemberSavings(m.id);
      const status = m.status || 'active';
      const isInactive = status === 'inactive';
      const avatarHtml = m.photo
        ? '<img src="' + m.photo + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">'
        : escapeHtml((m.name || '?').charAt(0));
      return '<div class="member-card" data-id="' + m.id + '" style="' + (isInactive ? 'opacity:0.65' : '') + '">' +
        '<div class="member-avatar">' + avatarHtml + '</div>' +
        '<div class="member-info">' +
        '<h3>' + escapeHtml(m.name || '') +
        (isInactive ? ' <span style="font-size:0.7rem;color:var(--text-secondary)">(Inactive)</span>' : '') +
        '</h3>' +
        '<p>' + escapeHtml(m.memberCode || '') + ' · ' + (m.phone || 'ফোন নেই') + '</p>' +
        '<p style="font-size:0.75rem;color:var(--text-secondary)">যোগদান: ' + formatDate(m.joinDate) +
        (m.monthlyAmount ? ' · মাসিক: ' + formatMoney(m.monthlyAmount) : '') + '</p>' +
        '</div>' +
        '<div class="member-stats">' +
        '<div class="savings">' + formatMoney(savings) + '</div>' +
        '</div></div>';
    }).join('');

    list.querySelectorAll('.member-card').forEach(card => {
      card.addEventListener('click', function() { showMemberProfile(card.dataset.id); });
    });
  }

  function showMemberProfile(id) {
    const m = data.members.find(x => x.id === id);
    if (!m) return;
    const savings = getMemberSavings(id);
    const totalDep = getMemberDeposits(id);
    const totalWd = getMemberWithdrawals(id);
    const allTxs = data.transactions
      .filter(t => t.memberId === id)
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const deposits = allTxs.filter(t => isCreditType(t.type));
    const withdrawals = allTxs.filter(t => t.type === 'withdraw');

    // Monthly deposit summary
    const monthlyMap = {};
    deposits.forEach(t => {
      const key = (t.date || '').slice(0, 7);
      if (!key) return;
      monthlyMap[key] = (monthlyMap[key] || 0) + t.amount;
    });
    const monthlyRows = Object.keys(monthlyMap).sort().reverse().slice(0, 12).map(k => {
      const [y, mo] = k.split('-');
      return '<div class="report-row"><span>' + formatMonth(k) + '</span><strong style="color:var(--success)">' + formatMoney(monthlyMap[k]) + '</strong></div>';
    }).join('') || '<div class="empty-state">কোনো জমা নেই</div>';

    const depList = deposits.slice(0, 15).map(t => renderProfileDepositItem(t)).join('') || '<div class="empty-state">কোনো জমা নেই</div>';
    const wdList = withdrawals.slice(0, 15).map(t => renderMemberTxItem(t)).join('') || '<div class="empty-state">কোনো উত্তোলন নেই</div>';

    const status = m.status || 'active';
    const photoHtml = m.photo
      ? '<img src="' + m.photo + '" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;margin:0 auto 8px;display:block">'
      : '<div class="member-avatar" style="width:72px;height:72px;margin:0 auto 8px;font-size:1.8rem">' + escapeHtml((m.name || '?').charAt(0)) + '</div>';

    openModal('সদস্য প্রোফাইল',
      '<div class="form">' +
      photoHtml +
      '<div style="text-align:center;margin-bottom:12px"><strong style="font-size:1.1rem">' + escapeHtml(m.name || '') + '</strong><br>' +
      '<small style="color:var(--text-secondary)">' + escapeHtml(m.memberCode || '') + ' · ' +
      (status === 'active' ? '<span style="color:var(--success)">Active</span>' : '<span style="color:var(--warning)">Inactive</span>') +
      '</small></div>' +
      '<div class="stats-row">' +
      '<div class="mini-stat"><span>মোট জমা</span><strong style="color:var(--success)">' + formatMoney(totalDep) + '</strong></div>' +
      '<div class="mini-stat"><span>মোট উত্তোলন</span><strong style="color:var(--danger)">' + formatMoney(totalWd) + '</strong></div>' +
      '</div>' +
      '<div class="stats-row"><div class="mini-stat"><span>বর্তমান সঞ্চয়</span><strong>' + formatMoney(savings) + '</strong></div>' +
      (m.monthlyAmount ? '<div class="mini-stat"><span>মাসিক নির্ধারিত</span><strong>' + formatMoney(m.monthlyAmount) + '</strong></div>' : '') +
      '</div>' +
      '<h4 style="margin-top:8px">ব্যক্তিগত তথ্য</h4>' +
      '<div class="form-group"><label>পিতার/স্বামীর নাম</label><p>' + escapeHtml(m.fatherName || '—') + '</p></div>' +
      '<div class="form-group"><label>মোবাইল</label><p>' + escapeHtml(m.phone || '—') + '</p></div>' +
      '<div class="form-group"><label>ঠিকানা</label><p>' + escapeHtml(m.address || '—') + '</p></div>' +
      '<div class="form-group"><label>যোগদানের তারিখ</label><p>' + formatDate(m.joinDate) + '</p></div>' +
      '<div class="form-group"><label>২০২৪ স্থিতি / পূর্ববর্তী ব্যালেন্স</label><p>' + formatMoney(m.previousBalance || 0) + '</p></div>' +
      ((m.installmentFrom || m.installmentTo) ? '<div class="form-group"><label>কিস্তি পরিশোধকাল</label><p>' +
        formatMonth(m.installmentFrom) + ' থেকে ' + formatMonth(m.installmentTo) + '</p></div>' : '') +
      (function() {
        const pm = getMemberPaidMonths(m.id);
        if (!pm.length) return '';
        const shown = pm.slice(-24).map(formatMonth).join(', ');
        return '<div class="form-group"><label>পরিশোধিত কিস্তি মাস (' + toBnDigits(pm.length) + ')</label><p style="font-size:0.85rem">' + shown +
          (pm.length > 24 ? ' ...' : '') + '</p></div>';
      })() +
      (m.note ? '<div class="form-group"><label>মন্তব্য</label><p>' + escapeHtml(m.note) + '</p></div>' : '') +
      '<h4 style="margin-top:12px">মাসভিত্তিক জমার ইতিহাস</h4>' +
      '<div style="max-height:140px;overflow:auto">' + monthlyRows + '</div>' +
      '<h4 style="margin-top:12px">জমার ইতিহাস</h4>' +
      '<div class="tx-list" style="max-height:140px;overflow:auto">' + depList + '</div>' +
      '<h4 style="margin-top:12px">উত্তোলনের ইতিহাস</h4>' +
      '<div class="tx-list" style="max-height:140px;overflow:auto">' + wdList + '</div>' +
      '<div class="form-actions" style="flex-wrap:wrap;margin-top:14px">' +
      '<button class="btn secondary" id="memberStmtBtn">পূর্ণ Statement</button>' +
      '<button class="btn secondary" id="memberPdfBtn">PDF Statement</button>' +
      '<button class="btn secondary" id="editMemberBtn">সম্পাদনা</button>' +
      (status === 'active'
        ? '<button class="btn secondary" id="deactivateMemberBtn">Deactivate</button>'
        : '<button class="btn secondary" id="activateMemberBtn">Activate</button>') +
      '<button class="btn danger" id="deleteMemberBtn">মুছুন</button>' +
      '</div></div>'
    );

    // Send Receipt buttons on deposit history
    $$('.btn-send-receipt').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        sendReceiptWhatsApp(btn.getAttribute('data-send-txid'));
      });
    });
    // Still allow opening tx detail when tapping the row (not the button)
    $$('.tx-item.tx-profile-dep').forEach(function(item) {
      item.addEventListener('click', function(e) {
        if (e.target.closest('.btn-send-receipt')) return;
        const tx = data.transactions.find(t => t.id === item.dataset.txid);
        if (tx) showTxDetail(tx);
      });
    });

    if ($('#editMemberBtn')) $('#editMemberBtn').addEventListener('click', function() { closeModal(); showMemberForm(m); });
    if ($('#memberStmtBtn')) $('#memberStmtBtn').addEventListener('click', function() { closeModal(); showMemberStatement(m); });
    if ($('#memberPdfBtn')) $('#memberPdfBtn').addEventListener('click', function() { closeModal(); printMemberPdf(m); });
    if ($('#deactivateMemberBtn')) $('#deactivateMemberBtn').addEventListener('click', function() {
      const idx = data.members.findIndex(x => x.id === id);
      if (idx >= 0) { data.members[idx].status = 'inactive'; saveData(); closeModal(); renderMembers(); toast('সদস্য Inactive করা হয়েছে'); }
    });
    if ($('#activateMemberBtn')) $('#activateMemberBtn').addEventListener('click', function() {
      const idx = data.members.findIndex(x => x.id === id);
      if (idx >= 0) { data.members[idx].status = 'active'; saveData(); closeModal(); renderMembers(); toast('সদস্য Active করা হয়েছে'); }
    });
    if ($('#deleteMemberBtn')) $('#deleteMemberBtn').addEventListener('click', function() {
      if (confirm(m.name + ' কে মুছে ফেলতে চান? এর সব লেনদেনও মুছে যাবে।')) {
        data.members = data.members.filter(x => x.id !== id);
        data.transactions = data.transactions.filter(t => t.memberId !== id);
        saveData();
        closeModal();
        renderMembers();
        toast('সদস্য মুছে ফেলা হয়েছে');
      }
    });
  }

  function showMemberForm(member) {
    const isEdit = !!member;
    openModal(isEdit ? 'সদস্য সম্পাদনা' : 'নতুন সদস্য',
      '<form id="memberForm" class="form">' +
      '<div class="form-group"><label>Member ID</label>' +
      '<input type="text" name="memberCode" value="' + (member ? escapeHtml(member.memberCode || '') : nextMemberCode()) + '" placeholder="BSS-0001"' + (isEdit ? '' : '') + '></div>' +
      '<div class="form-group"><label>সদস্যের নাম *</label>' +
      '<input type="text" name="name" required value="' + (member ? escapeHtml(member.name || '') : '') + '" placeholder="পূর্ণ নাম"></div>' +
      '<div class="form-group"><label>পিতার/স্বামীর নাম</label>' +
      '<input type="text" name="fatherName" value="' + (member ? escapeHtml(member.fatherName || '') : '') + '" placeholder="পিতা বা স্বামীর নাম"></div>' +
      '<div class="form-group"><label>মোবাইল নম্বর</label>' +
      '<input type="tel" name="phone" value="' + (member ? escapeHtml(member.phone || '') : '') + '" placeholder="01XXXXXXXXX"></div>' +
      '<div class="form-group"><label>ঠিকানা</label>' +
      '<textarea name="address" rows="2" placeholder="পূর্ণ ঠিকানা">' + (member ? escapeHtml(member.address || '') : '') + '</textarea></div>' +
      '<div class="form-group"><label>যোগদানের তারিখ</label>' +
      '<input type="date" name="joinDate" value="' + (member ? (member.joinDate || today()) : today()) + '"></div>' +
      '<div class="form-group"><label>মাসিক সঞ্চয়ের নির্ধারিত পরিমাণ (৳)</label>' +
      '<input type="number" name="monthlyAmount" min="0" step="1" value="' + (member && member.monthlyAmount != null ? member.monthlyAmount : '') + '" placeholder="যেমন: 500"></div>' +
      '<div class="form-group"><label>বাৎসরিক এককালীন জমার নির্ধারিত পরিমাণ (৳)</label>' +
      '<input type="number" name="annualAmount" min="0" step="1" value="' + (member && member.annualAmount != null ? member.annualAmount : '') + '" placeholder="যেমন: 1000">' +
      '<small style="color:var(--text-secondary);font-size:0.8rem">বকেয়া হিসাবে এককালীন বকেয়া গণনায় ব্যবহৃত</small></div>' +
      '<div class="form-group"><label>২০২৪ সাল থেকে স্থিতি / পূর্ববর্তী ব্যালেন্স (৳)</label>' +
      '<input type="number" name="previousBalance" min="0" step="1" value="' + (member && member.previousBalance != null ? member.previousBalance : '') + '" placeholder="২০২৪ পূর্বের জমার স্থিতি">' +
      '<small style="color:var(--text-secondary);font-size:0.8rem">এই টাকা বর্তমান সঞ্চয়ের সাথে যোগ হবে</small></div>' +
      '<div class="form-group"><label>কিস্তি পরিশোধ (কোন মাস থেকে — কোন মাস পর্যন্ত)</label>' +
      '<div style="display:flex;gap:8px"><input type="month" name="installmentFrom" value="' + (member ? (member.installmentFrom || '') : '') + '" style="flex:1">' +
      '<input type="month" name="installmentTo" value="' + (member ? (member.installmentTo || '') : '') + '" style="flex:1"></div>' +
      '<small style="color:var(--text-secondary);font-size:0.8rem">সদস্য কোন সময়কালের কিস্তি পরিশোধ করেছে</small></div>' +
      '<div class="form-group"><label>Status</label>' +
      '<select name="status"><option value="active"' + ((!member || (member.status || 'active') === 'active') ? ' selected' : '') + '>Active</option>' +
      '<option value="inactive"' + (member && member.status === 'inactive' ? ' selected' : '') + '>Inactive</option></select></div>' +
      '<div class="form-group"><label>ছবি (ঐচ্ছিক)</label>' +
      '<input type="file" name="photoFile" accept="image/*" id="memberPhotoInput">' +
      (member && member.photo ? '<div style="margin-top:8px"><img src="' + member.photo + '" style="width:64px;height:64px;border-radius:50%;object-fit:cover"><br><label style="font-size:0.85rem"><input type="checkbox" name="removePhoto"> ছবি মুছুন</label></div>' : '') +
      '<input type="hidden" name="photo" id="memberPhotoData" value="">' +
      '</div>' +
      '<div class="form-group"><label>মন্তব্য</label>' +
      '<textarea name="note" rows="2" placeholder="ঐচ্ছিক">' + (member ? escapeHtml(member.note || '') : '') + '</textarea></div>' +
      '<div class="form-actions"><button type="button" class="btn secondary" id="cancelBtn">বাতিল</button>' +
      '<button type="submit" class="btn primary">' + (isEdit ? 'আপডেট' : 'যোগ করুন') + '</button></div></form>'
    );

    // Photo compress to data URL
    const photoInput = document.getElementById('memberPhotoInput');
    if (photoInput) {
      photoInput.addEventListener('change', function(ev) {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) { toast('ছবি ২MB এর কম হতে হবে'); photoInput.value = ''; return; }
        const reader = new FileReader();
        reader.onload = function(e) {
          const img = new Image();
          img.onload = function() {
            const canvas = document.createElement('canvas');
            const max = 300;
            let w = img.width, h = img.height;
            if (w > h) { if (w > max) { h = h * max / w; w = max; } }
            else { if (h > max) { w = w * max / h; h = max; } }
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            document.getElementById('memberPhotoData').value = canvas.toDataURL('image/jpeg', 0.7);
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    $('#cancelBtn').addEventListener('click', closeModal);
    $('#memberForm').addEventListener('submit', function(e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = {
        memberCode: (fd.get('memberCode') || '').trim() || nextMemberCode(),
        name: (fd.get('name') || '').trim(),
        fatherName: (fd.get('fatherName') || '').trim(),
        phone: (fd.get('phone') || '').trim(),
        address: (fd.get('address') || '').trim(),
        joinDate: fd.get('joinDate') || today(),
        monthlyAmount: Number(fd.get('monthlyAmount')) || 0,
        annualAmount: Number(fd.get('annualAmount')) || 0,
        previousBalance: Number(fd.get('previousBalance')) || 0,
        installmentFrom: (fd.get('installmentFrom') || '').trim(),
        installmentTo: (fd.get('installmentTo') || '').trim(),
        status: fd.get('status') || 'active',
        note: (fd.get('note') || '').trim()
      };
      // expand paid months from installment range
      if (obj.installmentFrom && obj.installmentTo) {
        const set = {};
        (isEdit && member.paidMonths ? member.paidMonths : []).forEach(function(x) { set[x] = true; });
        let y = parseInt(obj.installmentFrom.slice(0, 4), 10);
        let mo = parseInt(obj.installmentFrom.slice(5, 7), 10);
        const endY = parseInt(obj.installmentTo.slice(0, 4), 10);
        const endMo = parseInt(obj.installmentTo.slice(5, 7), 10);
        let guard = 0;
        while (guard < 240 && (y < endY || (y === endY && mo <= endMo))) {
          set[y + '-' + String(mo).padStart(2, '0')] = true;
          mo += 1;
          if (mo > 12) { mo = 1; y += 1; }
          guard++;
        }
        obj.paidMonths = Object.keys(set).sort();
      }
      if (!obj.name) return toast('নাম আবশ্যক');

      let photo = isEdit ? (member.photo || null) : null;
      if (fd.get('removePhoto')) photo = null;
      const newPhoto = document.getElementById('memberPhotoData') && document.getElementById('memberPhotoData').value;
      if (newPhoto) photo = newPhoto;
      obj.photo = photo;

      if (isEdit) {
        const idx = data.members.findIndex(x => x.id === member.id);
        if (idx >= 0) data.members[idx] = Object.assign({}, member, obj);
        toast('সদস্য আপডেট হয়েছে');
      } else {
        data.members.push(Object.assign({ id: uid(), createdAt: new Date().toISOString() }, obj));
        toast('নতুন সদস্য যোগ হয়েছে');
      }
      saveData();
      closeModal();
      renderMembers();
    });
  }

  function showMemberStatement(m) {
    const savings = getMemberSavings(m.id);
    const totalDep = getMemberDeposits(m.id);
    const totalWd = getMemberWithdrawals(m.id);
    const prevBal = Number(m.previousBalance) || 0;
    const txs = data.transactions.filter(t => t.memberId === m.id).sort((a, b) => new Date(a.date) - new Date(b.date));
    let running = prevBal;
    const rows = txs.map(t => {
      if (isCreditType(t.type)) running += t.amount;
      else if (t.type === 'withdraw') running -= t.amount;
      const typeLabel = t.type === 'onetime' ? ('এককালীন জমা' + (t.onetimeYear ? ' (' + formatYear(t.onetimeYear) + ')' : '')) : (t.type === 'deposit' ? 'মাসিক জমা' : 'উত্তোলন');
      let inst = '';
      if (t.installmentFrom && t.installmentTo) inst = ' · কিস্তি: ' + formatMonth(t.installmentFrom) + ' → ' + formatMonth(t.installmentTo);
      return '<div class="report-row"><span>' + formatDate(t.date) + ' · ' + typeLabel + inst + (t.note ? ' (' + escapeHtml(t.note) + ')' : '') +
        '</span><strong>' + (isCreditType(t.type) ? '+' : '−') + formatMoney(t.amount) +
        ' <small style="font-weight:400;color:var(--text-secondary)">[' + formatMoney(running) + ']</small></strong></div>';
    }).join('') || '<div class="empty-state">কোনো লেনদেন নেই</div>';

    openModal('Member Statement — ' + (m.name || ''),
      '<div class="form" style="font-size:0.95rem">' +
      '<div style="text-align:center;margin-bottom:10px"><strong>' + escapeHtml(org.name) + '</strong><br><small>' + escapeHtml(org.address) + '</small></div>' +
      '<div class="report-row"><span>Member ID</span><strong>' + escapeHtml(m.memberCode || '—') + '</strong></div>' +
      '<div class="report-row"><span>নাম</span><strong>' + escapeHtml(m.name || '') + '</strong></div>' +
      '<div class="report-row"><span>মোবাইল</span><strong>' + escapeHtml(m.phone || '—') + '</strong></div>' +
      '<div class="report-row"><span>২০২৪ স্থিতি</span><strong>' + formatMoney(prevBal) + '</strong></div>' +
      '<div class="report-row"><span>মোট জমা</span><strong style="color:var(--success)">' + formatMoney(totalDep) + '</strong></div>' +
      '<div class="report-row"><span>মোট উত্তোলন</span><strong style="color:var(--danger)">' + formatMoney(totalWd) + '</strong></div>' +
      '<div class="report-row"><span>বর্তমান সঞ্চয়</span><strong>' + formatMoney(savings) + '</strong></div>' +
      '<h4 style="margin:12px 0 6px">লেনদেন</h4>' +
      '<div style="max-height:280px;overflow:auto">' + rows + '</div>' +
      '<div class="form-actions" style="margin-top:12px"><button class="btn primary" id="printMemStmtBtn">প্রিন্ট / PDF</button></div></div>'
    );
    if ($('#printMemStmtBtn')) $('#printMemStmtBtn').addEventListener('click', function() { printMemberPdf(m); });
  }

  function printMemberPdf(m) {
    const savings = getMemberSavings(m.id);
    const totalDep = getMemberDeposits(m.id);
    const totalWd = getMemberWithdrawals(m.id);
    const prevBal = Number(m.previousBalance) || 0;
    const txs = data.transactions.filter(t => t.memberId === m.id).sort((a, b) => new Date(a.date) - new Date(b.date));
    let running = prevBal;
    const txRows = (prevBal ? '<tr><td>—</td><td>২০২৪ স্থিতি / Opening</td><td style="text-align:right">+' + formatMoney(prevBal) + '</td><td style="text-align:right">' + formatMoney(prevBal) + '</td></tr>' : '') +
    txs.map(t => {
      if (isCreditType(t.type)) running += t.amount;
      else if (t.type === 'withdraw') running -= t.amount;
      let desc = t.type === 'onetime' ? ('এককালীন জমা' + (t.onetimeYear ? ' ' + formatYear(t.onetimeYear) : '')) : (t.type === 'deposit' ? 'মাসিক জমা' : 'উত্তোলন');
      if (t.installmentFrom && t.installmentTo) desc += ' (কিস্তি: ' + formatMonth(t.installmentFrom) + ' → ' + formatMonth(t.installmentTo) + ')';
      if (t.note) desc += ' — ' + t.note;
      return '<tr><td>' + formatDate(t.date) + '</td><td>' + desc + '</td><td style="text-align:right">' +
        (isCreditType(t.type) ? '+' : '−') + formatMoney(t.amount) + '</td><td style="text-align:right">' +
        formatMoney(running) + '</td></tr>';
    }).join('');

    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) { toast('পপআপ ব্লক করা হয়েছে'); return; }
    w.document.write('<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>Member Statement - ' + (m.memberCode || m.name) +
      '</title><style>' + kpFaceCss() + 'body{font-family:Kalpurush,sans-serif;padding:28px;color:#134e4a;max-width:720px;margin:0 auto}' +
      'h1{font-size:1.3rem;margin:0}.meta{color:#64748b;font-size:0.9rem;margin-bottom:16px}' +
      'table{width:100%;border-collapse:collapse;margin:10px 0;font-size:0.9rem}' +
      'th,td{padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:left}' +
      'th{background:#f0fdfa}.footer{margin-top:24px;font-size:0.8rem;color:#64748b;text-align:center}' +
      '@media print{.no-print{display:none}}</style></head><body>' +
      '<div style="text-align:center"><img src="' + kpLogoSrc() + '" width="72" height="72" style="border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div>' +
      '<h1>' + org.name + '</h1><div class="meta">' + org.address + '<br>' + org.managed + '</div>' +
      '<h2 style="font-size:1.05rem;border-bottom:2px solid #0d9488;padding-bottom:4px">Member Statement / সদস্য স্টেটমেন্ট</h2>' +
      '<table><tr><td>Member ID</td><td style="text-align:right;font-weight:600">' + (m.memberCode || '—') + '</td></tr>' +
      '<tr><td>নাম</td><td style="text-align:right;font-weight:600">' + (m.name || '') + '</td></tr>' +
      '<tr><td>পিতা/স্বামী</td><td style="text-align:right;font-weight:600">' + (m.fatherName || '—') + '</td></tr>' +
      '<tr><td>মোবাইল</td><td style="text-align:right;font-weight:600">' + (m.phone || '—') + '</td></tr>' +
      '<tr><td>ঠিকানা</td><td style="text-align:right;font-weight:600">' + (m.address || '—') + '</td></tr>' +
      '<tr><td>যোগদান</td><td style="text-align:right;font-weight:600">' + formatDate(m.joinDate) + '</td></tr>' +
      '<tr><td>২০২৪ স্থিতি</td><td style="text-align:right;font-weight:600">' + formatMoney(prevBal) + '</td></tr>' +
      '<tr><td>মোট জমা</td><td style="text-align:right;font-weight:600">' + formatMoney(totalDep) + '</td></tr>' +
      '<tr><td>মোট উত্তোলন</td><td style="text-align:right;font-weight:600">' + formatMoney(totalWd) + '</td></tr>' +
      '<tr><td>বর্তমান সঞ্চয়</td><td style="text-align:right;font-weight:600">' + formatMoney(savings) + '</td></tr></table>' +
      '<h2 style="font-size:1.05rem;border-bottom:2px solid #0d9488;padding-bottom:4px;margin-top:16px">লেনদেন তালিকা</h2>' +
      '<table><thead><tr><th>তারিখ</th><th>বিবরণ</th><th style="text-align:right">পরিমাণ</th><th style="text-align:right">ব্যালেন্স</th></tr></thead><tbody>' +
      (txRows || '<tr><td colspan="4">কোনো লেনদেন নেই</td></tr>') + '</tbody></table>' +
      authSignatureHtml({ align: 'right', imgHeight: 56 }) +
      '<div class="footer">তারিখ: ' + formatDate(today()) + ' · বন্ধু সঞ্চয় সমিতি</div>' +
      '<p class="no-print" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="padding:10px 24px;background:#0d9488;color:#fff;border:none;border-radius:8px;cursor:pointer">প্রিন্ট / Save as PDF</button></p>' +
      KP_PRINT_SCRIPT + '</body></html>');
    w.document.close();
  }


  // ===== Member Dues (বকেয়া) =====
  function renderDuesPage() {
    const rows = getAllDues();
    const total = rows.reduce(function(s, d) { return s + d.totalDue; }, 0);
    if ($('#duesCount')) $('#duesCount').textContent = toBnDigits(rows.length);
    if ($('#duesTotal')) $('#duesTotal').textContent = formatMoney(total);

    const wrap = $('#duesTableWrap');
    if (!wrap) return;
    if (rows.length === 0) {
      wrap.innerHTML = '<div class="empty-state">কোনো বকেয়া নেই — সবাই আপ টু ডেট</div>';
      return;
    }

    wrap.innerHTML =
      '<table style="width:100%;border-collapse:collapse;font-size:0.82rem;min-width:720px">' +
      '<thead><tr style="background:var(--bg)">' +
      '<th style="text-align:left;padding:8px 6px;border-bottom:2px solid var(--border)">সদস্যের নাম</th>' +
      '<th style="text-align:right;padding:8px 6px;border-bottom:2px solid var(--border)">মাসিক কিস্তি</th>' +
      '<th style="text-align:left;padding:8px 6px;border-bottom:2px solid var(--border)">বকেয়ার বিবরণ</th>' +
      '<th style="text-align:center;padding:8px 6px;border-bottom:2px solid var(--border)">বকেয়া মাস</th>' +
      '<th style="text-align:right;padding:8px 6px;border-bottom:2px solid var(--border)">এককালীন বকেয়া</th>' +
      '<th style="text-align:right;padding:8px 6px;border-bottom:2px solid var(--border)">মোট বকেয়া</th>' +
      '</tr></thead><tbody>' +
      rows.map(function(d) {
        const m = d.member;
        const name = escapeHtml(m.name || '') +
          (m.memberCode ? ' <small style="color:var(--text-secondary)">(' + escapeHtml(m.memberCode) + ')</small>' : '');
        const monthsLabel = d.dueMonths.length
          ? toBnDigits(d.dueMonths.length) + ' মাস'
          : '—';
        const desc = [];
        if (d.dueMonths.length) desc.push('মাসিক: ' + d.monthlyDesc);
        if (d.onetimeYears.length) desc.push('এককালীন: ' + d.onetimeDesc);
        return '<tr style="border-bottom:1px solid var(--border)">' +
          '<td style="padding:8px 6px">' + name + '</td>' +
          '<td style="text-align:right;padding:8px 6px">' + formatMoney(d.monthlyAmount) + '</td>' +
          '<td style="padding:8px 6px;font-size:0.78rem">' + escapeHtml(desc.join(' | ') || '—') + '</td>' +
          '<td style="text-align:center;padding:8px 6px">' + monthsLabel + '</td>' +
          '<td style="text-align:right;padding:8px 6px;color:var(--warning)">' +
          (d.onetimeDue ? formatMoney(d.onetimeDue) : '—') + '</td>' +
          '<td style="text-align:right;padding:8px 6px;font-weight:700;color:var(--danger)">' +
          formatMoney(d.totalDue) + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr style="background:var(--bg)">' +
      '<td colspan="5" style="padding:8px 6px;font-weight:600;text-align:right">সর্বমোট বকেয়া</td>' +
      '<td style="padding:8px 6px;font-weight:700;text-align:right;color:var(--danger)">' + formatMoney(total) + '</td>' +
      '</tr></tfoot></table>';
  }

  function printDuesPdf() {
    const rows = getAllDues();
    const total = rows.reduce(function(s, d) { return s + d.totalDue; }, 0);
    const w = window.open('', '_blank', 'width=1000,height=900');
    if (!w) { toast('পপআপ ব্লক করা হয়েছে'); return; }
    const bodyRows = rows.map(function(d, i) {
      const m = d.member;
      const desc = [];
      if (d.dueMonths.length) desc.push('মাসিক: ' + d.monthlyDesc);
      if (d.onetimeYears.length) desc.push('এককালীন: ' + d.onetimeDesc);
      return '<tr><td>' + (i + 1) + '</td><td>' + (m.name || '') +
        (m.memberCode ? ' (' + m.memberCode + ')' : '') + '</td>' +
        '<td style="text-align:right">' + formatMoney(d.monthlyAmount) + '</td>' +
        '<td>' + desc.join(' | ') + '</td>' +
        '<td style="text-align:center">' + (d.dueMonths.length ? d.dueMonths.length + ' মাস' : '—') + '</td>' +
        '<td style="text-align:right">' + (d.onetimeDue ? formatMoney(d.onetimeDue) : '—') + '</td>' +
        '<td style="text-align:right">' + formatMoney(d.totalDue) + '</td></tr>';
    }).join('');

    w.document.write('<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>বকেয়া রিপোর্ট</title>' +
      '<style>' + kpFaceCss() + 'body{font-family:Kalpurush,sans-serif;padding:24px;color:#134e4a;max-width:1000px;margin:0 auto}' +
      'h1{font-size:1.3rem;margin:0;text-align:center;color:#0d9488}.meta{text-align:center;color:#64748b;font-size:0.9rem;margin:6px 0 16px}' +
      'table{width:100%;border-collapse:collapse;font-size:0.85rem}th,td{padding:7px 5px;border-bottom:1px solid #e2e8f0;text-align:left}' +
      'th{background:#f0fdfa}td.num,th.num{text-align:right}.footer{margin-top:20px;text-align:center;font-size:0.8rem;color:#64748b}' +
      '@media print{.no-print{display:none}}</style></head><body>' +
      '<div style="text-align:center"><img src="' + kpLogoSrc() + '" width="64" height="64" style="border-radius:50%" onerror="this.style.display=\'none\'"></div>' +
      '<h1>' + org.name + '</h1>' +
      '<div class="meta">' + org.address + '<br>' + org.managed + '</div>' +
      '<h2 style="font-size:1.05rem;border-bottom:2px solid #0d9488;padding-bottom:4px">বকেয়া রিপোর্ট</h2>' +
      '<p style="font-size:0.85rem;color:#64748b">মাসিক: সর্বশেষ পরিশোধিত কিস্তির পর → চলতি মাসের আগের মাস · এককালীন: ২০২৪–চলতি বছর</p>' +
      '<table><thead><tr><th>#</th><th>সদস্যের নাম</th><th class="num">মাসিক কিস্তি</th><th>বকেয়ার বিবরণ</th>' +
      '<th style="text-align:center">বকেয়া মাস</th><th class="num">এককালীন বকেয়া</th><th class="num">মোট বকেয়া</th></tr></thead><tbody>' +
      (bodyRows || '<tr><td colspan="7">কোনো বকেয়া নেই</td></tr>') +
      '</tbody><tfoot><tr><td colspan="6" style="text-align:right;font-weight:700">সর্বমোট</td>' +
      '<td class="num" style="font-weight:700">' + formatMoney(total) + '</td></tr></tfoot></table>' +
      authSignatureHtml({ align: 'right', imgHeight: 56 }) +
      '<div class="footer">তারিখ: ' + formatDate(today()) + ' · বকেয়াদার: ' + rows.length + ' জন</div>' +
      '<p class="no-print" style="text-align:center;margin-top:16px"><button onclick="window.print()" style="padding:10px 24px;background:#0d9488;color:#fff;border:none;border-radius:8px;cursor:pointer">প্রিন্ট / Save as PDF</button></p>' +
      KP_PRINT_SCRIPT + '</body></html>');
    w.document.close();
  }

  // ===== Member Transactions =====
  function renderTransactions() {
    const typeFilter = ($('#txFilterType') && $('#txFilterType').value) || 'all';
    const q = (($('#txSearch') && $('#txSearch').value) || '').toLowerCase().trim();
    let list = data.transactions.slice();
    if (typeFilter !== 'all') list = list.filter(t => t.type === typeFilter);
    if (q) {
      list = list.filter(function(t) {
        const m = data.members.find(x => x.id === t.memberId);
        const name = (m && m.name) ? m.name.toLowerCase() : '';
        const code = (m && m.memberCode) ? String(m.memberCode).toLowerCase() : '';
        const receipt = (t.receiptNo || '').toLowerCase();
        const note = (t.note || '').toLowerCase();
        const phone = (m && m.phone) ? m.phone : '';
        return name.includes(q) || code.includes(q) || receipt.includes(q) || note.includes(q) || phone.includes(q);
      });
    }
    list.sort((a, b) => new Date(b.date + 'T' + (b.time || '00:00')) - new Date(a.date + 'T' + (a.time || '00:00')));

    const el = $('#txList');
    el.innerHTML = list.length === 0
      ? '<div class="empty-state">কোনো লেনদেন নেই</div>'
      : list.map(tx => renderMemberTxItem(tx)).join('');
    el.querySelectorAll('.tx-editable').forEach(item => {
      item.addEventListener('click', function() {
        const tx = data.transactions.find(t => t.id === item.dataset.txid);
        if (tx) showTxDetail(tx);
      });
    });
  }

  function showTxDetail(tx) {
    const member = data.members.find(m => m.id === tx.memberId);
    const labels = { deposit: 'মাসিক জমা', onetime: 'এককালীন জমা', withdraw: 'উত্তোলন' };
    const payLabels = { cash: 'নগদ', bank: 'ব্যাংক', mobile: 'মোবাইল ব্যাংকিং', other: 'অন্যান্য' };
    openModal('লেনদেন বিবরণ',
      '<div class="form">' +
      '<div class="report-row"><span>Receipt No</span><strong>' + escapeHtml(tx.receiptNo || '—') + '</strong></div>' +
      '<div class="report-row"><span>তারিখ</span><strong>' + formatDate(tx.date) + '</strong></div>' +
      '<div class="report-row"><span>সদস্য</span><strong>' + escapeHtml(member ? member.name : '—') +
      (member && member.memberCode ? ' (' + escapeHtml(member.memberCode) + ')' : '') + '</strong></div>' +
      '<div class="report-row"><span>ধরন</span><strong>' + (labels[tx.type] || tx.type) + '</strong></div>' +
      '<div class="report-row"><span>পরিমাণ</span><strong>' + formatMoney(tx.amount) + '</strong></div>' +
      '<div class="report-row"><span>কথায়</span><strong style="font-size:0.85rem">' + amountInWordsBn(tx.amount) + '</strong></div>' +
      '<div class="report-row"><span>পেমেন্ট পদ্ধতি</span><strong>' + (payLabels[tx.paymentMethod] || tx.paymentMethod || '—') + '</strong></div>' +
      (tx.type === 'onetime' && tx.onetimeYear ?
        '<div class="report-row"><span>এককালীন জমার বছর</span><strong>' + formatYear(tx.onetimeYear) + '</strong></div>' : '') +
      ((tx.installmentFrom || tx.installmentMonth) ?
        '<div class="report-row"><span>কিস্তি মাস</span><strong>' +
        (tx.installmentFrom && tx.installmentTo ? (formatMonth(tx.installmentFrom) + ' থেকে ' + formatMonth(tx.installmentTo)) : (tx.installmentMonth ? formatMonth(tx.installmentMonth) : '—')) +
        '</strong></div>' : '') +
      (tx.note ? '<div class="report-row"><span>নোট</span><strong>' + escapeHtml(tx.note) + '</strong></div>' : '') +
      '<div class="form-actions" style="flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn primary" id="txReceiptBtn">রিসিপ্ট প্রিন্ট</button>' +
      '<button class="btn secondary" id="txEditBtn">সম্পাদনা</button>' +
      '<button class="btn danger" id="txDeleteBtn">মুছুন</button>' +
      '</div></div>'
    );
    if ($('#txReceiptBtn')) $('#txReceiptBtn').addEventListener('click', function() { closeModal(); printTxReceipt(tx); });
    if ($('#txEditBtn')) $('#txEditBtn').addEventListener('click', function() { closeModal(); showTxForm(tx); });
    if ($('#txDeleteBtn')) $('#txDeleteBtn').addEventListener('click', function() {
      if (confirm('এই লেনদেন মুছে ফেলতে চান?')) {
        data.transactions = data.transactions.filter(t => t.id !== tx.id);
        saveData();
        closeModal();
        renderTransactions();
        toast('লেনদেন মুছে ফেলা হয়েছে');
      }
    });
  }

  function showTxForm(existing, opts) {
    opts = opts || {};
    const isEdit = !!existing;
    const preferType = opts.preferType || null;
    const membersOpts = sortMembersByCode(
      data.members.filter(m => (m.status || 'active') === 'active' || (existing && existing.memberId === m.id))
    )
      .map(m => '<option value="' + m.id + '"' +
        (existing && existing.memberId === m.id ? ' selected' : '') + '>' +
        escapeHtml((m.memberCode ? m.memberCode + ' — ' : '') + (m.name || '')) + '</option>')
      .join('');

    const curYear = String(new Date().getFullYear());
    const yearOpts = [];
    for (let y = 2024; y <= Number(curYear) + 1; y++) {
      yearOpts.push('<option value="' + y + '"' +
        (existing && String(existing.onetimeYear) === String(y) ? ' selected' : (!existing && String(y) === curYear ? ' selected' : '')) +
        '>' + y + '</option>');
    }

    openModal(isEdit ? 'লেনদেন সম্পাদনা' : 'নতুন সদস্য লেনদেন',
      '<form id="txForm" class="form">' +
      '<div class="form-group"><label>সদস্য *</label><select name="memberId" required>' +
      '<option value="">সদস্য নির্বাচন করুন</option>' + membersOpts + '</select></div>' +
      '<div class="form-group"><label>ধরন *</label><select name="type" id="txTypeSelect" required>' +
      '<option value="deposit"' + ((existing && existing.type === 'deposit') || (!existing && preferType !== 'onetime' && preferType !== 'withdraw') ? ' selected' : '') + '>মাসিক জমা (সঞ্চয়)</option>' +
      '<option value="onetime"' + ((existing && existing.type === 'onetime') || (!existing && preferType === 'onetime') ? ' selected' : '') + '>এককালীন জমা (বার্ষিক)</option>' +
      '<option value="withdraw"' + ((existing && existing.type === 'withdraw') || (!existing && preferType === 'withdraw') ? ' selected' : '') + '>উত্তোলন</option></select></div>' +
      '<div class="form-group"><label>পরিমাণ (৳) *</label>' +
      '<input type="number" name="amount" min="1" step="1" required value="' + (existing ? existing.amount : '') + '" placeholder="যেমন: ৫০০"></div>' +
      '<div class="form-group"><label>তারিখ</label>' +
      '<input type="date" name="date" value="' + (existing ? (existing.date || today()) : today()) + '"></div>' +
      '<div class="form-group"><label>পেমেন্ট পদ্ধতি</label><select name="paymentMethod">' +
      '<option value="cash"' + (!existing || existing.paymentMethod === 'cash' || !existing.paymentMethod ? ' selected' : '') + '>নগদ (Cash)</option>' +
      '<option value="bank"' + (existing && existing.paymentMethod === 'bank' ? ' selected' : '') + '>ব্যাংক</option>' +
      '<option value="mobile"' + (existing && existing.paymentMethod === 'mobile' ? ' selected' : '') + '>মোবাইল ব্যাংকিং</option>' +
      '<option value="other"' + (existing && existing.paymentMethod === 'other' ? ' selected' : '') + '>অন্যান্য</option></select></div>' +
      '<div id="onetimeYearFields" class="form-group" style="display:none">' +
      '<label>কোন বছরের এককালীন জমা *</label>' +
      '<select name="onetimeYear">' + yearOpts.join('') + '</select>' +
      '<small style="color:var(--text-secondary);font-size:0.8rem">এই টাকা সদস্যের মোট সঞ্চয়ে যোগ হবে</small></div>' +
      '<div id="installmentFields" class="form-group">' +
      '<label>কিস্তি মাস (কোন মাস থেকে — কোন মাস পর্যন্ত)</label>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<input type="month" name="installmentFrom" value="' + (existing ? (existing.installmentFrom || existing.installmentMonth || '') : '') + '" style="flex:1">' +
      '<input type="month" name="installmentTo" value="' + (existing ? (existing.installmentTo || existing.installmentMonth || '') : '') + '" style="flex:1">' +
      '</div><small style="color:var(--text-secondary);font-size:0.8rem">মাসিক জমার ক্ষেত্রে কোন মাসের কিস্তি পরিশোধ হচ্ছে</small></div>' +
      '<div class="form-group"><label>নোট</label>' +
      '<input type="text" name="note" value="' + (existing ? escapeHtml(existing.note || '') : '') + '" placeholder="ঐচ্ছিক"></div>' +
      (isEdit ? '' : '<div class="form-group"><label><input type="checkbox" name="printReceipt" checked> সংরক্ষণের পর রিসিপ্ট প্রিন্ট করুন</label></div>') +
      '<div class="form-actions"><button type="button" class="btn secondary" id="cancelBtn">বাতিল</button>' +
      '<button type="submit" class="btn primary">' + (isEdit ? 'আপডেট' : 'সংরক্ষণ') + '</button></div></form>'
    );

    function toggleFields() {
      const t = document.getElementById('txTypeSelect');
      const inst = document.getElementById('installmentFields');
      const ot = document.getElementById('onetimeYearFields');
      if (!t) return;
      if (inst) {
        inst.style.display = t.value === 'deposit' ? 'flex' : 'none';
        inst.style.flexDirection = 'column';
      }
      if (ot) ot.style.display = t.value === 'onetime' ? 'block' : 'none';
    }
    if (document.getElementById('txTypeSelect')) {
      document.getElementById('txTypeSelect').addEventListener('change', toggleFields);
      toggleFields();
    }

    $('#cancelBtn').addEventListener('click', closeModal);
    $('#txForm').addEventListener('submit', function(e) {
      e.preventDefault();
      if (data.members.length === 0) return toast('আগে সদস্য যোগ করুন');
      const fd = new FormData(e.target);
      const amount = Number(fd.get('amount'));
      if (!amount || amount <= 0) return toast('সঠিক পরিমাণ দিন');
      const type = fd.get('type');
      const memberId = fd.get('memberId');
      if (!memberId) return toast('সদস্য নির্বাচন করুন');

      if (type === 'onetime' && !fd.get('onetimeYear')) {
        return toast('এককালীন জমার বছর নির্বাচন করুন');
      }

      if (type === 'withdraw') {
        let bal = getMemberSavings(memberId);
        if (isEdit && existing.type === 'withdraw') bal += Number(existing.amount) || 0;
        if (isEdit && isCreditType(existing.type) && existing.memberId === memberId) bal -= Number(existing.amount) || 0;
        if (amount > bal) return toast('পর্যাপ্ত সঞ্চয় নেই');
      }

      const instFrom = (fd.get('installmentFrom') || '').trim();
      const instTo = (fd.get('installmentTo') || '').trim() || instFrom;
      const payload = {
        memberId: memberId,
        type: type,
        amount: amount,
        date: fd.get('date') || today(),
        time: (existing && existing.time) || new Date().toTimeString().slice(0, 5),
        note: (fd.get('note') || '').trim(),
        paymentMethod: fd.get('paymentMethod') || 'cash',
        installmentFrom: type === 'deposit' ? instFrom : '',
        installmentTo: type === 'deposit' ? instTo : '',
        installmentMonth: type === 'deposit' && instFrom ? instFrom : '',
        onetimeYear: type === 'onetime' ? String(fd.get('onetimeYear') || '') : ''
      };

      // Update member paidMonths from range (monthly deposit only)
      if (type === 'deposit' && instFrom) {
        const mIdx = data.members.findIndex(x => x.id === memberId);
        if (mIdx >= 0) {
          const set = {};
          (data.members[mIdx].paidMonths || []).forEach(function(x) { set[x] = true; });
          if (instFrom && instTo) {
            let y = parseInt(instFrom.slice(0, 4), 10);
            let mo = parseInt(instFrom.slice(5, 7), 10);
            const endY = parseInt(instTo.slice(0, 4), 10);
            const endMo = parseInt(instTo.slice(5, 7), 10);
            let guard = 0;
            while (guard < 240 && (y < endY || (y === endY && mo <= endMo))) {
              set[y + '-' + String(mo).padStart(2, '0')] = true;
              mo += 1;
              if (mo > 12) { mo = 1; y += 1; }
              guard++;
            }
          }
          data.members[mIdx].paidMonths = Object.keys(set).sort();
        }
      }

      let savedTx;
      if (isEdit) {
        const idx = data.transactions.findIndex(t => t.id === existing.id);
        if (idx >= 0) {
          data.transactions[idx] = Object.assign({}, existing, payload, {
            receiptNo: existing.receiptNo || nextReceiptNo(),
            updatedAt: new Date().toISOString()
          });
          savedTx = data.transactions[idx];
        }
        toast('লেনদেন আপডেট হয়েছে');
      } else {
        savedTx = Object.assign({
          id: uid(),
          receiptNo: nextReceiptNo(),
          createdAt: new Date().toISOString()
        }, payload);
        data.transactions.push(savedTx);
        toast(type === 'onetime' ? 'এককালীন জমা সংরক্ষিত — সদস্যের ব্যালেন্সে যোগ হয়েছে' : 'লেনদেন সংরক্ষিত হয়েছে');
      }
      saveData();
      closeModal();
      renderTransactions();
      if (!isEdit && fd.get('printReceipt') && savedTx) {
        setTimeout(function() { printTxReceipt(savedTx); }, 300);
      }
    });
  }

  function printTxReceipt(tx) {
    const member = data.members.find(m => m.id === tx.memberId);
    const labels = { deposit: 'মাসিক জমা (Deposit)', onetime: 'এককালীন জমা (One-time)', withdraw: 'উত্তোলন (Withdrawal)' };
    const payLabels = { cash: 'নগদ (Cash)', bank: 'ব্যাংক', mobile: 'মোবাইল ব্যাংকিং', other: 'অন্যান্য' };
    const bal = member ? getMemberSavings(member.id) : 0;
    const words = amountInWordsBn(tx.amount);
    const instLine = tx.type === 'onetime' && tx.onetimeYear
      ? ('এককালীন জমা — ' + formatYear(tx.onetimeYear))
      : ((tx.installmentFrom && tx.installmentTo)
        ? (formatMonth(tx.installmentFrom) + ' থেকে ' + formatMonth(tx.installmentTo))
        : (tx.installmentMonth ? formatMonth(tx.installmentMonth) : ''));

    openModal('রিসিপ্ট প্রিন্ট',
      '<div class="form">' +
      '<p style="text-align:center;color:var(--text-secondary);font-size:0.9rem;margin-bottom:8px">রিসিপ্ট সাইজ নির্বাচন করুন</p>' +
      '<div class="form-actions" style="flex-direction:column;gap:10px">' +
      '<button class="btn primary" id="printSmallBtn">ছোট রিসিপ্ট (Thermal / 80mm)</button>' +
      '<button class="btn secondary" id="printA4Btn">A4 রিসিপ্ট</button>' +
      '</div></div>'
    );
    if ($('#printSmallBtn')) $('#printSmallBtn').addEventListener('click', function() {
      closeModal(); doPrintReceipt(tx, member, bal, words, labels, payLabels, instLine, 'small');
    });
    if ($('#printA4Btn')) $('#printA4Btn').addEventListener('click', function() {
      closeModal(); doPrintReceipt(tx, member, bal, words, labels, payLabels, instLine, 'a4');
    });
  }

  function doPrintReceipt(tx, member, bal, words, labels, payLabels, instLine, size) {
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) { toast('পপআপ ব্লক করা হয়েছে'); return; }
    const isSmall = size === 'small';
    const css = kpFaceCss() + (isSmall
      ? 'body{font-family:Kalpurush,sans-serif;width:80mm;margin:0 auto;padding:8px;font-size:15px;color:#111}' +
        'h1{font-size:19px;margin:0;text-align:center}h2{font-size:15px;margin:6px 0;text-align:center;border-top:1px dashed #333;border-bottom:1px dashed #333;padding:4px 0}' +
        '.row{display:flex;justify-content:space-between;margin:3px 0;gap:8px}.row span:last-child{font-weight:600;text-align:right}' +
        '.words{font-size:14px;margin:6px 0;font-style:italic}.sig{margin-top:24px;text-align:right;font-size:14px}' +
        '.center{text-align:center}.muted{color:#555;font-size:13px}' +
        '@page{size:auto;margin:3mm}@media print{body{width:80mm}.no-print{display:none}}'
      : 'body{font-family:Kalpurush,sans-serif;max-width:700px;margin:0 auto;padding:32px;color:#134e4a}' +
        'h1{font-size:1.4rem;margin:0;text-align:center;color:#0d9488}h2{font-size:1.1rem;text-align:center;margin:12px 0;border-bottom:2px solid #0d9488;padding-bottom:6px}' +
        '.meta{text-align:center;color:#64748b;font-size:0.9rem;margin-bottom:16px}' +
        'table{width:100%;border-collapse:collapse;margin:12px 0}td{padding:10px 6px;border-bottom:1px solid #e2e8f0}' +
        'td:first-child{color:#64748b;width:40%}td:last-child{font-weight:600;text-align:right}' +
        '.words{background:#f0fdfa;padding:10px;border-radius:8px;margin:12px 0;font-size:0.95rem}' +
        '.sig{margin-top:48px;display:flex;justify-content:space-between}.sig div{text-align:center;min-width:140px;border-top:1px solid #333;padding-top:6px;font-size:0.85rem}' +
        '@media print{.no-print{display:none}}');

    let body;
    if (isSmall) {
      body = '<div class="center"><img src="' + kpLogoSrc() + '" width="64" height="64" style="border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div>' +
        '<h1>বন্ধু সঞ্চয় সমিতি</h1>' +
        '<div class="center muted">জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম</div>' +
        '<h2>' + (tx.type === 'onetime' ? 'এককালীন জমার রসিদ' : (tx.type === 'deposit' ? 'মাসিক জমার রসিদ' : 'উত্তোলনের রসিদ')) + '</h2>' +
        '<div class="row"><span>Receipt No</span><span>' + (tx.receiptNo || '—') + '</span></div>' +
        '<div class="row"><span>Date</span><span>' + formatDate(tx.date) + '</span></div>' +
        '<div class="row"><span>Member</span><span>' + (member ? member.name : '—') + '</span></div>' +
        '<div class="row"><span>Member ID</span><span>' + (member && member.memberCode ? member.memberCode : '—') + '</span></div>' +
        '<div class="row"><span>Type</span><span>' + (labels[tx.type] || tx.type) + '</span></div>' +
        '<div class="row"><span>Amount</span><span>' + formatMoney(tx.amount) + '</span></div>' +
        '<div class="words">' + words + '</div>' +
        '<div class="row"><span>Payment</span><span>' + (payLabels[tx.paymentMethod] || tx.paymentMethod || 'নগদ') + '</span></div>' +
        (instLine ? '<div class="row"><span>কিস্তি</span><span>' + instLine + '</span></div>' : '') +
        '<div class="row"><span>Current Balance</span><span>' + formatMoney(bal) + '</span></div>' +
        authSignatureHtml({ align: 'right', small: true, imgHeight: 40 }) +
        '<div class="center muted" style="margin-top:12px">ধন্যবাদ</div>';
    } else {
      body = '<div style="text-align:center"><img src="' + kpLogoSrc() + '" width="80" height="80" style="border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div>' +
        '<h1>বন্ধু সঞ্চয় সমিতি</h1>' +
        '<div class="meta">জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম<br>জোরারগঞ্জ আদর্শ স্কুল ২০০২ ব্যাচ দ্বারা পরিচালিত</div>' +
        '<h2>' + (tx.type === 'onetime' ? 'এককালীন জমার রসিদ / One-time Deposit' : (tx.type === 'deposit' ? 'মাসিক জমার রসিদ / Monthly Deposit' : 'উত্তোলনের রসিদ / Withdrawal Receipt')) + '</h2>' +
        '<table>' +
        '<tr><td>Receipt No</td><td>' + (tx.receiptNo || '—') + '</td></tr>' +
        '<tr><td>Date</td><td>' + formatDate(tx.date) + '</td></tr>' +
        '<tr><td>Member Name</td><td>' + (member ? member.name : '—') + '</td></tr>' +
        '<tr><td>Member ID</td><td>' + (member && member.memberCode ? member.memberCode : '—') + '</td></tr>' +
        '<tr><td>Transaction Type</td><td>' + (labels[tx.type] || tx.type) + '</td></tr>' +
        '<tr><td>Amount</td><td>' + formatMoney(tx.amount) + '</td></tr>' +
        '<tr><td>Payment Method</td><td>' + (payLabels[tx.paymentMethod] || tx.paymentMethod || 'নগদ') + '</td></tr>' +
        (instLine ? '<tr><td>কিস্তি মাস</td><td>' + instLine + '</td></tr>' : '') +
        '<tr><td>Current Balance</td><td>' + formatMoney(bal) + '</td></tr>' +
        '</table>' +
        '<div class="words"><strong>Amount in Words:</strong> ' + words + '</div>' +
        (tx.note ? '<p style="color:#64748b;font-size:0.9rem">নোট: ' + tx.note + '</p>' : '') +
        '<div style="margin-top:40px;display:flex;justify-content:space-between;align-items:flex-end;gap:24px">' +
        '<div style="text-align:center;min-width:140px"><div style="border-top:1px solid #333;padding-top:6px;font-size:0.85rem">সদস্যের স্বাক্ষর</div></div>' +
        authSignatureHtml({ align: 'center', imgHeight: 56 }) +
        '</div>' +
        '<p style="text-align:center;margin-top:24px;color:#64748b;font-size:0.85rem">তারিখ: ' + formatDate(today()) + '</p>';
    }

    w.document.write('<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>Receipt ' +
      (tx.receiptNo || '') + '</title><style>' + css + '</style></head><body>' + body +
      '<p class="no-print" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="padding:10px 24px;background:#0d9488;color:#fff;border:none;border-radius:8px;cursor:pointer">প্রিন্ট / Save as PDF</button></p>' +
      KP_PRINT_SCRIPT + '</body></html>');
    w.document.close();
  }

  // ===== BANK MODULE =====
  function renderBank() {
    $('#bankTotalBalance').textContent = formatMoney(getTotalBankBalance());
    $('#bankAccountCount').textContent = data.bankAccounts.length.toLocaleString('bn-BD');

    const accList = $('#bankAccountsList');
    if (data.bankAccounts.length === 0) {
      accList.innerHTML = '<div class="empty-state">কোনো ব্যাংক হিসাব নেই। নতুন হিসাব যোগ করুন।</div>';
    } else {
      accList.innerHTML = data.bankAccounts.map(a => {
        const bal = getAccountBalance(a.id);
        return `
          <div class="member-card bank-card" data-id="${a.id}">
            <div class="member-avatar" style="background:linear-gradient(135deg,#0284c7,#0ea5e9)">🏦</div>
            <div class="member-info">
              <h3>${escapeHtml(a.bankName)}</h3>
              <p>${escapeHtml(a.accountName)} · ${escapeHtml(a.accountNumber || '')}</p>
              <p style="font-size:0.75rem;color:var(--text-secondary)">${escapeHtml(a.branch || '')} · ${escapeHtml(a.accountType || '')}</p>
            </div>
            <div class="member-stats">
              <div class="savings">${formatMoney(bal)}</div>
            </div>
          </div>
        `;
      }).join('');
      accList.querySelectorAll('.bank-card').forEach(card => {
        card.addEventListener('click', () => showBankAccountDetail(card.dataset.id));
      });
    }

    const filterSel = $('#bankTxFilterAccount');
    if (filterSel) {
      const current = filterSel.value;
      filterSel.innerHTML = '<option value="all">সব হিসাব</option>' +
        data.bankAccounts.map(a => `<option value="${a.id}">${escapeHtml(a.bankName)} - ${escapeHtml(a.accountName)}</option>`).join('');
      if (current) filterSel.value = current;
    }

    renderBankTransactions();
  }

  function renderBankTransactions() {
    const accFilter = $('#bankTxFilterAccount')?.value || 'all';
    const typeFilter = $('#bankTxFilterType')?.value || 'all';
    let list = [...data.bankTransactions];
    if (accFilter !== 'all') list = list.filter(t => t.accountId === accFilter);
    if (typeFilter !== 'all') {
      if (typeFilter === 'transfer') {
        list = list.filter(t => t.type === 'transfer' || t.type === 'transfer_in' || t.type === 'transfer_out');
      } else {
        list = list.filter(t => t.type === typeFilter);
      }
    }
    list.sort((a, b) => new Date(b.date + 'T' + (b.time || '00:00')) - new Date(a.date + 'T' + (a.time || '00:00')));

    const el = $('#bankTxList');
    if (list.length === 0) {
      el.innerHTML = '<div class="empty-state">কোনো ব্যাংক লেনদেন নেই</div>';
      return;
    }
    el.innerHTML = list.map(t => renderBankTxItem(t)).join('');
  }

  function renderBankTxItem(t) {
    const acc = data.bankAccounts.find(a => a.id === t.accountId);
    const icons = {
      deposit: '⬇️', withdrawal: '⬆️', transfer: '🔄',
      transfer_in: '⬇️', transfer_out: '⬆️'
    };
    const labels = {
      deposit: 'জমা', withdrawal: 'উত্তোলন', transfer: 'ট্রান্সফার',
      transfer_in: 'ট্রান্সফার ইন', transfer_out: 'ট্রান্সফার আউট'
    };
    const isPlus = t.type === 'deposit' || t.type === 'transfer_in';
    return `
      <div class="tx-item">
        <div class="tx-icon ${isPlus ? 'deposit' : 'withdraw'}">${icons[t.type] || '💰'}</div>
        <div class="tx-details">
          <h4>${labels[t.type] || t.type} — ${escapeHtml(acc ? acc.bankName : 'অজানা')}</h4>
          <p>${formatDate(t.date)}${t.referenceNo ? ' · Ref: ' + escapeHtml(t.referenceNo) : ''}${t.description ? ' · ' + escapeHtml(t.description) : ''}</p>
        </div>
        <div class="tx-amount ${isPlus ? 'plus' : 'minus'}">${isPlus ? '+' : '−'}${formatMoney(t.amount)}</div>
      </div>
    `;
  }

  function showBankAccountDetail(id) {
    const a = data.bankAccounts.find(x => x.id === id);
    if (!a) return;
    const bal = getAccountBalance(id);
    const txs = data.bankTransactions
      .filter(t => t.accountId === id)
      .sort((x, y) => new Date(y.date) - new Date(x.date))
      .slice(0, 15);

    openModal(a.bankName, `
      <div class="form">
        <div class="stats-row">
          <div class="mini-stat"><span>বর্তমান ব্যালেন্স</span><strong>${formatMoney(bal)}</strong></div>
          <div class="mini-stat"><span>ওপেনিং ব্যালেন্স</span><strong>${formatMoney(a.openingBalance)}</strong></div>
        </div>
        <div class="form-group"><label>অ্যাকাউন্ট নাম</label><p>${escapeHtml(a.accountName)}</p></div>
        <div class="form-group"><label>অ্যাকাউন্ট নম্বর</label><p>${escapeHtml(a.accountNumber || '—')}</p></div>
        <div class="form-group"><label>শাখা</label><p>${escapeHtml(a.branch || '—')}</p></div>
        <div class="form-group"><label>অ্যাকাউন্ট টাইপ</label><p>${escapeHtml(a.accountType || '—')}</p></div>
        ${a.note ? `<div class="form-group"><label>নোট</label><p>${escapeHtml(a.note)}</p></div>` : ''}
        <h4 style="margin-top:8px">সাম্প্রতিক লেনদেন</h4>
        <div class="tx-list" style="max-height:180px;overflow:auto">
          ${txs.length ? txs.map(t => renderBankTxItem(t)).join('') : '<div class="empty-state">কোনো লেনদেন নেই</div>'}
        </div>
        <div class="form-actions">
          <button class="btn secondary" id="editBankAccBtn">সম্পাদনা</button>
          <button class="btn danger" id="deleteBankAccBtn">মুছুন</button>
        </div>
      </div>
    `);
    $('#editBankAccBtn')?.addEventListener('click', () => { closeModal(); showBankAccountForm(a); });
    $('#deleteBankAccBtn')?.addEventListener('click', () => {
      if (confirm(`"${a.bankName} - ${a.accountName}" হিসাব মুছে ফেলতে চান? এর সব লেনদেনও মুছে যাবে।`)) {
        data.bankAccounts = data.bankAccounts.filter(x => x.id !== id);
        data.bankTransactions = data.bankTransactions.filter(t => t.accountId !== id);
        saveData();
        closeModal();
        renderBank();
        toast('ব্যাংক হিসাব মুছে ফেলা হয়েছে');
      }
    });
  }

  function showBankAccountForm(account = null) {
    const isEdit = !!account;
    openModal(isEdit ? 'ব্যাংক হিসাব সম্পাদনা' : 'নতুন ব্যাংক হিসাব', `
      <form id="bankAccForm" class="form">
        <div class="form-group">
          <label>ব্যাংকের নাম *</label>
          <input type="text" name="bankName" required value="${account ? escapeHtml(account.bankName) : ''}" placeholder="যেমন: সোনালী ব্যাংক">
        </div>
        <div class="form-group">
          <label>শাখা</label>
          <input type="text" name="branch" value="${account ? escapeHtml(account.branch || '') : ''}" placeholder="শাখার নাম">
        </div>
        <div class="form-group">
          <label>অ্যাকাউন্ট নাম *</label>
          <input type="text" name="accountName" required value="${account ? escapeHtml(account.accountName) : ''}" placeholder="সমিতির নাম / অ্যাকাউন্ট হোল্ডার">
        </div>
        <div class="form-group">
          <label>অ্যাকাউন্ট নম্বর</label>
          <input type="text" name="accountNumber" value="${account ? escapeHtml(account.accountNumber || '') : ''}" placeholder="অ্যাকাউন্ট নম্বর">
        </div>
        <div class="form-group">
          <label>অ্যাকাউন্ট টাইপ</label>
          <select name="accountType">
            <option value="Savings" ${account && account.accountType === 'Savings' ? 'selected' : ''}>Savings</option>
            <option value="Current" ${account && account.accountType === 'Current' ? 'selected' : ''}>Current</option>
            <option value="SND" ${account && account.accountType === 'SND' ? 'selected' : ''}>SND</option>
            <option value="Other" ${account && account.accountType === 'Other' ? 'selected' : ''}>Other</option>
          </select>
        </div>
        <div class="form-group">
          <label>ওপেনিং ব্যালেন্স (৳)</label>
          <input type="number" name="openingBalance" step="0.01" value="${account ? (account.openingBalance || 0) : 0}">
          ${isEdit ? '<small style="color:var(--text-secondary);font-size:0.8rem">ওপেনিং ব্যালেন্স পরিবর্তন করলে বর্তমান ব্যালেন্স স্বয়ংক্রিয় আপডেট হবে</small>' : ''}
        </div>
        <div class="form-group">
          <label>নোট</label>
          <textarea name="note" rows="2" placeholder="ঐচ্ছিক">${account ? escapeHtml(account.note || '') : ''}</textarea>
        </div>
        <div class="form-actions">
          <button type="button" class="btn secondary" id="cancelBtn">বাতিল</button>
          <button type="submit" class="btn primary">${isEdit ? 'আপডেট' : 'যোগ করুন'}</button>
        </div>
      </form>
    `);
    $('#cancelBtn').addEventListener('click', closeModal);
    $('#bankAccForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const obj = {
        bankName: fd.get('bankName').trim(),
        branch: fd.get('branch').trim(),
        accountName: fd.get('accountName').trim(),
        accountNumber: fd.get('accountNumber').trim(),
        accountType: fd.get('accountType'),
        openingBalance: Number(fd.get('openingBalance')) || 0,
        note: fd.get('note').trim()
      };
      if (!obj.bankName || !obj.accountName) return toast('ব্যাংকের নাম ও অ্যাকাউন্ট নাম আবশ্যক');
      if (isEdit) {
        const idx = data.bankAccounts.findIndex(x => x.id === account.id);
        if (idx >= 0) data.bankAccounts[idx] = { ...account, ...obj };
        toast('হিসাব আপডেট হয়েছে');
      } else {
        data.bankAccounts.push({ id: uid(), ...obj, createdAt: new Date().toISOString() });
        toast('নতুন ব্যাংক হিসাব যোগ হয়েছে');
      }
      saveData();
      closeModal();
      renderBank();
    });
  }

  function showBankTxForm() {
    if (data.bankAccounts.length === 0) {
      toast('আগে অন্তত একটি ব্যাংক হিসাব যোগ করুন');
      return;
    }
    const accOpts = data.bankAccounts
      .map(a => `<option value="${a.id}">${escapeHtml(a.bankName)} — ${escapeHtml(a.accountName)}</option>`)
      .join('');

    openModal('নতুন ব্যাংক লেনদেন', `
      <form id="bankTxForm" class="form">
        <div class="form-group">
          <label>ব্যাংক হিসাব *</label>
          <select name="accountId" required>${accOpts}</select>
        </div>
        <div class="form-group">
          <label>ধরন *</label>
          <select name="type" required>
            <option value="deposit">জমা (Deposit)</option>
            <option value="withdrawal">উত্তোলন (Withdrawal)</option>
            <option value="transfer_in">ট্রান্সফার ইন</option>
            <option value="transfer_out">ট্রান্সফার আউট</option>
          </select>
        </div>
        <div class="form-group">
          <label>পরিমাণ (৳) *</label>
          <input type="number" name="amount" min="0.01" step="0.01" required placeholder="যেমন: 10000">
        </div>
        <div class="form-group">
          <label>তারিখ *</label>
          <input type="date" name="date" value="${today()}" required>
        </div>
        <div class="form-group">
          <label>বিবরণ (Description)</label>
          <input type="text" name="description" placeholder="লেনদেনের বিবরণ">
        </div>
        <div class="form-group">
          <label>রেফারেন্স নং (Reference No)</label>
          <input type="text" name="referenceNo" placeholder="চেক নং / ট্রানজেকশন আইডি">
        </div>
        <div class="form-actions">
          <button type="button" class="btn secondary" id="cancelBtn">বাতিল</button>
          <button type="submit" class="btn primary">সংরক্ষণ</button>
        </div>
      </form>
    `);
    $('#cancelBtn').addEventListener('click', closeModal);
    $('#bankTxForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const amount = Number(fd.get('amount'));
      if (!amount || amount <= 0) return toast('সঠিক পরিমাণ দিন');
      const type = fd.get('type');
      const accountId = fd.get('accountId');

      if (type === 'withdrawal' || type === 'transfer_out') {
        const bal = getAccountBalance(accountId);
        if (amount > bal) {
          if (!confirm(`বর্তমান ব্যালেন্স ${formatMoney(bal)}। উত্তোলন/ট্রান্সফারের পর ব্যালেন্স ঋণাত্মক হবে। চালিয়ে যেতে চান?`)) {
            return;
          }
        }
      }

      data.bankTransactions.push({
        id: uid(),
        accountId,
        type,
        amount,
        date: fd.get('date') || today(),
        time: new Date().toTimeString().slice(0, 5),
        description: fd.get('description').trim(),
        referenceNo: fd.get('referenceNo').trim(),
        createdAt: new Date().toISOString()
      });
      saveData();
      closeModal();
      renderBank();
      toast('ব্যাংক লেনদেন সংরক্ষিত হয়েছে');
    });
  }


  // ===== FDR MODULE =====
  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    const now = new Date();
    now.setHours(0,0,0,0);
    d.setHours(0,0,0,0);
    return Math.ceil((d - now) / (1000 * 60 * 60 * 24));
  }

  function calcMaturityDate(openingDate, tenureMonths) {
    if (!openingDate || !tenureMonths) return '';
    const d = new Date(openingDate);
    d.setMonth(d.getMonth() + Number(tenureMonths));
    return d.toISOString().slice(0, 10);
  }

  function estimateInterest(principal, rate, tenureMonths) {
    const p = Number(principal) || 0;
    const r = Number(rate) || 0;
    const m = Number(tenureMonths) || 0;
    return p * (r / 100) * (m / 12);
  }

  function getFdrProfit(f) {
    if (f.profitAmount != null && f.profitAmount !== '' && !isNaN(Number(f.profitAmount))) {
      return Number(f.profitAmount);
    }
    return estimateInterest(f.principalAmount, f.interestRate, f.tenureMonths || parseTenureMonths(f.tenure));
  }

  function getFdrMaturityAmount(f) {
    return (Number(f.principalAmount) || 0) + getFdrProfit(f);
  }

  function parseTenureMonths(tenure) {
    if (!tenure) return 0;
    if (typeof tenure === 'number') return tenure;
    const s = String(tenure).toLowerCase();
    const num = parseFloat(s);
    if (s.includes('year') || s.includes('\u09ac\u099b\u09b0') || s.includes('yr')) return (num || 1) * 12;
    if (s.includes('month') || s.includes('\u09ae\u09be\u09b8')) return num || 0;
    return num || 0;
  }

  function getFdrStatusLabel(status) {
    const map = { active: '\u09b8\u0995\u09cd\u09b0\u09bf\u09df', matured: '\u09ae\u09c7\u09df\u09be\u09a6\u09cb\u09a4\u09cd\u09a4\u09c0\u09b0\u09cd\u09a3', renewed: '\u09a8\u09ac\u09be\u09df\u09a8\u0995\u09c3\u09a4', closed: '\u09ac\u09a8\u09cd\u09a7' };
    return map[status] || status;
  }

  function getFdrTotalPrincipal() {
    return data.fdrs
      .filter(f => f.status === 'active' || f.status === 'matured')
      .reduce((s, f) => s + (Number(f.principalAmount) || 0), 0);
  }

  function getMaturingFdrs(withinDays) {
    withinDays = withinDays || 30;
    return data.fdrs.filter(f => {
      if (f.status !== 'active') return false;
      const days = daysUntil(f.maturityDate);
      return days !== null && days <= withinDays;
    }).sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate));
  }

  function autoUpdateFdrStatuses() {
    let changed = false;
    data.fdrs.forEach(f => {
      if (f.status === 'active') {
        const days = daysUntil(f.maturityDate);
        if (days !== null && days < 0) {
          f.status = 'matured';
          f.history = f.history || [];
          f.history.push({ date: today(), action: 'auto_matured', details: '\u09ae\u09c7\u09df\u09be\u09a6 \u09aa\u09c2\u09b0\u09cd\u09a3 \u09b9\u09df\u09c7\u099b\u09c7 (\u09b8\u09cd\u09ac\u09df\u0982\u0995\u09cd\u09b0\u09bf\u09df)' });
          changed = true;
        }
      }
    });
    if (changed) saveData();
  }

  function renderDashFdrAlerts() {
    const maturing = getMaturingFdrs(30);
    const card = $('#dashFdrAlertCard');
    const list = $('#dashFdrAlertList');
    if (!card || !list) return;
    if (maturing.length === 0) { card.style.display = 'none'; return; }
    card.style.display = 'block';
    list.innerHTML = maturing.slice(0, 5).map(f => {
      const days = daysUntil(f.maturityDate);
      const label = days < 0 ? '\u09ae\u09c7\u09df\u09be\u09a6\u09cb\u09a4\u09cd\u09a4\u09c0\u09b0\u09cd\u09a3' : days === 0 ? '\u0986\u099c \u09ae\u09c7\u099a\u09bf\u0989\u09b0' : days + ' \u09a6\u09bf\u09a8 \u09ac\u09be\u0995\u09bf';
      return '<div class="tx-item"><div class="tx-icon loan">\ud83d\udcc4</div><div class="tx-details"><h4>' +
        escapeHtml(f.fdrNumber) + ' \u2014 ' + escapeHtml(f.bankName) + '</h4><p>' +
        formatMoney(f.principalAmount) + ' \u00b7 ' + label + '</p></div><div class="tx-amount minus">' +
        formatDate(f.maturityDate) + '</div></div>';
    }).join('');
  }

  function renderFdr() {
    autoUpdateFdrStatuses();
    const statusFilter = ($('#fdrFilterStatus') && $('#fdrFilterStatus').value) || 'all';
    const active = data.fdrs.filter(f => f.status === 'active');
    const totalP = getFdrTotalPrincipal();
    const estInt = active.reduce((s, f) => s + getFdrProfit(f), 0);
    if ($('#fdrTotalPrincipal')) $('#fdrTotalPrincipal').textContent = formatMoney(totalP);
    if ($('#fdrActiveCount')) $('#fdrActiveCount').textContent = active.length.toLocaleString('bn-BD');
    if ($('#fdrEstInterest')) $('#fdrEstInterest').textContent = formatMoney(estInt);

    const maturing = getMaturingFdrs(30);
    const alertBox = $('#fdrMaturityAlert');
    const alertList = $('#fdrAlertList');
    if (alertBox && alertList) {
      if (maturing.length > 0) {
        alertBox.style.display = 'block';
        alertList.innerHTML = maturing.map(f => {
          const days = daysUntil(f.maturityDate);
          const label = days < 0 ? '\u09ae\u09c7\u09df\u09be\u09a6\u09cb\u09a4\u09cd\u09a4\u09c0\u09b0\u09cd\u09a3' : days === 0 ? '\u0986\u099c \u09ae\u09c7\u099a\u09bf\u0989\u09b0' : days + ' \u09a6\u09bf\u09a8 \u09ac\u09be\u0995\u09bf';
          return '<div class="tx-item"><div class="tx-icon loan">\u26a0\ufe0f</div><div class="tx-details"><h4>' +
            escapeHtml(f.fdrNumber) + ' \u2014 ' + escapeHtml(f.bankName) + '</h4><p>' +
            formatMoney(f.principalAmount) + ' \u00b7 \u09ae\u09c7\u099a\u09bf\u0989\u09b0\u09bf\u099f\u09bf: ' + formatDate(f.maturityDate) + ' (' + label +
            ')</p></div><button class="btn secondary" style="padding:6px 12px;font-size:0.85rem" data-renew="' +
            f.id + '">\u09a8\u09ac\u09be\u09df\u09a8</button></div>';
        }).join('');
        alertList.querySelectorAll('[data-renew]').forEach(btn => {
          btn.addEventListener('click', function(e) {
            e.stopPropagation();
            const f = data.fdrs.find(x => x.id === btn.dataset.renew);
            if (f) showRenewFdr(f);
          });
        });
      } else {
        alertBox.style.display = 'none';
      }
    }

    let list = data.fdrs.slice();
    if (statusFilter !== 'all') list = list.filter(f => f.status === statusFilter);
    list.sort((a, b) => new Date(b.openingDate || 0) - new Date(a.openingDate || 0));
    const el = $('#fdrList');
    if (!el) return;
    if (list.length === 0) {
      el.innerHTML = '<div class="empty-state">\u0995\u09cb\u09a8\u09cb FDR \u09a8\u09c7\u0987\u0964 \u09a8\u09a4\u09c1\u09a8 FDR \u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8\u0964</div>';
      return;
    }
    el.innerHTML = list.map(f => {
      const days = daysUntil(f.maturityDate);
      let badge = getFdrStatusLabel(f.status);
      let badgeColor = 'var(--success)';
      if (f.status === 'matured') badgeColor = 'var(--warning)';
      if (f.status === 'renewed' || f.status === 'closed') badgeColor = 'var(--text-secondary)';
      if (f.status === 'active' && days !== null && days <= 30) badgeColor = 'var(--danger)';
      return '<div class="member-card fdr-card" data-id="' + f.id + '">' +
        '<div class="member-avatar" style="background:linear-gradient(135deg,#7c3aed,#a78bfa);font-size:1rem">FDR</div>' +
        '<div class="member-info"><h3>' + escapeHtml(f.fdrNumber || '\u2014') + '</h3>' +
        '<p>' + escapeHtml(f.bankName) + ' \u00b7 ' + escapeHtml(f.branch || '') + '</p>' +
        '<p style="font-size:0.75rem;color:var(--text-secondary)">Principal: ' + formatMoney(f.principalAmount) +
        ' · মুনাফা: ' + formatMoney(getFdrProfit(f)) +
        ' · ' + (f.interestRate || 0) + '% · মেচিউর: ' + formatDate(f.maturityDate) + '</p>' +
        '<span style="font-size:0.7rem;font-weight:600;color:' + badgeColor + '">' + badge + '</span></div>' +
        '<div class="member-stats"><div class="savings">' + formatMoney(getFdrMaturityAmount(f)) +
        '</div><div style="font-size:0.7rem;color:var(--text-secondary)">\u09ae\u09c7\u099a\u09bf\u0989\u09b0\u09bf\u099f\u09bf \u09ae\u09c2\u09b2\u09cd\u09af</div></div></div>';
    }).join('');
    el.querySelectorAll('.fdr-card').forEach(card => {
      card.addEventListener('click', function() { showFdrDetail(card.dataset.id); });
    });
  }

  function showFdrDetail(id) {
    const f = data.fdrs.find(x => x.id === id);
    if (!f) return;
    const interest = getFdrProfit(f);
    const maturityAmt = (Number(f.principalAmount) || 0) + interest;
    const days = daysUntil(f.maturityDate);
    const daysLabel = days === null ? '\u2014' : days < 0 ? (Math.abs(days) + ' \u09a6\u09bf\u09a8 \u0985\u09a4\u09bf\u0995\u09cd\u09b0\u09be\u09a8\u09cd\u09a4') : days === 0 ? '\u0986\u099c' : (days + ' \u09a6\u09bf\u09a8 \u09ac\u09be\u0995\u09bf');
    const historyHtml = (f.history || []).slice().reverse().map(h => {
      const actMap = { created: '\u09a4\u09c8\u09b0\u09bf', renewed: '\u09a8\u09ac\u09be\u09df\u09a8', edited: '\u09b8\u09ae\u09cd\u09aa\u09be\u09a6\u09a8\u09be', auto_matured: '\u09ae\u09c7\u09df\u09be\u09a6\u09cb\u09a4\u09cd\u09a4\u09c0\u09b0\u09cd\u09a3', closed: '\u09ac\u09a8\u09cd\u09a7' };
      const actLabel = actMap[h.action] || h.action;
      return '<div class="tx-item"><div class="tx-icon deposit">\ud83d\udccb</div><div class="tx-details"><h4>' +
        escapeHtml(actLabel) + '</h4><p>' + formatDate(h.date) + (h.details ? ' \u00b7 ' + escapeHtml(h.details) : '') +
        '</p></div></div>';
    }).join('') || '<div class="empty-state">\u0995\u09cb\u09a8\u09cb \u09b9\u09bf\u09b8\u09cd\u099f\u09b0\u09bf \u09a8\u09c7\u0987</div>';

    openModal('FDR: ' + (f.fdrNumber || ''),
      '<div class="form">' +
      '<div class="stats-row"><div class="mini-stat"><span>Principal</span><strong>' + formatMoney(f.principalAmount) +
      '</strong></div><div class="mini-stat"><span>মুনাফার পরিমাণ</span><strong style="color:var(--success)">' + formatMoney(interest) + '</strong></div></div>' +
      '<div class="stats-row"><div class="mini-stat"><span>মেচিউরিটি মূল্য</span><strong>' + formatMoney(maturityAmt) + '</strong></div></div>' +
      '<div class="form-group"><label>FDR Number</label><p>' + escapeHtml(f.fdrNumber || '\u2014') + '</p></div>' +
      '<div class="form-group"><label>\u09ac\u09cd\u09af\u09be\u0982\u0995 / \u09b6\u09be\u0996\u09be</label><p>' + escapeHtml(f.bankName) + ' \u00b7 ' + escapeHtml(f.branch || '\u2014') + '</p></div>' +
      '<div class="form-group"><label>\u0985\u09cd\u09af\u09be\u0995\u09be\u0989\u09a8\u09cd\u099f \u09a8\u09ae\u09cd\u09ac\u09b0</label><p>' + escapeHtml(f.accountNumber || '\u2014') + '</p></div>' +
      '<div class="form-group"><label>\u0993\u09aa\u09c7\u09a8\u09bf\u0982 \u09a4\u09be\u09b0\u09bf\u0996</label><p>' + formatDate(f.openingDate) + '</p></div>' +
      '<div class="form-group"><label>\u09b8\u09c1\u09a6\u09c7\u09b0 \u09b9\u09be\u09b0</label><p>' + (f.interestRate || 0) + '% \u00b7 Tenure: ' +
      escapeHtml(f.tenure || (f.tenureMonths ? f.tenureMonths + ' \u09ae\u09be\u09b8' : '\u2014')) + '</p></div>' +
      '<div class="form-group"><label>\u09ae\u09c7\u099a\u09bf\u0989\u09b0\u09bf\u099f\u09bf \u09a4\u09be\u09b0\u09bf\u0996</label><p>' + formatDate(f.maturityDate) + ' (' + daysLabel + ')</p></div>' +
      (f.renewalDate ? '<div class="form-group"><label>\u09b8\u09b0\u09cd\u09ac\u09b6\u09c7\u09b7 \u09a8\u09ac\u09be\u09df\u09a8</label><p>' + formatDate(f.renewalDate) + '</p></div>' : '') +
      '<div class="form-group"><label>\u09b8\u09cd\u099f\u09cd\u09af\u09be\u099f\u09be\u09b8</label><p>' + getFdrStatusLabel(f.status) + '</p></div>' +
      (f.note ? '<div class="form-group"><label>\u09a8\u09cb\u099f</label><p>' + escapeHtml(f.note) + '</p></div>' : '') +
      '<div class="form-group"><label>\u0986\u09a8\u09c1\u09ae\u09be\u09a8\u09bf\u0995 \u09b8\u09c1\u09a6 (\u09b8\u09bf\u09ae\u09cd\u09aa\u09b2)</label><p>' + formatMoney(interest) + '</p></div>' +
      '<h4 style="margin-top:12px">FDR History</h4><div class="tx-list" style="max-height:140px;overflow:auto">' + historyHtml + '</div>' +
      '<div class="form-actions" style="flex-wrap:wrap">' +
      '<button class="btn secondary" id="fdrStatementBtn">Statement</button>' +
      '<button class="btn secondary" id="fdrPdfBtn">PDF \u09b0\u09bf\u09aa\u09cb\u09b0\u09cd\u099f</button>' +
      ((f.status === 'active' || f.status === 'matured') ? '<button class="btn primary" id="fdrRenewBtn">\u09a8\u09ac\u09be\u09df\u09a8 (Renew)</button>' : '') +
      '<button class="btn secondary" id="fdrEditBtn">\u09b8\u09ae\u09cd\u09aa\u09be\u09a6\u09a8\u09be</button>' +
      '<button class="btn danger" id="fdrDeleteBtn">\u09ae\u09c1\u099b\u09c1\u09a8</button></div></div>'
    );

    if ($('#fdrEditBtn')) $('#fdrEditBtn').addEventListener('click', function() { closeModal(); showFdrForm(f); });
    if ($('#fdrRenewBtn')) $('#fdrRenewBtn').addEventListener('click', function() { closeModal(); showRenewFdr(f); });
    if ($('#fdrStatementBtn')) $('#fdrStatementBtn').addEventListener('click', function() { closeModal(); showFdrStatement(f); });
    if ($('#fdrPdfBtn')) $('#fdrPdfBtn').addEventListener('click', function() { closeModal(); printFdrPdf(f); });
    if ($('#fdrDeleteBtn')) $('#fdrDeleteBtn').addEventListener('click', function() {
      if (confirm('FDR ' + f.fdrNumber + ' \u09ae\u09c1\u099b\u09c7 \u09ab\u09c7\u09b2\u09a4\u09c7 \u099a\u09be\u09a8?')) {
        data.fdrs = data.fdrs.filter(x => x.id !== id);
        saveData();
        closeModal();
        renderFdr();
        toast('FDR \u09ae\u09c1\u099b\u09c7 \u09ab\u09c7\u09b2\u09be \u09b9\u09df\u09c7\u099b\u09c7');
      }
    });
  }

  function showFdrForm(fdr) {
    const isEdit = !!fdr;
    const tenureMonths = fdr ? (fdr.tenureMonths || parseTenureMonths(fdr.tenure) || '') : '';
    openModal(isEdit ? 'FDR \u09b8\u09ae\u09cd\u09aa\u09be\u09a6\u09a8\u09be' : '\u09a8\u09a4\u09c1\u09a8 FDR',
      '<form id="fdrForm" class="form">' +
      '<div class="form-group"><label>FDR Number *</label><input type="text" name="fdrNumber" required value="' +
      (fdr ? escapeHtml(fdr.fdrNumber || '') : '') + '" placeholder="FDR \u09a8\u09ae\u09cd\u09ac\u09b0"></div>' +
      '<div class="form-group"><label>\u09ac\u09cd\u09af\u09be\u0982\u0995\u09c7\u09b0 \u09a8\u09be\u09ae *</label><input type="text" name="bankName" required value="' +
      (fdr ? escapeHtml(fdr.bankName || '') : '') + '" placeholder="\u09af\u09c7\u09ae\u09a8: \u09b8\u09cb\u09a8\u09be\u09b2\u09c0 \u09ac\u09cd\u09af\u09be\u0982\u0995"></div>' +
      '<div class="form-group"><label>\u09b6\u09be\u0996\u09be</label><input type="text" name="branch" value="' +
      (fdr ? escapeHtml(fdr.branch || '') : '') + '" placeholder="\u09b6\u09be\u0996\u09be\u09b0 \u09a8\u09be\u09ae"></div>' +
      '<div class="form-group"><label>\u0985\u09cd\u09af\u09be\u0995\u09be\u0989\u09a8\u09cd\u099f \u09a8\u09ae\u09cd\u09ac\u09b0</label><input type="text" name="accountNumber" value="' +
      (fdr ? escapeHtml(fdr.accountNumber || '') : '') + '" placeholder="\u09b2\u09bf\u0982\u0995\u09a1 \u0985\u09cd\u09af\u09be\u0995\u09be\u0989\u09a8\u09cd\u099f"></div>' +
      '<div class="form-group"><label>\u0993\u09aa\u09c7\u09a8\u09bf\u0982 \u09a4\u09be\u09b0\u09bf\u0996 *</label><input type="date" name="openingDate" required value="' +
      (fdr ? (fdr.openingDate || '') : today()) + '" id="fdrOpeningDate"></div>' +
      '<div class="form-group"><label>Principal Amount (\u09f3) *</label><input type="number" name="principalAmount" min="1" step="0.01" required value="' +
      (fdr ? (fdr.principalAmount || '') : '') + '" placeholder="\u09ae\u09c2\u09b2 \u0985\u09b0\u09cd\u09a5"></div>' +
      '<div class="form-group"><label>Interest Rate (%) *</label><input type="number" name="interestRate" min="0" step="0.01" required value="' +
      (fdr ? (fdr.interestRate || '') : '') + '" placeholder="যেমন: 8.5" id="fdrInterestRate"></div>' +
      '<div class="form-group"><label>Tenure (মাস) *</label><input type="number" name="tenureMonths" min="1" step="1" required value="' +
      tenureMonths + '" placeholder="যেমন: 12" id="fdrTenureMonths"></div>' +
      '<div class="form-group"><label>মুনাফার পরিমাণ (৳)</label><input type="number" name="profitAmount" min="0" step="0.01" value="' +
      (fdr && fdr.profitAmount != null && fdr.profitAmount !== "" ? fdr.profitAmount : '') +
      '" placeholder="ঐচ্ছিক — খালি রাখলে রেট থেকে হিসাব" id="fdrProfitAmount">' +
      '<small style="color:var(--text-secondary);font-size:0.8rem">প্রকৃত মুনাফা লিখুন; না দিলে সুদের হার থেকে আনুমানিক হবে</small></div>' +
      '<div class="form-group"><label>Maturity Date</label><input type="date" name="maturityDate" value="' +
      (fdr ? (fdr.maturityDate || '') : '') + '" id="fdrMaturityDate">' +
      '<small style="color:var(--text-secondary);font-size:0.8rem">\u0996\u09be\u09b2\u09bf \u09b0\u09be\u0996\u09b2\u09c7 Tenure \u09a5\u09c7\u0995\u09c7 \u0985\u099f\u09cb \u0995\u09cd\u09af\u09be\u09b2\u0995\u09c1\u09b2\u09c7\u099f \u09b9\u09ac\u09c7</small></div>' +
      '<div class="form-group"><label>\u09a8\u09cb\u099f</label><textarea name="note" rows="2">' +
      (fdr ? escapeHtml(fdr.note || '') : '') + '</textarea></div>' +
      '<div class="form-actions"><button type="button" class="btn secondary" id="cancelBtn">\u09ac\u09be\u09a4\u09bf\u09b2</button>' +
      '<button type="submit" class="btn primary">' + (isEdit ? '\u0986\u09aa\u09a1\u09c7\u099f' : '\u09af\u09cb\u0997 \u0995\u09b0\u09c1\u09a8') + '</button></div></form>'
    );

    function syncMaturity() {
      const odEl = document.getElementById('fdrOpeningDate');
      const tmEl = document.getElementById('fdrTenureMonths');
      const md = document.getElementById('fdrMaturityDate');
      const od = odEl && odEl.value;
      const tm = tmEl && tmEl.value;
      if (od && tm && md && !md.dataset.manual) md.value = calcMaturityDate(od, tm);
    }
    const odEl = document.getElementById('fdrOpeningDate');
    const tmEl = document.getElementById('fdrTenureMonths');
    const mdEl = document.getElementById('fdrMaturityDate');
    if (odEl) odEl.addEventListener('change', syncMaturity);
    if (tmEl) tmEl.addEventListener('change', syncMaturity);
    if (mdEl) mdEl.addEventListener('change', function() { this.dataset.manual = '1'; });
    if (!isEdit) syncMaturity();

    $('#cancelBtn').addEventListener('click', closeModal);
    $('#fdrForm').addEventListener('submit', function(e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const tm = Number(fd.get('tenureMonths')) || 0;
      let maturityDate = fd.get('maturityDate') || '';
      if (!maturityDate && fd.get('openingDate') && tm) maturityDate = calcMaturityDate(fd.get('openingDate'), tm);
      const obj = {
        fdrNumber: fd.get('fdrNumber').trim(),
        bankName: fd.get('bankName').trim(),
        branch: fd.get('branch').trim(),
        accountNumber: fd.get('accountNumber').trim(),
        openingDate: fd.get('openingDate'),
        principalAmount: Number(fd.get('principalAmount')) || 0,
        interestRate: Number(fd.get('interestRate')) || 0,
        tenureMonths: tm,
        tenure: tm + ' মাস',
        maturityDate: maturityDate,
        profitAmount: (fd.get('profitAmount') !== '' && fd.get('profitAmount') != null) ? Number(fd.get('profitAmount')) : null,
        note: fd.get('note').trim()
      };
      if (!obj.fdrNumber || !obj.bankName || !obj.openingDate || !obj.principalAmount) return toast('\u0986\u09ac\u09b6\u09cd\u09af\u0995 \u09ab\u09bf\u09b2\u09cd\u09a1 \u09aa\u09c2\u09b0\u09a3 \u0995\u09b0\u09c1\u09a8');
      if (isEdit) {
        const idx = data.fdrs.findIndex(x => x.id === fdr.id);
        if (idx >= 0) {
          const history = fdr.history || [];
          history.push({ date: today(), action: 'edited', details: '\u09a4\u09a5\u09cd\u09af \u0986\u09aa\u09a1\u09c7\u099f \u0995\u09b0\u09be \u09b9\u09df\u09c7\u099b\u09c7' });
          data.fdrs[idx] = Object.assign({}, fdr, obj, { history: history, updatedAt: new Date().toISOString() });
        }
        toast('FDR \u0986\u09aa\u09a1\u09c7\u099f \u09b9\u09df\u09c7\u099b\u09c7');
      } else {
        data.fdrs.push({
          id: uid(),
          fdrNumber: obj.fdrNumber,
          bankName: obj.bankName,
          branch: obj.branch,
          accountNumber: obj.accountNumber,
          openingDate: obj.openingDate,
          principalAmount: obj.principalAmount,
          interestRate: obj.interestRate,
          tenureMonths: obj.tenureMonths,
          tenure: obj.tenure,
          maturityDate: obj.maturityDate,
          profitAmount: obj.profitAmount,
          note: obj.note,
          status: 'active',
          renewalDate: null,
          history: [{ date: today(), action: 'created', details: '\u09a8\u09a4\u09c1\u09a8 FDR \u09a4\u09c8\u09b0\u09bf' }],
          createdAt: new Date().toISOString()
        });
        toast('\u09a8\u09a4\u09c1\u09a8 FDR \u09af\u09cb\u0997 \u09b9\u09df\u09c7\u099b\u09c7');
      }
      saveData();
      closeModal();
      renderFdr();
    });
  }

  function showRenewFdr(fdr) {
    const interest = estimateInterest(fdr.principalAmount, fdr.interestRate, fdr.tenureMonths || parseTenureMonths(fdr.tenure));
    const suggestedPrincipal = (Number(fdr.principalAmount) || 0) + interest;
    openModal('FDR \u09a8\u09ac\u09be\u09df\u09a8: ' + (fdr.fdrNumber || ''),
      '<form id="renewFdrForm" class="form">' +
      '<p style="font-size:0.9rem;color:var(--text-secondary);margin-bottom:8px">\u09aa\u09c1\u09b0\u09a8\u09cb FDR (' + escapeHtml(fdr.fdrNumber) +
      ') \u09a8\u09ac\u09be\u09df\u09a8\u0995\u09c3\u09a4 \u09b9\u09bf\u09b8\u09c7\u09ac\u09c7 \u099a\u09bf\u09b9\u09cd\u09a8\u09bf\u09a4 \u09b9\u09ac\u09c7 \u098f\u09ac\u0982 \u09a8\u09a4\u09c1\u09a8 FDR \u09a4\u09c8\u09b0\u09bf \u09b9\u09ac\u09c7\u0964</p>' +
      '<div class="form-group"><label>\u09a8\u09a4\u09c1\u09a8 FDR Number *</label><input type="text" name="fdrNumber" required value="' +
      escapeHtml(fdr.fdrNumber || '') + '-R" placeholder="\u09a8\u09a4\u09c1\u09a8 FDR \u09a8\u09ae\u09cd\u09ac\u09b0"></div>' +
      '<div class="form-group"><label>\u09a8\u09a4\u09c1\u09a8 Principal (\u09f3) *</label><input type="number" name="principalAmount" min="1" step="0.01" required value="' +
      suggestedPrincipal.toFixed(2) + '"><small style="color:var(--text-secondary);font-size:0.8rem">\u09aa\u09b0\u09be\u09ae\u09b0\u09cd\u09b6: Principal + \u09b8\u09c1\u09a6 = ' +
      formatMoney(suggestedPrincipal) + '</small></div>' +
      '<div class="form-group"><label>Interest Rate (%) *</label><input type="number" name="interestRate" min="0" step="0.01" required value="' +
      (fdr.interestRate || '') + '"></div>' +
      '<div class="form-group"><label>Tenure (\u09ae\u09be\u09b8) *</label><input type="number" name="tenureMonths" min="1" required value="' +
      (fdr.tenureMonths || parseTenureMonths(fdr.tenure) || 12) + '"></div>' +
      '<div class="form-group"><label>\u0993\u09aa\u09c7\u09a8\u09bf\u0982 \u09a4\u09be\u09b0\u09bf\u0996 *</label><input type="date" name="openingDate" required value="' + today() + '"></div>' +
      '<div class="form-group"><label>\u09a8\u09cb\u099f</label><textarea name="note" rows="2">\u09a8\u09ac\u09be\u09df\u09a8 \u2014 \u09aa\u09c2\u09b0\u09cd\u09ac\u09ac\u09b0\u09cd\u09a4\u09c0 FDR: ' +
      escapeHtml(fdr.fdrNumber || '') + '</textarea></div>' +
      '<div class="form-actions"><button type="button" class="btn secondary" id="cancelBtn">\u09ac\u09be\u09a4\u09bf\u09b2</button>' +
      '<button type="submit" class="btn primary">\u09a8\u09ac\u09be\u09df\u09a8 \u0995\u09b0\u09c1\u09a8</button></div></form>'
    );
    $('#cancelBtn').addEventListener('click', closeModal);
    $('#renewFdrForm').addEventListener('submit', function(e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const tenureMonths = Number(fd.get('tenureMonths')) || 12;
      const openingDate = fd.get('openingDate') || today();
      const maturityDate = calcMaturityDate(openingDate, tenureMonths);
      const idx = data.fdrs.findIndex(x => x.id === fdr.id);
      if (idx >= 0) {
        data.fdrs[idx].status = 'renewed';
        data.fdrs[idx].renewalDate = today();
        data.fdrs[idx].history = data.fdrs[idx].history || [];
        data.fdrs[idx].history.push({
          date: today(),
          action: 'renewed',
          details: '\u09a8\u09ac\u09be\u09df\u09a8 \u0995\u09b0\u09be \u09b9\u09df\u09c7\u099b\u09c7 \u2192 \u09a8\u09a4\u09c1\u09a8 FDR: ' + fd.get('fdrNumber').trim()
        });
      }
      data.fdrs.push({
        id: uid(),
        fdrNumber: fd.get('fdrNumber').trim(),
        bankName: fdr.bankName,
        branch: fdr.branch || '',
        accountNumber: fdr.accountNumber || '',
        openingDate: openingDate,
        principalAmount: Number(fd.get('principalAmount')) || 0,
        interestRate: Number(fd.get('interestRate')) || 0,
        tenureMonths: tenureMonths,
        tenure: tenureMonths + ' \u09ae\u09be\u09b8',
        maturityDate: maturityDate,
        renewalDate: today(),
        note: fd.get('note').trim(),
        status: 'active',
        parentFdrId: fdr.id,
        history: [{ date: today(), action: 'created', details: '\u09a8\u09ac\u09be\u09df\u09a8 \u09a5\u09c7\u0995\u09c7 \u09a4\u09c8\u09b0\u09bf \u2014 \u09aa\u09c2\u09b0\u09cd\u09ac\u09ac\u09b0\u09cd\u09a4\u09c0: ' + (fdr.fdrNumber || '') }],
        createdAt: new Date().toISOString()
      });
      saveData();
      closeModal();
      renderFdr();
      toast('FDR \u09b8\u09ab\u09b2\u09ad\u09be\u09ac\u09c7 \u09a8\u09ac\u09be\u09df\u09a8 \u09b9\u09df\u09c7\u099b\u09c7');
    });
  }

  function showFdrStatement(f) {
    const interest = getFdrProfit(f);
    const maturityAmt = (Number(f.principalAmount) || 0) + interest;
    openModal('FDR Statement',
      '<div id="fdrStatementContent" class="form" style="font-size:0.95rem">' +
      '<div style="text-align:center;margin-bottom:12px"><strong>' + escapeHtml(org.name) + '</strong><br>' +
      '<small>' + escapeHtml(org.address) + '</small><br><strong style="margin-top:8px;display:inline-block">FDR Statement</strong></div>' +
      '<div class="report-row"><span>FDR Number</span><strong>' + escapeHtml(f.fdrNumber || '\u2014') + '</strong></div>' +
      '<div class="report-row"><span>Bank</span><strong>' + escapeHtml(f.bankName) + '</strong></div>' +
      '<div class="report-row"><span>Branch</span><strong>' + escapeHtml(f.branch || '\u2014') + '</strong></div>' +
      '<div class="report-row"><span>Account No</span><strong>' + escapeHtml(f.accountNumber || '\u2014') + '</strong></div>' +
      '<div class="report-row"><span>Opening Date</span><strong>' + formatDate(f.openingDate) + '</strong></div>' +
      '<div class="report-row"><span>Principal</span><strong>' + formatMoney(f.principalAmount) + '</strong></div>' +
      '<div class="report-row"><span>মুনাফার পরিমাণ</span><strong>' + formatMoney(interest) + '</strong></div>' +
      '<div class="report-row"><span>Interest Rate</span><strong>' + (f.interestRate || 0) + '%</strong></div>' +
      '<div class="report-row"><span>Tenure</span><strong>' + escapeHtml(f.tenure || (f.tenureMonths + ' \u09ae\u09be\u09b8')) + '</strong></div>' +
      '<div class="report-row"><span>Maturity Date</span><strong>' + formatDate(f.maturityDate) + '</strong></div>' +
      '<div class="report-row"><span>Est. Interest</span><strong>' + formatMoney(interest) + '</strong></div>' +
      '<div class="report-row"><span>Maturity Amount</span><strong>' + formatMoney(maturityAmt) + '</strong></div>' +
      '<div class="report-row"><span>Status</span><strong>' + getFdrStatusLabel(f.status) + '</strong></div>' +
      (f.note ? '<div class="report-row"><span>Note</span><strong>' + escapeHtml(f.note) + '</strong></div>' : '') +
      '<p style="margin-top:12px;font-size:0.8rem;color:var(--text-secondary)">\u09a4\u09be\u09b0\u09bf\u0996: ' + formatDate(today()) +
      ' \u00b7 ' + escapeHtml(org.managed) + '</p></div>' +
      '<div class="form-actions" style="margin-top:12px"><button class="btn primary" id="printStatementBtn">\u09aa\u09cd\u09b0\u09bf\u09a8\u09cd\u099f / PDF</button></div>'
    );
    if ($('#printStatementBtn')) $('#printStatementBtn').addEventListener('click', function() { printFdrPdf(f); });
  }

  function printFdrPdf(f) {
    const interest = getFdrProfit(f);
    const maturityAmt = (Number(f.principalAmount) || 0) + interest;
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) { toast('\u09aa\u09aa\u0986\u09aa \u09ac\u09cd\u09b2\u0995 \u0995\u09b0\u09be \u09b9\u09df\u09c7\u099b\u09c7 \u2014 \u0985\u09a8\u09c1\u09ae\u09a4\u09bf \u09a6\u09bf\u09a8'); return; }
    let histRows = '';
    if (f.history && f.history.length) {
      histRows = '<h2>History</h2><table>' + f.history.map(function(h) {
        return '<tr><td>' + formatDate(h.date) + '</td><td>' + h.action + (h.details ? ' \u2014 ' + h.details : '') + '</td></tr>';
      }).join('') + '</table>';
    }
    w.document.write('<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>FDR Report - ' + (f.fdrNumber || '') +
      '</title><style>' + kpFaceCss() + 'body{font-family:Kalpurush,sans-serif;padding:32px;color:#134e4a;max-width:700px;margin:0 auto}' +
      'h1{font-size:1.4rem;margin:0}h2{font-size:1.1rem;margin:16px 0 8px;border-bottom:2px solid #0d9488;padding-bottom:4px}' +
      '.meta{color:#64748b;font-size:0.9rem;margin-bottom:20px}table{width:100%;border-collapse:collapse;margin:12px 0}' +
      'td{padding:8px 4px;border-bottom:1px solid #e2e8f0}td:first-child{color:#64748b;width:40%}td:last-child{font-weight:600;text-align:right}' +
      '.footer{margin-top:32px;font-size:0.8rem;color:#64748b;text-align:center}@media print{body{padding:16px}.no-print{display:none}}</style></head><body>' +
      '<h1>' + org.name + '</h1><div class="meta">' + org.address + '<br>' + org.managed + '</div>' +
      '<h2>FDR Report / Statement</h2><table>' +
      '<tr><td>FDR Number</td><td>' + (f.fdrNumber || '\u2014') + '</td></tr>' +
      '<tr><td>Bank Name</td><td>' + (f.bankName || '\u2014') + '</td></tr>' +
      '<tr><td>Branch</td><td>' + (f.branch || '\u2014') + '</td></tr>' +
      '<tr><td>Account Number</td><td>' + (f.accountNumber || '\u2014') + '</td></tr>' +
      '<tr><td>Opening Date</td><td>' + formatDate(f.openingDate) + '</td></tr>' +
      '<tr><td>Principal Amount</td><td>' + formatMoney(f.principalAmount) + '</td></tr>' +
      '<tr><td>মুনাফার পরিমাণ</td><td>' + formatMoney(interest) + '</td></tr>' +
      '<tr><td>Interest Rate</td><td>' + (f.interestRate || 0) + '%</td></tr>' +
      '<tr><td>Tenure</td><td>' + (f.tenure || (f.tenureMonths + ' \u09ae\u09be\u09b8')) + '</td></tr>' +
      '<tr><td>Maturity Date</td><td>' + formatDate(f.maturityDate) + '</td></tr>' +
      '<tr><td>Estimated Interest (Simple)</td><td>' + formatMoney(interest) + '</td></tr>' +
      '<tr><td>Maturity Amount</td><td>' + formatMoney(maturityAmt) + '</td></tr>' +
      '<tr><td>Status</td><td>' + getFdrStatusLabel(f.status) + '</td></tr>' +
      (f.renewalDate ? '<tr><td>Last Renewal</td><td>' + formatDate(f.renewalDate) + '</td></tr>' : '') +
      (f.note ? '<tr><td>Note</td><td>' + f.note + '</td></tr>' : '') +
      '</table>' + histRows +
      authSignatureHtml({ align: 'right', imgHeight: 56 }) +
      '<div class="footer">তারিখ: ' + formatDate(today()) + ' · বন্ধু সঞ্চয় সমিতি FDR Report</div>' +
      '<p class="no-print" style="text-align:center;margin-top:24px"><button onclick="window.print()" style="padding:10px 24px;background:#0d9488;color:white;border:none;border-radius:8px;font-size:1rem;cursor:pointer">\u09aa\u09cd\u09b0\u09bf\u09a8\u09cd\u099f / Save as PDF</button></p>' +
      KP_PRINT_SCRIPT + '</body></html>');
    w.document.close();
  }

  // ===== Reports =====
  function renderReportsPage() {
    const now = new Date();
    const monthInput = $('#reportMonth');
    if (monthInput && !monthInput.value) {
      monthInput.value = now.toISOString().slice(0, 7);
    }
    const yearInput = $('#reportYear');
    if (yearInput && !yearInput.value) {
      yearInput.value = String(now.getFullYear());
    }
    window._lastReportData = null;
    if ($('#reportPdfBtn')) $('#reportPdfBtn').style.display = 'none';
    if ($('#reportTxPdfBtn')) $('#reportTxPdfBtn').style.display = 'none';
  }

  function getReportDateRange() {
    const type = ($('#reportType') && $('#reportType').value) || 'monthly';
    if (type === 'monthly') {
      const month = $('#reportMonth') && $('#reportMonth').value;
      if (!month) return null;
      return { type: type, from: month + '-01', to: month + '-31', label: month, prefix: month };
    }
    if (type === 'yearly') {
      const year = ($('#reportYear') && $('#reportYear').value) || '';
      if (!year || year.length !== 4) return null;
      return { type: type, from: year + '-01-01', to: year + '-12-31', label: year, prefix: year, year: year };
    }
    // custom
    const from = $('#reportFrom') && $('#reportFrom').value;
    const to = $('#reportTo') && $('#reportTo').value;
    if (!from || !to) return null;
    if (from > to) return null;
    return { type: type, from: from, to: to, label: from + ' → ' + to, prefix: from + '_to_' + to };
  }

  function filterByRange(items, dateField, range) {
    return items.filter(function(item) {
      const d = item[dateField];
      if (!d) return false;
      return d >= range.from && d <= range.to;
    });
  }

  function buildReportStats(range) {
    const memberTxs = filterByRange(data.transactions, 'date', range);
    const deposit = memberTxs.filter(t => isCreditType(t.type)).reduce((s, t) => s + t.amount, 0);
    const withdraw = memberTxs.filter(t => t.type === 'withdraw').reduce((s, t) => s + t.amount, 0);

    const bankTxs = filterByRange(data.bankTransactions, 'date', range);
    const bankIn = bankTxs.filter(t => t.type === 'deposit' || t.type === 'transfer_in').reduce((s, t) => s + t.amount, 0);
    const bankOut = bankTxs.filter(t => t.type === 'withdrawal' || t.type === 'transfer_out' || t.type === 'transfer').reduce((s, t) => s + t.amount, 0);

    let periodLabel = range.label;
    if (range.type === 'monthly') {
      periodLabel = formatMonth(range.prefix);
    } else if (range.type === 'yearly') {
      periodLabel = formatYear(range.prefix);
    } else if (range.type === 'custom') {
      periodLabel = formatDate(range.from) + ' থেকে ' + formatDate(range.to);
    }

    const activeMembers = data.members.filter(m => (m.status || 'active') === 'active').length;
    const totalMembers = data.members.length;
    const totalSavings = getTotalSavings();
    const fdrActive = data.fdrs.filter(f => f.status === 'active');
    const fdrPrincipal = getFdrTotalPrincipal();

    // সদস্যদের মোট সঞ্চয় — সকল সদস্য
    const byMember = {};
    memberTxs.filter(t => isCreditType(t.type)).forEach(t => {
      byMember[t.memberId] = (byMember[t.memberId] || 0) + t.amount;
    });
    const topDepositors = sortMembersByCode(data.members).map(function(m) {
      return {
        name: m.name || '—',
        code: m.memberCode || '',
        amount: byMember[m.id] || 0,
        previousBalance: Number(m.previousBalance) || 0,
        totalSavings: getMemberSavings(m.id),
        status: m.status || 'active'
      };
    }).sort(function(a, b) { return b.totalSavings - a.totalSavings; });

    const totalPreviousBalance = data.members.reduce(function(s, m) {
      return s + (Number(m.previousBalance) || 0);
    }, 0);
    const totalPeriodDepositAll = topDepositors.reduce(function(s, d) { return s + (Number(d.amount) || 0); }, 0);
    const totalMemberSavingsSum = topDepositors.reduce(function(s, d) { return s + (Number(d.totalSavings) || 0); }, 0);

    return {
      range: range,
      periodLabel: periodLabel,
      deposit: deposit,
      withdraw: withdraw,
      netSavings: deposit - withdraw,
      bankIn: bankIn,
      bankOut: bankOut,
      netBank: bankIn - bankOut,
      bankBalance: getTotalBankBalance(),
      memberTxCount: memberTxs.length,
      bankTxCount: bankTxs.length,
      activeMembers: activeMembers,
      totalMembers: totalMembers,
      totalSavings: totalSavings,
      totalPreviousBalance: totalPreviousBalance,
      totalPeriodDepositAll: totalPeriodDepositAll,
      totalMemberSavingsSum: totalMemberSavingsSum,
      fdrActiveCount: fdrActive.length,
      fdrPrincipal: fdrPrincipal,
      topDepositors: topDepositors,
      memberTxs: memberTxs,
      bankTxs: bankTxs
    };
  }

  function renderReportHtml(stats) {
    let topHtml = '';
    if (stats.topDepositors.length) {
      topHtml = '<h4 style="margin:12px 0 6px;font-size:0.95rem">সদস্যদের মোট সঞ্চয়</h4>' +
        '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.8rem;margin-top:6px;table-layout:fixed">' +
        '<colgroup>' +
        '<col style="width:8%">' +
        '<col style="width:28%">' +
        '<col style="width:20%">' +
        '<col style="width:22%">' +
        '<col style="width:22%">' +
        '</colgroup>' +
        '<thead><tr style="background:var(--bg)">' +
        '<th style="text-align:left;padding:6px 4px">#</th>' +
        '<th style="text-align:left;padding:6px 4px">সদস্য</th>' +
        '<th style="text-align:right;padding:6px 4px;white-space:nowrap">স্থিতি</th>' +
        '<th style="text-align:right;padding:6px 4px;white-space:nowrap">মোট জমা</th>' +
        '<th style="text-align:right;padding:6px 4px;white-space:nowrap">মোট সঞ্চয়</th>' +
        '</tr></thead><tbody>' +
        stats.topDepositors.map(function(d, i) {
          return '<tr style="border-bottom:1px solid var(--border)">' +
            '<td style="padding:6px 4px;vertical-align:top">' + (i + 1) + '</td>' +
            '<td style="padding:6px 4px;vertical-align:top;word-break:break-word">' + escapeHtml(d.name) +
            (d.code ? '<br><small style="color:var(--text-secondary)">' + escapeHtml(d.code) + '</small>' : '') + '</td>' +
            '<td style="text-align:right;padding:6px 4px;vertical-align:top;white-space:nowrap">' + formatMoney(d.previousBalance) + '</td>' +
            '<td style="text-align:right;padding:6px 4px;vertical-align:top;white-space:nowrap;color:var(--success);font-weight:600">' + formatMoney(d.amount) + '</td>' +
            '<td style="text-align:right;padding:6px 4px;vertical-align:top;white-space:nowrap;font-weight:600">' + formatMoney(d.totalSavings) + '</td>' +
            '</tr>';
        }).join('') +
        '<tr style="background:var(--bg);border-top:2px solid var(--primary);font-weight:800">' +
          '<td style="padding:8px 4px" colspan="2">সর্বমোট</td>' +
          '<td style="text-align:right;padding:8px 4px;white-space:nowrap">' + formatMoney(stats.totalPreviousBalance) + '</td>' +
          '<td style="text-align:right;padding:8px 4px;white-space:nowrap;color:var(--success)">' + formatMoney(stats.totalPeriodDepositAll) + '</td>' +
          '<td style="text-align:right;padding:8px 4px;white-space:nowrap">' + formatMoney(stats.totalMemberSavingsSum) + '</td>' +
        '</tr>' +
        '</tbody></table></div>';
    }
    const grandSum = (Number(stats.totalPreviousBalance) || 0) + (Number(stats.deposit) || 0) + (Number(stats.bankBalance) || 0);
    return '<div class="report-row"><span>সময়কাল</span><strong>' + escapeHtml(stats.periodLabel) + '</strong></div>' +
      '<div class="report-row"><span>মোট সদস্য / Active</span><strong>' + stats.totalMembers + ' / ' + stats.activeMembers + '</strong></div>' +
      '<div class="report-row"><span>বর্তমান মোট সঞ্চয়</span><strong>' + formatMoney(stats.totalSavings) + '</strong></div>' +
      '<h4 style="margin:12px 0 6px;font-size:0.95rem">সদস্য সঞ্চয় (সময়কাল)</h4>' +
      '<div class="report-row"><span>মোট স্থিতি</span><strong>' + formatMoney(stats.totalPreviousBalance) + '</strong></div>' +
      '<div class="report-row"><span>মোট জমা</span><strong style="color:var(--success)">' + formatMoney(stats.deposit) + '</strong></div>' +
      '<div class="report-row"><span>মোট উত্তোলন</span><strong style="color:var(--danger)">' + formatMoney(stats.withdraw) + '</strong></div>' +
      '<div class="report-row"><span>নেট সঞ্চয় বৃদ্ধি</span><strong>' + formatMoney(stats.netSavings) + '</strong></div>' +
      '<div class="report-row"><span>সদস্য লেনদেন সংখ্যা</span><strong>' + stats.memberTxCount.toLocaleString('bn-BD') + '</strong></div>' +
      '<h4 style="margin:12px 0 6px;font-size:0.95rem">ব্যাংক হিসাব (সময়কাল)</h4>' +
      '<div class="report-row"><span>জমা / ট্রান্সফার ইন</span><strong style="color:var(--success)">' + formatMoney(stats.bankIn) + '</strong></div>' +
      '<div class="report-row"><span>উত্তোলন / ট্রান্সফার আউট</span><strong style="color:var(--danger)">' + formatMoney(stats.bankOut) + '</strong></div>' +
      '<div class="report-row"><span>নেট ব্যাংক পরিবর্তন</span><strong>' + formatMoney(stats.netBank) + '</strong></div>' +
      '<div class="report-row"><span>বর্তমান ব্যাংক ব্যালেন্স</span><strong>' + formatMoney(stats.bankBalance) + '</strong></div>' +
      '<h4 style="margin:12px 0 6px;font-size:0.95rem">সর্বমোট হিসাব</h4>' +
      '<div class="report-row"><span>মোট স্থিতি</span><strong>' + formatMoney(stats.totalPreviousBalance) + '</strong></div>' +
      '<div class="report-row"><span>মোট জমা (সময়কাল)</span><strong style="color:var(--success)">' + formatMoney(stats.deposit) + '</strong></div>' +
      '<div class="report-row"><span>বর্তমান ব্যাংক ব্যালেন্স</span><strong>' + formatMoney(stats.bankBalance) + '</strong></div>' +
      '<div class="report-row" style="border-top:2px solid var(--primary);padding-top:8px"><span><strong>সর্বমোট (স্থিতি + জমা + ব্যাংক ব্যালেন্স)</strong></span><strong style="font-size:1.05rem">' + formatMoney(grandSum) + '</strong></div>' +
      '<h4 style="margin:12px 0 6px;font-size:0.95rem">FDR</h4>' +
      '<div class="report-row"><span>সক্রিয় FDR</span><strong>' + stats.fdrActiveCount.toLocaleString('bn-BD') + '</strong></div>' +
      '<div class="report-row"><span>মোট Principal</span><strong>' + formatMoney(stats.fdrPrincipal) + '</strong></div>' +
      topHtml;
  }


  // ===== Mini Statement (yearly member × month ledger) =====
  var BN_MONTH_SHORT = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগষ্ট', 'সেপ্টে', 'অক্টো', 'নভে.', 'ডিসে.'];

  function collectTxMonthsInYear(t, year) {
    const y = String(year);
    const months = [];
    if (t.type === 'onetime') return months;
    if (t.type !== 'deposit') return months;
    if (t.installmentFrom || t.installmentTo) {
      const set = new Set();
      expandMonthRange(t.installmentFrom || t.installmentMonth, t.installmentTo || t.installmentFrom || t.installmentMonth, set);
      Array.from(set).forEach(function(ym) {
        if (String(ym).startsWith(y + '-')) months.push(ym);
      });
    } else if (t.installmentMonth && String(t.installmentMonth).startsWith(y + '-')) {
      months.push(t.installmentMonth);
    } else if (t.date && String(t.date).startsWith(y + '-')) {
      months.push(String(t.date).slice(0, 7));
    }
    return months;
  }


  function normalizeYearStr(y) {
    let s = String(y == null ? '' : y).trim();
    const bn = '০১২৩৪৫৬৭৮৯';
    s = s.replace(/[০-৯]/g, function(ch) { return String(bn.indexOf(ch)); });
    s = s.replace(/\D/g, '');
    return s.length === 4 ? s : s;
  }

  /** শুধু লেনদেন/paidMonths থেকে পরিশোধিত মাস (member.installmentFrom বাদ) */
  function getMemberPaidMonthsFromTx(memberId) {
    const months = new Set();
    data.transactions
      .filter(function(t) { return t.memberId === memberId && t.type === 'deposit'; })
      .forEach(function(t) {
        if (t.installmentFrom || t.installmentTo) {
          expandMonthRange(t.installmentFrom || t.installmentMonth, t.installmentTo || t.installmentFrom || t.installmentMonth, months);
        } else if (t.installmentMonth) {
          months.add(t.installmentMonth);
        } else if (t.date) {
          months.add(String(t.date).slice(0, 7));
        }
      });
    const m = data.members.find(function(x) { return x.id === memberId; });
    if (m && Array.isArray(m.paidMonths)) {
      m.paidMonths.forEach(function(pm) { months.add(pm); });
    }
    return Array.from(months).sort();
  }

  /** নির্দিষ্ট বছরে মাসিক বকেয়া আছে কিনা */
  function hasYearMonthlyArrears(memberId, year) {
    const m = data.members.find(function(x) { return x.id === memberId; });
    if (!m || (m.status || 'active') === 'inactive') return false;
    const y = normalizeYearStr(year);
    if (y.length !== 4) return false;
    const paid = getMemberPaidMonthsFromTx(memberId);
    const paidSet = {};
    paid.forEach(function(p) { paidSet[p] = true; });
    let start = y + '-01';
    if (m.joinDate) {
      const j = String(m.joinDate).slice(0, 7);
      if (j > start) start = j;
    }
    let end = y + '-12';
    const lastComplete = prevMonthYm(today().slice(0, 7));
    if (end > lastComplete) end = lastComplete;
    if (start > end) return false;
    const months = monthsBetweenInclusive(start, end);
    if (!months.length) return false;
    return months.some(function(ym) { return !paidSet[ym]; });
  }

  /** নির্দিষ্ট বছরের এককালীন জমা হয়নি */
  function hasYearOnetimeArrears(memberId, year) {
    const m = data.members.find(function(x) { return x.id === memberId; });
    if (!m || (m.status || 'active') === 'inactive') return false;
    const y = normalizeYearStr(year);
    const paid = getMemberOnetimeYears(memberId).map(normalizeYearStr);
    return paid.indexOf(y) < 0;
  }

  function buildMiniStatement(year) {
    const y = normalizeYearStr(year);
    return sortMembersByCode(data.members).map(function(m) {
      const monthVals = [0,0,0,0,0,0,0,0,0,0,0,0];
      let onetime = 0;
      data.transactions.filter(function(t) { return t.memberId === m.id; }).forEach(function(t) {
        if (t.type === 'onetime' && String(t.onetimeYear) === y) {
          onetime += Number(t.amount) || 0;
          return;
        }
        if (t.type !== 'deposit') return;
        const mons = collectTxMonthsInYear(t, y);
        if (!mons.length) return;
        const per = (Number(t.amount) || 0) / mons.length;
        mons.forEach(function(ym) {
          const mi = parseInt(String(ym).slice(5, 7), 10) - 1;
          if (mi >= 0 && mi < 12) monthVals[mi] += per;
        });
      });
      // round to nearest integer for display cleanliness
      for (let i = 0; i < 12; i++) monthVals[i] = Math.round(monthVals[i]);
      onetime = Math.round(onetime);
      const monthSum = monthVals.reduce(function(s, v) { return s + v; }, 0);
      const total = onetime + monthSum;
      // স্থিতি = পূর্ববর্তী বছর শেষে মোট সঞ্চয়
      const yearEndPrev = getMemberYearEndBalance(m.id, y);
      // চলতি মিনি স্টেটমেন্ট বছর Y → পূর্ববর্তী বছর (Y-1) এর বকেয়াধারী সারি লাল
      const prevY = String(parseInt(y, 10) - 1);
      let hasPrevYearArrears = false;
      if (prevY.length === 4 && parseInt(prevY, 10) >= 2024 && (m.status || 'active') !== 'inactive') {
        hasPrevYearArrears = hasYearMonthlyArrears(m.id, prevY) || hasYearOnetimeArrears(m.id, prevY);
      }
      // চলতি বছরের এককালীন বকেয়া (✘ চিহ্ন)
      const hasOnetimeArrearsThisYear = hasYearOnetimeArrears(m.id, y);
      return {
        member: m,
        name: m.name || '—',
        code: m.memberCode || '',
        previousBalance: Math.round(yearEndPrev),
        onetime: onetime,
        months: monthVals,
        total: total,
        prevYear: prevY,
        hasPrevYearArrears: hasPrevYearArrears,
        hasOnetimeArrearsThisYear: hasOnetimeArrearsThisYear
      };
    });
  }

  function formatMoneyPlain(n) {
    n = Math.round(Number(n) || 0);
    if (!n) return '';
    return n.toLocaleString('bn-BD');
  }

  function renderMiniStatementHtml(year, rows) {
    const yStr = normalizeYearStr(year);
    const prevY = String(parseInt(yStr, 10) - 1);
    const onetimeColBg = 'background:#dbeafe;';
    const headMonths = BN_MONTH_SHORT.map(function(m) {
      return '<th style="text-align:center;padding:6px 3px;font-size:0.8rem;font-weight:800;color:#000;white-space:nowrap">' + m + '</th>';
    }).join('');
    const body = rows.map(function(r, i) {
      const cells = r.months.map(function(v) {
        return '<td style="text-align:center;padding:8px 3px;font-size:0.95rem;font-weight:700;color:#000;white-space:nowrap">' + formatMoneyPlain(v) + '</td>';
      }).join('');
      const rowBg = r.hasPrevYearArrears ? 'background:#fecaca !important;' : '';
      let onetimeCell;
      if (r.hasOnetimeArrearsThisYear) {
        onetimeCell = '<td style="text-align:center;padding:8px 3px;font-size:1.05rem;font-weight:800;color:#b91c1c;white-space:nowrap;' + onetimeColBg + '">✘</td>';
      } else {
        onetimeCell = '<td style="text-align:center;padding:8px 3px;font-size:0.95rem;font-weight:700;color:#000;white-space:nowrap;' + onetimeColBg + '">' + formatMoneyPlain(r.onetime) + '</td>';
      }
      return '<tr style="border-bottom:1px solid var(--border);' + rowBg + '">' +
        '<td style="text-align:center;padding:8px 3px;font-size:0.85rem;font-weight:600;color:#111">' + toBnDigits(i + 1) + '</td>' +
        '<td style="text-align:left;padding:8px 6px;font-size:0.9rem;font-weight:600;color:#000">' + escapeHtml(r.name) + '</td>' +
        '<td style="text-align:center;padding:8px 3px;font-size:0.95rem;font-weight:700;color:#000;white-space:nowrap">' + formatMoneyPlain(r.previousBalance) + '</td>' +
        onetimeCell +
        cells +
        '<td style="text-align:center;padding:8px 3px;font-size:1rem;font-weight:800;color:#000;white-space:nowrap">' + formatMoneyPlain(r.total) + '</td>' +
        '</tr>';
    }).join('');
    const onetimeTh = '<th style="text-align:center;padding:6px 3px;font-size:0.8rem;font-weight:800;color:#000;background:#bfdbfe">এককালীন</th>';
    const legend =
      '<p style="margin:10px 0 4px;font-size:0.78rem;color:#991b1b;line-height:1.45">' +
      '<span style="display:inline-block;width:14px;height:14px;background:#fecaca;border:1px solid #f87171;vertical-align:middle;margin-right:6px;border-radius:2px"></span>' +
      '<strong>লাল সারি:</strong> পূর্ববর্তী বছর (' + formatYear(prevY) + ') এর মাসিক কিস্তি বা এককালীন জমার বকেয়াধারী।' +
      '</p>' +
      '<p style="margin:0;font-size:0.78rem;color:#1e3a8a;line-height:1.45">' +
      '<span style="display:inline-block;width:14px;height:14px;background:#dbeafe;border:1px solid #93c5fd;vertical-align:middle;margin-right:6px;border-radius:2px"></span>' +
      '<strong>নীল কলাম (এককালীন):</strong> চলতি বছরের এককালীন জমা। <strong style="color:#b91c1c">✘</strong> = জমা হয়নি।' +
      '</p>';

    return '<h4 style="margin:0 0 8px;color:#000">মিনি স্টেটমেন্ট — ' + formatYear(year) + '</h4>' +
      '<p style="font-size:0.8rem;color:var(--text-secondary);margin:0 0 8px">স্থিতি = আগের বছরের কিস্তি/এককালীনসহ পূর্ববর্তী সঞ্চয় (বকেয়া পরে জমা দিলেও যোগ) · চলতি বছরের জমা আলাদা</p>' +
      '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:980px">' +
      '<thead><tr style="background:var(--bg)">' +
      '<th style="text-align:center;padding:8px 4px;font-size:0.85rem;font-weight:800;color:#000">ক্রম</th>' +
      '<th style="text-align:left;padding:8px 6px;font-size:0.85rem;font-weight:800;color:#000">সদস্যের নাম</th>' +
      '<th style="text-align:center;padding:8px 4px;font-size:0.85rem;font-weight:800;color:#000">স্থিতি</th>' +
      onetimeTh +
      headMonths +
      '<th style="text-align:center;padding:8px 4px;font-size:0.85rem;font-weight:800;color:#000">মোট</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      legend;
  }

  function renderMiniPage() {
    const now = new Date();
    if ($('#miniYear') && !$('#miniYear').value) {
      $('#miniYear').value = String(now.getFullYear());
    }
    if (!window._lastMiniStatement) {
      if ($('#miniStmtContent')) {
        $('#miniStmtContent').innerHTML = '<div class="empty-state">বছর নির্বাচন করে স্টেটমেন্ট তৈরি করুন</div>';
      }
      if ($('#miniStmtImgBtn')) $('#miniStmtImgBtn').style.display = 'none';
    } else {
      if ($('#miniStmtContent')) {
        $('#miniStmtContent').innerHTML = renderMiniStatementHtml(window._lastMiniStatement.year, window._lastMiniStatement.rows);
      }
      if ($('#miniStmtImgBtn')) $('#miniStmtImgBtn').style.display = 'inline-flex';
    }
  }

  function generateMiniStatement() {
    const year = normalizeYearStr(($('#miniYear') && $('#miniYear').value) || '');
    if (!year || year.length !== 4) return toast('সঠিক বছর দিন');
    const rows = buildMiniStatement(year);
    window._lastMiniStatement = { year: year, rows: rows };
    if ($('#miniStmtContent')) $('#miniStmtContent').innerHTML = renderMiniStatementHtml(year, rows);
    if ($('#miniStmtImgBtn')) $('#miniStmtImgBtn').style.display = 'inline-flex';
    toast('মিনি স্টেটমেন্ট তৈরি হয়েছে');
  }

  async function downloadMiniStatementImage() {
    const dataMs = window._lastMiniStatement;
    if (!dataMs || !dataMs.rows) return toast('আগে মিনি স্টেটমেন্ট তৈরি করুন');
    toast('Image তৈরি হচ্ছে...');
    try {
      const blobJpg = await renderMiniStatementCanvas(dataMs.year, dataMs.rows, 'image/jpeg');
      if (!blobJpg) return toast('Image তৈরি ব্যর্থ');
      const fileName = 'Bondhu-Mini-Statement-' + dataMs.year + '.jpg';
      const url = URL.createObjectURL(blobJpg);
      showMiniImageSaveModal(url, blobJpg, fileName, dataMs.year);
    } catch (e) {
      console.error(e);
      toast('Image তৈরি ব্যর্থ');
    }
  }

  function showMiniImageSaveModal(url, blob, fileName, year) {
    openModal('Gallery-তে সেভ করুন',
      '<div class="form" style="text-align:center">' +
      '<p style="font-size:0.92rem;margin-bottom:8px;line-height:1.45;color:var(--text)">' +
      '<strong>সবচেয়ে সহজ:</strong> নিচের ছবিতে <span style="color:var(--primary)">২–৩ সেকেন্ড চেপে ধরুন</span> → ' +
      '<strong>Save image / ছবি সংরক্ষণ / Download image</strong> চাপুন।</p>' +
      '<div style="overflow:auto;max-height:48vh;border:2px solid var(--primary);border-radius:10px;background:#fff;margin-bottom:12px;-webkit-user-select:none;user-select:none">' +
      '<img id="miniStmtPreviewImg" src="' + url + '" alt="Mini Statement" ' +
      'style="width:100%;height:auto;display:block;-webkit-touch-callout:default;touch-action:manipulation">' +
      '</div>' +
      '<div class="form-actions" style="flex-direction:column;gap:10px">' +
      '<button type="button" class="btn primary" id="miniShareGalleryBtn">① Share → Save to Photos/Gallery</button>' +
      '<button type="button" class="btn secondary" id="miniOpenFullBtn">② পূর্ণ ছবি খুলুন (লং প্রেস)</button>' +
      '<button type="button" class="btn btn-orange" id="miniDownloadJpgBtn">③ JPG ফাইল ডাউনলোড</button>' +
      '</div>' +
      '<p style="font-size:0.78rem;color:var(--text-secondary);margin-top:8px">Android: Share → Save to Gallery · iPhone: Share → Save Image</p>' +
      '</div>'
    );

    if ($('#miniShareGalleryBtn')) {
      $('#miniShareGalleryBtn').addEventListener('click', async function() {
        const file = new File([blob], fileName, { type: 'image/jpeg' });
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: 'মিনি স্টেটমেন্ট ' + year,
              text: 'বন্ধু সঞ্চয় সমিতি — মিনি স্টেটমেন্ট ' + year
            });
            toast('Save Image / Photos / Gallery বেছে নিন');
            return;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          console.warn(err);
        }
        // Fallback share text only won't help — open full image
        openFullImageForSave(url);
      });
    }

    if ($('#miniOpenFullBtn')) {
      $('#miniOpenFullBtn').addEventListener('click', function() {
        openFullImageForSave(url);
      });
    }

    if ($('#miniDownloadJpgBtn')) {
      $('#miniDownloadJpgBtn').addEventListener('click', function() {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.setAttribute('download', fileName);
        a.type = 'image/jpeg';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        // Also try msSaveOrOpenBlob for older Edge
        if (window.navigator && window.navigator.msSaveOrOpenBlob) {
          try { window.navigator.msSaveOrOpenBlob(blob, fileName); } catch (e) {}
        }
        toast('ডাউনলোড শুরু — Files/Downloads/Gallery চেক করুন');
      });
    }
  }

  function openFullImageForSave(url) {
    const w = window.open('', '_blank');
    if (!w) {
      toast('পপআপ ব্লক — মোডালের ছবিতে লং প্রেস করুন');
      return;
    }
    w.document.write(
      '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Save to Gallery</title>' +
      '<style>' + kpFaceCss() + 'html,body{margin:0;background:#111;min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center}' +
      'p{color:#fff;font-family:Kalpurush,sans-serif;text-align:center;padding:12px;font-size:15px}' +
      'img{max-width:100%;height:auto;-webkit-touch-callout:default}</style></head><body>' +
      '<p>ছবিতে <b>লং প্রেস</b> করুন → <b>Save image / ছবি সংরক্ষণ</b></p>' +
      '<img src="' + url + '" alt="Mini Statement">' +
      '</body></html>'
    );
    w.document.close();
    toast('ছবিতে লং প্রেস → Save image');
  }

  async function renderMiniStatementCanvas(year, rows, mime) {
    await ensureKalpurush();
    mime = mime || 'image/jpeg';
    // A4 landscape @ higher res for sharper logo & text
    const W = 2200;
    const H = 1556;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    function fillBold(t, x, yy, lw) {
      ctx.fillText(t, x, yy);
      ctx.lineWidth = lw || 1;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = ctx.fillStyle;
      ctx.strokeText(t, x, yy);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const logo = await loadImage('logo.png');
    let y = 20;
    if (logo) {
      const s = 128; // বড় ও স্পষ্ট লোগো
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, y + s / 2, s / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(downscaleImage(logo, s), W / 2 - s / 2, y, s, s);
      ctx.restore();
      // subtle ring
      ctx.beginPath();
      ctx.arc(W / 2, y + s / 2, s / 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 3;
      ctx.stroke();
      y += s + 14;
    }
    ctx.fillStyle = '#0d9488';
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px Kalpurush, sans-serif';
    fillBold(org.name || 'বন্ধু সঞ্চয় সমিতি', W / 2, y + 28, 1.4);
    y += 56;
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 32px Kalpurush, sans-serif';
    fillBold((org.address || 'জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম') + ' · ' + (org.managed || 'জোরারগঞ্জ আদর্শ স্কুল ২০০২'), W / 2, y + 18, 0.8);
    y += 46;
    ctx.fillStyle = '#134e4a';
    ctx.font = 'bold 40px Kalpurush, sans-serif';
    fillBold('মিনি স্টেটমেন্ট — ' + formatYear(year), W / 2, y + 18, 1.2);
    y += 54;

    // Table geometry
    const marginX = 28;
    const tableW = W - marginX * 2;
    const cols = 16; // # name sthiti onetime 12months total
    // widths proportions
    const wName = 350;
    const wNum = Math.floor((tableW - wName - 48) / 14);
    const wSerial = 48;
    const colW = [wSerial, wName];
    for (let i = 0; i < 14; i++) colW.push(wNum);
    // adjust last to fit
    let sumW = colW.reduce(function(a, b) { return a + b; }, 0);
    colW[colW.length - 1] += tableW - sumW;

    const yStr = normalizeYearStr(year);
    const prevY = String(parseInt(yStr, 10) - 1);
    const headers = ['ক্রম', 'সদস্যের নাম', 'স্থিতি', 'এককালীন'].concat(BN_MONTH_SHORT).concat(['মোট']);
    // এক পৃষ্ঠায় ফিট + মাস/টাকা বড় ও স্পষ্ট
    const availH = H - y - 140;
    // always one page: row height shrinks with row count (no lower clamp above what fits)
    const rowH = Math.min(56, Math.max(15, Math.floor(availH / (rows.length + 1.3))));
    const headerH = Math.max(rowH + 8, 36);
    const fontSize = Math.max(14, Math.min(36, Math.round(rowH * 0.72)));
    const amountFont = Math.max(15, Math.min(42, Math.round(rowH * 0.8)));
    const headerFont = Math.max(15, Math.min(34, fontSize + 2));
    // shrink text until it fits the column
    function fitFont(text, weight, size, maxW) {
      let s = size;
      ctx.font = weight + ' ' + s + 'px Kalpurush, sans-serif';
      while (s > 12 && ctx.measureText(text).width > maxW) {
        s -= 1;
        ctx.font = weight + ' ' + s + 'px Kalpurush, sans-serif';
      }
    }

    // Header bg
    let x = marginX;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(marginX, y, tableW, headerH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(marginX, y, tableW, headerH);

    ctx.fillStyle = '#000000';
    ctx.font = 'bold ' + headerFont + 'px Kalpurush, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    x = marginX;
    for (let c = 0; c < headers.length; c++) {
      const cw = colW[c];
      if (c === 3) {
        ctx.fillStyle = '#bfdbfe';
        ctx.fillRect(x, y, cw, headerH);
      }
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(x, y, cw, headerH);
      ctx.fillStyle = '#000000';
      if (c === 1) {
        ctx.textAlign = 'left';
        ctx.fillText(headers[c], x + 6, y + headerH / 2);
        ctx.textAlign = 'center';
      } else {
        ctx.textAlign = 'center';
        fitFont(headers[c], 'bold', headerFont, cw - 6);
        fillBold(headers[c], x + cw / 2, y + headerH / 2, 0.8);
        ctx.font = 'bold ' + headerFont + 'px Kalpurush, sans-serif';
      }
      x += cw;
    }
    y += headerH;

    rows.forEach(function(r, i) {
      let onetimeDisplay = formatMoneyPlain(r.onetime);
      if (r.hasOnetimeArrearsThisYear) onetimeDisplay = '✘';
      const vals = [toBnDigits(i + 1), r.name].concat(
        [formatMoneyPlain(r.previousBalance), onetimeDisplay].concat(r.months.map(formatMoneyPlain)).concat([formatMoneyPlain(r.total)])
      );
      // পূর্ববর্তী বছরের বকেয়াধারী — হালকা লাল
      if (r.hasPrevYearArrears) {
        ctx.fillStyle = '#fecaca';
        ctx.fillRect(marginX, y, tableW, rowH);
      } else if (i % 2 === 1) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(marginX, y, tableW, rowH);
      }
      x = marginX;
      for (let c = 0; c < vals.length; c++) {
        const cw = colW[c];
        // এককালীন কলাম — হালকা নীল
        if (c === 3) {
          ctx.fillStyle = '#dbeafe';
          ctx.fillRect(x, y, cw, rowH);
        }
        ctx.strokeStyle = '#64748b';
        ctx.strokeRect(x, y, cw, rowH);
        ctx.fillStyle = (c === 3 && vals[c] === '✘') ? '#b91c1c' : '#000000';
        ctx.textBaseline = 'middle';
        if (c === 1) {
          ctx.textAlign = 'left';
          ctx.font = 'bold ' + fontSize + 'px Kalpurush, sans-serif';
          let nm = String(vals[c] || '');
          fitFont(nm, 'bold', fontSize, cw - 14);
          while (ctx.measureText(nm).width > cw - 10 && nm.length > 2) nm = nm.slice(0, -1);
          fillBold(nm, x + 6, y + rowH / 2, 1.2);
        } else if (c === 0) {
          ctx.textAlign = 'center';
          ctx.font = 'bold ' + fontSize + 'px Kalpurush, sans-serif';
          fillBold(vals[c] || '', x + cw / 2, y + rowH / 2, 1.2);
        } else {
          ctx.textAlign = 'center';
          fitFont(String(vals[c] || ''), 'bold', amountFont, cw - 8);
          fillBold(vals[c] || '', x + cw / 2, y + rowH / 2, 1.3);
        }
        x += cw;
      }
      y += rowH;
    });

    // Footer + legend
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px Kalpurush, sans-serif';
    ctx.fillStyle = '#fecaca';
    ctx.fillRect(marginX, H - 112, 24, 24);
    ctx.strokeStyle = '#f87171';
    ctx.strokeRect(marginX, H - 112, 24, 24);
    ctx.fillStyle = '#991b1b';
    ctx.fillText('লাল সারি: পূর্ববর্তী বছর (' + formatYear(prevY) + ') এর মাসিক/এককালীন বকেয়াধারী।', marginX + 36, H - 100);
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(marginX, H - 74, 24, 24);
    ctx.strokeStyle = '#93c5fd';
    ctx.strokeRect(marginX, H - 74, 24, 24);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillText('নীল কলাম = এককালীন · ✘ = চলতি বছরের এককালীন জমা হয়নি।', marginX + 36, H - 62);
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px Kalpurush, sans-serif';
    ctx.fillText('তারিখ: ' + formatDate(today()) + ' · বন্ধু সঞ্চয় সমিতি · A4 Landscape', W / 2, H - 22);

    return new Promise(function(resolve) {
      const quality = mime === 'image/jpeg' ? 0.92 : undefined;
      canvas.toBlob(function(blob) { resolve(blob); }, mime, quality);
    });
  }

  function generateReport() {
    const type = ($('#reportType') && $('#reportType').value) || 'monthly';
    const range = getReportDateRange();
    if (!range) {
      if (type === 'monthly') return toast('মাস নির্বাচন করুন');
      if (type === 'yearly') return toast('সঠিক বছর দিন');
      return toast('শুরু ও শেষ তারিখ সঠিকভাবে দিন');
    }
    const stats = buildReportStats(range);
    window._lastReportData = stats;
    window._lastMiniStatement = null;
    $('#reportContent').innerHTML = renderReportHtml(stats);
    if ($('#reportPdfBtn')) $('#reportPdfBtn').style.display = 'inline-flex';
    if ($('#reportTxPdfBtn')) $('#reportTxPdfBtn').style.display = 'inline-flex';
    toast('রিপোর্ট তৈরি হয়েছে');
  }

  function reportLogoHtml(size) {
    size = size || 72;
    return '<div style="text-align:center;margin-bottom:8px"><img src="' + kpLogoSrc() + '" width="' + size +
      '" height="' + size + '" style="border-radius:50%;object-fit:cover" onerror="this.style.display=\'none\'"></div>';
  }

  function printReportPdf() {
    const stats = window._lastReportData;
    if (!stats) return toast('আগে রিপোর্ট তৈরি করুন');
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) { toast('পপআপ ব্লক করা হয়েছে'); return; }

    const topRows = stats.topDepositors.map(function(d, i) {
      return '<tr><td style="width:8%">' + (i + 1) + '</td>' +
        '<td style="width:28%;word-break:break-word">' + (d.name || '') +
        (d.code ? '<br><small style="color:#64748b">' + d.code + '</small>' : '') + '</td>' +
        '<td style="text-align:right;width:20%;white-space:nowrap">' + formatMoney(d.previousBalance || 0) + '</td>' +
        '<td style="text-align:right;width:22%;white-space:nowrap">' + formatMoney(d.amount) + '</td>' +
        '<td style="text-align:right;width:22%;white-space:nowrap">' + formatMoney(d.totalSavings || 0) + '</td></tr>';
    }).join('');

    w.document.write('<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>Report - ' + stats.periodLabel +
      '</title><style>' + kpFaceCss() + 'body{font-family:Kalpurush,sans-serif;padding:28px;color:#134e4a;max-width:800px;margin:0 auto}' +
      'h1{font-size:1.7rem;margin:0;color:#0d9488;text-align:center}.meta{text-align:center;color:#334155;font-size:1rem;margin:6px 0 18px}' +
      'h2{font-size:1.3rem;border-bottom:2px solid #0d9488;padding-bottom:4px;margin:18px 0 8px}' +
      'table{width:100%;border-collapse:collapse;margin:8px 0;font-size:1.02rem;table-layout:fixed}' +
      'th,td{padding:6px 5px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}th{background:#f0fdfa}' +
      '.num{text-align:right;white-space:nowrap;font-weight:600}.footer{margin-top:28px;text-align:center;font-size:0.8rem;color:#64748b}' +
      '@media print{.no-print{display:none}}</style></head><body>' +
      reportLogoHtml(72) +
      '<h1>' + org.name + '</h1>' +
      '<div class="meta">' + org.address + '<br>' + org.managed + '</div>' +
      '<h2>রিপোর্ট / Report — ' + stats.periodLabel + '</h2>' +
      '<table style="table-layout:auto">' +
      '<tr><td>সময়কাল</td><td class="num">' + stats.periodLabel + '</td></tr>' +
      '<tr><td>মোট সদস্য / Active</td><td class="num">' + stats.totalMembers + ' / ' + stats.activeMembers + '</td></tr>' +
      '<tr><td>বর্তমান মোট সঞ্চয়</td><td class="num">' + formatMoney(stats.totalSavings) + '</td></tr>' +
      '<tr><td>মোট স্থিতি</td><td class="num">' + formatMoney(stats.totalPreviousBalance || 0) + '</td></tr>' +
      '<tr><td>মোট জমা (সময়কাল)</td><td class="num">' + formatMoney(stats.deposit) + '</td></tr>' +
      '<tr><td>মোট উত্তোলন (সময়কাল)</td><td class="num">' + formatMoney(stats.withdraw) + '</td></tr>' +
      '<tr><td>নেট সঞ্চয় বৃদ্ধি</td><td class="num">' + formatMoney(stats.netSavings) + '</td></tr>' +
      '<tr><td>ব্যাংক ইন</td><td class="num">' + formatMoney(stats.bankIn) + '</td></tr>' +
      '<tr><td>ব্যাংক আউট</td><td class="num">' + formatMoney(stats.bankOut) + '</td></tr>' +
      '<tr><td>নেট ব্যাংক</td><td class="num">' + formatMoney(stats.netBank) + '</td></tr>' +
      '<tr><td>বর্তমান ব্যাংক ব্যালেন্স</td><td class="num">' + formatMoney(stats.bankBalance) + '</td></tr>' +
      '<tr style="background:#f0fdfa"><td><strong>সর্বমোট (স্থিতি + জমা + ব্যাংক ব্যালেন্স)</strong></td><td class="num"><strong>' + formatMoney((Number(stats.totalPreviousBalance)||0) + (Number(stats.deposit)||0) + (Number(stats.bankBalance)||0)) + '</strong></td></tr>' +
      '<tr><td>সক্রিয় FDR / Principal</td><td class="num">' + stats.fdrActiveCount + ' / ' + formatMoney(stats.fdrPrincipal) + '</td></tr>' +
      '<tr><td>সদস্য লেনদেন সংখ্যা</td><td class="num">' + stats.memberTxCount + '</td></tr>' +
      '</table>' +
      (topRows ? '<h2>সদস্যদের মোট সঞ্চয়</h2><table><thead><tr>' +
        '<th style="width:8%">#</th><th style="width:28%">সদস্য</th>' +
        '<th class="num" style="width:20%">স্থিতি</th><th class="num" style="width:22%">মোট জমা</th>' +
        '<th class="num" style="width:22%">মোট সঞ্চয়</th></tr></thead><tbody>' + topRows +
        '<tr style="background:#f0fdfa;font-weight:700"><td colspan="2">সর্বমোট</td>' +
        '<td class="num">' + formatMoney(stats.totalPreviousBalance || 0) + '</td>' +
        '<td class="num">' + formatMoney(stats.totalPeriodDepositAll || 0) + '</td>' +
        '<td class="num">' + formatMoney(stats.totalMemberSavingsSum || 0) + '</td></tr>' +
        '</tbody></table>' : '') +
      authSignatureHtml({ align: 'right', imgHeight: 56 }) +
      '<div class="footer">তারিখ: ' + formatDate(today()) + ' · বন্ধু সঞ্চয় সমিতি রিপোর্ট</div>' +
      '<p class="no-print" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="padding:10px 24px;background:#0d9488;color:#fff;border:none;border-radius:8px;cursor:pointer">প্রিন্ট / Save as PDF</button></p>' +
      KP_PRINT_SCRIPT + '</body></html>');
    w.document.close();
  }

  /** আলাদা সদস্য লেনদেন বিবরণী PDF */
  function printMemberTxReportPdf() {
    const stats = window._lastReportData;
    if (!stats) return toast('আগে রিপোর্ট তৈরি করুন');
    if (!stats.memberTxs || !stats.memberTxs.length) return toast('এই সময়ে কোনো সদস্য লেনদেন নেই');
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) { toast('পপআপ ব্লক করা হয়েছে'); return; }

    const txSorted = stats.memberTxs.slice().sort(function(a, b) {
      return new Date(a.date) - new Date(b.date);
    });
    const txRows = txSorted.map(function(t, i) {
      const m = data.members.find(x => x.id === t.memberId);
      const typeLabel = t.type === 'onetime'
        ? ('এককালীন' + (t.onetimeYear ? ' ' + formatYear(t.onetimeYear) : ''))
        : (t.type === 'deposit' ? 'মাসিক জমা' : 'উত্তোলন');
      return '<tr><td>' + (i + 1) + '</td><td>' + formatDate(t.date) + '</td><td>' +
        (m ? m.name : '—') + (m && m.memberCode ? ' (' + m.memberCode + ')' : '') +
        '</td><td>' + typeLabel + '</td><td style="text-align:right">' + formatMoney(t.amount) + '</td></tr>';
    }).join('');

    w.document.write('<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8"><title>লেনদেন বিবরণী - ' + stats.periodLabel +
      '</title><style>' + kpFaceCss() + 'body{font-family:Kalpurush,sans-serif;padding:28px;color:#134e4a;max-width:900px;margin:0 auto}' +
      'h1{font-size:1.7rem;margin:0;color:#0d9488;text-align:center}.meta{text-align:center;color:#334155;font-size:1rem;margin:6px 0 18px}' +
      'h2{font-size:1.3rem;border-bottom:2px solid #0d9488;padding-bottom:4px;margin:18px 0 8px}' +
      'table{width:100%;border-collapse:collapse;margin:8px 0;font-size:1.02rem}' +
      'th,td{padding:7px 5px;border-bottom:1px solid #e2e8f0;text-align:left}th{background:#f0fdfa}' +
      'td:last-child{text-align:right;font-weight:600}.footer{margin-top:28px;text-align:center;font-size:0.8rem;color:#64748b}' +
      '@media print{.no-print{display:none}}</style></head><body>' +
      reportLogoHtml(72) +
      '<h1>' + org.name + '</h1>' +
      '<div class="meta">' + org.address + '<br>' + org.managed + '</div>' +
      '<h2>সদস্যদের লেনদেন বিবরণী — ' + stats.periodLabel + '</h2>' +
      '<p style="font-size:0.9rem;color:#64748b">মোট লেনদেন: ' + stats.memberTxCount +
      ' · জমা: ' + formatMoney(stats.deposit) + ' · উত্তোলন: ' + formatMoney(stats.withdraw) + '</p>' +
      '<table><thead><tr><th>#</th><th>তারিখ</th><th>সদস্য</th><th>ধরন</th><th style="text-align:right">পরিমাণ</th></tr></thead><tbody>' +
      (txRows || '<tr><td colspan="5">কোনো লেনদেন নেই</td></tr>') +
      '</tbody></table>' +
      authSignatureHtml({ align: 'right', imgHeight: 56 }) +
      '<div class="footer">তারিখ: ' + formatDate(today()) + ' · বন্ধু সঞ্চয় সমিতি</div>' +
      '<p class="no-print" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="padding:10px 24px;background:#0d9488;color:#fff;border:none;border-radius:8px;cursor:pointer">প্রিন্ট / Save as PDF</button></p>' +
      KP_PRINT_SCRIPT + '</body></html>');
    w.document.close();
  }

  // ===== Settings & Export / Backup Restore =====
  function renderSettings() {
    if ($('#orgName')) $('#orgName').value = org.name;
    if ($('#orgAddress')) $('#orgAddress').value = org.address;
    if ($('#orgManaged')) $('#orgManaged').value = org.managed;
  }

  function buildBackupPayload() {
    return {
      app: 'bondhu-sanchoy',
      version: '1.10.0',
      exportedAt: new Date().toISOString(),
      org: org,
      data: {
        members: data.members || [],
        transactions: data.transactions || [],
        bankAccounts: data.bankAccounts || [],
        bankTransactions: data.bankTransactions || [],
        fdrs: data.fdrs || []
      },
      counts: {
        members: (data.members || []).length,
        transactions: (data.transactions || []).length,
        bankAccounts: (data.bankAccounts || []).length,
        bankTransactions: (data.bankTransactions || []).length,
        fdrs: (data.fdrs || []).length
      }
    };
  }

  function exportJSON() {
    const payload = buildBackupPayload();
    // Validation: ensure we are not exporting empty accidentally when data exists in storage
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const storedMembers = (parsed.members || []).length;
        if (storedMembers > 0 && payload.counts.members === 0) {
          if (!confirm('সতর্কতা: স্টোরেজে সদস্য আছে কিন্তু এক্সপোর্টে ০। তবুও চালিয়ে যাবেন?')) return;
        }
      }
    } catch (e) {}

    if (payload.counts.members === 0 && payload.counts.transactions === 0 &&
        payload.counts.bankAccounts === 0 && payload.counts.fdrs === 0) {
      if (!confirm('ডেটাবেস খালি মনে হচ্ছে। তবুও empty backup ডাউনলোড করবেন?')) return;
    }

    const json = JSON.stringify(payload, null, 2);
    // integrity check
    try {
      const verify = JSON.parse(json);
      if (!verify.data || !verify.org) {
        toast('Backup validation ব্যর্থ');
        return;
      }
      if (verify.counts.members !== (verify.data.members || []).length) {
        toast('Backup count mismatch — আবার চেষ্টা করুন');
        return;
      }
    } catch (e) {
      toast('Backup তৈরি ব্যর্থ');
      return;
    }

    const blob = new Blob([json], { type: 'application/json' });
    downloadBlob(blob, 'bondhu-sanchoy-backup-' + today() + '.json');
    toast('JSON Backup ডাউনলোড হয়েছে (' + payload.counts.members + ' সদস্য, ' + payload.counts.transactions + ' লেনদেন)');
  }

  function exportCSV() {
    let csv = '=== সদস্য ===\nMemberID,নাম,পিতা/স্বামী,মোবাইল,ঠিকানা,যোগদান,মাসিক,স্থিতি,Status\n';
    data.members.forEach(m => {
      csv += '"' + (m.memberCode || '') + '","' + (m.name || '') + '","' + (m.fatherName || '') + '","' +
        (m.phone || '') + '","' + (m.address || '').replace(/"/g, '""') + '",' + (m.joinDate || '') + ',' +
        (m.monthlyAmount || 0) + ',' + (m.previousBalance || 0) + ',' + (m.status || 'active') + '\n';
    });
    csv += '\n=== সদস্য লেনদেন ===\nReceipt,তারিখ,সদস্য,MemberID,ধরন,পরিমাণ,পেমেন্ট,কিস্তি,নোট\n';
    data.transactions.forEach(t => {
      const m = data.members.find(x => x.id === t.memberId);
      const labels = { deposit: 'মাসিক জমা', onetime: 'এককালীন জমা', withdraw: 'উত্তোলন' };
      const inst = (t.installmentFrom && t.installmentTo) ? (t.installmentFrom + '→' + t.installmentTo) : (t.installmentMonth || '');
      csv += '"' + (t.receiptNo || '') + '",' + (t.date || '') + ',"' + (m ? m.name : '') + '","' +
        (m ? (m.memberCode || '') : '') + '",' + (labels[t.type] || t.type) + ',' + t.amount + ',' +
        (t.paymentMethod || '') + ',"' + inst + '","' + (t.note || '').replace(/"/g, '""') + '"\n';
    });
    csv += '\n=== ব্যাংক লেনদেন ===\nতারিখ,ব্যাংক,অ্যাকাউন্ট,ধরন,পরিমাণ,বিবরণ,রেফারেন্স\n';
    data.bankTransactions.forEach(t => {
      const a = data.bankAccounts.find(x => x.id === t.accountId);
      const labels = { deposit: 'জমা', withdrawal: 'উত্তোলন', transfer_in: 'ট্রান্সফার ইন', transfer_out: 'ট্রান্সফার আউট', transfer: 'ট্রান্সফার' };
      csv += (t.date || '') + ',"' + (a ? a.bankName : '') + '","' + (a ? a.accountName : '') + '",' +
        (labels[t.type] || t.type) + ',' + t.amount + ',"' + (t.description || '').replace(/"/g, '""') + '","' +
        (t.referenceNo || '') + '"\n';
    });
    csv += '\n=== FDR ===\nFDR Number,Bank,Branch,Account,Opening,Principal,Rate%,Tenure,Maturity,Status,Note\n';
    data.fdrs.forEach(f => {
      csv += '"' + (f.fdrNumber || '') + '","' + (f.bankName || '') + '","' + (f.branch || '') + '","' +
        (f.accountNumber || '') + '",' + (f.openingDate || '') + ',' + (f.principalAmount || 0) + ',' +
        (f.interestRate || 0) + ',"' + (f.tenure || '') + '",' + (f.maturityDate || '') + ',' +
        (f.status || '') + ',"' + (f.note || '').replace(/"/g, '""') + '"\n';
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, 'bondhu-sanchoy-export-' + today() + '.csv');
    toast('CSV Export ডাউনলোড হয়েছে');
  }

  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // Restore state
  window._pendingRestore = null;

  function handleRestoreFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      toast('শুধু JSON backup ফাইল গ্রহণযোগ্য');
      return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const parsed = JSON.parse(e.target.result);
        const validated = validateBackup(parsed);
        if (!validated.ok) {
          toast('অবৈধ backup: ' + validated.error);
          window._pendingRestore = null;
          if ($('#restoreBtn')) $('#restoreBtn').style.display = 'none';
          if ($('#restorePreview')) { $('#restorePreview').style.display = 'none'; }
          return;
        }
        showRestorePreview(validated, '');
      } catch (err) {
        toast('JSON পার্স ব্যর্থ — সঠিক backup ফাইল দিন');
        window._pendingRestore = null;
      }
    };
    reader.onerror = function() { toast('ফাইল পড়া যায়নি'); };
    reader.readAsText(file);
  }

  // যাচাইকৃত backup (ফাইল বা Google Drive থেকে) প্রিভিউ দেখায় এবং Restore নিশ্চিতকরণের জন্য প্রস্তুত করে
  function showRestorePreview(validated, sourceLabel, driveMod) {
    window._pendingRestore = validated.payload;
    window._pendingRestoreDriveMod = driveMod || null;
    const c = validated.payload.counts;
    const preview = $('#restorePreview');
    if (preview) {
      preview.style.display = 'block';
      preview.innerHTML =
        '<strong>Backup যাচাই সফল</strong>' + (sourceLabel ? ' · ' + escapeHtml(sourceLabel) : '') + '<br>' +
        'এক্সপোর্ট: ' + escapeHtml(validated.payload.exportedAt || '—') + '<br>' +
        'সদস্য: <strong>' + c.members + '</strong> · লেনদেন: <strong>' + c.transactions + '</strong><br>' +
        'ব্যাংক হিসাব: <strong>' + c.bankAccounts + '</strong> · ব্যাংক লেনদেন: <strong>' + c.bankTransactions + '</strong><br>' +
        'FDR: <strong>' + c.fdrs + '</strong><br>' +
        '<span style="color:var(--warning);font-size:0.85rem">⚠ Restore করলে বর্তমান সব ডেটা মুছে নতুন ডেটা বসবে। আগে বর্তমান ডেটার backup নিন।</span>';
      try { preview.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }
    if ($('#restoreBtn')) $('#restoreBtn').style.display = 'inline-flex';
    toast('Backup যাচাই হয়েছে — "Restore নিশ্চিত করুন" চাপুন');
  }

  function validateBackup(parsed) {
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'খালি/অবৈধ ফাইল' };

    // Support both new format {org, data:{...}} and old format {org, data} or direct data
    let orgData = parsed.org || null;
    let d = parsed.data || null;

    // Old style: { org, data: { members, transactions... } } OR entire object is data
    if (!d && (parsed.members || parsed.transactions || parsed.bankAccounts || parsed.fdrs)) {
      d = {
        members: parsed.members || [],
        transactions: parsed.transactions || [],
        bankAccounts: parsed.bankAccounts || [],
        bankTransactions: parsed.bankTransactions || [],
        fdrs: parsed.fdrs || []
      };
    }
    if (!d) return { ok: false, error: 'data সেকশন নেই' };

    if (!Array.isArray(d.members)) d.members = [];
    if (!Array.isArray(d.transactions)) d.transactions = [];
    if (!Array.isArray(d.bankAccounts)) d.bankAccounts = [];
    if (!Array.isArray(d.bankTransactions)) d.bankTransactions = [];
    if (!Array.isArray(d.fdrs)) d.fdrs = [];

    // Structural validation
    for (let i = 0; i < d.members.length; i++) {
      if (!d.members[i] || typeof d.members[i] !== 'object') return { ok: false, error: 'সদস্য #' + (i + 1) + ' অবৈধ' };
      if (!d.members[i].id) return { ok: false, error: 'সদস্য #' + (i + 1) + ' এ id নেই' };
    }
    for (let i = 0; i < d.transactions.length; i++) {
      const t = d.transactions[i];
      if (!t || !t.id || !t.memberId || !t.type || t.amount == null) {
        return { ok: false, error: 'লেনদেন #' + (i + 1) + ' অসম্পূর্ণ' };
      }
    }

    const counts = {
      members: d.members.length,
      transactions: d.transactions.length,
      bankAccounts: d.bankAccounts.length,
      bankTransactions: d.bankTransactions.length,
      fdrs: d.fdrs.length
    };

    // If file claims counts, verify
    if (parsed.counts) {
      if (parsed.counts.members != null && parsed.counts.members !== counts.members) {
        return { ok: false, error: 'সদস্য সংখ্যা mismatch' };
      }
      if (parsed.counts.transactions != null && parsed.counts.transactions !== counts.transactions) {
        return { ok: false, error: 'লেনদেন সংখ্যা mismatch' };
      }
    }

    if (!orgData) {
      orgData = {
        name: 'বন্ধু সঞ্চয় সমিতি',
        address: 'জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম',
        managed: 'জোরারগঞ্জ আদর্শ স্কুল ২০০২ ব্যাচ'
      };
    }

    return {
      ok: true,
      payload: {
        org: orgData,
        data: d,
        counts: counts,
        exportedAt: parsed.exportedAt || parsed.exported_at || ''
      }
    };
  }

  function confirmRestore() {
    const pending = window._pendingRestore;
    if (!pending) return toast('আগে backup ফাইল নির্বাচন করুন');

    const c = pending.counts;
    const msg1 = 'Restore করলে বর্তমান সব ডেটা মুছে যাবে।\n\nBackup-এ আছে:\n• সদস্য: ' + c.members +
      '\n• লেনদেন: ' + c.transactions +
      '\n• ব্যাংক হিসাব: ' + c.bankAccounts +
      '\n• FDR: ' + c.fdrs +
      '\n\nআগে বর্তমান ডেটার backup নিয়েছেন কি?';
    if (!confirm(msg1)) return;
    if (!confirm('চূড়ান্ত নিশ্চিতকরণ: Restore চালিয়ে যেতে চান?')) return;

    // Safety: auto-download current data before overwrite if current has data
    const curCount = (data.members || []).length + (data.transactions || []).length;
    if (curCount > 0) {
      try {
        const safety = buildBackupPayload();
        const blob = new Blob([JSON.stringify(safety, null, 2)], { type: 'application/json' });
        downloadBlob(blob, 'bondhu-sanchoy-pre-restore-safety-' + today() + '.json');
        toast('বর্তমান ডেটার safety backup ডাউনলোড হয়েছে');
      } catch (e) {
        if (!confirm('Safety backup ব্যর্থ। তবুও restore চালাবেন?')) return;
      }
    }

    if (window._pendingRestoreDriveMod) {
      try { localStorage.setItem('bondhu_gdrive_last_mod', window._pendingRestoreDriveMod); localStorage.removeItem('bondhu_gdrive_conflict'); } catch (e) {}
      window._pendingRestoreDriveMod = null;
    }
    org = pending.org;
    data = {
      members: pending.data.members,
      transactions: pending.data.transactions,
      bankAccounts: pending.data.bankAccounts,
      bankTransactions: pending.data.bankTransactions,
      fdrs: pending.data.fdrs
    };
    saveData();

    // Verify write
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const check = JSON.parse(raw);
      if ((check.members || []).length !== c.members) {
        toast('Restore verification ব্যর্থ — আবার চেষ্টা করুন');
        return;
      }
    } catch (e) {
      toast('Restore verification error');
      return;
    }

    window._pendingRestore = null;
    if ($('#restoreBtn')) $('#restoreBtn').style.display = 'none';
    if ($('#restorePreview')) { $('#restorePreview').style.display = 'none'; $('#restorePreview').innerHTML = ''; }
    if ($('#restoreFileInput')) $('#restoreFileInput').value = '';
    toast('Restore সফল — ' + c.members + ' সদস্য লোড হয়েছে');
    navigate('dashboard');
  }

  function clearAllData() {
    if (confirm('সব ডেটা স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত? (আগে ব্যাকআপ নিন)')) {
      if (confirm('আবার নিশ্চিত করুন — সব সদস্য, লেনদেন ও ব্যাংক হিসাব মুছে যাবে।')) {
        // safety backup
        try {
          const safety = buildBackupPayload();
          if (safety.counts.members + safety.counts.transactions > 0) {
            const blob = new Blob([JSON.stringify(safety, null, 2)], { type: 'application/json' });
            downloadBlob(blob, 'bondhu-sanchoy-before-clear-' + today() + '.json');
          }
        } catch (e) {}
        data = { members: [], transactions: [], bankAccounts: [], bankTransactions: [], fdrs: [] };
        saveData();
        toast('সব ডেটা মুছে ফেলা হয়েছে');
        navigate('dashboard');
      }
    }
  }

  function toggleTheme() {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('bondhu_theme', next);
  }
  function initTheme() {
    document.documentElement.setAttribute('data-theme', localStorage.getItem('bondhu_theme') || 'light');
  }

  let deferredPrompt = null;

  function isStandaloneApp() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  }

  function updateInstallUI() {
    const btn = $('#installBtn');
    const status = $('#installStatus');
    if (isStandaloneApp()) {
      if (btn) {
        btn.disabled = true;
        btn.textContent = '✓ অ্যাপ ইনস্টল করা আছে';
        btn.style.opacity = '0.85';
      }
      if (status) status.textContent = 'এই ডিভাইসে অ্যাপ ইনস্টলড মোডে চলছে।';
      return;
    }
    if (btn) {
      btn.disabled = false;
      btn.textContent = '📲 অ্যাপ ইনস্টল করুন';
      btn.style.display = 'inline-flex';
      btn.style.width = '100%';
    }
    if (status) {
      status.textContent = deferredPrompt
        ? 'ইনস্টল বাটন প্রস্তুত — চাপুন।'
        : 'বাটন চাপুন অথবা নিচের নির্দেশনা অনুসরণ করুন।';
    }
  }

  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    deferredPrompt = e;
    updateInstallUI();
  });

  window.addEventListener('appinstalled', function() {
    deferredPrompt = null;
    if ($('#installStatus')) $('#installStatus').textContent = 'ইনস্টল সম্পন্ন!';
    updateInstallUI();
    toast('অ্যাপ ইনস্টল হয়েছে');
  });

  function init() {
    loadData();
    initTheme();

    setTimeout(function() {
      if ($('#splash')) $('#splash').classList.add('hide');
      if (isUnlocked()) {
        showAppShell();
        navigate('dashboard');
      } else {
        showLockScreen(isPinSet() ? 'login' : 'setup');
      }
    }, 900);

    $('#menuBtn').addEventListener('click', openSidebar);
    $('#backBtn')?.addEventListener('click', goBack);
    $('#logoutBtn')?.addEventListener('click', logoutApp);
    $('#logoutBtnSettings')?.addEventListener('click', logoutApp);
    $('#lockSubmitBtn')?.addEventListener('click', handleLockSubmit);
    $('#lockPinInput')?.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') handleLockSubmit();
    });
    $('#lockPinConfirm')?.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') handleLockSubmit();
    });
    $('#pinChangeForm')?.addEventListener('submit', changePinFromSettings);

    // Signature upload
    (function initSigPreview() {
      const img = $('#sigPreview');
      if (img) {
        img.src = getSignatureSrc();
        img.style.display = 'block';
      }
    })();
    $('#sigUploadInput')?.addEventListener('change', function(e) {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) return toast('ছবি ২MB এর কম হোক');
      const reader = new FileReader();
      reader.onload = function() {
        const dataUrl = reader.result;
        // compress via canvas if large
        const im = new Image();
        im.onload = function() {
          const c = document.createElement('canvas');
          const maxW = 400;
          const scale = Math.min(1, maxW / im.width);
          c.width = Math.round(im.width * scale);
          c.height = Math.round(im.height * scale);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          const out = c.toDataURL('image/png');
          setCustomSignature(out);
          if ($('#sigPreview')) {
            $('#sigPreview').src = out;
            $('#sigPreview').style.display = 'block';
          }
          toast('স্বাক্ষর সেভ হয়েছে — সব রসিদ/রিপোর্টে প্রযোজ্য');
        };
        im.src = dataUrl;
      };
      reader.readAsDataURL(f);
    });
    $('#sigResetBtn')?.addEventListener('click', function() {
      setCustomSignature(null);
      if ($('#sigPreview')) {
        $('#sigPreview').src = 'signature.png';
        $('#sigPreview').style.display = 'block';
      }
      if ($('#sigUploadInput')) $('#sigUploadInput').value = '';
      toast('ডিফল্ট স্বাক্ষর ফিরে এসেছে');
    });

    $('#overlay').addEventListener('click', closeSidebar);
    $('#themeBtn').addEventListener('click', toggleTheme);
    $('#modalClose').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => { if (e.target === $('#modal')) closeModal(); });

    $$('.nav-item, .bottom-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const page = item.dataset.page;
        if (page === 'more') openSidebar();
        else {
          navigate(page);
          history.replaceState(null, '', '#' + page);
        }
      });
    });

    $('#addMemberBtn')?.addEventListener('click', () => showMemberForm());
    $('#duesBtn')?.addEventListener('click', () => {
      navigate('reports');
      setTimeout(function() {
        const el = document.getElementById('duesReportSection');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    });
    $('#refreshDuesBtn')?.addEventListener('click', () => { renderDuesPage(); toast('বকেয়া হিসাব আপডেট হয়েছে'); });
    $('#duesPdfBtn')?.addEventListener('click', printDuesPdf);
    $('#memberSearch')?.addEventListener('input', (e) => renderMembers(e.target.value));
    $('#memberStatusFilter')?.addEventListener('change', () => renderMembers());

    $('#addTxBtn')?.addEventListener('click', () => {
      if (data.members.length === 0) return toast('আগে অন্তত একজন সদস্য যোগ করুন');
      showTxForm();
    });
    $('#addOnetimeTxBtn')?.addEventListener('click', () => {
      if (data.members.length === 0) return toast('আগে অন্তত একজন সদস্য যোগ করুন');
      showTxForm(null, { preferType: 'onetime' });
    });
    $('#txFilterType')?.addEventListener('change', renderTransactions);
    $('#txSearch')?.addEventListener('input', renderTransactions);

    $('#addBankAccountBtn')?.addEventListener('click', () => showBankAccountForm());
    $('#addBankTxBtn')?.addEventListener('click', () => showBankTxForm());
    $('#bankTxFilterAccount')?.addEventListener('change', renderBankTransactions);
    $('#bankTxFilterType')?.addEventListener('change', renderBankTransactions);

    $('#addFdrBtn')?.addEventListener('click', () => showFdrForm());
    $('#fdrFilterStatus')?.addEventListener('change', renderFdr);

    $('#generateReportBtn')?.addEventListener('click', generateReport);
    $('#reportPdfBtn')?.addEventListener('click', printReportPdf);
    $('#reportTxPdfBtn')?.addEventListener('click', printMemberTxReportPdf);
    $('#generateMiniBtn')?.addEventListener('click', generateMiniStatement);
    $('#miniStmtImgBtn')?.addEventListener('click', downloadMiniStatementImage);
    $('#reportType')?.addEventListener('change', function() {
      const t = this.value;
      if ($('#reportMonthlyFields')) $('#reportMonthlyFields').style.display = t === 'monthly' ? 'flex' : 'none';
      if ($('#reportYearlyFields')) $('#reportYearlyFields').style.display = t === 'yearly' ? 'flex' : 'none';
      if ($('#reportCustomFields')) $('#reportCustomFields').style.display = t === 'custom' ? 'flex' : 'none';
      if ($('#reportPdfBtn')) $('#reportPdfBtn').style.display = 'none';
      if ($('#reportTxPdfBtn')) $('#reportTxPdfBtn').style.display = 'none';
    });
    $('#exportJsonBtn')?.addEventListener('click', exportJSON);
    $('#exportCsvBtn')?.addEventListener('click', exportCSV);
    $('#clearDataBtn')?.addEventListener('click', clearAllData);
    $('#restoreFileInput')?.addEventListener('change', function(e) {
      const f = e.target.files && e.target.files[0];
      if (f) handleRestoreFile(f);
    });
    $('#restoreBtn')?.addEventListener('click', confirmRestore);
    initCloudSyncUI();
    initDriveUI();
    kpPrepareAssets();

    $('#orgForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      org.name = $('#orgName').value.trim() || org.name;
      org.address = $('#orgAddress').value.trim() || org.address;
      org.managed = $('#orgManaged').value.trim() || org.managed;
      saveData();
      toast('তথ্য সংরক্ষিত হয়েছে');
    });

    updateInstallUI();
    $('#installBtn')?.addEventListener('click', async function() {
      if (isStandaloneApp()) {
        toast('অ্যাপ ইতিমধ্যে ইনস্টল করা আছে');
        return;
      }
      if (deferredPrompt) {
        try {
          deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          deferredPrompt = null;
          if (choice && choice.outcome === 'accepted') {
            toast('ইনস্টল শুরু হয়েছে');
          } else {
            toast('ইনস্টল বাতিল হয়েছে');
          }
        } catch (err) {
          console.error(err);
          toast('ইনস্টল ব্যর্থ — নিচের নির্দেশনা দেখুন');
        }
        updateInstallUI();
        return;
      }
      // Fallback guidance
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isIOS) {
        toast('Safari → Share → Add to Home Screen');
        if ($('#installStatus')) {
          $('#installStatus').textContent = 'iPhone: Share বাটন (□↑) → Add to Home Screen চাপুন।';
        }
      } else {
        toast('ব্রাউজার মেনু → Install app / Add to Home screen');
        if ($('#installStatus')) {
          $('#installStatus').textContent = 'Chrome মেনু ⋮ থেকে Install app বা Add to Home screen বেছে নিন।';
        }
      }
      const help = $('#installHelp');
      if (help) help.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    window.addEventListener('hashchange', () => {
      const page = location.hash.slice(1) || 'dashboard';
      if (VALID_PAGES.indexOf(page) >= 0) {
        navigate(page);
      }
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
