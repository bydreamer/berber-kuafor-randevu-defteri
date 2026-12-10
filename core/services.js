/* Price-list rules: validation of one service. Pure. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(function (n, p) { return require(p); }); else root.RDServices = f(function (n) { return root[n]; }); })(this, function (dep) {
  'use strict';
  var Money = dep('RDMoney', './money.js');
  var MAX_NAME = 60;
  var MSG = {
    name: 'Hizmet adı yaz. Örnek: Saç kesimi.',
    nameLong: 'Hizmet adı en fazla ' + MAX_NAME + ' harf olabilir.',
    price: 'Fiyatı rakamla yaz. Örnek: 250.',
    dup: 'Bu isimde bir hizmet zaten var. Başka bir ad yaz.',
    gone: 'Bu hizmet artık listede yok. Listeye dönüp tekrar bak.'
  };
  // Name key for comparisons: Turkish lower-case, one space between words.
  function nameKey(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr'); }
  function cleanName(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' '); }

  // input {name, price} (price as typed); existing = current services; selfId = the one being edited.
  function validate(input, existing, selfId) {
    var name = cleanName(input && input.name);
    if (!name) return { ok: false, field: 'name', error: MSG.name };
    if (name.length > MAX_NAME) return { ok: false, field: 'name', error: MSG.nameLong };
    var kurus = Money.parseKurus(input && input.price);
    if (kurus === null) return { ok: false, field: 'price', error: MSG.price };
    var key = nameKey(name);
    var list = existing || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id !== selfId && nameKey(list[i].name) === key) return { ok: false, field: 'name', error: MSG.dup };
    }
    return { ok: true, name: name, priceKurus: kurus };
  }
  return { validate: validate, nameKey: nameKey, MSG: MSG, MAX_NAME: MAX_NAME };
});
