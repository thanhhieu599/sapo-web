/**
 * Widget Cây thông Noel 3D góc màn hình cho trangthietbi.vn  (bản tối ưu hiệu năng)
 * - Chỉ khởi động SAU KHI trang tải xong và trình duyệt rảnh -> không ảnh hưởng LCP / TBT (PageSpeed)
 * - Vẽ trong luồng riêng (OffscreenCanvas + Web Worker) -> luồng chính gần như 0 CPU, cuộn/bấm vẫn mượt (INP)
 *   Trình duyệt cũ không hỗ trợ: tự chạy ở luồng chính như bình thường.
 * - Gradient (bóng thông, đèn, ngôi sao, nền tuyết, thân cây) vẽ sẵn 1 lần thành ảnh, mỗi khung chỉ dán lại
 * - Tạm dừng khi tab bị ẩn hoặc cây khuất khỏi màn hình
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
        mobile: true,         // hiện trên điện thoại (màn < 768px)
        mobileWidth: 96,      // nhỏ gọn để không che sản phẩm
        mobileHeight: 125,
        mobileBottom: 88,     // đặt NGAY TRÊN nút "Hỗ trợ/Gọi ngay" của theme (nút đó ở đáy trái)
        mobileSide: 4,
        mobileFps: 24,
        link: '',             // bấm vào cây đi tới trang nào, vd '/hop-qua-tet-dt-1020' ('' = không link)
        fps: 30,              // 24–30 là đủ mượt
        startDelay: 1500      // ms chờ thêm sau khi trang tải xong mới bắt đầu
    };
    /* ========================= */

    var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
    var isMobile = mq('(max-width: 767px)');
    if (isMobile && !CFG.mobile) return;
    var reduceMotion = mq('(prefers-reduced-motion: reduce)');
    var W = isMobile ? CFG.mobileWidth : CFG.width;
    var H = isMobile ? CFG.mobileHeight : CFG.height;
    var BOTTOM = isMobile ? CFG.mobileBottom : CFG.bottom, SIDE = isMobile ? CFG.mobileSide : CFG.side;
    var FPS = isMobile ? CFG.mobileFps : CFG.fps;
    // trên điện thoại: chạm xuyên qua cây (không chặn nội dung) trừ khi có link
    var TOUCH = !isMobile || !!CFG.link;

    /* ================== CẢNH 3D (chạy được cả trong Worker lẫn luồng chính) ==================
       Không dùng biến bên ngoài hàm này: nó được chuyển nguyên văn sang Worker. */
    function scene(port) {
        var G = typeof self !== 'undefined' ? self : window;
        var canvas, ctx, W, H, dpr, fps, still, running = false, paused = false, timer = 0, last = 0;
        var FOV = 680, TREE_HEIGHT = 430, BASE_RADIUS = 195;
        var st = { rot: 0.25, target: 0.0022, vel: 0.0022, drag: false, time: 0 };
        var items = [], order = [], cosR = 1, sinR = 0, spr = {};
        var P = { cx: 0, cy: 0, s: 1, x: 0, y: 0, k: 0, z: 0 };

        function rand(a, b) { return a + Math.random() * (b - a); }
        function mk(w, h) {
            if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(Math.ceil(w), Math.ceil(h));
            var c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c;
        }
        function proj(x, y, z) {               // chiếu 3D -> 2D, dùng chung 1 đối tượng P để không tạo rác bộ nhớ
            var rx = x * cosR - z * sinR, rz = z * cosR + x * sinR, ps = FOV / (FOV + rz + 320) * P.s;
            P.x = P.cx + rx * ps; P.y = P.cy + y * ps; P.k = ps; P.z = rz;
        }

        /* ---------- Ảnh vẽ sẵn 1 lần ---------- */
        function buildSprites(s) {
            var R = 64;
            spr.bauble = [['#fca5a5', '#dc2626', '#b91c1c', '#450a0a'], ['#fef08a', '#f59e0b', '#b45309', '#451a03'], ['#ffffff', '#cbd5e1', '#64748b', '#1e293b']].map(function (p) {
                var c = mk(R, R), x = c.getContext('2d'), r = R / 2;
                var g = x.createRadialGradient(r - r * 0.32, r - r * 0.35, r * 0.08, r, r, r);
                g.addColorStop(0, p[0]); g.addColorStop(0.32, p[1]); g.addColorStop(0.75, p[2]); g.addColorStop(1, p[3]);
                x.fillStyle = g; x.beginPath(); x.arc(r, r, r, 0, 7); x.fill();
                x.fillStyle = 'rgba(255,255,255,0.78)'; x.beginPath(); x.ellipse(r - r * 0.32, r - r * 0.36, r * 0.26, r * 0.14, -0.55, 0, 7); x.fill();
                return c;
            });
            spr.light = [['rgba(245,158,11,0.9)', 'rgba(245,158,11,0.28)', '#fde68a'], ['rgba(255,244,196,0.9)', 'rgba(255,244,196,0.28)', '#fffbeb']].map(function (p) {
                var c = mk(R, R), x = c.getContext('2d'), r = R / 2;
                var g = x.createRadialGradient(r, r, r * 0.04, r, r, r);
                g.addColorStop(0, p[0]); g.addColorStop(0.45, p[1]); g.addColorStop(1, 'rgba(251,191,36,0)');
                x.globalAlpha = 0.65; x.fillStyle = g; x.beginPath(); x.arc(r, r, r, 0, 7); x.fill();
                x.globalAlpha = 1; x.fillStyle = p[2]; x.beginPath(); x.arc(r, r, r / 4, 0, 7); x.fill();
                return c;
            });
            var a = mk(R * 2, R * 2), ax = a.getContext('2d'), ag = ax.createRadialGradient(R, R, 1, R, R, R);
            ag.addColorStop(0, 'rgba(255,248,200,0.95)'); ag.addColorStop(0.28, 'rgba(245,158,11,0.52)'); ag.addColorStop(1, 'rgba(217,119,6,0)');
            ax.fillStyle = ag; ax.beginPath(); ax.arc(R, R, R, 0, 7); ax.fill();
            spr.aura = a;
            // nền tuyết + bóng + thân cây không xoay -> vẽ 1 lần đúng kích thước canvas
            var b = mk(W * dpr, H * dpr), bx = b.getContext('2d'); bx.scale(dpr, dpr);
            var cx = P.cx, baseY = P.cy + (TREE_HEIGHT * 0.42 + 46) * s;
            var sg = bx.createRadialGradient(cx, baseY + 6 * s, 15 * s, cx, baseY + 12 * s, 225 * s);
            sg.addColorStop(0, 'rgba(203,213,225,0.75)'); sg.addColorStop(0.65, 'rgba(226,232,240,0.35)'); sg.addColorStop(1, 'rgba(226,232,240,0)');
            bx.fillStyle = sg; bx.beginPath(); bx.ellipse(cx, baseY + 8 * s, 220 * s, 38 * s, 0, 0, 7); bx.fill();
            var sh = bx.createRadialGradient(cx, baseY + 2 * s, 10 * s, cx, baseY + 2 * s, 130 * s);
            sh.addColorStop(0, 'rgba(2,6,23,0.35)'); sh.addColorStop(1, 'rgba(2,6,23,0)');
            bx.fillStyle = sh; bx.beginPath(); bx.ellipse(cx, baseY + 2 * s, 130 * s, 22 * s, 0, 0, 7); bx.fill();
            var tw = 36 * s, th = 68 * s, tg = bx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0);
            tg.addColorStop(0, '#2b180e'); tg.addColorStop(0.35, '#5b3620'); tg.addColorStop(0.7, '#422514'); tg.addColorStop(1, '#201007');
            bx.fillStyle = tg; bx.fillRect(cx - tw / 2, baseY - th + 6 * s, tw, th);
            spr.base = b;
        }

        /* ---------- Dựng cây (t: 0 cành, 1 bóng, 2 dây kim tuyến, 3 đèn, 4 hộp quà) ---------- */
        function buildTree() {
            var t, b, k, i, p, a, r, tiers = 14;
            for (t = 0; t < tiers; t++) {
                var pr = t / (tiers - 1), y = -TREE_HEIGHT * 0.52 + pr * TREE_HEIGHT * 0.92;
                var tr = 22 + Math.pow(pr, 0.88) * BASE_RADIUS, n = Math.floor(7 + pr * 13);
                for (b = 0; b < n; b++) {
                    var ang = (b / n) * Math.PI * 2 + t * 0.67 + rand(-0.14, 0.14), len = tr * rand(0.88, 1.08);
                    var snow = rand(0.35, 1.0) * (0.55 + (1 - pr) * 0.45), tc = Math.max(3, Math.floor(len / 30));
                    var ph = rand(0, Math.PI * 2), dirs = [], tufts = [];
                    for (k = 0; k < 6; k++) { var na = (k / 6) * Math.PI * 2 + ph; dirs.push(Math.cos(na) * 1.15, Math.sin(na) * 0.65); }
                    for (k = 1; k <= tc; k++) {
                        var f = k / tc, sh = rand(-0.12, 0.15);
                        tufts.push({ f: f, sp: (1 - f * 0.35) * (11 + pr * 13), snow: Math.random() < snow && f > 0.32, r: 8 + f * 22, g: 68 + f * 78 + sh * 45, bl: 24 + f * 26 });
                    }
                    items.push({ t: 0, x: Math.cos(ang) * len, z0: Math.sin(ang) * len, ca: Math.cos(ang), sa: Math.sin(ang), y: y, len: len,
                                 droop: 16 + pr * 34 + rand(-4, 8), pr: pr, tufts: tufts, ph: ph, dirs: dirs });
                }
            }
            for (i = 0; i < 48; i++) {
                p = 0.14 + Math.pow(Math.random(), 0.72) * 0.84; a = rand(0, Math.PI * 2); r = (22 + Math.pow(p, 0.88) * BASE_RADIUS) * rand(0.84, 1.02);
                items.push({ t: 1, x: Math.cos(a) * r, y: -TREE_HEIGHT * 0.52 + p * TREE_HEIGHT * 0.90 + rand(-8, 12) + 12 * p, z0: Math.sin(a) * r, size: rand(8, 12.5) * (0.75 + p * 0.35), v: i % 3 });
            }
            for (i = 0; i < 160; i++) {
                var fr = i / 160; p = 0.08 + fr * 0.86; a = fr * Math.PI * 2 * 5.5; r = (24 + Math.pow(p, 0.88) * BASE_RADIUS) * 0.96;
                items.push({ t: 2, x: Math.cos(a) * r, y: -TREE_HEIGHT * 0.52 + p * TREE_HEIGHT * 0.90 + Math.abs(Math.sin(a * 3.5)) * (8 + p * 14), z0: Math.sin(a) * r, size: rand(2.2, 3.1) });
            }
            for (i = 0; i < 80; i++) {
                p = 0.06 + Math.pow(Math.random(), 0.78) * 0.90; a = rand(0, Math.PI * 2); r = (20 + Math.pow(p, 0.88) * BASE_RADIUS) * rand(0.75, 1.03);
                items.push({ t: 3, x: Math.cos(a) * r, y: -TREE_HEIGHT * 0.52 + p * TREE_HEIGHT * 0.91 + rand(-6, 14), z0: Math.sin(a) * r, size: rand(2.6, 4), v: Math.random() < 0.48 ? 0 : 1, ph: rand(0, Math.PI * 2), sp: rand(0.03, 0.085) });
            }
            [[0.4, 82, 54, 42, 46, '#991b1b', '#facc15', '#b91c1c'], [1.5, 96, 46, 52, 42, '#14532d', '#ef4444', '#166534'],
             [2.7, 88, 58, 36, 48, '#b45309', '#fef08a', '#d97706'], [4.1, 84, 44, 38, 44, '#7f1d1d', '#e2e8f0', '#991b1b'],
             [5.3, 98, 48, 44, 40, '#1e3a8a', '#facc15', '#1d4ed8']].forEach(function (g) {
                items.push({ t: 4, x: Math.cos(g[0]) * g[1], y: TREE_HEIGHT * 0.42 + 44, z0: Math.sin(g[0]) * g[1], w: g[2], h: g[3], d: g[4], c: g[5], rb: g[6], lid: g[7] });
            });
        }

        /* ---------- Vẽ ---------- */
        function drawBranch(b) {
            var sway = Math.sin(st.time * 0.018 + b.ph) * (2.5 + b.pr * 3.5);
            var tipX = b.ca * (b.len + sway), tipZ = b.sa * (b.len + sway);
            proj(0, b.y, 0); var bx = P.x, by = P.y;
            proj(tipX, b.y + b.droop, tipZ);
            var depth = Math.max(0, Math.min(1, 1 - (P.z + 200) / 400)), lf = 0.45 + depth * 0.65;
            ctx.strokeStyle = 'rgba(38,24,15,' + (0.4 + depth * 0.4).toFixed(2) + ')';
            ctx.lineWidth = Math.max(1, 2.6 * P.k);
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(P.x, P.y); ctx.stroke();
            var d = b.dirs, snowSet = false;
            for (var i = 0; i < b.tufts.length; i++) {
                var tf = b.tufts[i];
                proj(tipX * tf.f, b.y + b.droop * tf.f * tf.f, tipZ * tf.f);
                var r = tf.sp * P.k, y2 = P.y - 2 * P.k;
                ctx.strokeStyle = 'rgb(' + (tf.r * lf | 0) + ',' + (tf.g * lf | 0) + ',' + (tf.bl * lf | 0) + ')';
                ctx.lineWidth = Math.max(1, 1.8 * P.k);
                ctx.beginPath();
                for (var n = 0; n < 12; n += 2) { ctx.moveTo(P.x, P.y); ctx.lineTo(P.x + d[n] * r, y2 + d[n + 1] * r); }
                ctx.stroke();
                if (tf.snow && depth > 0.22) {
                    if (!snowSet) { ctx.fillStyle = 'rgba(241,245,249,' + (0.55 + depth * 0.4).toFixed(2) + ')'; snowSet = true; }
                    ctx.beginPath(); ctx.ellipse(P.x, P.y - r * 0.38, r * 0.68, r * 0.28, 0, 0, 7); ctx.fill();
                }
            }
        }
        function drawGift(g) {
            proj(g.x, g.y, g.z0);
            var s = P.k, w = g.w * s * 0.55, h = g.h * s * 0.55, d = g.d * s * 0.25, x = P.x, y = P.y;
            ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x, y + 2 * s, w * 0.9, d * 0.85, 0, 0, 7); ctx.fill();
            ctx.fillStyle = g.c; ctx.fillRect(x - w / 2, y - h, w, h);
            ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.moveTo(x + w / 2, y - h); ctx.lineTo(x + w / 2 + d * 0.65, y - h - d * 0.45); ctx.lineTo(x + w / 2 + d * 0.65, y - d * 0.45); ctx.lineTo(x + w / 2, y); ctx.fill();
            ctx.fillStyle = g.lid; ctx.beginPath(); ctx.moveTo(x - w / 2 - 2 * s, y - h); ctx.lineTo(x - w / 2 + d * 0.65, y - h - d * 0.45); ctx.lineTo(x + w / 2 + d * 0.65 + 2 * s, y - h - d * 0.45); ctx.lineTo(x + w / 2 + 2 * s, y - h); ctx.fill();
            var rw = Math.max(2, w * 0.16); ctx.fillStyle = g.rb; ctx.fillRect(x - rw / 2, y - h, rw, h);
        }
        function drawStar() {
            proj(0, -TREE_HEIGHT * 0.52 - 14, 0);
            var pulse = 1 + Math.sin(st.time * 0.045) * 0.06, sc = P.s, ar = 54 * sc * pulse;
            ctx.drawImage(spr.aura, P.x - ar, P.y - ar, ar * 2, ar * 2);
            ctx.save(); ctx.translate(P.x, P.y); ctx.scale(Math.max(0.32, Math.abs(Math.cos(st.rot * 1.4))), 1);
            var o = 22 * sc * pulse, ir = 9.5 * sc * pulse;
            ctx.beginPath();
            for (var i = 0; i < 10; i++) { var rr = i % 2 ? ir : o, an = i * Math.PI / 5 - Math.PI / 2; if (i) ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); else ctx.moveTo(Math.cos(an) * rr, Math.sin(an) * rr); }
            ctx.fillStyle = '#fcd34d'; ctx.fill();
            ctx.restore();
        }

        function render() {
            st.time += 60 / fps;
            if (!st.drag) { st.vel += (st.target - st.vel) * 0.05; st.rot += st.vel * (60 / fps); }
            cosR = Math.cos(st.rot); sinR = Math.sin(st.rot);
            ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(spr.base, 0, 0);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.lineCap = 'round';
            var i, it, n = items.length;
            for (i = 0; i < n; i++) {                        // độ sâu -> vẽ từ xa tới gần
                it = items[i];
                it.z = it.z0 * cosR + it.x * sinR - (it.t === 4 ? 25 : 0);
                order[i] = it;
            }
            order.length = n;
            order.sort(function (a, b) { return b.z - a.z; });
            for (i = 0; i < n; i++) {
                it = order[i];
                if (it.t === 0) drawBranch(it);
                else if (it.t === 4) drawGift(it);
                else {
                    proj(it.x, it.y, it.z0);
                    if (it.t === 2) { ctx.fillStyle = '#d97706'; ctx.beginPath(); ctx.arc(P.x, P.y, it.size * P.k, 0, 7); ctx.fill(); }
                    else if (it.t === 1) { var r = it.size * P.k; if (r >= 1) ctx.drawImage(spr.bauble[it.v], P.x - r, P.y - r, r * 2, r * 2); }
                    else {
                        var pulse = still ? 0.92 : 0.48 + 0.52 * Math.sin(st.time * it.sp + it.ph);
                        var lr = it.size * P.k * (0.85 + 0.25 * pulse) * 4;
                        ctx.globalAlpha = pulse; ctx.drawImage(spr.light[it.v], P.x - lr, P.y - lr, lr * 2, lr * 2); ctx.globalAlpha = 1;
                    }
                }
            }
            drawStar();
        }

        var raf = G.requestAnimationFrame ? G.requestAnimationFrame.bind(G) : function (f) { return setTimeout(function () { f(Date.now()); }, 1000 / fps); };
        function loop(now) {
            if (!running || paused) { timer = 0; return; }
            timer = raf(loop);
            if (now - last < 1000 / fps - 2) return;
            last = now; render();
        }
        function resume() { if (running && !paused && !still && !timer) timer = raf(loop); }

        port.onmessage = function (e) {
            var m = e.data;
            if (m.type === 'init') {
                canvas = m.canvas; W = m.W; H = m.H; dpr = m.dpr; fps = m.fps; still = m.still;
                canvas.width = W * dpr; canvas.height = H * dpr; ctx = canvas.getContext('2d');
                P.s = Math.min(W / 440, H / 560); P.cx = W / 2; P.cy = H * 0.48;
                buildSprites(P.s); buildTree();
                running = true; render(); resume();
            } else if (m.type === 'pause') { paused = m.value; resume(); }
            else if (m.type === 'drag') { st.drag = m.on; if (m.on) st.vel = 0; }
            else if (m.type === 'rot') { st.rot += m.dx * 0.012; st.vel = m.dx * 0.002; if (still || paused) render(); }
        };
    }
    /* ================== HẾT CẢNH 3D ================== */

    function start() {
        var css = document.createElement('style');
        css.textContent =
            '#dtXmas{position:fixed;bottom:' + BOTTOM + 'px;' + CFG.position + ':' + SIDE + 'px;width:' + W + 'px;height:' + H + 'px;z-index:990;pointer-events:none;contain:strict;animation:dtXmasIn .6s ease}' +
            '#dtXmas canvas{width:100%;height:100%;display:block;pointer-events:' + (TOUCH ? 'auto' : 'none') + ';cursor:' + (CFG.link ? 'pointer' : 'grab') + ';touch-action:pan-y}' +
            '@keyframes dtXmasIn{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}';
        document.head.appendChild(css);
        var box = document.createElement('div');
        box.id = 'dtXmas'; box.setAttribute('aria-hidden', 'true');
        var canvas = document.createElement('canvas');
        box.appendChild(canvas); document.body.appendChild(box);

        var msg = { type: 'init', W: W, H: H, dpr: Math.min(window.devicePixelRatio || 1, 2), fps: FPS, still: reduceMotion };
        var send, worker = null;
        try {
            if (!canvas.transferControlToOffscreen || !window.Worker) throw 0;
            var url = URL.createObjectURL(new Blob(['(' + scene.toString() + ')(self)'], { type: 'text/javascript' }));
            worker = new Worker(url);
            var off = canvas.transferControlToOffscreen();
            msg.canvas = off; worker.postMessage(msg, [off]);
            send = function (m) { worker.postMessage(m); };
        } catch (e) {                                        // dự phòng: vẽ ở luồng chính
            worker = null;
            var port = {}; scene(port);
            msg.canvas = canvas; port.onmessage({ data: msg });
            send = function (m) { port.onmessage({ data: m }); };
        }

        /* tạm dừng khi tab ẩn hoặc widget khuất màn hình */
        var hidden = false, offscreen = false;
        function sync() { send({ type: 'pause', value: hidden || offscreen }); }
        document.addEventListener('visibilitychange', function () { hidden = document.hidden; sync(); });
        if (window.IntersectionObserver) new IntersectionObserver(function (en) { offscreen = !en[0].isIntersecting; sync(); }).observe(box);

        /* kéo để xoay, bấm để mở link */
        var drag = false, lastX = 0, downX = 0;
        canvas.addEventListener('pointerdown', function (e) { drag = true; lastX = downX = e.clientX; send({ type: 'drag', on: true }); });
        window.addEventListener('pointermove', function (e) { if (!drag) return; send({ type: 'rot', dx: e.clientX - lastX }); lastX = e.clientX; }, { passive: true });
        window.addEventListener('pointerup', function (e) {
            if (!drag) return; drag = false; send({ type: 'drag', on: false });
            if (CFG.link && Math.abs(e.clientX - downX) < 5 && e.target === canvas) location.href = CFG.link;
        });

        window.XmasTree = { config: CFG, worker: !!worker, hide: function () { if (worker) worker.terminate(); else send({ type: 'pause', value: true }); box.remove(); } };
    }

    /* khởi động sau khi trang tải xong + trình duyệt rảnh -> không tranh tài nguyên với nội dung chính */
    window.XmasTree = { pending: true };
    function later() {
        setTimeout(function () { (window.requestIdleCallback || function (f) { setTimeout(f, 1); })(start, { timeout: 2000 }); }, CFG.startDelay);
    }
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
})();
