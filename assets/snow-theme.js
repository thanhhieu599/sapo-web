/**
 * Snow Theme - Add beautiful snowfall effect to any website
 * https://github.com/ddosnotification/snow-theme
 * MIT License
 * Bản chỉnh sửa cho trangthietbi.vn: thêm tuỳ chỉnh màu sắc, sửa lỗi kích thước bông tuyết, giảm tải CPU.
 *
 * TUỲ CHỈNH MÀU:
 *   - Sửa mảng colors trong config bên dưới (mỗi bông tuyết lấy ngẫu nhiên 1 màu).
 *   - Hoặc đổi nhanh trong F12 > Console:
 *       SnowTheme.setColors(['#FFD86B', '#be2326'])   // vàng kim + đỏ (Tết)
 *       SnowTheme.setColors('#9ad0ff')                 // 1 màu
 *       SnowTheme.setPreset('tet')                     // dùng bộ màu có sẵn
 *       SnowTheme.stop() / SnowTheme.start()
 */
(function() {
    if (window.SnowTheme) return;                                   // tránh chạy 2 lần
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Bộ màu có sẵn
    const PRESETS = {
        white:  ['#ffffff'],                                        // trắng (hợp nền tối)
        ice:    ['#9ad0ff', '#c9e6ff', '#7fb8e6'],                  // xanh băng (hợp nền trắng)
        tet:    ['#FFD86B', '#F7C948', '#be2326', '#ff8a80'],       // vàng kim + đỏ (Tết)
        gold:   ['#FFE8A3', '#F7C948', '#D99A1E'],                  // vàng kim
        brand:  ['#be2326', '#0B2A5B', '#9ad0ff'],                  // đỏ - navy - xanh nhạt (D&T)
        rainbow:['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#c77dff']
    };

    // Configuration options
    const config = {
        snowflakes: ['❄', '❅', '❆'],      // Snowflake characters
        colors: PRESETS.ice,               // <<< MÀU BÔNG TUYẾT: mảng mã màu, chọn ngẫu nhiên cho từng bông
        glow: true,                        // viền sáng quanh bông tuyết (cùng màu)
        density: 40,                       // Maximum number of snowflakes
        interval: 250,                     // Interval between snowflake creation (ms)
        minSize: 0.8,                      // Minimum snowflake size (em)
        maxSize: 1.5,                      // Maximum snowflake size (em)
        minDuration: 6,                    // Minimum animation duration (s)
        maxDuration: 15,                   // Maximum animation duration (s)
        wind: 40,                          // Maximum wind effect (px)
        zIndex: 999999                     // z-index for the container
    };

    // Create and inject CSS (bỏ filter:drop-shadow vì rất nặng CPU, dùng text-shadow theo màu)
    const styleSheet = document.createElement("style");
    styleSheet.textContent = `
        #snow-container{position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;overflow:hidden;z-index:${config.zIndex}}
        #snow-container .snowflake{position:absolute;top:-2em;font-family:Arial,sans-serif;line-height:1;user-select:none;pointer-events:none;will-change:transform;animation-name:snowfall;animation-timing-function:linear;animation-iteration-count:1;animation-fill-mode:forwards}
        @keyframes snowfall{
            0%{transform:translate3d(0,0,0) rotate(0deg)}
            100%{transform:translate3d(var(--wind,20px),calc(100vh + 2em),0) rotate(360deg)}
        }
    `;
    document.head.appendChild(styleSheet);

    // Create container for snowflakes
    const container = document.createElement('div');
    container.id = 'snow-container';
    container.setAttribute('aria-hidden', 'true');
    document.body.appendChild(container);

    const rand = (a, b) => Math.random() * (b - a) + a;
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];

    // Create a single snowflake
    function createSnowflake() {
        if (document.hidden || container.children.length >= config.density) return;
        const colors = (config.colors && config.colors.length) ? config.colors : PRESETS.white;
        const color = pick(colors);
        const duration = rand(config.minDuration, config.maxDuration);

        const snowflake = document.createElement('div');
        snowflake.className = 'snowflake';
        snowflake.textContent = pick(config.snowflakes);
        Object.assign(snowflake.style, {
            left: rand(0, 100) + '%',
            fontSize: rand(config.minSize, config.maxSize) + 'em',   // sửa: bản gốc dùng scale() bị animation ghi đè nên không đổi cỡ
            color: color,
            textShadow: config.glow ? `0 0 5px ${color}` : 'none',
            opacity: rand(0.5, 1),
            animationDuration: duration + 's'
        });
        snowflake.style.setProperty('--wind', rand(-config.wind, config.wind) + 'px');
        snowflake.addEventListener('animationend', () => snowflake.remove());
        container.appendChild(snowflake);
    }

    let timer = null;
    // Start snowfall effect
    function startSnowfall() {
        if (timer) return;
        container.style.display = '';
        for (let i = 0; i < 10; i++) createSnowflake();
        timer = setInterval(createSnowflake, config.interval);
    }
    function stopSnowfall() {
        clearInterval(timer); timer = null;
        container.innerHTML = '';
        container.style.display = 'none';
    }

    // Đổi màu: nhận 1 mã màu hoặc mảng mã màu; đổi luôn các bông đang rơi
    function setColors(colors) {
        config.colors = Array.isArray(colors) ? colors : [colors];
        for (const flake of container.children) {
            const c = pick(config.colors);
            flake.style.color = c;
            flake.style.textShadow = config.glow ? `0 0 5px ${c}` : 'none';
        }
    }
    function setPreset(name) { if (PRESETS[name]) setColors(PRESETS[name]); }

    // Start the effect
    startSnowfall();

    // Expose configuration to window for customization
    window.SnowTheme = {
        config: config,
        presets: PRESETS,
        container: container,
        start: startSnowfall,
        stop: stopSnowfall,
        setColors: setColors,
        setPreset: setPreset,
        createSnowflake: createSnowflake
    };
})();
