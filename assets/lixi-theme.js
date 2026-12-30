/**
 * Hiệu ứng Tết: rơi bao lì xì, hoa mai, đồng xu vàng  – trangthietbi.vn
 * Chèn trước </body>:  <script src="{{ 'lixi-theme.min.js' | asset_url }}" defer></script>
 *
 * Bản tối ưu tốc độ:
 *  - Vẽ trên 1 canvas duy nhất (không tạo hàng chục thẻ HTML / hiệu ứng CSS)
 *  - Chạy trong Web Worker (luồng riêng) -> không chiếm luồng chính của trang, không ảnh hưởng PageSpeed/INP
 *    (trình duyệt cũ không hỗ trợ thì tự chạy ở luồng chính, vẫn nhẹ)
 *  - Hình được vẽ sẵn 1 lần (sprite), mỗi khung hình chỉ "dán" hình -> rất ít CPU
 *  - Chỉ khởi động khi trang đã tải xong + trình duyệt rảnh; dừng hẳn khi tab ẩn
 *  - Không chặn bấm chuột/chạm; tắt khi thiết bị bật "giảm chuyển động"
 * Điều khiển trong F12 > Console:  LixiTheme.stop()  /  LixiTheme.start()
 */
(function () {
    if (window.LixiTheme) return;

    /* ======= TUỲ CHỈNH ======= */
    var CFG = {
        items: ['lixi', 'lixi', 'lixi', 'mai', 'mai', 'xu'],   // tỉ lệ xuất hiện: lặp nhiều = ra nhiều
        maxDesktop: 16,       // số vật rơi tối đa cùng lúc trên máy tính
        maxMobile: 8,         // ... trên điện thoại
        every: 500,           // ms trung bình giữa 2 lần thả (có ngẫu nhiên ±50%)
        minSize: 12,          // cỡ vật Ở XA (px) - nhỏ, mờ, rơi chậm
        maxSize: 24,          // cỡ vật Ở GẦN (px) - to, rõ, rơi nhanh
        minTime: 9,           // số giây rơi hết màn hình của vật GẦN nhất (số nhỏ = nhanh)
        maxTime: 16,          // ... của vật XA nhất
        sway: 25,             // độ đung đưa qua lại (px)
        wind: 40,             // gió: độ trôi chéo trái/phải khi rơi (px, 0 = rơi thẳng)
        fps: 30,              // khung hình/giây (30 là đủ mượt, ít tốn pin)
        stopAfter: 0,         // tự dừng sau bao nhiêu giây (0 = chạy mãi)
        startDelay: 1500,     // ms chờ sau khi trang tải xong
        zIndex: 99990         // trên mọi phần của theme; chỉ dưới popup khuyến mãi & nút Zalo (99999)
    };
    /* ========================= */

    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var isMobile = window.matchMedia && matchMedia('(max-width: 767px)').matches;

    /* ---------- Phần vẽ: chạy được cả trong Worker lẫn luồng chính ---------- */
    function scene(port) {
        var cv, ctx, W = 0, H = 0, dpr = 1, C, MAX, items = [], sprites = {}, running = false, dropping = false,
            last = 0, nextDrop = 0, frameGap = 33, raf = 0;
        var tick = (typeof requestAnimationFrame === 'function') ? function (f) { return requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(performance.now()); }, 16); };
        var untick = (typeof cancelAnimationFrame === 'function') ? cancelAnimationFrame : clearTimeout;
        var R = function (a, b) { return a + Math.random() * (b - a); };
        var RATIO = { lixi: 1.4, mai: 1, xu: 1 };

        function mk(w, h) {
            var c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
            c.width = w; c.height = h; return c;
        }
        function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
        function buildSprites() {                          // vẽ 1 lần, cỡ 48px (x dpr) cho nét
            var S = Math.ceil(48 * dpr), k = S / 40, c, g;
            // bao lì xì
            c = mk(S, Math.ceil(S * 1.4)); g = c.getContext('2d'); g.scale(k, k);
            rr(g, 1, 1, 38, 54, 4); g.fillStyle = '#d7191f'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#a50f15'; g.stroke();
            g.beginPath(); g.moveTo(1, 5); g.arcTo(1, 1, 5, 1, 4); g.lineTo(35, 1); g.arcTo(39, 1, 39, 5, 4); g.lineTo(39, 14); g.lineTo(20, 25); g.lineTo(1, 14); g.closePath(); g.fillStyle = '#b5121b'; g.fill();
            g.beginPath(); g.arc(20, 25, 6.5, 0, 6.2832); g.fillStyle = '#f9c846'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#d99a1e'; g.stroke();
            g.save(); g.translate(20, 25); g.rotate(Math.PI / 4); g.fillStyle = '#d7191f'; g.fillRect(-2.5, -2.5, 5, 5); g.restore();
            g.strokeStyle = 'rgba(249,200,70,.85)'; g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(8, 40); g.lineTo(32, 40); g.moveTo(8, 45); g.lineTo(32, 45); g.stroke();
            sprites.lixi = c;
            // hoa mai
            c = mk(S, S); g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#ffd23f'; g.strokeStyle = '#e8a700'; g.lineWidth = 0.8;
            for (var i = 0; i < 5; i++) { g.save(); g.translate(20, 20); g.rotate(i * 1.2566); g.beginPath(); g.ellipse(0, -11, 6.5, 8.5, 0, 0, 6.2832); g.fill(); g.stroke(); g.restore(); }
            g.beginPath(); g.arc(20, 20, 4.5, 0, 6.2832); g.fillStyle = '#f08c00'; g.fill();
            g.beginPath(); g.arc(20, 20, 2, 0, 6.2832); g.fillStyle = '#c0392b'; g.fill();
            sprites.mai = c;
            // đồng xu
            c = mk(S, S); g = c.getContext('2d'); g.scale(k, k);
            g.beginPath(); g.arc(20, 20, 18, 0, 6.2832); g.fillStyle = '#f7c948'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#c98a12'; g.stroke();
            g.beginPath(); g.arc(20, 20, 13, 0, 6.2832); g.lineWidth = 1.5; g.strokeStyle = '#e0a526'; g.stroke();
            g.fillStyle = '#fff'; g.fillRect(15, 15, 10, 10); g.strokeStyle = '#c98a12'; g.strokeRect(15, 15, 10, 10);
            sprites.xu = c;
        }

        function spawn() {
            var kind = C.items[Math.floor(Math.random() * C.items.length)] || 'lixi';
            if (!sprites[kind]) kind = 'lixi';
            var z = Math.random(), w = C.minSize + z * (C.maxSize - C.minSize);
            var t = C.maxTime - z * (C.maxTime - C.minTime);         // gần -> rơi nhanh (chiều sâu)
            items.push({
                k: kind, w: w, h: w * RATIO[kind], a: 0.55 + 0.45 * z,
                x: R(-0.03, 1) * W, y: -w * 1.5, vy: (H + w * 3) / t, vx: R(-1, 1) * C.wind / t,
                sw: C.sway * (0.4 + 0.6 * z) * R(0.6, 1), sp: 6.2832 / R(3.2, 6), ph: R(0, 6.2832), tilt: R(0.15, 0.5),
                fs: (kind === 'mai' ? 6.2832 / R(5, 9) : kind === 'xu' ? 6.2832 / R(1.2, 2.2) : 6.2832 / R(2.2, 3.8)) * (Math.random() < 0.5 ? 1 : -1),
                fp: R(0, 6.2832)
            });
        }

        function frame(now) {
            raf = 0;
            if (!running) return;
            raf = tick(frame);
            if (now - last < frameGap) return;
            var dt = Math.min((now - last) / 1000, 0.1); last = now;
            if (dropping && now >= nextDrop) { if (items.length < MAX) spawn(); nextDrop = now + C.every * R(0.5, 1.5); }
            ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
            for (var i = items.length - 1; i >= 0; i--) {
                var p = items[i];
                p.y += p.vy * dt; p.x += p.vx * dt; p.ph += p.sp * dt; p.fp += p.fs * dt;
                if (p.y > H + p.h) { items.splice(i, 1); continue; }
                var s = Math.sin(p.ph), cx = p.x + p.sw * s, rot = p.tilt * Math.cos(p.ph), sx = 1, sy = 1;
                if (p.k === 'lixi') sy = 0.35 + 0.65 * Math.abs(Math.cos(p.fp));      // lật lật như giấy
                else if (p.k === 'xu') sx = Math.max(0.08, Math.abs(Math.cos(p.fp))); // đồng xu xoay tròn
                else rot += p.fp;                                                     // hoa mai xoay
                var co = Math.cos(rot) * dpr, si = Math.sin(rot) * dpr;
                ctx.setTransform(co * sx, si * sx, -si * sy, co * sy, cx * dpr, p.y * dpr);
                ctx.globalAlpha = p.a;
                ctx.drawImage(sprites[p.k], -p.w / 2, -p.h / 2, p.w, p.h);
            }
            ctx.globalAlpha = 1;
            if (!dropping && !items.length) running = false;   // đã dừng thả & rơi hết -> ngủ hẳn
        }
        function go() { if (!running) { running = true; last = performance.now(); raf = tick(frame); } }

        port.onmessage = function (e) {
            var m = e.data;
            if (m.type === 'sprites') {                   // dùng cho chế độ dự phòng (CSS)
                dpr = m.dpr; buildSprites();
                return { lixi: sprites.lixi.toDataURL(), mai: sprites.mai.toDataURL(), xu: sprites.xu.toDataURL() };
            }
            if (m.type === 'init') {
                cv = m.canvas; ctx = cv.getContext('2d'); C = m.cfg; MAX = m.max; dpr = m.dpr; frameGap = 1000 / C.fps - 2;
                W = m.W; H = m.H; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
                buildSprites(); dropping = true; nextDrop = 0; go();
            } else if (m.type === 'size') {
                W = m.W; H = m.H; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            } else if (m.type === 'pause') {
                running = false; if (raf) { untick(raf); raf = 0; }
            } else if (m.type === 'resume') {
                if (dropping || items.length) go();
            } else if (m.type === 'drop') {
                dropping = !!m.on; if (dropping) go();
            } else if (m.type === 'clear') {
                items.length = 0; dropping = false; running = false; if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
            }
        };
    }

    /* ---------- Dự phòng cho trình duyệt cũ (không có OffscreenCanvas, vd iPhone iOS < 16.4):
       dùng hiệu ứng CSS do card đồ hoạ xử lý -> vẫn nhẹ, không vẽ lại cả màn hình mỗi khung hình ---------- */
    function cssMode() {
        var inbox = {}; scene(inbox);
        var img = inbox.onmessage({ data: { type: 'sprites', dpr: dpr } });
        var C = CFG, MAX = isMobile ? C.maxMobile : C.maxDesktop, RATIO = { lixi: 1.4, mai: 1, xu: 1 }, R = function (a, b) { return a + Math.random() * (b - a); };
        var MOVE = { lixi: ['lxFlip', 2.2, 3.8], xu: ['lxCoin', 1.2, 2.2], mai: ['lxSpin', 5, 9] }, timer = 0, on = false;
        var st = document.createElement('style');
        st.textContent = '#lixi-layer{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:' + C.zIndex + ';contain:strict}' +
            '#lixi-layer>div{position:absolute;top:0;will-change:transform;animation:lxFall var(--t) linear forwards}' +
            '#lixi-layer i{display:block;width:100%;height:100%;animation:lxSway var(--s) ease-in-out infinite alternate;animation-delay:var(--sd)}' +
            '#lixi-layer b{display:block;width:100%;height:100%;background:center/contain no-repeat;animation:var(--fa) var(--f) linear infinite}' +
            '@keyframes lxFall{from{transform:translate3d(0,-60px,0)}to{transform:translate3d(var(--dx),calc(100vh + 60px),0)}}' +
            '@keyframes lxSway{from{transform:translateX(calc(var(--w) * -1)) rotate(var(--r1))}to{transform:translateX(var(--w)) rotate(var(--r2))}}' +
            '@keyframes lxFlip{0%,50%,100%{transform:scaleY(1)}25%,75%{transform:scaleY(.35)}}' +
            '@keyframes lxCoin{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.08)}}' +
            '@keyframes lxSpin{to{transform:rotate(360deg)}}';
        document.head.appendChild(st);
        var layer = document.createElement('div'); layer.id = 'lixi-layer'; layer.setAttribute('aria-hidden', 'true');
        document.documentElement.appendChild(layer);
        function drop() {
            if (document.hidden || layer.childElementCount >= MAX) return;
            var k = C.items[Math.floor(Math.random() * C.items.length)] || 'lixi'; if (!img[k]) k = 'lixi';
            var z = Math.random(), w = C.minSize + z * (C.maxSize - C.minSize), t = C.maxTime - z * (C.maxTime - C.minTime), s = R(1.6, 3), mv = MOVE[k];
            var el = document.createElement('div'), sw = document.createElement('i'), pic = document.createElement('b');
            el.style.cssText = 'left:' + R(-3, 100) + '%;width:' + w.toFixed(1) + 'px;height:' + (w * RATIO[k]).toFixed(1) + 'px;opacity:' + (0.55 + 0.45 * z).toFixed(2) +
                ';--t:' + t.toFixed(1) + 's;--dx:' + (R(-1, 1) * C.wind).toFixed(0) + 'px;--s:' + s.toFixed(1) + 's;--sd:-' + R(0, s).toFixed(1) +
                's;--w:' + (C.sway * (0.4 + 0.6 * z) * R(0.6, 1)).toFixed(0) + 'px;--r1:' + R(-30, -8).toFixed(0) + 'deg;--r2:' + R(8, 30).toFixed(0) +
                'deg;--fa:' + mv[0] + ';--f:' + R(mv[1], mv[2]).toFixed(1) + 's';
            pic.style.backgroundImage = 'url(' + img[k] + ')';
            if (Math.random() < 0.5) pic.style.animationDirection = 'reverse';
            sw.appendChild(pic); el.appendChild(sw);
            el.addEventListener('animationend', function (e) { if (e.target === el) el.remove(); });
            layer.appendChild(el);
        }
        function loop() { if (!on) return; drop(); timer = setTimeout(loop, C.every * R(0.5, 1.5)); }
        return { postMessage: function (m) {
            if (m.type === 'drop') { on = !!m.on; clearTimeout(timer); if (on) { layer.style.display = ''; loop(); } }
            else if (m.type === 'clear') { on = false; clearTimeout(timer); layer.innerHTML = ''; }
        }, el: layer };
    }

    /* ---------- Phần gắn vào trang ---------- */
    var canvas, port, worker = false, stopTimer = 0, started = false;
    var dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 2 : 1.5);
    function post(m, tr) { if (port) port.postMessage(m, tr || []); }

    function boot() {
        if (!(window.OffscreenCanvas && HTMLCanvasElement.prototype.transferControlToOffscreen && window.Worker && window.Blob && window.URL)) {
            port = cssMode(); canvas = port.el; post({ type: 'drop', on: true });
            if (CFG.stopAfter > 0) stopTimer = setTimeout(function () { post({ type: 'drop', on: false }); }, CFG.stopAfter * 1000);
            return;
        }
        canvas = document.createElement('canvas');
        canvas.id = 'lixi-layer'; canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:' + CFG.zIndex;
        document.documentElement.appendChild(canvas);   // gắn vào <html>: không bị khung/hiệu ứng của theme cắt mất
        var cfg = JSON.parse(JSON.stringify(CFG)); cfg.fps = isMobile ? Math.min(CFG.fps, 24) : CFG.fps;
        var msg = { type: 'init', W: innerWidth, H: innerHeight, dpr: dpr, cfg: cfg, max: isMobile ? CFG.maxMobile : CFG.maxDesktop };
        try {
            var url = URL.createObjectURL(new Blob(['(' + scene.toString() + ')(self)'], { type: 'text/javascript' }));
            port = new Worker(url); worker = true;
            msg.canvas = canvas.transferControlToOffscreen();
            post(msg, [msg.canvas]);
        } catch (e) {                                     // bị chặn tạo Worker -> chuyển sang chế độ CSS
            canvas.remove(); worker = false; port = cssMode(); canvas = port.el; post({ type: 'drop', on: true }); return;
        }
        window.LixiTheme.worker = worker;

        var rt = 0;
        addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { post({ type: 'size', W: innerWidth, H: innerHeight }); }, 150); }, { passive: true });
        document.addEventListener('visibilitychange', function () { post({ type: document.hidden ? 'pause' : 'resume' }); });
        if (CFG.stopAfter > 0) stopTimer = setTimeout(function () { post({ type: 'drop', on: false }); }, CFG.stopAfter * 1000);
    }

    function start() {
        if (!started) { started = true; boot(); return; }
        canvas.style.display = ''; post({ type: 'drop', on: true });
    }
    function stop() { clearTimeout(stopTimer); if (canvas) { post({ type: 'clear' }); canvas.style.display = 'none'; } }

    window.LixiTheme = { config: CFG, start: start, stop: stop, worker: false };

    function later() {
        setTimeout(function () {
            if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 }); else start();
        }, CFG.startDelay);
    }
    if (document.readyState === 'complete') later(); else addEventListener('load', later);
})();
