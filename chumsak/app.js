/* 책나무 산동점 활동지 첨삭 — 초심플 첨삭 웹앱 */
(() => {
  'use strict';

  /* ───────── 상수 ───────── */
  const RED = '#D92D20';
  const GREEN = '#1E4D3B';
  const GOLD = '#C5963A';
  const BLUE = '#1D4ED8';
  const BLUE_INK = '#1E3A8A';
  const BLUE_BG = 'rgba(239,246,255,0.96)';
  const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';

  const LS_CFG = 'chumsak.ai.cfg.v1';
  const LS_GENRE = 'chumsak.genre.v1';
  const GENRES = ['독후감상문', '설명문', '논설문·주장하는 글', '중등 서술형·비평문'];
  const STAMP_TYPES = new Set(['space', 'join', 'delete', 'insert', 'break', 'swap', 'circle', 'underline', 'memo']);

  const TOOL_LIST = [
    { type: 'space', label: '띄어쓰기', aria: '사이 띄우기' },
    { type: 'join', label: '붙이기', aria: '붙이기' },
    { type: 'delete', label: '삭제', aria: '삭제' },
    { type: 'insert', label: '삽입', aria: '삽입' },
    { type: 'break', label: '줄바꿈', aria: '줄바꿈' },
    { type: 'swap', label: '자리바꾸기', aria: '자리 바꾸기' },
    { type: 'circle', label: '동그라미', aria: '동그라미 강조' },
    { type: 'underline', label: '밑줄', aria: '밑줄' },
    { type: 'pen', label: '빨간펜', aria: '자유 빨간펜' },
    { type: 'memo', label: '메모', aria: '짧은 빨간 메모' }
  ];

  const AI_PROMPT = [
    '너는 독서논술학원의 첨삭 선생님이다. 첨부한 사진은 학생이 손으로 쓴 활동지(독후감상문·설명문·논설문·서술형 답안 등)다.',
    '사진 속 손글씨를 읽고, 선생님이 빨간 펜으로 고쳐 줄 부분과 파란 3줄 코멘트를 정리해라.',
    '',
    '규칙:',
    '- 좌표는 사진 전체를 기준으로 0~1000으로 정규화한다. (0,0)=왼쪽 위, (1000,1000)=오른쪽 아래.',
    '- marks의 x, y는 표시할 곳의 중심, w, h는 표시 영역의 크기(모두 0~1000 단위)다.',
    '- mark type 종류:',
    '  "space": 글자 사이 띄어쓰기가 필요할 때 (∨ 표시, w 40~70, h 30~50)',
    '  "join": 띄어 쓴 두 어절을 붙여야 할 때 (⌒ 표시)',
    '  "delete": 잘못 쓴 낱말·글자 삭제 (그 글자를 덮는 영역)',
    '  "insert": 빠진 내용 삽입 (x,y는 들어갈 자리, w,h는 화살표 크기 50~80, text에 들어갈 짧은 문구)',
    '  "break": 문단·줄을 바꿀 자리 (┘┌ 표시)',
    '  "swap": 두 낱말의 자리를 바꿀 때 (∿ 표시)',
    '  "circle": 맞춤법·표현이 눈에 띄는 곳을 동그라미로 강조',
    '  "underline": 좋은 표현·근거에 밑줄',
    '  "memo": 손글씨 옆에 짧은 붉은 메모 (text 필요, w 180~320, h 40~70)',
    '- marks는 3~8개로 꼭 필요한 곳만. 확실하지 않은 곳은 표시하지 않는다.',
    '- comments는 각각 한 문장씩, 따뜻하고 구체적인 존댓말로 쓴다. 학생 이름은 넣지 않는다.',
    '  praise: 칭찬, structure: 구조·내용 조언, expression: 표현·맞춤법 조언',
    '- genre는 다음 중 하나만: "독후감상문", "설명문", "논설문·주장하는 글", "중등 서술형·비평문"',
    '',
    '반드시 아래 형식의 JSON만 출력한다:',
    '{"genre":"독후감상문","marks":[{"type":"space","x":0,"y":0,"w":0,"h":0,"text":""}],"comments":{"praise":"","structure":"","expression":""}}'
  ].join('\n');

  const GEMINI_SCHEMA = {
    type: 'OBJECT',
    properties: {
      genre: { type: 'STRING', enum: GENRES },
      marks: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            type: { type: 'STRING', enum: ['space', 'join', 'delete', 'insert', 'break', 'swap', 'circle', 'underline', 'memo'] },
            x: { type: 'NUMBER' },
            y: { type: 'NUMBER' },
            w: { type: 'NUMBER' },
            h: { type: 'NUMBER' },
            text: { type: 'STRING' }
          },
          required: ['type', 'x', 'y', 'w', 'h']
        }
      },
      comments: {
        type: 'OBJECT',
        properties: {
          praise: { type: 'STRING' },
          structure: { type: 'STRING' },
          expression: { type: 'STRING' }
        },
        required: ['praise', 'structure', 'expression']
      }
    },
    required: ['genre', 'marks', 'comments']
  };

  const GENRE_ALIAS = {
    '독후감상문': '독후감상문', '독후감': '독후감상문',
    '설명문': '설명문', '설명하는 글': '설명문',
    '논설문·주장하는 글': '논설문·주장하는 글', '논설문': '논설문·주장하는 글', '주장하는 글': '논설문·주장하는 글',
    '중등 서술형·비평문': '중등 서술형·비평문', '서술형·비평문': '중등 서술형·비평문', '비평문': '중등 서술형·비평문', '서술형': '중등 서술형·비평문'
  };

  /* ───────── 엘리먼트 ───────── */
  const $ = (id) => document.getElementById(id);
  const els = {
    uploadCard: $('uploadCard'), dropzone: $('dropzone'),
    btnCamera: $('btnCamera'), btnAlbum: $('btnAlbum'),
    fileCamera: $('fileCamera'), fileAlbum: $('fileAlbum'),
    stageCard: $('stageCard'), canvas: $('canvas'), canvasWrap: $('canvasWrap'), btnChangePhoto: $('btnChangePhoto'),
    commentCard: $('commentCard'), genreSelect: $('genreSelect'),
    cPraise: $('cPraise'), cStructure: $('cStructure'), cExpression: $('cExpression'),
    btnCopy: $('btnCopy'), overlayToggle: $('overlayToggle'),
    actionRow: $('actionRow'), btnAI: $('btnAI'), btnDownload: $('btnDownload'),
    aiNotice: $('aiNotice'), btnNoticeSettings: $('btnNoticeSettings'),
    privacyLine: $('privacyLine'),
    toolbar: $('toolbar'), tools: $('tools'), statusHint: $('statusHint'), btnUndo: $('btnUndo'),
    textRow: $('textRow'), textLabel: $('textLabel'), toolText: $('toolText'),
    btnSettings: $('btnSettings'), settingsModal: $('settingsModal'), btnModalClose: $('btnModalClose'),
    apiKeyInput: $('apiKeyInput'), btnToggleKey: $('btnToggleKey'),
    providerGuide: $('providerGuide'), keyStatus: $('keyStatus'), keyStatusText: $('keyStatusText'),
    btnSaveKey: $('btnSaveKey'), btnDeleteKey: $('btnDeleteKey'),
    toast: $('toast')
  };

  /* ───────── 상태 ───────── */
  const state = {
    photo: null, W: 0, H: 0,
    marks: [], selectedId: null,
    tool: null, lwMode: 'thin',
    comment: { genre: '독후감상문', praise: '', structure: '', expression: '' },
    overlay: false,
    history: [],
    drag: null,
    commentsData: null,
    aiBusy: false
  };

  let aiCfg = { provider: 'gemini', gemini: '', openai: '' };
  let modalProvider = 'gemini';
  let aiBtnHTML = '';
  let toastTimer = null;
  let renderQueued = false;
  let _uid = 0;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  /* ───────── 유틸 ───────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function uid() { _uid += 1; return 'm' + _uid + '_' + Date.now().toString(36); }
  function unit() { return Math.max(1, Math.min(state.W, state.H)); }
  function getSelected() { return state.selectedId ? findMark(state.selectedId) : null; }
  function findMark(id) { for (const m of state.marks) if (m.id === id) return m; return null; }
  function lwFor(mode) { const u = unit(); return Math.max(2.2, u * (mode === 'thick' ? 0.0115 : 0.0068)); }

  function toast(msg, ms) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms || 2600);
  }

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(28, ta.scrollHeight) + 'px';
  }

  /* ───────── 글 유형별 코멘트 추천 ───────── */
  async function loadComments() {
    try {
      const res = await fetch('comments.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (data && typeof data === 'object') state.commentsData = data;
    } catch (err) {
      state.commentsData = null;
    }
  }

  function pool(genre, key) {
    const d = state.commentsData;
    if (!d || !d[genre] || !Array.isArray(d[genre][key])) return [];
    return d[genre][key];
  }

  function pickLine(genre, key, exclude) {
    const p = pool(genre, key);
    if (!p.length) return '';
    const cands = (p.length > 1 && exclude) ? p.filter((x) => x !== exclude) : p;
    return cands[Math.floor(Math.random() * cands.length)];
  }

  function fillComments(fresh) {
    const g = state.comment.genre;
    for (const key of ['praise', 'structure', 'expression']) {
      if (fresh || !state.comment[key]) {
        const picked = pickLine(g, key, state.comment[key]);
        if (picked) state.comment[key] = picked;
      }
    }
    syncCommentInputs();
  }

  function syncCommentInputs() {
    const map = [['cPraise', 'praise'], ['cStructure', 'structure'], ['cExpression', 'expression']];
    for (const [id, key] of map) {
      const ta = els[id];
      if (ta.value !== state.comment[key]) ta.value = state.comment[key];
      ta.dataset.snap = '';
      autoGrow(ta);
    }
  }

  function commentKeyToEl(key) {
    return els['c' + key.charAt(0).toUpperCase() + key.slice(1)];
  }

  /* ───────── 그리기: 교정부호 ───────── */
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    const out = [];
    const paras = String(text).split(/\n/);
    for (const para of paras) {
      const t = para.trim();
      if (!t) continue;
      const words = t.split(/\s+/);
      let line = '';
      for (const word of words) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width <= maxWidth) { line = test; continue; }
        if (line) out.push(line);
        if (ctx.measureText(word).width <= maxWidth) { line = word; continue; }
        let chunk = '';
        for (const ch of word) {
          if (chunk && ctx.measureText(chunk + ch).width > maxWidth) { out.push(chunk); chunk = ch; }
          else chunk += ch;
        }
        line = chunk;
      }
      if (line) out.push(line);
    }
    return out;
  }

  function drawTextInBox(ctx, text, bx, by, bw, bh, align) {
    if (!text || bw <= 4 || bh <= 4) return;
    ctx.save();
    ctx.textBaseline = 'middle';
    const maxS = bh * 0.72;
    const minS = Math.max(9, bh * 0.30);
    let chosen = null;
    for (let i = 0; i < 12; i++) {
      const s = maxS + (minS - maxS) * (i / 11);
      ctx.font = '700 ' + s + 'px ' + FONT;
      const lines = wrapLines(ctx, text, bw);
      const lh = s * 1.16;
      chosen = { s, lines, lh };
      if (lines.length * lh <= bh * 1.02) break;
    }
    if (!chosen || !chosen.lines.length) { ctx.restore(); return; }
    let lines = chosen.lines;
    const maxLines = Math.max(1, Math.floor((bh * 1.05) / chosen.lh));
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[lines.length - 1] = lines[lines.length - 1].replace(/.$/, '…');
    }
    const totalH = lines.length * chosen.lh;
    let y = by + (bh - totalH) / 2 + chosen.lh / 2;
    ctx.font = '700 ' + chosen.s + 'px ' + FONT;
    ctx.textAlign = align === 'left' ? 'left' : 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = Math.max(2, chosen.s * 0.20);
    ctx.fillStyle = RED;
    const tx = align === 'left' ? bx : bx + bw / 2;
    for (const line of lines) {
      ctx.strokeText(line, tx, y);
      ctx.fillText(line, tx, y);
      y += chosen.lh;
    }
    ctx.restore();
  }

  function drawArrow(ctx, x1, y1, x2, y2, head) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const a = 0.52;
    ctx.beginPath();
    ctx.moveTo(x2 + head * Math.cos(ang + Math.PI - a), y2 + head * Math.sin(ang + Math.PI - a));
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2 + head * Math.cos(ang + Math.PI + a), y2 + head * Math.sin(ang + Math.PI + a));
    ctx.stroke();
  }

  function drawMark(ctx, m, lw) {
    ctx.save();
    ctx.strokeStyle = RED;
    ctx.fillStyle = RED;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const x = m.x, y = m.y;
    const w = Math.max(1, m.w), h = Math.max(1, m.h);
    switch (m.type) {
      case 'space': {
        ctx.beginPath();
        ctx.moveTo(x - w * 0.46, y - h * 0.42);
        ctx.lineTo(x, y + h * 0.40);
        ctx.lineTo(x + w * 0.46, y - h * 0.42);
        ctx.stroke();
        break;
      }
      case 'join': {
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5, y + h * 0.32);
        ctx.bezierCurveTo(x - w * 0.26, y - h * 0.62, x + w * 0.26, y - h * 0.62, x + w * 0.5, y + h * 0.32);
        ctx.stroke();
        break;
      }
      case 'delete': {
        /* ℓ 모양 삭제 표시 */
        ctx.beginPath();
        ctx.moveTo(x + w * 0.30, y - h * 0.50);
        ctx.bezierCurveTo(x + w * 0.36, y - h * 0.12, x + w * 0.18, y + h * 0.48, x - w * 0.16, y + h * 0.50);
        ctx.bezierCurveTo(x - w * 0.52, y + h * 0.50, x - w * 0.56, y - h * 0.10, x - w * 0.02, y - h * 0.10);
        ctx.bezierCurveTo(x + w * 0.32, y - h * 0.10, x + w * 0.42, y + h * 0.20, x + w * 0.14, y + h * 0.30);
        ctx.stroke();
        break;
      }
      case 'insert': {
        const s = Math.min(h, w);
        const ax0 = x - w * 0.5 + s * 0.84;
        const ay0 = y - h * 0.40;
        const tipX = x - w * 0.5 + s * 0.15;
        const tipY = y + h * 0.40;
        drawArrow(ctx, ax0, ay0, tipX, tipY, s * 0.34);
        if (m.text) {
          const gap = Math.max(2, s * 0.14);
          drawTextInBox(ctx, m.text, x - w * 0.5 + s + gap, y - h * 0.5, Math.max(0, w - s - gap), h, 'left');
        }
        break;
      }
      case 'break': {
        /* ┘┌ 줄·문단 바꾸기 */
        ctx.beginPath();
        ctx.moveTo(x - w * 0.12, y - h * 0.12);
        ctx.lineTo(x - w * 0.12, y + h * 0.42);
        ctx.lineTo(x - w * 0.50, y + h * 0.42);
        ctx.moveTo(x + w * 0.12, y + h * 0.12);
        ctx.lineTo(x + w * 0.12, y - h * 0.42);
        ctx.lineTo(x + w * 0.50, y - h * 0.42);
        ctx.stroke();
        break;
      }
      case 'swap': {
        /* ∿ 자리 바꾸기 */
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5, y + h * 0.22);
        ctx.bezierCurveTo(x - w * 0.22, y - h * 0.58, x + w * 0.22, y + h * 0.58, x + w * 0.5, y - h * 0.22);
        ctx.stroke();
        break;
      }
      case 'circle': {
        ctx.beginPath();
        ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'underline': {
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5, y);
        ctx.quadraticCurveTo(x, y - h * 0.18, x + w * 0.5, y);
        ctx.stroke();
        break;
      }
      case 'pen': {
        const pts = m.pts || [];
        if (pts.length < 2) {
          if (pts.length === 1) { ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, Math.max(1, lw * 0.6), 0, Math.PI * 2); ctx.fill(); }
          break;
        }
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          const my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
        break;
      }
      case 'memo': {
        drawTextInBox(ctx, m.text || '', x - w * 0.5, y - h * 0.5, w, h, 'center');
        break;
      }
      default:
        break;
    }
    ctx.restore();
  }

  /* ───────── 그리기: 파란 코멘트 오버레이 ───────── */
  function drawCommentOverlay(ctx) {
    const c = state.comment;
    const items = [];
    if (c.praise && c.praise.trim()) items.push(['① 칭찬', c.praise.trim()]);
    if (c.structure && c.structure.trim()) items.push(['② 구조·내용', c.structure.trim()]);
    if (c.expression && c.expression.trim()) items.push(['③ 표현·맞춤법', c.expression.trim()]);
    if (!items.length) return;

    const W = state.W, H = state.H;
    const margin = W * 0.022;
    const pad = W * 0.028;
    const titleS = Math.max(18, W * 0.040);
    const bodyS = Math.max(16, W * 0.034);
    const boxW = W - margin * 2;
    const innerW = boxW - pad * 2;

    ctx.save();
    ctx.font = '800 ' + bodyS + 'px ' + FONT;
    let labelW = 0;
    for (const [label] of items) labelW = Math.max(labelW, ctx.measureText(label).width);
    labelW += bodyS * 0.75;
    const textW = Math.max(10, innerW - labelW);

    ctx.font = '400 ' + bodyS + 'px ' + FONT;
    const wrapped = items.map(([label, text]) => ({ label, lines: wrapLines(ctx, text, textW) }));
    const lh = bodyS * 1.42;
    let contentH = titleS * 1.15 + bodyS * 0.45;
    for (const o of wrapped) contentH += o.lines.length * lh + bodyS * 0.38;
    const boxH = contentH + pad * 1.55;
    const bx = margin, by = H - margin - boxH;

    roundRectPath(ctx, bx, by, boxW, boxH, W * 0.018);
    ctx.fillStyle = BLUE_BG;
    ctx.fill();
    ctx.lineWidth = Math.max(2, W * 0.0022);
    ctx.strokeStyle = BLUE;
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = BLUE;
    ctx.font = '800 ' + titleS + 'px ' + FONT;
    const titleY = by + pad * 0.8 + titleS * 0.5;
    ctx.fillText('선생님 코멘트', bx + pad, titleY);
    let y = titleY + titleS * 0.5 + bodyS * 0.45;

    for (const o of wrapped) {
      const firstY = y + lh / 2;
      ctx.font = '800 ' + bodyS + 'px ' + FONT;
      ctx.fillStyle = BLUE;
      ctx.fillText(o.label, bx + pad, firstY);
      ctx.font = '400 ' + bodyS + 'px ' + FONT;
      ctx.fillStyle = BLUE_INK;
      let ly = firstY;
      for (const line of o.lines) {
        ctx.fillText(line, bx + pad + labelW, ly);
        ly += lh;
      }
      y += o.lines.length * lh + bodyS * 0.38;
    }
    ctx.restore();
  }

  /* ───────── 선택 영역 · 손잡이 ───────── */
  function selectionGeom() {
    const m = getSelected();
    if (!m || !state.photo) return null;
    const cw = els.canvas.clientWidth || state.W;
    const scale = state.W / Math.max(1, cw);
    const pad = 7 * scale;
    let bw = m.w, bh = m.h;
    if (m.type === 'underline') { bh = Math.max(bh, 8 * scale); bw = Math.max(bw, 8 * scale); }
    if (m.type === 'pen') { bw = Math.max(bw, 10 * scale); bh = Math.max(bh, 10 * scale); }
    const bx = m.x - bw / 2, by = m.y - bh / 2;
    const r = Math.max(13 * scale, 10);
    const box = { x: bx - pad, y: by - pad, w: bw + pad * 2, h: bh + pad * 2 };
    let dx = box.x + box.w, dy = box.y;
    let rx = box.x + box.w, ry = box.y + box.h;
    dx = clamp(dx, r, state.W - r); dy = clamp(dy, r, state.H - r);
    rx = clamp(rx, r, state.W - r); ry = clamp(ry, r, state.H - r);
    return { scale, pad, r, box, del: { x: dx, y: dy }, resize: { x: rx, y: ry } };
  }

  function drawSelection(ctx) {
    const g = selectionGeom();
    if (!g) return;
    const s = g.scale;
    ctx.save();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.8 * s;
    ctx.setLineDash([5 * s, 4 * s]);
    roundRectPath(ctx, g.box.x, g.box.y, g.box.w, g.box.h, 8 * s);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 삭제 손잡이 (오른쪽 위) */
    ctx.beginPath();
    ctx.arc(g.del.x, g.del.y, g.r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 2 * s;
    ctx.strokeStyle = RED;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(g.del.x - g.r * 0.34, g.del.y - g.r * 0.34);
    ctx.lineTo(g.del.x + g.r * 0.34, g.del.y + g.r * 0.34);
    ctx.moveTo(g.del.x + g.r * 0.34, g.del.y - g.r * 0.34);
    ctx.lineTo(g.del.x - g.r * 0.34, g.del.y + g.r * 0.34);
    ctx.stroke();

    /* 크기 손잡이 (오른쪽 아래) */
    ctx.beginPath();
    ctx.arc(g.resize.x, g.resize.y, g.r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 2 * s;
    ctx.strokeStyle = GREEN;
    ctx.stroke();
    const ax = g.resize.x + g.r * 0.30, ay = g.resize.y + g.r * 0.30;
    ctx.beginPath();
    ctx.moveTo(g.resize.x - g.r * 0.36, g.resize.y - g.r * 0.36);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax - g.r * 0.34, ay);
    ctx.lineTo(ax, ay);
    ctx.lineTo(ax, ay - g.r * 0.34);
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 렌더 ───────── */
  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; render(); });
  }

  function render() {
    if (!state.photo) return;
    const cv = els.canvas;
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, state.W, state.H);
    ctx.drawImage(state.photo, 0, 0);
    for (const m of state.marks) drawMark(ctx, m, lwFor(m.lw));
    if (state.overlay) drawCommentOverlay(ctx);
    if (state.selectedId) drawSelection(ctx);
  }

  /* ───────── 마크 생성/편집 ───────── */
  function createMark(type, x, y) {
    const u = unit();
    const base = { id: uid(), type, x: clamp(x, 0, state.W), y: clamp(y, 0, state.H), lw: state.lwMode, text: '' };
    switch (type) {
      case 'space': return Object.assign(base, { w: 0.085 * u, h: 0.055 * u });
      case 'join': return Object.assign(base, { w: 0.095 * u, h: 0.048 * u });
      case 'delete': return Object.assign(base, { w: 0.060 * u, h: 0.085 * u });
      case 'insert': return Object.assign(base, { w: 0.070 * u, h: 0.070 * u });
      case 'break': return Object.assign(base, { w: 0.085 * u, h: 0.065 * u });
      case 'swap': return Object.assign(base, { w: 0.105 * u, h: 0.048 * u });
      case 'circle': return Object.assign(base, { w: 0.150 * u, h: 0.100 * u });
      case 'underline': return Object.assign(base, { w: 0.180 * u, h: 0.026 * u });
      case 'memo': return Object.assign(base, { w: 0.220 * u, h: 0.058 * u, text: '메모' });
      default: return Object.assign(base, { w: 0.08 * u, h: 0.06 * u });
    }
  }

  function fitTextMark(m) {
    const u = unit();
    const size = Math.max(8, m.h * 0.62);
    measureCtx.font = '700 ' + size + 'px ' + FONT;
    const tw = m.text ? measureCtx.measureText(m.text).width : 0;
    const left = m.x - m.w / 2;
    if (m.type === 'insert') {
      const s = m.h;
      if (tw > 0) {
        const gap = Math.max(s * 0.12, 2);
        const newW = s + gap + tw + s * 0.10;
        m.w = newW;
        m.x = clamp(left + newW / 2, 0, state.W);
      } else {
        m.w = s;
        m.x = clamp(left + s / 2, 0, state.W);
      }
    } else if (m.type === 'memo') {
      const newW = Math.max(u * 0.06, tw + m.h * 0.32);
      m.w = newW;
      m.x = clamp(left + newW / 2, 0, state.W);
    }
  }

  function recomputePenBounds(m) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of m.pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (!Number.isFinite(minX)) { m.x = 0; m.y = 0; m.w = 1; m.h = 1; return; }
    m.x = (minX + maxX) / 2;
    m.y = (minY + maxY) / 2;
    m.w = Math.max(1, maxX - minX);
    m.h = Math.max(1, maxY - minY);
  }

  /* ───────── 실행취소(히스토리) ───────── */
  function snapshot() {
    return JSON.stringify({ marks: state.marks, comment: state.comment });
  }

  function pushSnapshot(snap) {
    state.history.push(snap || snapshot());
    if (state.history.length > 40) state.history.shift();
    updateUndoBtn();
  }

  function undo() {
    if (!state.history.length) return;
    const snap = state.history.pop();
    try {
      const o = JSON.parse(snap);
      state.marks = Array.isArray(o.marks) ? o.marks : [];
      if (o.comment) {
        state.comment = {
          genre: GENRES.includes(o.comment.genre) ? o.comment.genre : state.comment.genre,
          praise: o.comment.praise || '',
          structure: o.comment.structure || '',
          expression: o.comment.expression || ''
        };
      }
      if (state.selectedId && !findMark(state.selectedId)) state.selectedId = null;
      els.genreSelect.value = state.comment.genre;
      syncCommentInputs();
      syncTextRow();
      updateHint();
      updateUndoBtn();
      scheduleRender();
    } catch (e) { /* 무시 */ }
  }

  function updateUndoBtn() {
    els.btnUndo.disabled = state.history.length === 0;
  }

  /* ───────── 툴바 ───────── */
  function drawToolIcon(cv, type) {
    const W = 40, H = 28;
    cv.width = W * 2;
    cv.height = H * 2;
    const ctx = cv.getContext('2d');
    ctx.scale(2, 2);
    ctx.clearRect(0, 0, W, H);
    const sizes = {
      space: [24, 14], join: [27, 14], delete: [17, 24], insert: [22, 22], break: [22, 17],
      swap: [28, 14], circle: [28, 18], underline: [30, 7], memo: [34, 16], pen: [30, 16]
    };
    const wh = sizes[type] || [24, 16];
    const m = { type, x: W / 2, y: H / 2, w: wh[0], h: wh[1], lw: 2.3, text: type === 'memo' ? '메모' : '' };
    if (type === 'pen') {
      m.pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        m.pts.push({ x: 5 + t * 30, y: 14 + Math.sin(t * Math.PI * 3) * 6.5 });
      }
    }
    drawMark(ctx, m, 2.3);
  }

  function buildTools() {
    for (const t of TOOL_LIST) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn';
      btn.dataset.tool = t.type;
      btn.setAttribute('aria-label', t.aria);
      btn.title = t.aria;
      const cv = document.createElement('canvas');
      cv.className = 'tool-ic';
      drawToolIcon(cv, t.type);
      const span = document.createElement('span');
      span.className = 'tool-label';
      span.textContent = t.label;
      btn.appendChild(cv);
      btn.appendChild(span);
      els.tools.appendChild(btn);
    }
  }

  function setTool(t) {
    state.tool = t || null;
    if (state.tool) state.selectedId = null;
    els.tools.querySelectorAll('.tool-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === state.tool);
      b.setAttribute('aria-pressed', b.dataset.tool === state.tool ? 'true' : 'false');
    });
    document.body.classList.toggle('tool-active', !!state.tool);
    document.body.classList.toggle('pen-active', state.tool === 'pen');
    syncTextRow();
    updateHint();
    scheduleRender();
  }

  function updateHint() {
    let h = '부호를 고른 뒤 사진을 탭해 찍어 보세요';
    if (state.tool === 'pen') h = '사진 위를 손가락으로 그으면 빨간펜이 그려져요';
    else if (state.tool === 'memo') h = '메모를 적고 사진을 탭하세요';
    else if (state.tool === 'insert') h = '교체 문구를 적고 사진을 탭하세요';
    else if (state.tool) h = '찍을 곳을 사진에서 탭하세요';
    else if (getSelected()) h = '끌어서 옮기고, 초록 손잡이로 크기를 바꿔요';
    els.statusHint.textContent = h;
  }

  function syncTextRow() {
    const sel = getSelected();
    const t = state.tool;
    let show = false, label = '', ph = '', value = '';
    if (t === 'insert') { show = true; label = '교체 문구'; ph = '바꿔 쓸 짧은 문구 (선택)'; }
    else if (t === 'memo') { show = true; label = '메모'; ph = '짧은 메모 내용'; }
    else if (!t && sel && (sel.type === 'insert' || sel.type === 'memo')) {
      show = true;
      label = sel.type === 'insert' ? '교체 문구' : '메모';
      ph = sel.type === 'insert' ? '바꿔 쓸 짧은 문구 (선택)' : '짧은 메모 내용';
      value = sel.text || '';
    }
    els.textRow.hidden = !show;
    if (show) {
      els.textLabel.textContent = label;
      els.toolText.placeholder = ph;
      if (els.toolText.value !== value) {
        els.toolText.value = value;
        els.toolText.dataset.snap = '';
      }
    } else if (els.toolText.value) {
      els.toolText.value = '';
      els.toolText.dataset.snap = '';
    }
  }

  function placeStamp(type, p) {
    pushSnapshot();
    const m = createMark(type, p.x, p.y);
    if (type === 'insert' || type === 'memo') {
      const txt = els.toolText.value.trim();
      m.text = type === 'memo' ? (txt || '메모') : txt;
      if (m.text) fitTextMark(m);
    }
    state.marks.push(m);
    state.selectedId = m.id;
    setTool(null);
    updateUndoBtn();
    scheduleRender();
  }

  function deleteSelected() {
    if (!state.selectedId) return;
    pushSnapshot();
    state.marks = state.marks.filter((m) => m.id !== state.selectedId);
    state.selectedId = null;
    syncTextRow();
    updateHint();
    scheduleRender();
  }

  /* ───────── 포인터 ───────── */
  function canvasPoint(ev) {
    const rect = els.canvas.getBoundingClientRect();
    const cw = rect.width || state.W, ch = rect.height || state.H;
    return {
      x: (ev.clientX - rect.left) / cw * state.W,
      y: (ev.clientY - rect.top) / ch * state.H,
      scale: state.W / Math.max(1, cw)
    };
  }

  function hitTest(p) {
    const u = unit();
    const pad = Math.max(u * 0.015, 8 * p.scale);
    for (let i = state.marks.length - 1; i >= 0; i--) {
      const m = state.marks[i];
      let hw = m.w / 2, hh = m.h / 2;
      if (m.type === 'underline' || m.type === 'pen') hh = Math.max(hh, 10 * p.scale);
      if (p.x >= m.x - hw - pad && p.x <= m.x + hw + pad && p.y >= m.y - hh - pad && p.y <= m.y + hh + pad) return m;
    }
    return null;
  }

  function onPointerDown(ev) {
    if (!state.photo) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    const p = canvasPoint(ev);
    try { els.canvas.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }

    if (state.tool === 'pen') {
      pushSnapshot();
      const m = { id: uid(), type: 'pen', lw: state.lwMode, text: '', pts: [{ x: p.x, y: p.y }], x: p.x, y: p.y, w: 1, h: 1 };
      state.marks.push(m);
      state.selectedId = null;
      state.drag = { mode: 'pen', id: m.id };
      syncTextRow();
      updateHint();
      scheduleRender();
      return;
    }
    if (state.tool && STAMP_TYPES.has(state.tool)) {
      placeStamp(state.tool, p);
      state.drag = null;
      return;
    }

    /* 선택 모드 */
    const sel = getSelected();
    if (sel) {
      const g = selectionGeom();
      if (g) {
        if (Math.hypot(p.x - g.del.x, p.y - g.del.y) <= g.r * 1.5) { deleteSelected(); return; }
        if (Math.hypot(p.x - g.resize.x, p.y - g.resize.y) <= g.r * 1.5) {
          state.drag = {
            mode: 'resize', id: sel.id, snap: snapshot(), moved: false,
            startX: p.x, startY: p.y,
            orig: { x: sel.x, y: sel.y, w: sel.w, h: sel.h, pts: sel.pts ? sel.pts.map((q) => ({ x: q.x, y: q.y })) : null }
          };
          return;
        }
      }
    }
    const hit = hitTest(p);
    if (hit) {
      state.selectedId = hit.id;
      let orig = { x: hit.x, y: hit.y };
      if (hit.type === 'pen') {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const q of hit.pts) {
          if (q.x < minX) minX = q.x; if (q.y < minY) minY = q.y;
          if (q.x > maxX) maxX = q.x; if (q.y > maxY) maxY = q.y;
        }
        orig = { x: hit.x, y: hit.y, minX, minY, maxX, maxY };
      }
      state.drag = {
        mode: 'move', id: hit.id, snap: snapshot(), moved: false,
        startX: p.x, startY: p.y, orig, appliedDx: 0, appliedDy: 0
      };
      syncTextRow();
      updateHint();
      scheduleRender();
      return;
    }
    state.selectedId = null;
    syncTextRow();
    updateHint();
    scheduleRender();
  }

  function onPointerMove(ev) {
    const drag = state.drag;
    if (!drag) return;
    ev.preventDefault();
    const p = canvasPoint(ev);
    const m = findMark(drag.id);
    if (!m) { state.drag = null; return; }

    if (drag.mode === 'pen') {
      const last = m.pts[m.pts.length - 1];
      const minDist = Math.max(1.2, p.scale * 1.1);
      if (Math.hypot(p.x - last.x, p.y - last.y) >= minDist) {
        m.pts.push({ x: p.x, y: p.y });
        recomputePenBounds(m);
        scheduleRender();
      }
      return;
    }

    if (drag.mode === 'move') {
      let dx = p.x - drag.startX, dy = p.y - drag.startY;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < Math.max(3, p.scale * 4)) return;
        drag.moved = true;
        pushSnapshot(drag.snap);
      }
      if (m.type === 'pen') {
        dx = clamp(dx, -drag.orig.minX, state.W - drag.orig.maxX);
        dy = clamp(dy, -drag.orig.minY, state.H - drag.orig.maxY);
        const ddx = dx - drag.appliedDx, ddy = dy - drag.appliedDy;
        if (ddx || ddy) {
          for (const q of m.pts) { q.x += ddx; q.y += ddy; }
          m.x += ddx; m.y += ddy;
          drag.appliedDx = dx; drag.appliedDy = dy;
        }
      } else {
        m.x = clamp(drag.orig.x + dx, 0, state.W);
        m.y = clamp(drag.orig.y + dy, 0, state.H);
      }
      scheduleRender();
      return;
    }

    if (drag.mode === 'resize') {
      if (!drag.moved) {
        drag.moved = true;
        pushSnapshot(drag.snap);
      }
      const u = unit();
      const minW = u * 0.018;
      const minH = m.type === 'underline' ? u * 0.006 : u * 0.018;
      const nw = clamp(drag.orig.w + (p.x - drag.startX), minW, state.W * 1.4);
      const nh = clamp(drag.orig.h + (p.y - drag.startY), minH, state.H * 1.4);
      const left = drag.orig.x - drag.orig.w / 2;
      const top = drag.orig.y - drag.orig.h / 2;
      if (m.type === 'pen') {
        const sx = nw / Math.max(1, drag.orig.w), sy = nh / Math.max(1, drag.orig.h);
        for (let i = 0; i < m.pts.length; i++) {
          m.pts[i].x = left + (drag.orig.pts[i].x - left) * sx;
          m.pts[i].y = top + (drag.orig.pts[i].y - top) * sy;
        }
      }
      m.w = nw;
      m.h = nh;
      m.x = left + nw / 2;
      m.y = top + nh / 2;
      scheduleRender();
    }
  }

  function onPointerUp(ev) {
    const drag = state.drag;
    if (!drag) return;
    state.drag = null;
    try { els.canvas.releasePointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    if (drag.mode === 'pen') {
      const m = findMark(drag.id);
      if (m && m.pts.length < 2) {
        state.marks = state.marks.filter((x) => x.id !== drag.id);
        state.history.pop();
      } else {
        /* 한 획을 그렸으면 선택 모드로 복귀 */
        setTool(null);
      }
    } else if ((drag.mode === 'move' || drag.mode === 'resize') && drag.moved) {
      if (snapshot() === drag.snap) state.history.pop();
    }
    syncTextRow();
    updateHint();
    updateUndoBtn();
    scheduleRender();
  }

  /* ───────── 사진 올리기 ───────── */
  function loadViaImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image load failed')); };
      img.src = url;
    });
  }

  async function handleFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { toast('이미지 파일만 올릴 수 있어요.'); return; }
    if (state.photo && state.marks.length > 0) {
      const ok = window.confirm('새 사진으로 바꾸면 지금까지 찍은 교정부호가 사라져요. 바꿀까요?');
      if (!ok) return;
    }
    let source;
    try {
      if ('createImageBitmap' in window) {
        try { source = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
        catch (e) { source = await loadViaImage(file); }
      } else {
        source = await loadViaImage(file);
      }
    } catch (e) {
      toast('사진을 불러오지 못했어요. 다른 사진으로 다시 시도해 주세요.');
      return;
    }
    const sw = source.width || source.naturalWidth || 0;
    const sh = source.height || source.naturalHeight || 0;
    if (!sw || !sh) { toast('사진을 불러오지 못했어요.'); return; }
    const MAX = 1800;
    const scale = Math.min(1, MAX / Math.max(sw, sh));
    const W = Math.max(1, Math.round(sw * scale));
    const H = Math.max(1, Math.round(sh * scale));
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    off.getContext('2d').drawImage(source, 0, 0, W, H);
    if (source.close) { try { source.close(); } catch (e) { /* 무시 */ } }
    setPhoto(off, W, H);
  }

  function setPhoto(photo, W, H) {
    state.photo = photo;
    state.W = W; state.H = H;
    state.marks = [];
    state.selectedId = null;
    state.history = [];
    state.tool = null;
    state.drag = null;
    state.overlay = false;
    els.overlayToggle.checked = false;
    els.canvas.width = W;
    els.canvas.height = H;
    state.comment.praise = '';
    state.comment.structure = '';
    state.comment.expression = '';
    fillComments(true);
    document.body.classList.add('has-image');
    els.uploadCard.hidden = true;
    els.stageCard.hidden = false;
    els.commentCard.hidden = false;
    els.actionRow.hidden = false;
    els.toolbar.hidden = false;
    hideAiNotice();
    setTool(null);
    updateUndoBtn();
    scheduleRender();
    try { els.stageCard.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* 무시 */ }
  }

  /* ───────── 코멘트 복사 ───────── */
  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (!ok) throw new Error('copy failed');
  }

  async function copyComment() {
    const c = state.comment;
    const lines = [];
    if (c.praise.trim()) lines.push('① 칭찬: ' + c.praise.trim());
    if (c.structure.trim()) lines.push('② 구조·내용: ' + c.structure.trim());
    if (c.expression.trim()) lines.push('③ 표현·맞춤법: ' + c.expression.trim());
    if (!lines.length) { toast('복사할 코멘트를 먼저 적어 주세요.'); return; }
    const text = '[선생님 코멘트 · ' + c.genre + ']\n' + lines.join('\n');
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else legacyCopy(text);
      toast('코멘트를 복사했어요. 알림톡에 붙여넣으세요.');
    } catch (e) {
      try { legacyCopy(text); toast('코멘트를 복사했어요.'); }
      catch (e2) { toast('복사하지 못했어요. 직접 길게 눌러 복사해 주세요.'); }
    }
  }

  /* ───────── 이미지 내려받기 ───────── */
  function dateStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }

  async function downloadImage() {
    if (!state.photo) return;
    const c = document.createElement('canvas');
    c.width = state.W; c.height = state.H;
    const ctx = c.getContext('2d');
    ctx.drawImage(state.photo, 0, 0);
    for (const m of state.marks) drawMark(ctx, m, lwFor(m.lw));
    if (state.overlay) drawCommentOverlay(ctx);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.93));
    if (!blob) { toast('이미지를 저장하지 못했어요. 다시 시도해 주세요.'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '활동지_첨삭_' + dateStr() + '.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    const hasComment = !!(state.comment.praise.trim() || state.comment.structure.trim() || state.comment.expression.trim());
    if (hasComment && !state.overlay) toast('이미지를 저장했어요. 코멘트까지 이미지에 담으려면 사진에 합쳐 보기를 켜 주세요.', 3400);
    else toast('이미지를 저장했어요.');
  }

  /* ───────── AI 자동 첨삭 ───────── */
  function loadAICfg() {
    try {
      const o = JSON.parse(localStorage.getItem(LS_CFG) || '{}');
      aiCfg = {
        provider: o.provider === 'openai' ? 'openai' : 'gemini',
        gemini: typeof o.gemini === 'string' ? o.gemini : '',
        openai: typeof o.openai === 'string' ? o.openai : ''
      };
    } catch (e) {
      aiCfg = { provider: 'gemini', gemini: '', openai: '' };
    }
  }

  function saveAICfg() {
    try { localStorage.setItem(LS_CFG, JSON.stringify(aiCfg)); } catch (e) { /* 무시 */ }
  }

  function activeAI() {
    const order = [aiCfg.provider, aiCfg.provider === 'gemini' ? 'openai' : 'gemini'];
    for (const p of order) {
      const key = (aiCfg[p] || '').trim();
      if (key) return { provider: p, key };
    }
    return null;
  }

  function providerName(p) { return p === 'openai' ? 'OpenAI' : 'Gemini'; }

  function syncModal() {
    const p = modalProvider;
    els.settingsModal.querySelectorAll('.provider-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.provider === p);
    });
    els.apiKeyInput.value = aiCfg[p] || '';
    els.apiKeyInput.placeholder = p === 'gemini' ? 'AIza로 시작하는 Gemini API 키' : 'sk-로 시작하는 OpenAI API 키';
    const has = !!(aiCfg[p] || '').trim();
    els.btnDeleteKey.hidden = !has;
    els.keyStatus.className = 'key-status' + (has ? ' ok' : '');
    els.keyStatusText.textContent = has ? providerName(p) + ' 키가 연결돼 있어요' : '아직 연결된 키가 없어요';
    els.providerGuide.innerHTML = p === 'gemini'
      ? 'Google AI Studio(<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>)에서 무료 API 키를 만들어 복사한 뒤 위에 붙여넣으세요. <b>gemini-2.5-flash</b> 모델로 손글씨를 분석합니다.'
      : 'OpenAI(<a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com/api-keys</a>)에서 API 키를 만들어 복사한 뒤 위에 붙여넣으세요. <b>gpt-4o-mini</b> 모델로 손글씨를 분석합니다.';
  }

  function openSettings() {
    modalProvider = aiCfg.provider || 'gemini';
    if (!(aiCfg[modalProvider] || '').trim()) {
      if ((aiCfg.gemini || '').trim()) modalProvider = 'gemini';
      else if ((aiCfg.openai || '').trim()) modalProvider = 'openai';
    }
    els.apiKeyInput.type = 'password';
    els.btnToggleKey.textContent = '보기';
    syncModal();
    els.settingsModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeSettings() {
    els.settingsModal.hidden = true;
    document.body.style.overflow = '';
  }

  function showAiNotice() {
    els.aiNotice.hidden = false;
    try { els.aiNotice.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* 무시 */ }
  }

  function hideAiNotice() { els.aiNotice.hidden = true; }

  function aiError(status, msg) {
    let userMessage = 'AI 분석에 실패했어요. 잠시 뒤 다시 시도해 주세요.';
    if (status === 400 || status === 401 || status === 403) userMessage = 'API 키가 올바른지 설정에서 확인해 주세요.';
    else if (status === 429) userMessage = '무료 사용량을 넘었거나 요청이 잠시 몰렸어요. 조금 뒤 다시 시도해 주세요.';
    else if (status === 404) userMessage = 'AI 모델을 찾지 못했어요. 키를 다시 확인해 주세요.';
    else if (status >= 500) userMessage = 'AI 서비스가 잠시 응답하지 않아요. 잠시 뒤 다시 시도해 주세요.';
    else if (status === 0) userMessage = 'AI 응답을 읽지 못했어요. 다시 시도해 주세요.';
    if (/api key|API_KEY|invalid.*key|incorrect api key|unauthorized/i.test(msg || '')) {
      userMessage = 'API 키가 올바른지 설정에서 확인해 주세요.';
    }
    const err = new Error(msg || 'ai error');
    err.userMessage = userMessage;
    err.status = status;
    return err;
  }

  async function makeAIPayload() {
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(state.W, state.H));
    const cw = Math.max(1, Math.round(state.W * scale));
    const ch = Math.max(1, Math.round(state.H * scale));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(state.photo, 0, 0, cw, ch);
    const dataUrl = c.toDataURL('image/jpeg', 0.86);
    return { mime: 'image/jpeg', b64: dataUrl.split(',')[1] };
  }

  async function callGemini(key, img, signal) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(key);
    const body = {
      contents: [{
        role: 'user',
        parts: [
          { inlineData: { mimeType: img.mime, data: img.b64 } },
          { text: AI_PROMPT }
        ]
      }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_SCHEMA,
        maxOutputTokens: 2048,
        thinkingConfig: { thinkingBudget: 0 }
      }
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : '';
      throw aiError(res.status, msg);
    }
    const cand = data && data.candidates && data.candidates[0];
    if (!cand) throw aiError(0, (data && data.error && data.error.message) || '빈 응답');
    const parts = (cand.content && cand.content.parts) || [];
    const text = parts.filter((p) => p && typeof p.text === 'string' && !p.thought).map((p) => p.text).join('');
    if (!text) throw aiError(0, '빈 응답');
    return text;
  }

  async function callOpenAI(key, img, signal) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: AI_PROMPT },
            { type: 'image_url', image_url: { url: 'data:' + img.mime + ';base64,' + img.b64, detail: 'high' } }
          ]
        }],
        response_format: { type: 'json_object' },
        temperature: 0.35,
        max_tokens: 2000
      }),
      signal
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : '';
      throw aiError(res.status, msg);
    }
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text) throw aiError(0, '빈 응답');
    return text;
  }

  function parseAIJson(raw) {
    if (!raw) return null;
    let s = String(raw).trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
    try { return JSON.parse(s); }
    catch (e) {
      try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); }
      catch (e2) { return null; }
    }
  }

  function matchGenre(g) {
    if (!g) return null;
    const s = String(g).replace(/\s+/g, ' ').trim();
    if (GENRES.includes(s)) return s;
    for (const key of Object.keys(GENRE_ALIAS)) {
      if (s.includes(key)) return GENRE_ALIAS[key];
    }
    for (const key of GENRES) {
      if (s.includes(key)) return key;
    }
    return null;
  }

  function cleanComment(v) {
    return String(v).replace(/\s+/g, ' ').trim().slice(0, 220);
  }

  function applyAIResult(res) {
    const W = state.W, H = state.H, u = unit();
    pushSnapshot();
    state.marks = state.marks.filter((m) => !m.ai);
    const list = Array.isArray(res.marks) ? res.marks.slice(0, 14) : [];
    let count = 0;
    for (const r of list) {
      if (!r || typeof r !== 'object') continue;
      const type = String(r.type || '').toLowerCase();
      if (!STAMP_TYPES.has(type)) continue;
      let x = clamp(num(r.x) / 1000 * W, 0, W);
      let y = clamp(num(r.y) / 1000 * H, 0, H);
      let w = num(r.w) / 1000 * W;
      let h = num(r.h) / 1000 * H;
      const def = createMark(type, x, y);
      if (!(w > 0)) w = def.w;
      if (!(h > 0)) h = def.h;
      w = clamp(w, u * 0.015, W * 0.92);
      h = clamp(h, u * 0.015, H * 0.6);
      const text = (typeof r.text === 'string') ? r.text.trim().slice(0, 80) : '';
      const m = Object.assign({}, def, { x, y, w, h, lw: 'thick', text, ai: true });

      if (type === 'underline') {
        m.h = clamp(num(r.h) / 1000 * H || u * 0.014, u * 0.010, u * 0.05);
        m.w = Math.max(w, u * 0.04);
      } else if (type === 'insert') {
        m.h = Math.max(h, u * 0.04);
        m.w = Math.max(w, m.h);
        if (text) {
          const size = Math.max(8, m.h * 0.62);
          measureCtx.font = '700 ' + size + 'px ' + FONT;
          const tw = measureCtx.measureText(text).width;
          const s = m.h;
          const gap = Math.max(s * 0.12, 2);
          const newW = Math.max(m.w, s + gap + tw + s * 0.10);
          const left = m.x - m.w / 2;
          m.w = newW;
          m.x = clamp(left + newW / 2, 0, W);
        }
      } else if (type === 'memo') {
        m.h = Math.max(m.h, u * 0.035);
        if (!text) m.text = '메모';
        m.w = Math.max(m.w, u * 0.08);
      }
      state.marks.push(m);
      count += 1;
    }

    const c = (res.comments && typeof res.comments === 'object') ? res.comments : {};
    const g = matchGenre(res.genre);
    if (g && g !== state.comment.genre) {
      state.comment.genre = g;
      els.genreSelect.value = g;
      try { localStorage.setItem(LS_GENRE, g); } catch (e) { /* 무시 */ }
    }
    if (typeof c.praise === 'string' && c.praise.trim()) state.comment.praise = cleanComment(c.praise);
    if (typeof c.structure === 'string' && c.structure.trim()) state.comment.structure = cleanComment(c.structure);
    if (typeof c.expression === 'string' && c.expression.trim()) state.comment.expression = cleanComment(c.expression);

    syncCommentInputs();
    state.selectedId = null;
    syncTextRow();
    updateHint();
    updateUndoBtn();
    scheduleRender();
    const filled = ['praise', 'structure', 'expression'].filter((k) => state.comment[k].trim()).length;
    return { count, filled };
  }

  function setAILoading(on) {
    els.btnAI.disabled = on;
    els.btnAI.classList.toggle('loading', on);
    if (on) {
      els.btnAI.innerHTML = '<span class="spin" aria-hidden="true"></span><span class="btn-label">손글씨 분석 중…</span>';
    } else {
      els.btnAI.innerHTML = aiBtnHTML;
    }
  }

  async function runAI() {
    if (!state.photo) { toast('먼저 활동지 사진을 올려 주세요.'); return; }
    if (state.aiBusy) return;
    const cfg = activeAI();
    if (!cfg) { showAiNotice(); return; }
    hideAiNotice();
    state.aiBusy = true;
    setAILoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    try {
      const img = await makeAIPayload();
      const raw = cfg.provider === 'openai'
        ? await callOpenAI(cfg.key, img, ctrl.signal)
        : await callGemini(cfg.key, img, ctrl.signal);
      const parsed = parseAIJson(raw);
      if (!parsed) throw aiError(0, '응답 형식을 읽지 못함');
      const r = applyAIResult(parsed);
      if (r.count === 0 && r.filled === 0) toast('AI가 고칠 곳을 찾지 못했어요. 직접 부호를 찍어 보세요.');
      else if (r.count === 0) toast('코멘트 ' + r.filled + '줄을 채웠어요. 교정부호는 직접 찍어 보세요.');
      else toast('교정부호 ' + r.count + '개와 코멘트 ' + r.filled + '줄을 채웠어요.');
    } catch (err) {
      if (err && err.name === 'AbortError') toast('응답이 오래 걸려 멈췄어요. 다시 시도해 주세요.');
      else toast((err && err.userMessage) || 'AI 분석에 실패했어요. 잠시 뒤 다시 시도해 주세요.', 3200);
    } finally {
      clearTimeout(timer);
      state.aiBusy = false;
      setAILoading(false);
    }
  }

  /* ───────── 이벤트 연결 ───────── */
  function pickFile(input) {
    input.value = '';
    input.click();
  }

  function bindEvents() {
    els.btnCamera.addEventListener('click', () => pickFile(els.fileCamera));
    els.btnAlbum.addEventListener('click', () => pickFile(els.fileAlbum));
    els.btnChangePhoto.addEventListener('click', () => pickFile(els.fileAlbum));
    els.fileCamera.addEventListener('change', () => {
      const f = els.fileCamera.files && els.fileCamera.files[0];
      els.fileCamera.value = '';
      handleFile(f);
    });
    els.fileAlbum.addEventListener('change', () => {
      const f = els.fileAlbum.files && els.fileAlbum.files[0];
      els.fileAlbum.value = '';
      handleFile(f);
    });

    /* 드래그 앤 드롭 */
    const hasFiles = (ev) => ev.dataTransfer && Array.from(ev.dataTransfer.types || []).indexOf('Files') !== -1;
    document.addEventListener('dragenter', (ev) => { if (hasFiles(ev)) { ev.preventDefault(); document.body.classList.add('dragging'); } });
    document.addEventListener('dragover', (ev) => { if (hasFiles(ev)) { ev.preventDefault(); document.body.classList.add('dragging'); } });
    document.addEventListener('dragleave', (ev) => {
      if (!ev.relatedTarget || ev.relatedTarget === document.documentElement) document.body.classList.remove('dragging');
    });
    document.addEventListener('drop', (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      document.body.classList.remove('dragging');
      const files = Array.from(ev.dataTransfer.files || []);
      const f = files.find((x) => /^image\//.test(x.type || ''));
      if (f) handleFile(f);
    });
    els.dropzone.addEventListener('dragover', (ev) => { ev.preventDefault(); els.dropzone.classList.add('over'); });
    els.dropzone.addEventListener('dragleave', () => els.dropzone.classList.remove('over'));
    els.dropzone.addEventListener('drop', (ev) => { ev.preventDefault(); els.dropzone.classList.remove('over'); });

    /* 붙여넣기(Ctrl+V) 이미지 */
    document.addEventListener('paste', (ev) => {
      const items = (ev.clipboardData && ev.clipboardData.items) || [];
      for (const it of items) {
        if (it.type && it.type.indexOf('image/') === 0) {
          const f = it.getAsFile();
          if (f) { handleFile(f); break; }
        }
      }
    });

    /* 툴바 */
    els.tools.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.tool-btn');
      if (!btn) return;
      const t = btn.dataset.tool;
      setTool(state.tool === t ? null : t);
    });
    els.toolbar.querySelectorAll('.seg button').forEach((b) => {
      b.addEventListener('click', () => {
        state.lwMode = b.dataset.lw;
        els.toolbar.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('active', x === b));
        const sel = getSelected();
        if (sel && sel.lw !== state.lwMode) {
          pushSnapshot();
          sel.lw = state.lwMode;
          scheduleRender();
        }
      });
    });
    els.btnUndo.addEventListener('click', undo);

    els.toolText.addEventListener('focus', () => { els.toolText.dataset.snap = ''; });
    els.toolText.addEventListener('input', () => {
      const sel = getSelected();
      if (!state.tool && sel && (sel.type === 'insert' || sel.type === 'memo')) {
        if (els.toolText.dataset.snap !== '1') {
          pushSnapshot();
          els.toolText.dataset.snap = '1';
        }
        sel.text = els.toolText.value;
        fitTextMark(sel);
        scheduleRender();
      }
    });
    els.toolText.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); els.toolText.blur(); } });

    /* 캔버스 */
    els.canvas.addEventListener('pointerdown', onPointerDown);
    els.canvas.addEventListener('pointermove', onPointerMove);
    els.canvas.addEventListener('pointerup', onPointerUp);
    els.canvas.addEventListener('pointercancel', onPointerUp);
    els.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    /* 코멘트 */
    const map = [['cPraise', 'praise'], ['cStructure', 'structure'], ['cExpression', 'expression']];
    for (const [id, key] of map) {
      const ta = els[id];
      ta.addEventListener('focus', () => { ta.dataset.snap = ''; });
      ta.addEventListener('input', () => {
        if (ta.dataset.snap !== '1') {
          pushSnapshot();
          ta.dataset.snap = '1';
        }
        state.comment[key] = ta.value;
        autoGrow(ta);
        scheduleRender();
      });
    }
    els.commentCard.querySelectorAll('.shuffle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.key;
        const next = pickLine(state.comment.genre, key, state.comment[key]);
        if (!next) { toast('추천 문장을 준비하지 못했어요. 잠시 뒤 다시 눌러 주세요.'); return; }
        pushSnapshot();
        state.comment[key] = next;
        const ta = commentKeyToEl(key);
        ta.value = next;
        ta.dataset.snap = '';
        autoGrow(ta);
        scheduleRender();
      });
    });
    els.genreSelect.addEventListener('change', () => {
      pushSnapshot();
      state.comment.genre = els.genreSelect.value;
      try { localStorage.setItem(LS_GENRE, state.comment.genre); } catch (e) { /* 무시 */ }
      state.comment.praise = '';
      state.comment.structure = '';
      state.comment.expression = '';
      fillComments(true);
      scheduleRender();
    });
    els.overlayToggle.addEventListener('change', () => {
      state.overlay = els.overlayToggle.checked;
      scheduleRender();
    });
    els.btnCopy.addEventListener('click', copyComment);

    /* 액션 */
    els.btnAI.addEventListener('click', runAI);
    els.btnDownload.addEventListener('click', downloadImage);
    els.btnNoticeSettings.addEventListener('click', () => { hideAiNotice(); openSettings(); });

    /* 설정 모달 */
    els.btnSettings.addEventListener('click', openSettings);
    els.btnModalClose.addEventListener('click', closeSettings);
    els.settingsModal.addEventListener('click', (ev) => { if (ev.target === els.settingsModal) closeSettings(); });
    els.settingsModal.querySelectorAll('.provider-btn').forEach((b) => {
      b.addEventListener('click', () => { modalProvider = b.dataset.provider; syncModal(); });
    });
    els.btnToggleKey.addEventListener('click', () => {
      const show = els.apiKeyInput.type === 'password';
      els.apiKeyInput.type = show ? 'text' : 'password';
      els.btnToggleKey.textContent = show ? '숨기기' : '보기';
    });
    els.btnSaveKey.addEventListener('click', () => {
      const key = els.apiKeyInput.value.trim();
      if (!key) {
        els.keyStatus.className = 'key-status warn';
        els.keyStatusText.textContent = 'API 키를 입력해 주세요';
        return;
      }
      aiCfg[modalProvider] = key;
      aiCfg.provider = modalProvider;
      saveAICfg();
      hideAiNotice();
      closeSettings();
      toast(providerName(modalProvider) + ' 키를 저장했어요. 이제 AI 자동 첨삭을 쓸 수 있어요.');
    });
    els.btnDeleteKey.addEventListener('click', () => {
      aiCfg[modalProvider] = '';
      if (aiCfg.provider === modalProvider) {
        if ((aiCfg.gemini || '').trim()) aiCfg.provider = 'gemini';
        else if ((aiCfg.openai || '').trim()) aiCfg.provider = 'openai';
      }
      saveAICfg();
      syncModal();
      toast('저장된 키를 지웠어요.');
    });

    /* 키보드 */
    window.addEventListener('keydown', (ev) => {
      const t = ev.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (ev.key === 'Escape') {
        if (!els.settingsModal.hidden) { closeSettings(); return; }
        if (state.tool) { setTool(null); return; }
        if (state.selectedId) { state.selectedId = null; syncTextRow(); updateHint(); scheduleRender(); return; }
      }
      if (typing) return;
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && state.selectedId) {
        ev.preventDefault();
        deleteSelected();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'z' || ev.key === 'Z')) {
        ev.preventDefault();
        undo();
      }
    });

    window.addEventListener('resize', () => {
      scheduleRender();
      [els.cPraise, els.cStructure, els.cExpression].forEach(autoGrow);
    });
  }

  /* ───────── 초기화 ───────── */
  function init() {
    aiBtnHTML = els.btnAI.innerHTML;
    buildTools();
    bindEvents();
    loadAICfg();
    try {
      const savedGenre = localStorage.getItem(LS_GENRE);
      if (GENRES.includes(savedGenre)) {
        state.comment.genre = savedGenre;
        els.genreSelect.value = savedGenre;
      }
    } catch (e) { /* 무시 */ }
    loadComments();

    /* 테스트·점검용 읽기 전용 도우미 */
    window.__chumsak = {
      marks: () => state.marks.map((m) => ({
        type: m.type, x: Math.round(m.x), y: Math.round(m.y), w: Math.round(m.w), h: Math.round(m.h),
        text: m.text || '', ai: !!m.ai, lw: m.lw
      })),
      selected: () => state.selectedId,
      comment: () => Object.assign({}, state.comment),
      history: () => state.history.length,
      tool: () => state.tool,
      hasPhoto: () => !!state.photo,
      size: () => ({ W: state.W, H: state.H }),
      overlay: () => state.overlay,
      selection: () => {
        const m = getSelected();
        const g = selectionGeom();
        if (!m || !g) return null;
        return { type: m.type, x: m.x, y: m.y, w: m.w, h: m.h, del: g.del, resize: g.resize, r: g.r };
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
