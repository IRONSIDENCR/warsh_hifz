// Word matcher: compares recognized speech (plain Arabic) with the Warsh Uthmani text.
(function (root) {
  const MARKS = /[ؐ-ًؚ-ٟۖ-ۭـ٠-٩۰-۹‌-‏]/g;
  function norm(w) {
    return (w || '')
      .replace(/ٰ/g, 'ا')
      .replace(MARKS, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/[ىےئ]/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ء/g, '')
      .replace(/[^ء-ي]/g, '')
      .replace(/ا/g, '')
      .replace(/يي$/, 'ي');
  }
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1);
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      [prev, cur] = [cur, prev];
    }
    return prev[n];
  }
  function same(a, b, thr) {
    if (!a || !b) return a === b;
    if (a === b) return true;
    const L = Math.max(a.length, b.length);
    if (L <= 2) return false;
    return 1 - lev(a, b) / L >= thr;
  }
  // Words people say before reciting (isti'adha, basmala, amen), skipped only at an ayah's start.
  const PRE = new Set(['اعوذ', 'بلله', 'من', 'لشيطن', 'لرجيم', 'بسم', 'لله', 'لرحمن', 'لرحيم', 'امين', 'مين', 'صدق', 'لعظيم'].map(norm));

  // Feed tokens into state {pos}; expected = normalized words of the ayah.
  // Returns {pos, used, error:{at, heard}|null, done}
  function consume(expected, pos, tokens, opt) {
    const thr = opt.thr, lenient = opt.lenient;
    let i = 0;
    const n = tokens.length, E = expected;
    while (i < n && pos < E.length) {
      const t = tokens[i];
      if (!t) { i++; continue; }
      if (same(t, E[pos], thr)) { pos++; i++; continue; }
      if (i + 1 < n && same(t + tokens[i + 1], E[pos], thr)) { pos++; i += 2; continue; }
      if (pos + 1 < E.length && same(t, E[pos] + E[pos + 1], thr)) { pos += 2; i++; continue; }
      if (pos > 0 && same(t, E[pos - 1], thr)) { i++; continue; }
      if (lenient && pos + 1 < E.length && E[pos].length <= 2 && same(t, E[pos + 1], thr)) { pos += 2; i++; continue; }
      if (pos === 0 && PRE.has(t)) { i++; continue; }
      { // reciter went back to the start of the ayah or of a waqf segment himself
        const segs = opt.segs || [0]; let back = -1;
        for (const sg of segs) if (sg < pos - 1 && same(t, E[sg], thr)) back = sg;
        if (back >= 0) { pos = back + 1; i++; continue; }
      }
      return { pos, used: i, error: { at: pos, heard: t }, done: false };
    }
    return { pos, used: i, error: null, done: pos >= E.length };
  }
  function tokenize(text) { return (text || '').split(/[\s ،.؟?!,]+/).map(norm).filter(Boolean); }
  root.Matcher = { norm, lev, same, consume, tokenize, PRE };
})(typeof window !== 'undefined' ? window : globalThis);
