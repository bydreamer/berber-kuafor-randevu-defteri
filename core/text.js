/* Turkish text helpers: search folding and the genitive suffix for names. Pure. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RDText = f(); })(this, function () {
  'use strict';
  // Lower-case with Turkish dotted/dotless i handled by hand (no locale needed), no accents: "Işık Çelik" -> "isik celik".
  function lower(s) { return String(s == null ? '' : s).replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase(); }
  function fold(s) {
    return lower(s).replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  }
  // One space between words, no edges.
  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  var VOWELS = 'aeıioöuüâîû';
  var BACK = { 'a': 'ı', 'ı': 'ı', 'â': 'ı', 'e': 'i', 'i': 'i', 'î': 'i', 'o': 'u', 'u': 'u', 'û': 'u', 'ö': 'ü', 'ü': 'ü' };
  // "Mehmet" -> "Mehmet'in", "Ali" -> "Ali'nin", "Hasan" -> "Hasan'ın", "Ahmet Y." -> "Ahmet Y.'nin"
  function genitive(name) {
    var s = clean(name);
    var core = s.replace(/[^A-Za-zÇĞİıÖŞÜçğöşüÂâÎîÛû]+$/, '');
    if (!core) return s;
    var word = lower(core.split(' ').pop());
    var vowel, i;
    if (word.length === 1 && VOWELS.indexOf(word) < 0) { vowel = 'i'; word = 'e'; } // a lone consonant is read "ye", "ke", ...
    else {
      for (i = word.length - 1; i >= 0; i--) { if (VOWELS.indexOf(word.charAt(i)) >= 0) { vowel = BACK[word.charAt(i)]; break; } }
    }
    if (!vowel) vowel = 'i';
    var endsVowel = VOWELS.indexOf(word.charAt(word.length - 1)) >= 0;
    return s + "'" + (endsVowel ? 'n' : '') + vowel + 'n';
  }
  return { fold: fold, clean: clean, genitive: genitive };
});
