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
        every: 700,           // ms giữa 2 lần thả
        minSize: 22,          // kích thước nhỏ nhất (px)
        maxSize: 36,          // kích thước lớn nhất (px)
        minTime: 7,           // thời gian rơi nhanh nhất (giây)
        maxTime: 12,          // ... chậm nhất
        sway: 40,             // độ đung đưa ngang (px)
        stopAfter: 0,         // tự dừng sau bao nhiêu giây (0 = chạy mãi). Gợi ý 45 để khách tập trung xem hàng
        startDelay: 1000,     // ms chờ sau khi trang tải xong
        zIndex: 900           // thấp hơn popup & nút Zalo/Hỗ trợ của theme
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

    var css = document.createElement('style');
    css.textContent =
        '#lixi-layer{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:' + CFG.zIndex + ';contain:strict}' +
        '#lixi-layer .lx{position:absolute;top:0;will-change:transform;animation:lxFall var(--t) linear forwards}' +
        '#lixi-layer .lx i{display:block;width:100%;height:100%;background:center/contain no-repeat;animation:lxSway var(--s) ease-in-out infinite alternate}' +
        '@keyframes lxFall{from{transform:translate3d(0,-60px,0)}to{transform:translate3d(0,calc(100vh + 60px),0)}}' +
        '@keyframes lxSway{from{transform:translateX(calc(var(--w) * -1)) rotate(var(--r1))}to{transform:translateX(var(--w)) rotate(var(--r2))}}' +
        '@media print{#lixi-layer{display:none}}';

    var layer, timer = 0, stopTimer = 0;
    var rand = function (a, b) { return a + Math.random() * (b - a); };

    function drop() {
        if (document.hidden || layer.childElementCount >= MAX) return;
        var kind = CFG.items[Math.floor(Math.random() * CFG.items.length)] || 'lixi';
        var w = rand(CFG.minSize, CFG.maxSize), el = document.createElement('div'), pic = document.createElement('i');
        el.className = 'lx';
        el.style.cssText = 'left:' + rand(0, 100) + '%;width:' + w + 'px;height:' + (w * RATIO[kind]) + 'px;opacity:' + rand(0.75, 1).toFixed(2) +
            ';--t:' + rand(CFG.minTime, CFG.maxTime).toFixed(1) + 's;--s:' + rand(1.4, 2.6).toFixed(1) + 's;--w:' + rand(CFG.sway * 0.4, CFG.sway).toFixed(0) +
            'px;--r1:' + rand(-35, -10).toFixed(0) + 'deg;--r2:' + rand(10, 35).toFixed(0) + 'deg';
        pic.style.backgroundImage = ART[kind];
        el.appendChild(pic);
        el.addEventListener('animationend', function (e) { if (e.target === el) el.remove(); });
        layer.appendChild(el);
    }

    function start() {
        if (timer) return;
        if (!layer) {
            document.head.appendChild(css);
            layer = document.createElement('div');
            layer.id = 'lixi-layer'; layer.setAttribute('aria-hidden', 'true');
            document.body.appendChild(layer);
        }
        layer.style.display = '';
        drop();
        timer = setInterval(drop, CFG.every);
        if (CFG.stopAfter > 0) stopTimer = setTimeout(stopDropping, CFG.stopAfter * 1000);
    }
    function stopDropping() { clearInterval(timer); timer = 0; clearTimeout(stopTimer); }   // vật đang rơi rơi nốt rồi hết
    function stop() { stopDropping(); if (layer) { layer.innerHTML = ''; layer.style.display = 'none'; } }

    window.LixiTheme = { config: CFG, start: start, stop: stop };

    function later() { setTimeout(start, CFG.startDelay); }
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
})();
