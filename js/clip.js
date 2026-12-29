/* IronClip — 이미지 · 글을 클립보드로, 안 되면 공유 · 저장으로
   iOS Safari는 '누른 바로 그 순간'에만 클립보드 쓰기를 허락한다 → copyImage는 꼭 클릭 처리 안에서 기다림(await) 없이 바로 부른다.
   (그래서 앱은 PNG를 미리 만들어 두고, 아직 없으면 Promise를 그대로 ClipboardItem에 넘긴다) */
(function (root) {
  'use strict';
  var nav = root.navigator || {};

  function fail(reason, error) { var e = new Error(reason); e.reason = reason; e.cause = error || null; return e; }
  function classify(error) {
    var n = error && error.name;
    return fail(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : 'failed', error);
  }

  function canCopyImage() { return !!(nav.clipboard && typeof nav.clipboard.write === 'function' && typeof root.ClipboardItem === 'function'); }

  /* src = PNG Blob 또는 Promise<Blob>. 성공하면 resolve · 실패하면 reason = 'unsupported' | 'denied' | 'failed' */
  function copyImage(src) {
    if (!canCopyImage()) return Promise.reject(fail('unsupported'));
    var isPromise = !!src && typeof src.then === 'function';
    var item;
    try { item = new root.ClipboardItem({ 'image/png': src }); }
    catch (e) {
      if (!isPromise) return Promise.reject(classify(e));
      item = null;   /* Promise를 못 받는 예전 브라우저 → 아래에서 Blob을 기다렸다가 쓴다 */
    }
    function writeBlobLater() {
      return Promise.resolve(src).then(function (blob) { return nav.clipboard.write([new root.ClipboardItem({ 'image/png': blob })]); });
    }
    var p;
    try { p = item ? nav.clipboard.write([item]) : writeBlobLater(); }
    catch (e2) { return Promise.reject(classify(e2)); }
    return p.then(function () { return true; }, function (err) {
      if (isPromise && item && err && err.name !== 'NotAllowedError' && err.name !== 'SecurityError') return writeBlobLater().then(function () { return true; }, function (e3) { throw classify(e3); });
      throw classify(err);
    });
  }

  function legacyCopyText(text) {
    var doc = root.document, ta = doc.createElement('textarea'), ok = false;
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;font-size:16px';
    doc.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
    doc.body.removeChild(ta);
    return ok;
  }
  function copyText(text) {
    if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      var p;
      try { p = nav.clipboard.writeText(text); } catch (e) { p = Promise.reject(e); }
      return p.then(function () { return true; }, function (err) { if (legacyCopyText(text)) return true; throw classify(err); });
    }
    return legacyCopyText(text) ? Promise.resolve(true) : Promise.reject(fail('unsupported'));
  }

  function toFile(blob, filename) { try { return new root.File([blob], filename, { type: blob.type || 'image/png' }); } catch (e) { return null; } }
  function canShareFile(file) { try { return !!(file && nav.share && nav.canShare && nav.canShare({ files: [file] })); } catch (e) { return false; } }
  /* 공유 시트 (아이폰: 이미지 저장 · 인스타그램 스토리로 보내기 등). 사용자가 닫으면 reason = 'cancelled' */
  function shareFile(file) {
    if (!canShareFile(file)) return Promise.reject(fail('unsupported'));
    return nav.share({ files: [file] }).then(function () { return true; }, function (err) { throw fail(err && err.name === 'AbortError' ? 'cancelled' : err && err.name === 'NotAllowedError' ? 'denied' : 'failed', err); });
  }
  /* 파일로 저장 — 막힌 곳(일부 미리보기 틀)에서는 조용히 아무 일도 안 일어날 수 있다 */
  function download(blob, filename) {
    try {
      var doc = root.document, url = root.URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
      doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
      root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 60000);
      return true;
    } catch (e) { return false; }
  }

  /* Claude 아티팩트 안에서는 <a download>와 공유가 막혀 있고, 대신 뷰어가 저장을 맡는다 (아이폰 Claude 앱에서는 공유 시트가 뜬다). 다른 곳에는 없다 */
  var viewer = null;
  try { if (root.claude && typeof root.claude.use === 'function') root.claude.use('downloads').then(function (d) { viewer = d || null; }, function () { /* 없으면 없는 대로 */ }); } catch (e) { /* 없어도 된다 */ }
  /* 파일로 저장 → 'saved' (저장됨) · 'started' (시작만 확인됨). 사용자가 거절하면 reason = 'cancelled' */
  function save(blob, filename) {
    if (viewer) return viewer.save({ filename: filename, data: blob }).then(function () { return 'saved'; }, function (e) { throw fail(e && e.code === 'declined' ? 'cancelled' : 'failed', e); });
    return download(blob, filename) ? Promise.resolve('started') : Promise.reject(fail('failed'));
  }

  root.IronClip = { inViewer: function () { return !!viewer; }, save: save,
     canCopyImage: canCopyImage, copyImage: copyImage, copyText: copyText, toFile: toFile, canShareFile: canShareFile, shareFile: shareFile };
})(typeof window !== 'undefined' ? window : globalThis);
