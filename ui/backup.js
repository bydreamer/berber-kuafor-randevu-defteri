/* Backup (download / share) and restore (file, validation, preview, warning, replace). */
(function (root, f) { root.RDUiBackup = f(root.RDDom, root.RDBackup, root.RDDates); })(this, function (Dom, Backup, Dates) {
  'use strict';
  var h = Dom.h;
  var MAX_FILE_BYTES = 30 * 1024 * 1024;
  var MSG_FAIL = 'Yedek indirilemedi. Tarayıcının indirme iznini kontrol edip tekrar dene.';
  var fileInput = null;

  function download(name, json) {
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name, hidden: true });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
  }
  function canShareFile() {
    try {
      if (!navigator.share || !navigator.canShare || typeof File === 'undefined') return false;
      return navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] });
    } catch (e) { return false; }
  }

  // via 'download' (default) or 'share'. Marks the backup as taken only after the file left the app.
  function doExport(ctx, via) {
    return ctx.run(async function () {
      var out = await ctx.repo.exportBackup();
      try {
        if (via === 'share') {
          var file = new File([out.json], out.name, { type: 'application/json' });
          try { await navigator.share({ files: [file], title: out.name }); }
          catch (e) { if (e && e.name === 'AbortError') return; throw e; }
          await ctx.repo.markBackedUp(out.at);
          ctx.notify('Yedek gönderildi: ' + out.name + '. Dosyayı sakla; telefon kaybolursa tek kurtuluşun o.', 'ok');
          return;
        }
        download(out.name, out.json);
      } catch (e) {
        ctx.notify(MSG_FAIL, 'error');
        return;
      }
      await ctx.repo.markBackedUp(out.at);
      ctx.notify('Yedek indirildi: ' + out.name + ". Telefonda 'İndirilenler' klasöründe. WhatsApp'tan kendine de gönderebilirsin.", 'ok');
    });
  }

  function readText(file) {
    if (file.text) return file.text();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = function () { reject(r.error); };
      r.readAsText(file);
    });
  }

  // File chosen: validate, then show what comes in and the warning. Nothing is written before "Evet, geri yükle".
  async function onFile(ctx, file) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) { ctx.notify(Backup.MSG.bad, 'error'); ctx.rerender(); return; }
    var text;
    try { text = await readText(file); } catch (e) { ctx.notify(Backup.MSG.bad, 'error'); ctx.rerender(); return; }
    var v = Backup.validate(text);
    if (!v.ok) { ctx.notify(v.error, 'error'); ctx.rerender(); return; }
    var pv = Backup.preview(v.data);
    Dom.dialog({
      title: 'Yedekten geri yükle',
      lines: [pv.text, 'Bu telefondaki mevcut kayıtların yerine yedektekiler gelecek. Devam edilsin mi?'],
      confirmLabel: 'Evet, geri yükle', cancelLabel: 'Vazgeç', danger: true,
      onConfirm: function () {
        return ctx.run(async function () {
          await ctx.repo.restore(v.data);
          ctx.notify('Geri yüklendi: ' + pv.services + ' hizmet, ' + pv.customers + ' müşteri, ' + pv.appointments + ' randevu.', 'ok', 'bugun');
          ctx.navigate('#/bugun');
        });
      }
    });
  }

  function ensureInput(ctx) {
    if (!fileInput) {
      fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true' });
      document.body.appendChild(fileInput);
    }
    fileInput.onchange = function () {
      var f = fileInput.files && fileInput.files[0];
      fileInput.value = ''; // the same file can be chosen again
      onFile(ctx, f);
    };
    return fileInput;
  }
  // Button that opens the file chooser.
  function restoreButton(ctx, cls) {
    return h('button', { type: 'button', class: cls || 'btn btn-quiet', onclick: function () { ensureInput(ctx).click(); } }, 'Yedekten geri yükle');
  }

  function renderScreen(ctx, view) {
    var last = view.settings.lastBackupAt;
    var persist = view.settings.persist;
    return [
      h('h1', null, 'Yedek'),
      h('p', null, last ? 'Son yedek: ' + Dates.dayLabel(last) + '.' : 'Henüz yedek almadın.'),
      h('p', { class: 'hint' }, 'Bilgilerin sadece bu telefonda. Tarayıcı verisini silersen kaybolur. Haftada bir yedek al.'),
      h('div', { class: 'main-action' },
        h('button', { type: 'button', class: 'btn btn-main', onclick: function () { doExport(ctx, 'download'); } }, 'Yedeği telefona indir')),
      canShareFile() ? h('button', { type: 'button', class: 'btn btn-quiet', onclick: function () { doExport(ctx, 'share'); } }, 'Yedeği başka uygulamayla gönder') : null,
      restoreButton(ctx, 'btn btn-quiet'),
      persist === 'denied' ? h('p', { class: 'hint' }, 'Telefon bu verileri kendiliğinden silebilir. Uygulamayı ana ekrana ekle, sonra yedek al.') : null,
      h('p', { class: 'hint privacy' }, 'Gizlilik: yedek dosyasında müşteri adları ve telefonlar şifresiz yazılıdır. Dosyayı dikkatli sakla ve dikkatli paylaş. Bilgilerin hiçbir sunucuya gönderilmez.')
    ];
  }
  return { renderScreen: renderScreen, restoreButton: restoreButton, doExport: doExport, onFile: onFile };
});
