/* Growth circle: Nexora core with expanding rings of businesses, institutions and community. */
(function () {
  'use strict';
  var el = document.getElementById('nxCircle'); if (!el) return;
  var NS = 'http://www.w3.org/2000/svg';
  var RINGS = [
    { r: 105, t: 32, nodes: ['🏨 فنادق', '🛍️ متاجر', '🏢 شركات'], c: '#0a5cff' },
    { r: 175, t: 52, nodes: ['🏥 مستشفيات', '🤲 جمعيات', '🏫 مدارس', '🏭 مصانع'], c: '#18b37e' },
    { r: 245, t: 76, nodes: ['🎓 خريجون', '🙌 متطوعون', '🏛️ مؤسسات', '🌍 مجتمع', '💡 مبتكرون'], c: '#ff7a3d' }
  ];
  function mk(n, a, p) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); (p || el).appendChild(e); return e; }
  function draw() {
    el.innerHTML = '';
    var built = 0; try { built = Math.min(+localStorage.getItem('nx-built') || 0, 14); } catch (e) {}
    mk('defs').innerHTML = '<radialGradient id="cg"><stop offset="0" stop-color="#3b82ff"/><stop offset="1" stop-color="#0a2a8a"/></radialGradient>';
    RINGS.forEach(function (R, ri) {
      mk('circle', { cx: 300, cy: 300, r: R.r, fill: 'none', stroke: R.c, 'stroke-opacity': '.35', 'stroke-dasharray': '4 8' });
      var g = mk('g', { class: 'cg-ring', style: 'animation-duration:' + (40 + ri * 25) + 's' });
      var list = R.nodes.slice(); if (ri === 2) for (var b = 0; b < built; b++) list.push('★');
      list.forEach(function (n, i) {
        var a = i / list.length * Math.PI * 2 + ri, x = 300 + R.r * Math.cos(a), y = 300 + R.r * Math.sin(a);
        var ng = mk('g', { transform: 'translate(' + x + ' ' + y + ')' }, g);
        var inner = mk('g', { class: 'cg-node', style: 'animation-duration:' + (40 + ri * 25) + 's' }, ng);
        if (n === '★') { mk('circle', { r: 7, fill: '#ffd34d' }, inner); return; }
        mk('circle', { r: R.t * .55, fill: R.c, 'fill-opacity': '.14', stroke: R.c, 'stroke-width': 1.5 }, inner);
        var tx = mk('text', { 'text-anchor': 'middle', y: 4, 'font-size': 13, 'font-weight': 800, fill: 'currentColor' }, inner); tx.textContent = n;
      });
    });
    mk('circle', { cx: 300, cy: 300, r: 62, fill: 'url(#cg)' });
    var c1 = mk('text', { x: 300, y: 296, 'text-anchor': 'middle', fill: '#fff', 'font-size': 20, 'font-weight': 900 }); c1.textContent = 'Nexora';
    var c2 = mk('text', { x: 300, y: 318, 'text-anchor': 'middle', fill: '#cfe0ff', 'font-size': 12, 'font-weight': 700 }); c2.textContent = 'Platform Core';
  }
  window.NXcircle = draw; draw();
})();
