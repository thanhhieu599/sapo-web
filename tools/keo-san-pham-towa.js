/* =====================================================================
   KÉO TOÀN BỘ SẢN PHẨM TOWA TỪ trangthietbi.vn  (chạy trong F12 > Console)
   Lấy: ảnh đại diện, tên, mã SP (SKU), giá, size, mô tả  -> tải file CSV (mở bằng Excel) + JSON
   Cách dùng: mở https://trangthietbi.vn  > F12 > Console > dán toàn bộ > Enter
   Đổi hãng: sửa VENDOR bên dưới (vd 'Ansell', '3M').
   ===================================================================== */
(async () => {
  const VENDOR = 'TOWA';        // tên hãng đúng như trường "Thương hiệu" trên Sapo
  const MAX_PAGES = 50;         // giới hạn số trang danh sách để tránh lặp vô hạn
  const SONG_SONG = 4;          // số sản phẩm tải cùng lúc (đừng để quá cao)

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const log = (...a) => console.log('%c[TOWA]', 'color:#be2326;font-weight:bold', ...a);
  const getHTML = async url => { const r = await fetch(url, { credentials: 'include' }); if (!r.ok) throw new Error(r.status + ' ' + url); return r.text(); };
  const toDoc = html => new DOMParser().parseFromString(html, 'text/html');
  const handleOf = href => { try { const u = new URL(href, location.origin); if (u.origin !== location.origin) return null; const seg = u.pathname.replace(/^\/products\//, '/').split('/').filter(Boolean); return seg.length === 1 ? decodeURIComponent(seg[0]) : null; } catch (e) { return null; } };

  /* ---------- 1. Gom link sản phẩm (lọc theo hãng + tìm kiếm dự phòng) ---------- */
  const handles = new Set();
  async function gom(urlOfPage, label) {
    for (let p = 1; p <= MAX_PAGES; p++) {
      let doc; try { doc = toDoc(await getHTML(urlOfPage(p))); } catch (e) { log('Lỗi trang', p, e.message); break; }
      const before = handles.size;
      doc.querySelectorAll('.product-name a[href], [data-handle]').forEach(a => {
        const h = a.getAttribute('data-handle') || handleOf(a.getAttribute('href'));
        if (h) handles.add(h);
      });
      log(label, 'trang', p, '→ tổng', handles.size, 'link');
      if (handles.size === before) break;        // trang không có sản phẩm mới = hết
      await sleep(300);
    }
  }
  await gom(p => `/collections/all?q=vendor:(${encodeURIComponent(VENDOR)})&page=${p}&view=grid`, 'Lọc hãng');
  await gom(p => `/search?type=product&q=${encodeURIComponent(VENDOR)}&page=${p}`, 'Tìm kiếm');
  if (!handles.size) { log('Không tìm thấy sản phẩm nào. Kiểm tra lại tên hãng VENDOR.'); return; }

  /* ---------- 2. Đọc chi tiết từng sản phẩm ---------- */
  const text = html => { const d = document.createElement('div'); d.innerHTML = (html || '').replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, '$&\n'); return d.textContent.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
  const img = v => { if (!v) return ''; let s = typeof v === 'string' ? v : (v.src || v.url || ''); if (s.startsWith('//')) s = 'https:' + s; return s.split('?')[0]; };
  const money = n => n ? Number(n).toLocaleString('vi-VN') + 'đ' : 'Liên hệ';

  async function quaJSON(h) {
    const r = await fetch(`/products/${encodeURIComponent(h)}.js`, { credentials: 'include' });
    if (!r.ok) throw new Error('json ' + r.status);
    const p = await r.json();
    const variants = p.variants || [];
    const coSize = variants.some(v => v.title && !/default/i.test(v.title));
    const sizeOpt = (p.options || []).find(o => /size|kích|cỡ/i.test(o.name || ''));
    const sizes = sizeOpt ? (sizeOpt.values || []) : [...new Set(variants.map(v => v.title).filter(t => t && !/default/i.test(t)))];
    const skus = [...new Set(variants.map(v => (v.sku || '').trim()).filter(Boolean))];
    const prices = variants.map(v => Number(v.price) || 0).filter(Boolean);
    const pMin = prices.length ? Math.min(...prices) : Number(p.price) || 0, pMax = prices.length ? Math.max(...prices) : pMin;
    return {
      vendor: p.vendor || '',
      ten: p.name || p.title || '',
      ma_sp: skus.join(' | '),
      gia: pMin === pMax ? money(pMin) : money(pMin) + ' - ' + money(pMax),
      gia_so: pMin || '',
      size: sizes.join(', '),
      con_hang: coSize ? variants.filter(v => v.available).map(v => v.title).join(', ') : (variants.some(v => v.available) ? 'Còn hàng' : 'Hết hàng'),
      hinh_anh: img(p.featured_image || (p.images || [])[0]),
      link: location.origin + '/' + (p.alias || h),
      mo_ta: text(p.content || p.description || p.body_html || ''),
      mo_ta_html: (p.content || p.description || p.body_html || '').trim(),
      chi_tiet_size: coSize ? variants.map(v => `${v.title}: ${v.sku || '-'} / ${money(v.price)}`).join(' ; ') : ''
    };
  }
  async function quaHTML(h) {     // dự phòng nếu .js bị chặn: đọc trực tiếp trang sản phẩm
    const d = toDoc(await getHTML('/' + h));
    const q = s => d.querySelector(s);
    const desc = q('[itemprop="description"]') || q('.product-tab .tab-content, .tab-content');
    return {
      vendor: (q('.details-pro a[href*="vendor"]') || {}).textContent?.trim() || '',
      ten: q('h1')?.textContent.trim() || '',
      ma_sp: q('.variant-sku')?.textContent.trim().replace(/\(?Đang cập nhật.*\)?/i, '') || '',
      gia: q('.special-price .price, .product-price, [itemprop="price"]')?.textContent.trim() || '',
      gia_so: q('[itemprop="price"]')?.getAttribute('content') || '',
      size: [...d.querySelectorAll('.swatch .swatch-element, select[name*="option"] option')].map(e => (e.getAttribute('data-value') || e.textContent).trim()).filter(Boolean).join(', '),
      con_hang: '',
      hinh_anh: img(q('meta[property="og:image"]')?.content),
      link: location.origin + '/' + h,
      mo_ta: desc ? text(desc.innerHTML) : (q('meta[name="description"]')?.content || ''),
      mo_ta_html: desc ? desc.innerHTML.trim() : '',
      chi_tiet_size: ''
    };
  }

  const list = [...handles], out = [], loi = [];
  let i = 0;
  async function worker() {
    while (i < list.length) {
      const h = list[i++];
      try { out.push(await quaJSON(h)); }
      catch (e) { try { out.push(await quaHTML(h)); } catch (e2) { loi.push(h); } }
      if (out.length % 10 === 0) log('Đã đọc', out.length, '/', list.length);
      await sleep(150);
    }
  }
  await Promise.all(Array.from({ length: SONG_SONG }, worker));

  /* ---------- 3. Chỉ giữ sản phẩm đúng hãng ---------- */
  const re = new RegExp(VENDOR, 'i');
  const rows = out.filter(r => re.test(r.vendor) || re.test(r.ten)).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));

  /* ---------- 4. Xuất file ---------- */
  const cols = [['STT', null], ['Tên sản phẩm', 'ten'], ['Mã SP', 'ma_sp'], ['Giá', 'gia'], ['Giá (số)', 'gia_so'], ['Size', 'size'], ['Size còn hàng', 'con_hang'], ['Chi tiết theo size', 'chi_tiet_size'], ['Hình ảnh đại diện', 'hinh_anh'], ['Link', 'link'], ['Mô tả', 'mo_ta']];
  const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = '\ufeff' + [cols.map(c => esc(c[0])).join(','), ...rows.map((r, k) => cols.map(c => esc(c[1] ? r[c[1]] : k + 1)).join(','))].join('\r\n');
  const save = (data, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  const day = new Date().toISOString().slice(0, 10);
  save(csv, `san-pham-${VENDOR.toLowerCase()}-${day}.csv`, 'text/csv;charset=utf-8');
  save(JSON.stringify(rows, null, 2), `san-pham-${VENDOR.toLowerCase()}-${day}.json`, 'application/json');

  console.table(rows.map(r => ({ 'Tên': r.ten, 'Mã SP': r.ma_sp, 'Giá': r.gia, 'Size': r.size })));
  log(`XONG: ${rows.length} sản phẩm ${VENDOR}` + (loi.length ? ` | ${loi.length} link lỗi:` : ''), loi.length ? loi : '');
  window.TOWA_DATA = rows;   // gõ TOWA_DATA trong Console để xem lại
})();
