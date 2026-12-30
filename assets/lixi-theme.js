/**
 * Hiệu ứng Tết: rơi bao lì xì, hoa mai, đồng xu vàng  – trangthietbi.vn
 * Chèn trước </body>:  <script src="{{ 'lixi-theme.min.js' | asset_url }}" defer></script>
 *
 * Tối ưu so với bản gốc:
 *  - Hình vẽ SVG (hiển thị giống nhau trên mọi máy, không phụ thuộc emoji của điện thoại/Windows)
 *  - Giới hạn số vật rơi cùng lúc, tự dừng khi tab ẩn, khởi động sau khi trang tải xong
 *  - Chỉ dùng transform (GPU) -> không làm giật trang; không chặn bấm chuột/chạm
 *  - Tắt khi người dùng bật "giảm chuyển động" trên thiết bị
 * Điều khiển trong F12 > Console:  LixiTheme.stop()  /  LixiTheme.start()
 */
(function () {
    if (window.LixiTheme) return;

    /* ======= TUỲ CHỈNH ======= */
    var CFG = {
        items: ['lixi', 'lixi', 'lixi', 'mai', 'mai', 'xu'],   // tỉ lệ xuất hiện: lặp nhiều = ra nhiều
        maxDesktop: 16,       // số vật rơi tối đa cùng lúc trên máy tính
        maxMobile: 8,         // ... trên điện thoại (ít hơn để không che sản phẩm)
        every: 500,           // ms trung bình giữa 2 lần thả (có ngẫu nhiên ±50%)
        minSize: 12,          // cỡ vật Ở XA (px) - nhỏ, mờ, rơi chậm
        maxSize: 24,          // cỡ vật Ở GẦN (px) - to, rõ, rơi nhanh
        minTime: 9,           // số giây rơi hết màn hình của vật GẦN nhất (số nhỏ = nhanh)
        maxTime: 16,          // ... của vật XA nhất
        sway: 25,             // độ đung đưa qua lại (px)
        wind: 40,             // gió: độ trôi chéo trái/phải khi rơi (px, 0 = rơi thẳng)
        stopAfter: 0,         // tự dừng sau bao nhiêu giây (0 = chạy mãi)
        startDelay: 1000,     // ms chờ sau khi trang tải xong
        zIndex: 99990         // trên mọi phần của theme để rơi từ ĐỈNH màn hình; chỉ dưới popup khuyến mãi & nút Zalo (99999)
    };
    /* ========================= */

    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var isMobile = window.matchMedia && matchMedia('(max-width: 767px)').matches;
    var MAX = isMobile ? CFG.maxMobile : CFG.maxDesktop;

    /* Hình SVG (nhúng sẵn, không tải file ngoài) */
    var svg = function (s) { return 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")'; };
    var ART = {
        // bao lì xì đỏ, nắp gập, nút tròn vàng
        lixi: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 56"><rect x="1" y="1" width="38" height="54" rx="4" fill="#d7191f" stroke="#a50f15" stroke-width="1.5"/><path d="M1 5a4 4 0 0 1 4-4h30a4 4 0 0 1 4 4v9L20 25 1 14z" fill="#b5121b"/><circle cx="20" cy="25" r="6.5" fill="#f9c846" stroke="#d99a1e" stroke-width="1.2"/><rect x="17.5" y="22.5" width="5" height="5" fill="#d7191f" transform="rotate(45 20 25)"/><path d="M8 40h24M8 45h24" stroke="#f9c846" stroke-width="1.4" stroke-linecap="round" opacity=".85"/></svg>'),
        // hoa mai vàng 5 cánh
        mai: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><g fill="#ffd23f" stroke="#e8a700" stroke-width=".8"><ellipse cx="20" cy="9" rx="6.5" ry="8.5"/><ellipse cx="20" cy="9" rx="6.5" ry="8.5" transform="rotate(72 20 20)"/><ellipse cx="20" cy="9" rx="6.5" ry="8.5" transform="rotate(144 20 20)"/><ellipse cx="20" cy="9" rx="6.5" ry="8.5" transform="rotate(216 20 20)"/><ellipse cx="20" cy="9" rx="6.5" ry="8.5" transform="rotate(288 20 20)"/></g><circle cx="20" cy="20" r="4.5" fill="#f08c00"/><circle cx="20" cy="20" r="2" fill="#c0392b"/></svg>'),
        // đồng xu vàng lỗ vuông
        xu: svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#f7c948" stroke="#c98a12" stroke-width="2"/><circle cx="20" cy="20" r="13" fill="none" stroke="#e0a526" stroke-width="1.5"/><rect x="15" y="15" width="10" height="10" fill="#fff" stroke="#c98a12" stroke-width="1.5"/></svg>')
    };
    var RATIO = { lixi: 1.4, mai: 1, xu: 1 };     // chiều cao / chiều rộng

    /* 3 lớp chuyển động chồng nhau cho tự nhiên:
       .lx  = rơi xuống + trôi theo gió        (thẳng đều)
       i    = đung đưa qua lại như lá rơi       (ease, lệch pha ngẫu nhiên)
       b    = lật/xoay 3D theo từng loại: lì xì lật lật, đồng xu xoay tròn, hoa mai xoay chậm */
    var css = document.createElement('style');
    css.textContent =
        '#lixi-layer{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:' + CFG.zIndex + ';contain:strict}' +
        '#lixi-layer .lx{position:absolute;top:0;will-change:transform;animation:lxFall var(--t) linear forwards}' +
        '#lixi-layer .lx i{display:block;width:100%;height:100%;animation:lxSway var(--s) ease-in-out infinite alternate;animation-delay:var(--sd)}' +
        '#lixi-layer .lx b{display:block;width:100%;height:100%;background:center/contain no-repeat;animation:var(--fa) var(--f) linear infinite;animation-delay:var(--fd)}' +
        '@keyframes lxFall{from{transform:translate3d(0,-60px,0)}to{transform:translate3d(var(--dx),calc(100vh + 60px),0)}}' +
        '@keyframes lxSway{from{transform:translateX(calc(var(--w) * -1)) rotate(var(--r1))}to{transform:translateX(var(--w)) rotate(var(--r2))}}' +
        '@keyframes lxFlip{0%{transform:perspective(200px) rotateX(0)}25%{transform:perspective(200px) rotateX(65deg)}50%{transform:perspective(200px) rotateX(0)}75%{transform:perspective(200px) rotateX(-65deg)}100%{transform:perspective(200px) rotateX(0)}}' +
        '@keyframes lxCoin{from{transform:perspective(200px) rotateY(0)}to{transform:perspective(200px) rotateY(360deg)}}' +
        '@keyframes lxSpin{from{transform:rotate(0)}to{transform:rotate(360deg)}}' +
        '@media print{#lixi-layer{display:none}}';
    var MOVE = { lixi: ['lxFlip', 2.2, 3.8], xu: ['lxCoin', 1.2, 2.2], mai: ['lxSpin', 5, 9] };   // [kiểu, giây nhanh, giây chậm]

    var layer, timer = 0, stopTimer = 0, running = false;
    var rand = function (a, b) { return a + Math.random() * (b - a); };

    function drop() {
        if (document.hidden || layer.childElementCount >= MAX) return;
        var kind = CFG.items[Math.floor(Math.random() * CFG.items.length)] || 'lixi';
        var z = Math.random();                               // độ sâu: 0 = xa, 1 = gần
        var w = CFG.minSize + z * (CFG.maxSize - CFG.minSize);
        var t = CFG.maxTime - z * (CFG.maxTime - CFG.minTime);   // gần thì rơi nhanh hơn (hiệu ứng chiều sâu)
        var mv = MOVE[kind] || MOVE.lixi, f = rand(mv[1], mv[2]), s = rand(1.6, 3);
        var el = document.createElement('div'), sw = document.createElement('i'), pic = document.createElement('b');
        el.className = 'lx';
        el.style.cssText = 'left:' + rand(-3, 100) + '%;width:' + w.toFixed(1) + 'px;height:' + (w * RATIO[kind]).toFixed(1) + 'px;opacity:' + (0.55 + 0.45 * z).toFixed(2) +
            ';--t:' + t.toFixed(1) + 's;--dx:' + (rand(-1, 1) * CFG.wind).toFixed(0) + 'px' +
            ';--s:' + s.toFixed(1) + 's;--sd:-' + rand(0, s).toFixed(1) + 's;--w:' + (CFG.sway * (0.4 + 0.6 * z) * rand(0.6, 1)).toFixed(0) + 'px' +
            ';--r1:' + rand(-30, -8).toFixed(0) + 'deg;--r2:' + rand(8, 30).toFixed(0) + 'deg' +
            ';--fa:' + mv[0] + ';--f:' + f.toFixed(1) + 's;--fd:-' + rand(0, f).toFixed(1) + 's';
        if (kind === 'mai' && Math.random() < 0.5) pic.style.animationDirection = 'reverse';   // hoa xoay 2 chiều
        pic.style.backgroundImage = ART[kind];
        sw.appendChild(pic); el.appendChild(sw);
        el.addEventListener('animationend', function (e) { if (e.target === el) el.remove(); });
        layer.appendChild(el);
    }

    function loop() {                                        // thả theo nhịp không đều -> không thành hàng/đợt
        if (!running) return;
        drop();
        timer = setTimeout(loop, CFG.every * rand(0.5, 1.5));
    }

    function start() {
        if (running) return;
        if (!layer) {
            document.head.appendChild(css);
            layer = document.createElement('div');
            layer.id = 'lixi-layer'; layer.setAttribute('aria-hidden', 'true');
            document.documentElement.appendChild(layer);   // gắn vào <html>: không bị khung/hiệu ứng của theme cắt mất
        }
        layer.style.display = '';
        running = true;
        loop();                                              // mọi vật đều xuất phát từ đỉnh màn hình
        if (CFG.stopAfter > 0) stopTimer = setTimeout(stopDropping, CFG.stopAfter * 1000);
    }
    function stopDropping() { running = false; clearTimeout(timer); timer = 0; clearTimeout(stopTimer); }   // vật đang rơi rơi nốt rồi hết
    function stop() { stopDropping(); if (layer) { layer.innerHTML = ''; layer.style.display = 'none'; } }

    window.LixiTheme = { config: CFG, start: start, stop: stop };

    function later() { setTimeout(start, CFG.startDelay); }
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
})();
