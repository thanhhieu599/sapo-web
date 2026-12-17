/* =====================================================================
   KÉO SẢN PHẨM TRONG TRANG THƯƠNG HIỆU https://trangthietbi.vn/towa  (F12 > Console)
   Lấy: ảnh đại diện, tên, mã SP (SKU), giá, size (KHÔNG lấy mô tả)  -> tải file CSV (mở bằng Excel) + JSON
   Cách dùng: mở https://trangthietbi.vn  > F12 > Console > dán toàn bộ > Enter
   CHỈ đọc danh sách sản phẩm của trang /towa (đủ mọi trang ?page=2,3...), không lấy sản phẩm ngoài.
   Đổi thương hiệu khác: sửa TRANG bên dưới (vd '/ansell', '/3m').
   ===================================================================== */
(async () => {
  const TRANG = '/towa';        // đường dẫn trang thương hiệu trên web
  const MAX_PAGES = 50;         // giới hạn số trang danh sách để tránh lặp vô hạn
  const SONG_SONG = 4;          // số sản phẩm tải cùng lúc (đừng để quá cao)

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const log = (...a) => console.log('%c[TOWA]', 'color:#be2326;font-weight:bold', ...a);
  const getHTML = async url => { const r = await fetch(url, { credentials: 'include' }); if (!r.ok) throw new Error(r.status + ' ' + url); return r.text(); };
  const toDoc = html => new DOMParser().parseFromString(html, 'text/html');
  const handleOf = href => { try { const u = new URL(href, location.origin); if (u.origin !== location.origin) return null; const seg = u.pathname.replace(/^\/products\//, '/').split('/').filter(Boolean); return seg.length === 1 ? decodeURIComponent(seg[0]) : null; } catch (e) { return null; } };

  /* ---------- 1. Gom link sản phẩm: chỉ trong khung danh sách của trang /towa ---------- */
  const handles = new Set();
  async function gom(urlOfPage, label) {
    for (let p = 1; p <= MAX_PAGES; p++) {
      let doc; try { doc = toDoc(await getHTML(urlOfPage(p))); } catch (e) { log('Lỗi trang', p, e.message); break; }
      const before = handles.size;
      const khung = doc.querySelector('.category-products') || doc;   // chỉ khung danh sách, bỏ sidebar/khối khác
      khung.querySelectorAll('.product-name a[href], [data-handle]').forEach(a => {
        const h = a.getAttribute('data-handle') || handleOf(a.getAttribute('href'));
        if (h) handles.add(h);
      });
      log(label, 'trang', p, '→ tổng', handles.size, 'link');
      if (handles.size === before) break;        // trang không có sản phẩm mới = hết
      await sleep(300);
    }
  }
  await gom(p => `${TRANG}?page=${p}`, TRANG);
  if (!handles.size) { log('Không tìm thấy sản phẩm nào trong', TRANG, '- kiểm tra lại đường dẫn TRANG.'); return; }

  /* ---------- 2. Đọc chi tiết từng sản phẩm ---------- */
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
      handle: h,
      vendor: p.vendor || '',
      ten: p.name || p.title || '',
      ma_sp: skus.join(' | '),
      gia: pMin === pMax ? money(pMin) : money(pMin) + ' - ' + money(pMax),
      gia_so: pMin || '',
      size: sizes.join(', '),
      con_hang: coSize ? variants.filter(v => v.available).map(v => v.title).join(', ') : (variants.some(v => v.available) ? 'Còn hàng' : 'Hết hàng'),
      hinh_anh: img(p.featured_image || (p.images || [])[0]),
      link: location.origin + '/' + (p.alias || h),
      chi_tiet_size: coSize ? variants.map(v => `${v.title}: ${v.sku || '-'} / ${money(v.price)}`).join(' ; ') : ''
    };
  }
  async function quaHTML(h) {     // dự phòng nếu .js bị chặn: đọc trực tiếp trang sản phẩm
    const d = toDoc(await getHTML('/' + h));
    const q = s => d.querySelector(s);
    return {
      handle: h,
      vendor: (q('.details-pro a[href*="vendor"]') || {}).textContent?.trim() || '',
      ten: q('h1')?.textContent.trim() || '',
      ma_sp: q('.variant-sku')?.textContent.trim().replace(/\(?Đang cập nhật.*\)?/i, '') || '',
      gia: q('.special-price .price, .product-price, [itemprop="price"]')?.textContent.trim() || '',
      gia_so: q('[itemprop="price"]')?.getAttribute('content') || '',
      size: [...d.querySelectorAll('.swatch .swatch-element, select[name*="option"] option')].map(e => (e.getAttribute('data-value') || e.textContent).trim()).filter(Boolean).join(', '),
      con_hang: '',
      hinh_anh: img(q('meta[property="og:image"]')?.content),
      link: location.origin + '/' + h,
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

  /* ---------- 3. Giữ đúng thứ tự như trên trang /towa ---------- */
  const thuTu = new Map(list.map((h, k) => [h, k]));
  const rows = out.sort((a, b) => thuTu.get(a.handle) - thuTu.get(b.handle));

  /* ---------- 4. Xuất file ---------- */
  const cols = [['STT', null], ['Tên sản phẩm', 'ten'], ['Mã SP', 'ma_sp'], ['Giá', 'gia'], ['Giá (số)', 'gia_so'], ['Size', 'size'], ['Size còn hàng', 'con_hang'], ['Chi tiết theo size', 'chi_tiet_size'], ['Hình ảnh đại diện', 'hinh_anh'], ['Link', 'link']];
  const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = '\ufeff' + [cols.map(c => esc(c[0])).join(','), ...rows.map((r, k) => cols.map(c => esc(c[1] ? r[c[1]] : k + 1)).join(','))].join('\r\n');
  const save = (data, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  const day = new Date().toISOString().slice(0, 10);
  save(csv, `san-pham-${TRANG.replace(/\W/g, '')}-${day}.csv`, 'text/csv;charset=utf-8');
  save(JSON.stringify(rows, null, 2), `san-pham-${TRANG.replace(/\W/g, '')}-${day}.json`, 'application/json');

  console.table(rows.map(r => ({ 'Tên': r.ten, 'Mã SP': r.ma_sp, 'Giá': r.gia, 'Size': r.size })));
  log(`XONG: ${rows.length} sản phẩm trong ${TRANG}` + (loi.length ? ` | ${loi.length} link lỗi:` : ''), loi.length ? loi : '');
  window.TOWA_DATA = rows;   // gõ TOWA_DATA trong Console để xem lại
})();
