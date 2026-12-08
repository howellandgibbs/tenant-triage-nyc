/*
 * Shared engine for the security deposit letter generators.
 *
 * Each page calls initLetter({ render, filename }) where render(ctx)
 * returns an array of paragraphs. A paragraph is a string (use "\n" for
 * line breaks) built with the ctx helpers, so the same template produces
 * both the on-screen preview (HTML, blanks highlighted) and the plain
 * text used by Copy and Download.
 *
 * Everything stays in memory. Nothing is stored or sent anywhere.
 */
(function () {
  var DAY = 24 * 60 * 60 * 1000;

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Date helpers (local dates; never new Date('YYYY-MM-DD'), which is UTC)
  var dates = {
    parse: function (str) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    },
    add: function (d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); },
    today: function () { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); },
    diff: function (a, b) { return Math.round((b - a) / DAY); },
    fmt: function (d) { return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
  };

  function parseMoney(str) {
    var n = parseFloat(String(str || '').replace(/[^0-9.]/g, ''));
    return isNaN(n) ? null : n;
  }
  function fmtMoney(n) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function values() {
    var v = {};
    document.querySelectorAll('.letter-form [data-field]').forEach(function (el) {
      if (el.type === 'radio') { if (el.checked) v[el.dataset.field] = el.value; }
      else if (el.type === 'checkbox') { v[el.dataset.field] = el.checked; }
      else { v[el.dataset.field] = el.value.trim(); }
    });
    return v;
  }

  function makeCtx(v, mode) {
    function out(value, placeholder) {
      if (value) return mode === 'html' ? escapeHTML(value) : value;
      return mode === 'html'
        ? '<span class="blank">[' + escapeHTML(placeholder) + ']</span>'
        : '[' + placeholder + ']';
    }
    return {
      mode: mode,
      v: v,
      // A form field's value, or a highlighted [placeholder]
      f: function (name, placeholder) { return out(v[name], placeholder); },
      // A computed value (string or null), or a highlighted [placeholder]
      lit: function (value, placeholder) { return out(value, placeholder); },
      dates: dates,
      parseMoney: parseMoney,
      fmtMoney: fmtMoney
    };
  }

  function toHTML(paragraphs) {
    return paragraphs.map(function (p) {
      return '<p>' + p.replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function toText(paragraphs) {
    return paragraphs.join('\n\n') + '\n';
  }

  function showToast(message) {
    var toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(function () { toast.classList.remove('show'); }, 2200);
  }

  window.initLetter = function (opts) {
    var preview = document.getElementById('letter-body');

    function update() {
      var v = values();
      preview.innerHTML = toHTML(opts.render(makeCtx(v, 'html')));
      if (opts.onChange) opts.onChange(v, { dates: dates, parseMoney: parseMoney, fmtMoney: fmtMoney });
    }
    function currentText() {
      return toText(opts.render(makeCtx(values(), 'text')));
    }

    document.querySelector('.letter-form').addEventListener('input', update);
    document.querySelector('.letter-form').addEventListener('change', update);

    document.getElementById('letter-copy').addEventListener('click', function () {
      var text = currentText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { showToast('Copied to clipboard'); },
          function () { fallbackCopy(text); });
      } else {
        fallbackCopy(text);
      }
    });
    function fallbackCopy(text) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); showToast('Copied to clipboard'); }
      catch (e) { showToast('Copy failed. Select the letter and copy it manually.'); }
      document.body.removeChild(ta);
    }

    document.getElementById('letter-download').addEventListener('click', function () {
      var blob = new Blob([currentText()], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = opts.filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });

    document.getElementById('letter-print').addEventListener('click', function () { window.print(); });

    window.updateLetter = update;
    update();
  };
})();
