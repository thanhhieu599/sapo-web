/**
 * Widget Cây thông Noel 3D góc màn hình cho trangthietbi.vn
 * Chuyển từ bản demo toàn màn hình sang widget nhỏ: không Tailwind, không khoá cuộn trang,
 * nền trong suốt, có nút tắt (nhớ 1 ngày), giới hạn 30 khung hình/giây để nhẹ máy.
 * Chèn: <script src="{{ 'christmas-tree-widget.js' | asset_url }}" defer></script> trước </body>
 */
(function () {
    if (window.XmasTree) return;

    /* ======= TUỲ CHỈNH ======= */
    var CFG = {
        position: 'left',     // 'left' hoặc 'right' (bên phải thường có nút Zalo/chat)
        bottom: 16,           // cách đáy màn hình (px)
        side: 12,             // cách mép trái/phải (px)
        width: 200,           // kích thước widget trên máy tính (px)
        height: 260,
        mobile: false,        // true = hiện cả trên điện thoại (màn < 768px), mặc định ẩn cho nhẹ
        mobileWidth: 130,
        mobileHeight: 170,
        link: '',             // bấm vào cây đi tới trang nào, vd '/hop-qua-tet-dt-1020' ('' = không link)
        hideHours: 24,        // khách bấm × thì ẩn bao nhiêu giờ
        fps: 30
    };
    /* ========================= */

    var KEY = 'dt_xmas_tree_closed';
    try { var t = parseInt(localStorage.getItem(KEY) || '0', 10); if (t && Date.now() - t < CFG.hideHours * 3600000) return; } catch (e) {}
    var isMobile = window.matchMedia('(max-width: 767px)').matches;
    if (isMobile && !CFG.mobile) return;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var W = isMobile ? CFG.mobileWidth : CFG.width;
    var H = isMobile ? CFG.mobileHeight : CFG.height;

    /* ---------- Khung widget ---------- */
    var css = document.createElement('style');
    css.textContent =
        '#dtXmas{position:fixed;bottom:' + CFG.bottom + 'px;' + CFG.position + ':' + CFG.side + 'px;width:' + W + 'px;height:' + H + 'px;z-index:9990;pointer-events:none;animation:dtXmasIn .6s ease}' +
        '#dtXmas canvas{width:100%;height:100%;display:block;pointer-events:auto;cursor:grab;touch-action:pan-y}' +
        '#dtXmas canvas:active{cursor:grabbing}' +
        '#dtXmas .dtx-x{position:absolute;top:4px;' + (CFG.position === 'left' ? 'right' : 'left') + ':4px;width:24px;height:24px;border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#555;font:18px/24px Arial;text-align:center;padding:0;cursor:pointer;pointer-events:auto;box-shadow:0 1px 4px rgba(0,0,0,.25);opacity:.75}' +
        '#dtXmas .dtx-x:hover{opacity:1;color:#be2326}' +
        '@keyframes dtXmasIn{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}';
    document.head.appendChild(css);

    var box = document.createElement('div');
    box.id = 'dtXmas';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<canvas></canvas><button type="button" class="dtx-x" title="Ẩn cây thông" aria-label="Ẩn cây thông">&times;</button>';
    document.body.appendChild(box);
    var canvas = box.querySelector('canvas');
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var running = true, raf = 0;
    box.querySelector('.dtx-x').addEventListener('click', function () {
        running = false; cancelAnimationFrame(raf); box.remove();
        try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    });

    /* ---------- Cảnh 3D (giữ nguyên thuật toán bản gốc, nền sáng) ---------- */
    var state = { rotationY: 0.25, targetRotVelocity: 0.0022, currentRotVelocity: 0.0022, isDragging: false, lastX: 0, downX: 0, time: 0 };
    var FOV = 680, TREE_HEIGHT = 430, BASE_RADIUS = 195;
    var branches = [], baubles = [], lights = [], garlandPoints = [], gifts = [];
    function rand(a, b) { return a + Math.random() * (b - a); }

    function buildTree() {
        var tiers = 14;
        for (var t = 0; t < tiers; t++) {
            var progress = t / (tiers - 1);
            var y = -TREE_HEIGHT * 0.52 + progress * TREE_HEIGHT * 0.92;
            var tierRadius = 22 + Math.pow(progress, 0.88) * BASE_RADIUS;
            var branchCount = Math.floor(7 + progress * 13);
            for (var b = 0; b < branchCount; b++) {
                var angle = (b / branchCount) * Math.PI * 2 + t * 0.67 + rand(-0.14, 0.14);
                var len = tierRadius * rand(0.88, 1.08);
                var snowAmount = rand(0.35, 1.0) * (0.55 + (1 - progress) * 0.45);
                var tufts = [], tuftCount = Math.max(3, Math.floor(len / 30));
                for (var k = 1; k <= tuftCount; k++) {
                    var f = k / tuftCount;
                    tufts.push({ frac: f, spread: (1 - f * 0.35) * (11 + progress * 13), hasSnow: Math.random() < snowAmount && f > 0.32, shade: rand(-0.12, 0.15) });
                }
                branches.push({ angle: angle, y: y, len: len, droop: 16 + progress * 34 + rand(-4, 8), progress: progress, tufts: tufts, phase: rand(0, Math.PI * 2) });
            }
        }
        var pal = [
            { base: '#b91c1c', mid: '#dc2626', light: '#fca5a5', dark: '#450a0a' },
            { base: '#b45309', mid: '#f59e0b', light: '#fef08a', dark: '#451a03' },
            { base: '#64748b', mid: '#cbd5e1', light: '#ffffff', dark: '#1e293b' }
        ];
        for (var i = 0; i < 48; i++) {
            var p = 0.14 + Math.pow(Math.random(), 0.72) * 0.84, a = rand(0, Math.PI * 2);
            var r = (22 + Math.pow(p, 0.88) * BASE_RADIUS) * rand(0.84, 1.02);
            baubles.push({ x: Math.cos(a) * r, y: -TREE_HEIGHT * 0.52 + p * TREE_HEIGHT * 0.90 + rand(-8, 12) + 12 * p, z: Math.sin(a) * r, radius: rand(8, 12.5) * (0.75 + p * 0.35), palette: pal[i % 3] });
        }
        for (var g = 0; g < 160; g++) {
            var fr = g / 160, pg = 0.08 + fr * 0.86, ag = fr * Math.PI * 2 * 5.5;
            var rg = (24 + Math.pow(pg, 0.88) * BASE_RADIUS) * 0.96;
            garlandPoints.push({ x: Math.cos(ag) * rg, y: -TREE_HEIGHT * 0.52 + pg * TREE_HEIGHT * 0.90 + Math.abs(Math.sin(ag * 3.5)) * (8 + pg * 14), z: Math.sin(ag) * rg, size: rand(2.2, 3.1), phase: g * 0.25 });
        }
        for (var l = 0; l < 80; l++) {
            var pl = 0.06 + Math.pow(Math.random(), 0.78) * 0.90, al = rand(0, Math.PI * 2), amber = Math.random() < 0.48;
            var rl = (20 + Math.pow(pl, 0.88) * BASE_RADIUS) * rand(0.75, 1.03);
            lights.push({ x: Math.cos(al) * rl, y: -TREE_HEIGHT * 0.52 + pl * TREE_HEIGHT * 0.91 + rand(-6, 14), z: Math.sin(al) * rl, size: rand(2.6, 4), color: amber ? '#fde68a' : '#fffbeb', glow: amber ? 'rgba(245,158,11,0.9)' : 'rgba(255,244,196,0.9)', phase: rand(0, Math.PI * 2), speed: rand(0.03, 0.085) });
        }
        gifts = [
            { angle: 0.4, dist: 82, w: 54, h: 42, d: 46, color: '#991b1b', ribbon: '#facc15', lid: '#b91c1c' },
            { angle: 1.5, dist: 96, w: 46, h: 52, d: 42, color: '#14532d', ribbon: '#ef4444', lid: '#166534' },
            { angle: 2.7, dist: 88, w: 58, h: 36, d: 48, color: '#b45309', ribbon: '#fef08a', lid: '#d97706' },
            { angle: 4.1, dist: 84, w: 44, h: 38, d: 44, color: '#7f1d1d', ribbon: '#e2e8f0', lid: '#991b1b' },
            { angle: 5.3, dist: 98, w: 48, h: 44, d: 40, color: '#1e3a8a', ribbon: '#facc15', lid: '#1d4ed8' }
        ];
    }

    function project(x, y, z, cx, cy, scale) {
        var cos = Math.cos(state.rotationY), sin = Math.sin(state.rotationY);
        var rx = x * cos - z * sin, rz = z * cos + x * sin;
        var ps = FOV / (FOV + rz + 320);
        return { x: cx + rx * ps * scale, y: cy + y * ps * scale, scale: ps * scale, z: rz };
    }

    function drawGroundAndTrunk(cx, cy, s) {
        var baseY = cy + (TREE_HEIGHT * 0.42 + 46) * s;
        var sg = ctx.createRadialGradient(cx, baseY + 6 * s, 15 * s, cx, baseY + 12 * s, 225 * s);
        sg.addColorStop(0, 'rgba(203,213,225,0.75)'); sg.addColorStop(0.65, 'rgba(226,232,240,0.35)'); sg.addColorStop(1, 'rgba(226,232,240,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(cx, baseY + 8 * s, 220 * s, 38 * s, 0, 0, Math.PI * 2); ctx.fill();
        var sh = ctx.createRadialGradient(cx, baseY + 2 * s, 10 * s, cx, baseY + 2 * s, 130 * s);
        sh.addColorStop(0, 'rgba(2,6,23,0.35)'); sh.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(cx, baseY + 2 * s, 130 * s, 22 * s, 0, 0, Math.PI * 2); ctx.fill();
        var tw = 36 * s, th = 68 * s, tg = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
        tg.addColorStop(0, '#2b180e'); tg.addColorStop(0.35, '#5b3620'); tg.addColorStop(0.7, '#422514'); tg.addColorStop(1, '#201007');
        ctx.fillStyle = tg; ctx.fillRect(cx - tw / 2, baseY - th + 6 * s, tw, th);
    }

    function drawGiftBox(gift, cx, cy, scale) {
        var p = project(Math.cos(gift.angle) * gift.dist, TREE_HEIGHT * 0.42 + 44, Math.sin(gift.angle) * gift.dist, cx, cy, scale), s = p.scale;
        var w = gift.w * s * 0.55, h = gift.h * s * 0.55, d = gift.d * s * 0.25;
        ctx.save(); ctx.translate(p.x, p.y);
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(0, 2 * s, w * 0.9, d * 0.85, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = gift.color; ctx.fillRect(-w / 2, -h, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.moveTo(w / 2, -h); ctx.lineTo(w / 2 + d * 0.65, -h - d * 0.45); ctx.lineTo(w / 2 + d * 0.65, -d * 0.45); ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = gift.lid; ctx.beginPath(); ctx.moveTo(-w / 2 - 2 * s, -h); ctx.lineTo(-w / 2 + d * 0.65, -h - d * 0.45); ctx.lineTo(w / 2 + d * 0.65 + 2 * s, -h - d * 0.45); ctx.lineTo(w / 2 + 2 * s, -h); ctx.closePath(); ctx.fill();
        var rw = Math.max(2, w * 0.16); ctx.fillStyle = gift.ribbon; ctx.fillRect(-rw / 2, -h, rw, h);
        ctx.restore();
    }

    function drawBranch(b, cx, cy, scale) {
        var sway = Math.sin(state.time * 0.018 + b.phase) * (2.5 + b.progress * 3.5);
        var base = project(0, b.y, 0, cx, cy, scale);
        var tipX = Math.cos(b.angle) * (b.len + sway), tipZ = Math.sin(b.angle) * (b.len + sway);
        var tip = project(tipX, b.y + b.droop, tipZ, cx, cy, scale);
        var depth = Math.max(0, Math.min(1, 1 - (tip.z + 200) / 400)), lf = 0.45 + depth * 0.65;
        ctx.strokeStyle = 'rgba(38,24,15,' + (0.4 + depth * 0.4) + ')';
        ctx.lineWidth = Math.max(1, 2.6 * tip.scale);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
        ctx.lineCap = 'round';
        for (var i = 0; i < b.tufts.length; i++) {
            var tf = b.tufts[i];
            var tp = project(tipX * tf.frac, b.y + b.droop * tf.frac * tf.frac, tipZ * tf.frac, cx, cy, scale);
            var r = tf.spread * tp.scale;
            ctx.strokeStyle = 'rgb(' + Math.floor((8 + tf.frac * 22) * lf) + ',' + Math.floor((68 + tf.frac * 78 + tf.shade * 45) * lf) + ',' + Math.floor((24 + tf.frac * 26) * lf) + ')';
            ctx.lineWidth = Math.max(1, 1.8 * tp.scale);
            ctx.beginPath();
            for (var n = 0; n < 6; n++) {                         // gộp 6 kim vào 1 lần vẽ (nhẹ hơn bản gốc)
                var na = (n / 6) * Math.PI * 2 + b.phase;
                ctx.moveTo(tp.x, tp.y); ctx.lineTo(tp.x + Math.cos(na) * r * 1.15, tp.y + Math.sin(na) * r * 0.65 - 2 * tp.scale);
            }
            ctx.stroke();
            if (tf.hasSnow && depth > 0.22) {
                ctx.fillStyle = 'rgba(241,245,249,' + (0.55 + depth * 0.4) + ')';
                ctx.beginPath(); ctx.ellipse(tp.x, tp.y - r * 0.38, r * 0.68, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
            }
        }
    }

    function drawBauble(b, p) {
        var r = b.radius * p.scale; if (r < 1) return;
        var g = ctx.createRadialGradient(p.x - r * 0.32, p.y - r * 0.35, r * 0.08, p.x, p.y, r);
        g.addColorStop(0, b.palette.light); g.addColorStop(0.32, b.palette.mid); g.addColorStop(0.75, b.palette.base); g.addColorStop(1, b.palette.dark);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.beginPath(); ctx.ellipse(p.x - r * 0.32, p.y - r * 0.36, r * 0.26, r * 0.14, -0.55, 0, Math.PI * 2); ctx.fill();
    }

    function drawLight(l, p) {
        var pulse = reduceMotion ? 0.92 : 0.48 + 0.52 * Math.sin(state.time * l.speed + l.phase);
        var r = l.size * p.scale * (0.85 + 0.25 * pulse), hr = r * 4;
        var g = ctx.createRadialGradient(p.x, p.y, r * 0.15, p.x, p.y, hr);
        g.addColorStop(0, l.glow); g.addColorStop(0.45, l.glow.replace('0.9)', '0.28)')); g.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.globalAlpha = pulse * 0.65; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, hr, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = Math.min(1, pulse + 0.2); ctx.fillStyle = l.color; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
    }

    function drawStar(cx, cy, scale) {
        var tp = project(0, -TREE_HEIGHT * 0.52 - 14, 0, cx, cy, scale), pulse = 1 + Math.sin(state.time * 0.045) * 0.06;
        ctx.save(); ctx.translate(tp.x, tp.y);
        var ar = 54 * scale * pulse, au = ctx.createRadialGradient(0, 0, 1, 0, 0, ar);
        au.addColorStop(0, 'rgba(255,248,200,0.95)'); au.addColorStop(0.28, 'rgba(245,158,11,0.52)'); au.addColorStop(1, 'rgba(217,119,6,0)');
        ctx.fillStyle = au; ctx.beginPath(); ctx.arc(0, 0, ar, 0, Math.PI * 2); ctx.fill();
        ctx.scale(Math.max(0.32, Math.abs(Math.cos(state.rotationY * 1.4))), 1);
        var o = 22 * scale * pulse, inr = 9.5 * scale * pulse;
        ctx.beginPath();
        for (var i = 0; i < 10; i++) { var rr = i % 2 ? inr : o, an = i * Math.PI / 5 - Math.PI / 2; i ? ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr) : ctx.moveTo(Math.cos(an) * rr, Math.sin(an) * rr); }
        ctx.closePath();
        var sg = ctx.createLinearGradient(-o, -o, o, o); sg.addColorStop(0, '#fffbeb'); sg.addColorStop(0.45, '#fde047'); sg.addColorStop(1, '#b45309');
        ctx.fillStyle = sg; ctx.fill();
        ctx.restore();
    }

    var last = 0, frameMs = 1000 / CFG.fps;
    function frame(now) {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        if (now - last < frameMs) return;
        last = now;
        render();
    }
    function render() {
        state.time += 60 / CFG.fps;                       // giữ tốc độ như bản gốc dù chỉ 30fps
        ctx.clearRect(0, 0, W, H);
        if (!state.isDragging) {
            state.currentRotVelocity += (state.targetRotVelocity - state.currentRotVelocity) * 0.05;
            state.rotationY += state.currentRotVelocity * (60 / CFG.fps);
        }
        var scale = Math.min(W / 440, H / 560), cx = W / 2, cy = H * 0.48;
        drawGroundAndTrunk(cx, cy, scale);
        var list = [], i, p;
        for (i = 0; i < branches.length; i++) { var b = branches[i]; list.push({ t: 0, z: project(Math.cos(b.angle) * b.len, b.y + b.droop, Math.sin(b.angle) * b.len, cx, cy, scale).z, d: b }); }
        for (i = 0; i < baubles.length; i++) { p = project(baubles[i].x, baubles[i].y, baubles[i].z, cx, cy, scale); list.push({ t: 1, z: p.z, d: baubles[i], p: p }); }
        for (i = 0; i < garlandPoints.length; i++) { p = project(garlandPoints[i].x, garlandPoints[i].y, garlandPoints[i].z, cx, cy, scale); list.push({ t: 2, z: p.z, d: garlandPoints[i], p: p }); }
        for (i = 0; i < lights.length; i++) { p = project(lights[i].x, lights[i].y, lights[i].z, cx, cy, scale); list.push({ t: 3, z: p.z, d: lights[i], p: p }); }
        for (i = 0; i < gifts.length; i++) { var gf = gifts[i]; list.push({ t: 4, z: project(Math.cos(gf.angle) * gf.dist, 0, Math.sin(gf.angle) * gf.dist, cx, cy, scale).z - 25, d: gf }); }
        list.sort(function (a, c) { return c.z - a.z; });
        for (i = 0; i < list.length; i++) {
            var it = list[i];
            if (it.t === 0) drawBranch(it.d, cx, cy, scale);
            else if (it.t === 1) drawBauble(it.d, it.p);
            else if (it.t === 2) { ctx.fillStyle = '#d97706'; ctx.beginPath(); ctx.arc(it.p.x, it.p.y, it.d.size * it.p.scale, 0, Math.PI * 2); ctx.fill(); }
            else if (it.t === 3) drawLight(it.d, it.p);
            else drawGiftBox(it.d, cx, cy, scale);
        }
        drawStar(cx, cy, scale);
    }

    /* ---------- Kéo để xoay / bấm để mở link ---------- */
    canvas.addEventListener('pointerdown', function (e) { state.isDragging = true; state.lastX = state.downX = e.clientX; });
    window.addEventListener('pointermove', function (e) {
        if (!state.isDragging) return;
        var dx = e.clientX - state.lastX;
        state.rotationY += dx * 0.012; state.currentRotVelocity = dx * 0.002; state.lastX = e.clientX;
        if (reduceMotion) render();
    });
    window.addEventListener('pointerup', function (e) {
        if (!state.isDragging) return;
        state.isDragging = false;
        if (CFG.link && Math.abs(e.clientX - state.downX) < 5 && e.target === canvas) location.href = CFG.link;
    });
    if (CFG.link) canvas.style.cursor = 'pointer';

    buildTree();
    if (reduceMotion) render(); else raf = requestAnimationFrame(frame);

    window.XmasTree = { config: CFG, hide: function () { box.querySelector('.dtx-x').click(); } };
})();
