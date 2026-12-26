// The Night Post. All plates are drawn from paths and seeded, hand-placed motifs.
// The only inputs to the print are the three story choices. No signal data.
(function (global) {
  'use strict';
  const routes = ['Sailboat', 'Balloon', 'Night train'],
    forms = ['A song', 'A flower', 'A letter'],
    homes = ['The whale', 'The forest', 'The town'];
  const lines = [
    ['Pip found the last spark of daylight.'],
    [
      'A sail caught the wind and the search began.',
      'Pip rose above the sleeping hills.',
      'The last train left the edge of town.',
    ],
    ['The spark became a tune.', 'The spark unfolded into petals.', 'The spark wrote a letter in gold.'],
    [
      [
        'A whale sang the sunrise back.',
        'A forest hummed until dawn.',
        'Every rooftop joined the chorus.',
      ],
      [
        'A whale grew a floating garden.',
        'A thousand suns bloomed on the hill.',
        'Sunflowers leaned from every roof.',
      ],
      [
        'A whale wrote back in waves.',
        'The trees read it aloud to the wind.',
        'Every window lit up with a reply.',
      ],
    ],
  ];
  function caption(i, v) {
    if (i === 0) return lines[0][0];
    if (i === 3) return lines[3][v[1]][v[2]];
    return lines[i][v[i - 1]];
  }
  const ink = '#102b35',
    black = '#0a202b',
    cyan = '#81c6bd',
    teal = '#257779',
    sea = '#155562',
    milk = '#ffefd0',
    sun = '#ffca54',
    fire = '#ee5034',
    ochre = '#ef922c';
  const TAU = 2 * Math.PI;
  // A scene is a function of its pose. No timers, input history or simulation
  // here. Printing calls draw without a pose and always gets the original art.
  let c, seed, breath = 0, drift = 0, glow = 0;
  const paths = new Map();
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function fill(col) {
    c.fillStyle = col;
    c.fill();
  }
  function rect(x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function path(shape, col, edge, size = 1) {
    // The same small set of hand-written paths is reused on every redraw.
    let p = paths.get(shape);
    if (!p) paths.set(shape, p = new Path2D(shape));
    if (col) {
      c.fillStyle = col;
      c.fill(p);
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = size;
      c.stroke(p);
    }
  }
  function line(x, y, a, b, col, w = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  }
  function dot(x, y, r, col, h = r, a = 0) {
    c.beginPath();
    c.ellipse(x, y, r, h, a, 0, TAU);
    fill(col);
  }
  function at(x, y, s, f, r = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, s);
    f();
    c.restore();
  }
  function star(x, y, r, col = sun) {
    at(x, y, r / 10, () => path('M0 -13 Q1 -2 10 0 Q1 1 0 13 Q-2 1 -10 0 Q-1 -2 0 -13Z', col));
  }
  function light(x, y, radius) {
    if (!glow) return;
    // Transparent, warm inks over a limited area, never a full-screen flash.
    c.save();
    c.globalAlpha *= glow;
    const r = radius * (0.76 + 0.24 * glow);
    const wash = c.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, '#ffedaebe');
    wash.addColorStop(0.42, '#ffc34e54');
    wash.addColorStop(1, '#ffb03500');
    dot(x, y, r, wash);
    c.restore();
  }
  function spark(x, y, r) {
    light(x, y, r * 4);
    r *= 1 + 0.38 * glow;
    for (let i = 0; i < 14; i++) {
      const a = (i * TAU) / 14;
      let k = 1.5 + rand() * 0.55;
      line(
        x + Math.cos(a) * r * 1.35,
        y + Math.sin(a) * r * 1.35,
        x + Math.cos(a) * r * k,
        y + Math.sin(a) * r * k,
        sun,
        1.6,
      );
    }
    star(x, y, r, sun);
    star(x, y, r * 0.52, milk);
  }
  function cloud(x, y, s, col) {
    at(x - 19 * s * drift, y + 4 * s * drift, s, () => {
      path(
        'M-110 3 Q-87 1 -71 -5 Q-62 -22 -40 -14 Q-22 -64 16 -30 Q38 -42 49 -17 Q57 -19 67 -8 L124 3Z',
        col,
      );
      rect(-65, 9, 100, 1.8, col);
      rect(48, 9, 38, 1.8, col);
    });
  }
  function sky(n, home) {
    const bg = [sea, teal, ink, home === 0 ? sea : '#d96942'][n];
    rect(0, 0, 720, 480, bg);
    for (let i = 0; i < 108; i++) {
      let x = rand() * 720,
        y = rand() * 300;
      if (i % 7 === 0) star(x, y, (2 + rand() * 4) * (1 + glow * 0.85), i % 2 ? milk : sun);
      else dot(x, y, 0.45 + rand() * 1.1, i % 3 ? milk : cyan);
    }
    const mx = [472, 580, 93, 408][n],
      my = [163, 108, 111, 232][n],
      R = [131, 70, 67, 169][n];
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(mx, my, R + 9 + i * 8 + glow * (4 + 4 * i), 0, TAU);
      c.strokeStyle = '#ffdf8450';
      c.lineWidth = 1 + glow * 1.5;
      c.stroke();
    }
    dot(mx, my, R, sun);
    for (let i = 0; i < 95; i++) {
      const y = (rand() * 2 - 1) * R * 0.97,
        dx = Math.sqrt(R * R - y * y) * 0.93;
      let x = rand() * dx * 2 - dx;
      rect(
        mx + x,
        my + y,
        Math.min(dx - x, rand() * 18 + 1),
        0.5 + rand() * 0.9,
        i % 3 ? '#ffefa854' : '#df6a4655',
      );
    }
    if (n === 2) dot(mx + 24, my - 17, R * 0.91, bg);
    const cl = n === 3 ? milk : cyan;
    cloud(61, 126, 0.94, cl);
    cloud(600, 193, 1.25, cl);
    cloud(195, 80, 0.44, cl);
    cloud(343, 225, 0.55, cl);
    cloud(692, 90, 0.58, cl);
    for (let i = 0; i < 17; i++) {
      let x = rand() * 720;
      rect(x, 115 + rand() * 150, 6 + rand() * 68, 0.7, cl);
    }
    for (let i = 0; i < 3; i++)
      at(550 + i * 34 + drift * 12, 54 + Math.sin(i * 2) * 12 - drift * 6, 1 - i * 0.19, () =>
        path('M-15 -4 Q-6 -6 0 2 Q8 -7 16 -6 Q5 -3 0 6 Q-6 -2 -15 -4Z', n === 3 ? ink : milk),
      );
  }
  function hills(y, col, n) {
    c.beginPath();
    c.moveTo(-5, 485);
    for (let x = -5; x <= 725; x += 4)
      c.lineTo(x, y + Math.sin(x * 0.014 + n) * 18 + Math.cos(x * 0.028 + n * 0.2) * 10 + rand() * 2);
    c.lineTo(730, 485);
    fill(col);
  }
  function tree(x, y, s, color = ink) {
    at(x, y, s, () => {
      if (drift && s > 1) c.transform(1, 0, 0.045 * drift, 1, 0, 0);
      rect(-2, -48, 4, 49, color);
      path(
        'M0 -85 L-17 -50 L-9 -53 L-24 -30 L-14 -32 L-30 -8 L-3 -14 L25 -9 L14 -29 L22 -27 L8 -52 L15 -49Z',
        color,
      );
      for (let i = 0; i < 4; i++) line(-2, -62 + i * 13, -9 - i * 3, -54 + i * 13, teal, 1.1);
    });
  }
  function house(x, y, s, color = milk, roof = fire) {
    at(x, y, s, () => {
      rect(-21, -44, 46, 46, color);
      rect(10, -59, 8, 22, roof);
      path('M-28 -40 L-3 -68 L31 -40Z', roof);
      rect(-13, -34, 9, 11, sun);
      rect(6, -34, 9, 11, color === ink ? sun : ink);
      rect(-4, -17, 11, 18, ink);
      rect(-17, -17, 7, 7, cyan);
      line(-26, -39, 29, -39, ink, 2);
      if (glow && s > 1) light(-9, -28, 14);
    });
  }
  function shore(n, y = 316) {
    hills(y - 32, n === 2 ? sea : teal, 2.5);
    hills(y, sea, 3.7);
    for (let i = 0; i < 48; i++)
      tree(rand() * 720, y + 21 + rand() * 34, 0.22 + rand() * 0.42, i % 2 ? ink : sea);
    for (let i = 0; i < 17; i++)
      house(
        i * 48 + rand() * 24,
        y + 52,
        0.42 + rand() * 0.5,
        i % 3 === 0 ? cyan : ink,
        i % 2 ? fire : black,
      );
    hills(y + 52, ink, 1.5);
  }
  function water(y, light = 420) {
    y -= 9 * breath;
    rect(0, y, 720, 485 - y, sea);
    for (let i = 0; i < 230; i++) {
      let x = rand() * 720,
        r = rand(),
        w = 3 + rand() * 39;
      rect(
        x + drift * 9 * Math.sin(r * 13),
        y + r * (483 - y),
        w,
        rand() * 2 + 0.6,
        Math.abs(x - light) < (1.1 - r) * 80 ? sun : i % 4 ? teal : cyan,
      );
    }
    for (let j = 0; j < 3; j++)
      for (let x = -60; x < 760; x += 63) {
        at(x + j * 32 + drift * 11, 420 + j * 27 - drift * 8, 1, () =>
          path('M0 4 Q17 -8 33 1 T65 1', null, j === 1 ? cyan : ink, 2),
        );
      }
  }
  function roof() {
    path('M-5 354 L174 278 L590 480 H-5Z', black);
    path('M-5 347 L174 273 L606 480 H558 L174 294 L-5 368Z', fire);
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 16; i++) {
        let x = i * 32 - 20 + (j % 2) * 16;
        let y = 317 + Math.abs(x - 174) * 0.48 + j * 24;
        at(x, y, 1, () => path('M-14 0 Q0 13 14 0', null, i % 3 ? sea : teal, 2));
      }
    rect(144, 275, 202, 68, ink);
    rect(131, 267, 228, 17, fire);
    rect(135, 280, 221, 6, ochre);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 5; i++)
        rect(149 + i * 46 + (j % 2) * 8, 294 + j * 18, 25 + rand() * 10, 3, sea);
  }
  // Pip, a tiny night courier with a windswept scarf.
  function cat(x, y, s, flip = false) {
    at(x, y, s, () => {
      if (flip) c.scale(-1, 1);
      path(
        'M-16 -11 C-94 13 -136 -22 -122 -56 C-102 -93 -55 -74 -72 -42 C-78 -31 -97 -33 -91 -47 C-84 -57 -105 -60 -105 -42 Q-105 -7 -27 -32Z',
        black,
      );
      path('M-28 -84 Q-68 -37 -45 0 L19 0 Q45 -28 23 -86Z', black);
      path('M18 -62 Q47 -6 26 -2 L10 -2 Q23 -10 9 -37Z', milk);
      dot(-29, -3, 23, black, 7);
      dot(6, -2, 18, black, 6);
      path(
        'M-46 -113 L-47 -171 L-14 -147 Q9 -153 28 -144 L54 -169 L52 -117 Q53 -72 4 -71 Q-47 -71 -46 -113Z',
        black,
      );
      path('M-39 -155 L-37 -135 L-25 -143 Z M46 -156 L44 -135 L35 -143 Z', fire);
      for (const u of [-10, 31]) {
        dot(u, -111, 11.4, sun, 12);
        dot(u + 4, -112 - 1.3 * breath, 4, black, 8.5);
        dot(u + 3, -116 - 1.3 * breath, 1.7, milk);
      }
      path('M7 -98 L15 -98 L11 -94Z', milk);
      path('M11 -94 Q8 -87 2 -92 M11 -94 Q14 -87 20 -92', null, milk, 1.5);
      for (let i = 0; i < 3; i++) {
        line(-27, -98 + i * 5, -62, -105 + i * 10, milk, 1.3);
        line(41, -97 + i * 5, 68, -103 + i * 9, black, 1.5);
      }
      // The scarf is pinned at the knot, free to lift at the far end.
      c.save();
      if (breath) c.transform(1, 0.12 * breath, 0, 1, 0, 3.6 * breath);
      path('M-23 -68 Q-53 -99 -97 -98 T-158 -123 L-144 -99 L-166 -98 Q-139 -70 -94 -77 T-31 -53Z', fire);
      path('M-125 -102 L-116 -77 L-105 -77 L-114 -99 M-108 -99 L-99 -77 L-94 -77 L-103 -99', sun);
      c.restore();
      path('M-42 -78 Q3 -65 35 -79 L38 -62 Q0 -50 -44 -63Z', fire);
      dot(0, -58, 6, sun);
      light(0, -58, 18);
      star(0, -58, 3, milk);
      line(-30, -60, 11, -18, ochre, 5);
      at(
        -25,
        -28,
        1,
        () => {
          rect(-22, -12, 45, 27, ochre);
          path('M-22 -12 L1 4 L23 -12Z', sun);
          dot(0, 2, 4, fire);
        },
        0.12,
      );
    });
  }
  function route(r) {
    if (r === 0) {
      water(327, 568);
      c.save();
      if (breath) {
        c.translate(320 + 9 * breath, 350 - 9 * breath);
        c.rotate(-0.045 * breath);
        c.translate(-320, -350);
      }
      path('M72 335 Q255 369 558 307 L509 384 Q306 416 139 386Z', black);
      path('M73 334 Q268 353 558 303 L551 320 Q270 370 82 346Z', fire);
      path('M127 366 Q316 394 531 346', null, sun, 4);
      for (let i = 0; i < 8; i++) dot(173 + i * 43, 377 - (i - 2) ** 2 * 0.9, 4, sun);
      line(337, 70, 337, 332, ink, 7);
      path('M348 78 Q489 158 539 279 L347 304Z', milk);
      path('M347 122 Q448 177 498 216 L478 186 Q431 139 348 100Z', fire);
      path('M348 93 Q410 207 347 300', null, ochre, 3);
      path('M333 70 L253 92 L335 103Z', fire);
      cat(222, 339, 0.79);
      spark(421, 241, 24);
      c.restore();
    } else if (r === 1) {
      // Keep ropes, basket and passenger on the same rigid body. Ease
      // into the top margin to leave the crown inside the print.
      c.save();
      if (breath) {
        c.translate(296 + 19 * breath, 182 - 9.5 * breath / (1 + 0.37 * breath));
        c.rotate(0.05 * breath);
        c.translate(-296, -182);
      }
      for (const x of [212, 375]) line(x, 182, x === 212 ? 258 : 333, 354, black, 3);
      path('M253 258 C82 92 184 11 296 10 C426 9 492 125 339 258Z', fire, ink, 3);
      path(
        'M265 258 C133 121 218 8 291 11 C218 66 257 207 283 258 M316 258 Q390 71 300 11 C409 13 435 146 333 258',
        sun,
      );
      path('M189 154 Q300 192 404 154 L394 175 Q298 208 198 175Z', milk);
      cat(304, 365, 0.65);
      rect(235, 345, 124, 13, ochre);
      path('M242 357 H353 L341 409 H257Z', ink);
      for (let i = 0; i < 6; i++) line(250 + i * 16, 367, 264 + i * 14, 399, sun, 3);
      spark(374, 294, 18);
      c.restore();
      cloud(110, 321, 1.2, milk);
      cloud(533, 395, 1.8, cyan);
    } else {
      for (let i = 0; i < 9; i++)
        dot(470 - i * (40 + 4 * breath), 182 - Math.sqrt(i) * (35 + 12 * breath),
          (12 + rand() * 18) * (1 + 0.25 * breath), cyan, (16 + rand() * 12) * (1 + 0.22 * breath));
      rect(0, 376, 720, 9, black);
      rect(0, 412, 720, 9, black);
      for (let i = 0; i < 19; i++) line(i * 41, 381, i * 41 - 16, 476, black, 8);
      for (let x of [6, 87, 222, 324, 411, 484]) {
        dot(x, 340, 36, black);
        dot(x, 340, 26, fire);
        dot(x, 340, 16, sun);
        dot(x, 340, 10, ink);
      }
      rect(0, 210, 145, 119, fire);
      for (let i = 0; i < 3; i++) rect(i * 47, 229, 32, 48, sun);
      rect(169, 160, 183, 166, ink);
      rect(156, 151, 209, 15, fire);
      rect(195, 179, 132, 119, cyan);
      cat(273, 297, 0.64);
      rect(341, 246, 201, 83, black);
      rect(444, 175, 49, 83, ink);
      rect(434, 169, 69, 16, fire);
      dot(543, 262, 15, sun);
      light(543, 262, 49);
      rect(156, 309, 397, 17, fire);
      line(352, 288, 534, 288, sun, 3);
      spark(600, 255, 24);
    }
  }
  function token(f, x, y, s) {
    at(
      x,
      y - 12 * s * breath,
      s,
      () => {
        light(0, 0, 117);
        if (f === 0) {
          path('M-36 30 L-36 -44 L42 -61 L42 13 L31 13 L31 -37 L-25 -25 L-25 30Z', sun);
          dot(-46, 33, 24, sun, 15, -0.45);
          dot(20, 17, 23, sun, 15, -0.45);
          star(55, -12, 9 + glow * 6, milk);
          star(-59, -16, 11 + glow * 8, milk);
        } else if (f === 1) {
          const reach = 38 + 10 * breath;
          for (let i = 0; i < 10; i++)
            dot(
              Math.cos((i * TAU) / 10) * reach,
              Math.sin((i * TAU) / 10) * reach,
              30 + 6 * breath,
              i % 2 ? sun : ochre,
              14 + 1.8 * breath,
              (i * TAU) / 10,
            );
          dot(0, 0, 24, fire);
          star(0, 0, 14 + glow * 4, milk);
        } else {
          path('M-67 -31 L-4 -75 L67 -31 V44 H-67Z', ochre);
          rect(-51, -56 - 21 * breath, 105, 80 + 21 * breath, milk);
          star(0, -32 - 21 * breath, 12 + 3 * glow, fire);
          path('M-67 -31 L0 13 L67 -31 V44 H-67Z', sun);
          path('M-67 44 L-9 1 L9 1 L67 44Z', ochre);
          dot(0, 10, 14, fire);
          star(0, 10, 6 + 3 * glow, milk);
        }
      },
      -0.18 + breath * (f === 0 ? 0.29 : 0.12),
    );
  }
  function giftScene(v) {
    const x = 451,
      y = 186;
    if (v[0] === 0) water(325);
    if (v[0] === 1) cloud(190, 339, 1.6, milk);
    if (v[0] === 2) {
      rect(0, 380, 720, 45, black);
      line(0, 383, 720, 383, fire, 7);
    }
    for (let i = 0; i < 47; i++) {
      let a = (TAU * i) / 47,
        rr = 97 + rand() * 15 + 9 * glow + 6 * breath,
        R = rr + rand() * 42 + 8 * glow;
      line(
        x + Math.cos(a) * rr,
        y + Math.sin(a) * rr,
        x + Math.cos(a) * R,
        y + Math.sin(a) * R,
        i % 2 ? ochre : sun,
        2,
      );
    }
    for (let i = 0; i < 9; i++) star(290 + rand() * 350, 40 + rand() * 275, 4 + rand() * 6 + glow * 4, milk);
    token(v[1], x, y, 1.2);
    cat(197, 385, 1.35);
    path('M-8 381 L315 381 L360 417 H-8Z', fire);
    rect(0, 397, 343, 86, black);
    rect(0, 397, 345, 6, sun);
  }
  function ending(v) {
    let h = v[2],
      f = v[1];
    if (h === 0) {
      water(326);
      c.save();
      if (breath) {
        c.translate(352, 310 - 9 * breath);
        c.rotate(-0.037 * breath);
        c.translate(-352, -310);
      }
      path(
        'M150 332 Q225 302 258 214 Q282 137 390 155 Q504 163 553 245 Q603 332 482 363 Q292 410 150 332Z',
        ink,
      );
      path(
        'M181 342 Q120 339 97 316 Q62 293 57 247 Q106 235 136 278 Q140 212 201 213 Q198 272 156 306 Q159 326 216 323Z',
        ink,
      );
      path('M268 359 Q456 366 557 282 Q566 343 470 366 Q354 387 268 359Z', cyan);
      for (let i = 0; i < 7; i++)
        line(383 + i * 23, 351 - i * i, 402 + i * 20, 369 - i * i * 0.98, teal, 2);
      path('M354 295 Q313 318 309 399 Q391 389 419 312Z', black);
      dot(467, 256, 14, milk);
      dot(471, 253, 9, black);
      path('M489 288 Q526 290 561 265', null, milk, 3);
      for (let i = 0; i < 13; i++) dot(254 + rand() * 149, 195 + rand() * 78, 2 + rand() * 8, teal);
      for (let i = 0; i < 3; i++)
        path(
          'M350 150 Q' + (311 + i * 37) + ' 79 ' + (258 + i * 84) + ' ' + (98 - i * 16),
          null,
          cyan,
          5,
        );
      token(f, 349, 77, 0.56);
      c.restore();
    } else if (h === 1) {
      hills(283, ink, 2);
      for (let i = 0; i < 19; i++) {
        let x = i * 43;
        tree(x, 390 + rand() * 48, 1.1 + rand() * 1.9, i % 3 ? ink : sea);
      }
      for (let i = 0; i < 7; i++)
        token(f, 75 + i * 90, 124 + Math.cos(i * 3.2) * 43 + rand() * 53, 0.27 + rand() * 0.22);
    } else {
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 11; j++) {
          const x = j * 86 - i * 27,
            y = 280 + i * 82 + rand() * 49;
          house(x, y, 1.4 + rand() * 0.85, [ink, cyan, milk][(i + j) % 3], j % 3 ? fire : ink);
        }
      for (let i = 0; i < 5; i++) token(f, 110 + i * 127, 70 + rand() * 60, 0.28 + rand() * 0.29);
    }
    for (let i = 0; i < 14; i++) star(rand() * 720, 130 + rand() * 245, 3 + rand() * 7 + glow * 4, milk);
    path('M-2 387 L196 349 L337 485 H-2Z', black);
    cat(153, 368, 0.48);
  }
  function plate(n, v) {
    seed = 441 + n * 197 + (v[0] || 0) + 3 * (v[1] || 0) + 9 * (v[2] || 0);
    c.save();
    c.beginPath();
    c.rect(0, 0, 720, 480);
    c.clip();
    sky(n, v[2]);
    shore(n, n === 0 ? 308 : 281);
    if (n === 0) {
      house(638, 402, 1.75, cyan, fire);
      tree(696, 422, 2.13, black);
      tree(569, 421, 1.05, black);
      roof();
      cat(251, 263, 1.22);
      for (let i = 0; i < 24; i++) {
        let t = i / 23;
        dot(335 + t * (93 + breath * 10), 152 + 20 * Math.sin(t * Math.PI) + t * (9 - 33 * breath), 1 + rand() * 1.3, ink);
      }
      at(460 + 14 * breath, 157 - 33 * breath, 1 + glow * 0.39, () => {
        light(0, 0, 58);
        star(0, 0, 28, fire);
        star(0, 0, 16, milk);
      }, breath * 0.2);
    } else if (n === 1) route(v[0]);
    else if (n === 2) giftScene(v);
    else ending(v);
    c.restore();
  }
  let grain;
  function texture() {
    if (!grain) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 300;
      const g = tile.getContext('2d', { willReadFrequently: true }),
        d = g.createImageData(300, 300);
      seed = 493;
      for (let i = 0; i < d.data.length; i += 4) {
        const k = rand() < 0.55 ? 0 : 255;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = k;
        d.data[i + 3] = rand() ** 3 * 41;
      }
      g.putImageData(d, 0, 0);
      grain = tile;
    }
    c.fillStyle = c.createPattern(grain, 'repeat');
    c.fillRect(0, 0, 720, 480);
  }
  function type(text, x, y, font, col, align = 'left', max = 700) {
    c.fillStyle = col;
    c.font = font;
    c.textAlign = align;
    c.fillText(text, x, y, max);
  }
  function unit(n, low) {
    return Number.isFinite(n) ? Math.max(low, Math.min(1, n)) : 0;
  }
  // Existing callers may pass a single panel index. A pose may also
  // request one panel. Omitting it assembles the finished page at 3/3.
  function draw(canvas, v, pose) {
    const panel = typeof pose === 'number' ? pose : pose?.panel;
    breath = unit(pose?.breath, -1); // normalized chest excursion
    drift = unit(pose?.drift, -1);   // breathing-rate oscillator
    glow = unit(pose?.glow, 0);      // pulse-rate oscillator
    try {
      compose(canvas, v, panel);
    } finally {
      breath = drift = glow = 0;
    }
  }
  function compose(canvas, v, forcePanel) {
    c = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    c.save();
    c.scale(canvas.width / 720, canvas.height / 480);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (v.length < 3 || forcePanel !== undefined) {
      const n = forcePanel ?? v.length;
      plate(n, v);
      rect(0, 424, 720, 56, black);
      type('0' + (n + 1), 23, 459, 'bold 17px monospace', sun);
      line(63, 443, 63, 463, teal, 1.5);
      type(caption(n, v), 84, 460, 'italic 24px Georgia,serif', milk, 'left', 613);
    } else {
      rect(0, 0, 720, 480, milk);
      type('The Night Post', 18, 34, 'bold 29px Georgia,serif', ink);
      type(
        'BLINKPRESS    /    NO. ' + v.map((n) => n + 1).join(''),
        700,
        30,
        'bold 12px monospace',
        ink,
        'right',
      );
      for (let i = 0; i < 4; i++) {
        let x = 18 + (i % 2) * 347,
          y = 48 + Math.floor(i / 2) * 212;
        c.save();
        c.translate(x, y);
        c.scale(337 / 720, 181 / 423);
        c.beginPath();
        c.rect(0, 0, 720, 423);
        c.clip();
        plate(i, v.slice(0, i));
        c.restore();
        type(caption(i, v), x + 1, y + 199, 'bold 14px Georgia,serif', ink, 'left', 333);
      }
    }
    texture();
    c.restore();
  }
  global.NightPost = { draw, caption, choices: [routes, forms, homes] };
})(window);

// Generated by build-qr.py using ReportLab. Only predefined story URLs can render.
;(() => {
  'use strict';
  const prefix = "https://blinkpress-studio.pairedravioli32.chatgpt.site/#story/";
  const grids = {
      "pip/1": "/oRMS7/BKqB9EG6QbLCrt0G218XbqrqAuuwXKaSxB/qqqqr+AMncNAB/ewV8GLZAjlX9XvwJVrgfM/mgMpdx6u7ccaei0p/Puv3WczhjuLZgeuMQHf3WpHAU1t1Ek4yFOwKncKUBADszeGlvytypb+9oEdlhAVtCpTdZJtVFdQMg57KHtnSggISoGyDqdTWfoWWGUHTDuiXN7pn4qInhK9edFPmSHxDk/oBcmeBE/6XHHOvQWs3LMRuqGisv9dasCHK66yRCy/kFlA5BWv5jzHQ+AA==",
      "pip/2": "/gQIS7/BVgamUG66GIZrt0Wyl8XbpSx70uwQRBJpB/qqqqr+AH8HWQB2FrOnA3ZAjlX9QsrSOw7cnk97XyPx6u7cdgF1/ykU329tHo5jubZgelfKcEsNyOTvu2uEg5WFOxQ4VVPabKvqFd+3Q82pb+29fG+6bOqZyIGCB9VFdQN+igRc29L77TJzcqDqdTWULFvdPcAIV1MWgpn46IngQlFWeU9Lc6Y/+wB+m+BE/5MVcGsQWzPQEaumGCsv9dV3dcRi6pKZpk8FlA5BWv44ocLlAA==",
      "pip/3": "/oBMS7/BGpB9EG6YbTCrt03+l8XbqpiguuwXKaSxB/qqqqr+AMncNAB/ewV8GLJAjlX9TvwJVrgHs/mgMpOxYm7cc4cuUp/PurvWczhji4ZgeuMADf3WpFA01t1Em52FOwKrNKUBAT8VeGlvTsypb+/sEdlhAVlCpTdZJ9VFdQNg57KHtnSggISoEqDqdTWbYWUGUHbjNiXN7pn+qInhK8SdFPmSHgDk/oBeueBE/6RGHevQVs3LMRuqHgsv9detGHK66yRCy/kFlA5BWv5jzHQ+AA==",
      "pip/11": "/naXZj/BeBx10G6ZUTrrt1UDVNXbrbwQ8uwShrxRB/qqqqr+AYsk1wBeuzO1bW40AQmMt979H5yEvvBjvKUqhlCHHEletVH2vk35N6oCX7khvYsSRclEogr1eOWbvjpGVqinF+c55b8+PvsnCvH5qPO52G3zSUPh5w+5S09SGLScDaG/VfbvgBbhLDyasinp6FEcGVRAeNluYy8B4187yHmWx3fDOpO9+gBvftxFP5FUTetQVPkksSurc7+/ndWWyuyC6S4T72sFX5Iwnf59g1CsAA==",
      "pip/12": "/jaTZj/BSQ110G6QQLrrt1nDFNXbrZwQ8uwShrxRB/qqqqr+AYsk1wBeuzO1bS40AQmMtN79H5ycPvBjvKHqhlCHHkkW9VH2vm35N6oCTZkhvYsCVclEogr1eOWbv7LGVqirk2c55bd+HvsnhuH5qPO52G3zSWLh5w+5a09SGLTYDaG/VfbvgBbhPLyasinlqNmcGVRAvFluYy8Bg387yHum53fDOpO9+gBNftxFP5jETetQVDHksSurM7+/ndWXyuyC6S4T72sFX5Iwnf59g1CsAA==",
      "pip/13": "/oRMC7/BO6FNEG6Qfairt01yE8XbrLiiuuwVCISxB/qqqqr+AAUcNAB/H6H8GPZFxhX9fPpvVrgeMMiAMpcx62Zcdedi1t/PmrmQEzhzmoVQeq+QDO3WrDAU9t1A0pSdOwabNGkBAC13Wmlvxf2Yb+9tkUlhARgCaTdaJvmJdQJk7i+HtlSmpISoA6DrdTWfIf2OUHSD8mGN7pn+runhK8a+BPmKDwH0/oB8mcBE/7TOBOvQWkGHMRuoPAlv9devKWK667xay/kFmI5BWv5vynQ+AA==",
      "pip/21": "/sAIC7/BCoJNEG6BbCirt01208XbrriiuuwVCISxB/qqqqr+AAUcNAB/H6H8GLJFxhX9T/pvVrgfsMiAMpdx6+ZcdcdqFt/PmvvQEzhzmaVQeq+BDO3WrBA29t1Aw5WdOwabvCkBACt1GmluRPyIb+8tkUlhAXgCaTdaB/mJdQIg7i+HtnSmpISoAqDrdTWbYf0OUHajdiGN7pnazunhK8e+JPmKHwH0/oB8u8BE/7XPBevQVokHcRusHAlv9dauOWK667xay/kFmI5BWv5vynQ+AA==",
      "pip/22": "/oAMC7/BO5NNEG6Ifairt0G2k8XbrpiiuuwVCISxB/qqqqr+AAUcNAB/H6H8GPJFxhX9TPpvVrgHMMiAMpOx6+Zcd8ciVt/PmtvQEzhzi4VQeq+RHO3WrBA29t1Awh0dOwaXOKkBACM1OmluyOyIb+8tkUlhAVkCaTdaJ/mJdQJk7i+HtnSmpISoEiDrdTWXIXWOUHajsqGN7pnarsnhK8WOBPmKHwH0/oBeu8BE/7xfBevQVkHHcRusXAlv9davOWK667xay/kFmI5BWv5vynQ+AA==",
      "pip/23": "/oQIC7/BKrFNEG6BZCirt0l2U8XbrpiCuuwVCISxB/qqqqr+AAUcNAB/H6H8GLZFxhX9TfpvVrgGsMiAMpOx62Zcd+dult/Pmp3wEzhzm4VQeq+RDO3WrBI09t1Awo2dOwaffCkBASt1WmlvTOyYb+9rkUlhARsCaTdaB/mJdQJg7i+HtkSmpISoCiDrdTWf4XUOUHaDcqGN7pn+7unhK/auBPmKDgH0/oBem8BE/7THBevQVglHcRusPglv9davOWK667xay/kFmI5BWv5vynQ+AA==",
      "pip/31": "/sRMC7/BK6JNEG6YdCirt0U608XbrLqiuuwVCISxB/qqqqr+AAUcNAB/H6H8GPZFxhX9bvpvVrgfsMiAMpcxY2Zcdefq1t/PmpmwEzhzq5VQeq+QHO3WrBI29t1A252dOwaTsGkBAClRGmluSf2Ib++vkUlhAXkCaTdaJ/mJdQJk7i+HtmSmpISoAqDrdTWfYXUOUHaDeuGN7pncjunhK+SuJPmKHxH0/oBcmcBE/7RHBevQVsHHMRuoGilv9davOWK667xay/kFmI5BWv5vynQ+AA==",
      "pip/32": "/jKTZj/BeT110G6YQTrrt1WLVNXbrb4w8uwShrxRB/qqqqr+AYsk1wBeuzO1bSo0AQmMpN79H5yEvvBjvKUqDtCHHGmadVH2viv5N6oCfqkhvYsSRclEoirVeOWbt6PGVqin12c55LNYHvsnAvH5qPM92G3zSWDh5w+5ak9SGLSYDaG/VfbvgBbhNTyasinhaNkcGVZgMFluYy8Hg387yGim53fDO4O9+gBPXtxFP5lFTOtQWDHksSurN5+/ndSW2uyC6S4T72sFX5Iwnf59g1CsAA==",
      "pip/33": "/jaXZj/BaB910G6RWLrrt11LlNXbrb4Q8uwShrxRB/qqqqr+AYsk1wBeuzO1bW40AQmMpd79H5yFPvBjvKUqDlCHHEnWtVH2vm3ZN6oCbqkhvYsSVclEoijXeOWbtzNGVqivk+c55bsYfvsmhvHpqPN72G3zSSLh5w+5Sk9SGLScDaG/VcbvgBbhLTyasinpqNmcGVZA8FluYy8jw187yFuG53fDKoO9+gBPftxFP5HdTOtQWHlksSurVZ+/ndSW2uyC6S4T72sFX5Iwnf59g1CsAA==",
      "pip/111": "/oQIS7/BOJJ9EG6JZTCrt0Xyl8Xbqv7guuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLZM19X9TvxvdrgPs9mgMpOxc35cc6dqUp/Pmvu2czlzqqZgevcBHf3WnjI21t1A85WFOwCr+KUBATV1eGlvzt+pb+9vkElhAVrKaTdYJtMjdQIk+q+HtkSmooSoA6DbdTWXIWWG0HbDsmUN7pm+yOnhO+StJPmOnwD0/oBcmeBE/6TPnOvQVs3LMRusXGtv9dSsCGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/112": "/kBMS7/BVRemUG6ygAZrt0m6F8XbpWob0uwRdxJpB/qqqqr+AD/DWQB2XrknAzJM19X9ccq0Gw7Enm97Xyfxe/5cdCE5fykU/ysNPo9zuJZAekPLcEsN8oTNu2uA4gQFOxY8ndPabK3KVd+2xt+pb+0+/f+6bKoRBIGDJtMjdQJ+lxlc29D9zzJzeqDbdTWUrFPdvcAomxPWgpn+yOngUnB2SU9X8rYv+wB8m+BE/4qEcWsQV3OQUaukeCtv9ddnZdRi6xMBpk8FlIJBWv4wy8LlAA==",
      "pip/113": "/sBMS7/BC7B9EG6RZTCrt006F8Xbqv7guuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLJM19X9f/xvdrgHs9mgMp9x835cc6eikp/PmvmWczlzm7ZAevcAHf3WnhIU1t1A+xyFOwCn8KUBADNXGGluR9+5b+9vkElhAXjKaTdYBtMjdQIg+q+HtmWmooSoE6DbdTWTIWUG0HbjcmUN7pmY6OnhO8adJPmOnxD0/oB+u+BE/7THnOvQXk1LMRuqektv9dS9CGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/121": "/nLXJj/Bag1F0G6JUCLrt1VDENXbq/py8uwRlJxRB/qqqqr+AQcg1wBel521bWo9EMmMhNj9P5yUveFDvKGqHsiHGika8RH2vkn/V6sCf5oRvdODRNlEkArVWOWbn6veVq6fn6s55a98fPsmhdPYqPP92W3zSUMp5w+7a2X4GLTYGSG/VdbvhhbhNDyqsinpKMmUmVYg+N3uYy9lxX872Gil53fHu5K9+gBPXvxFP4nN1etQWD3osSuvcd2/ndaV6+yC6DeT72sFU54wnf5571CsAA==",
      "pip/122": "/jaTJj/Baj5F0G6J2KLrt1kLkNXbqdhS8uwRlJxRB/qqqqr+AQcg1wBel521bW49EMmMltj9P5yEveFDvKXqFkiHGAmSsRH2vi+fd6sCbaoxvdOSRNlEkAr1WOWbjjpeVq6Tl2s55aEYPPsnjdPYqPN/2W3zSQEp5w+7a2X4GLTYGSG/VfTvhhbhLTyqsinh6EkUmVYAvB3uYy8lxX872Eql53fHu5K9+gBvXPxFP5FdVetQVDVosSuvVZ2/ndeF6+yC6DeT72sFU54wnf5571CsAA==",
      "pip/123": "/jaTJj/BWS9F0G6RUCLrt12LkNXbq/py8uwRlJxRB/qqqqr+AQcg1wBel521bW49EMmMtdj9P5ycveFDvK1qnsiHGinSMRH2vkvfV6sCTooxvdOCRNlEkCr3WOWblyLeVq6Tl6s55KleHPsnDNPIqPP92W3zSWEp5w+7S2X4GLTcGSG/VffvhhbhJDyqsintKMkUmVYAON3uYy9D5X872EqV53fHu4K9+gBtfPxFP5nF1etQUL1osSupV/2/ndaE6+yC6DeT72sFU54wnf5571CsAA==",
      "pip/131": "/sAIS7/BGKF9EG6JbTCrt0HyF8Xbqt7AuuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLJM19X9TPxvdrgWs9mgMpdxc/5ccYdu0p/Pmp2WczlzqIZgevcRHf3WnjA01t1A8o2FOwCvOKUBADV1OGluxs+5b+8pkElhATnKaTdYJtMjdQJk+q+HtnSmooSoCyDbdTWToe2G0HbjtuUN7pma6OnhO9W9BPmOjgD0/oB+ueBE/6XHnOvQVk2LMRusfmtv9dStCGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/132": "/oRMS7/BGJJ9EG6J5bCrt026l8XbqPzguuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLZM19X9XvxvdrgGs9mgMpMxe35cc6fmkp/Pmvv2UzlzurZAevcAHf3WnjAU1t1A4xwFOwCjMGUBADsReGlvzs+5b++rkElhAXvKaTdYJtMjdQJk+q+HtlamooSoEiDbdTWbYW0G0HbD8iUN7pna6OnhO/e9BPmOjgD0/oBeu+BE/71XHOvQWkULMRusWitv9dW9CGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/133": "/oRMS7/BK4N9EG6RbTCrt0k6l8Xbqt7AuuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLZM19X9ffxvdrges9mgMpux8/5ccYemEp/Pmp+2czlzmZZAevcQHf3WnhAW1t1A+gSFOwCjMKUBATNXWGlvT8+pb+8pkElhARvKaTdYBtMjdQJg+q+HtlWmooSoGyDbdTWXoe0G0HbDduUN7pm8yOnhO/eNBPmOjhD0/oBcm+BE/7XPnOvQXs0LMRuqWEtv9dS8CGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/211": "/jKXJj/BSgxF0G6RWCLrt12HENXbqfpS8uwRlJxRB/qqqqr+AQcg1wBel521bWo9EMmMttj9P5yUveFDvKHqHsiHGile8RH2vk2fV6sCbLoRvdOSVNlEkCj1WOWbjjpeVq6XU2s55KE+XPsmgNLYqPP72W3zSWEp5w+7amX4GLSYGSG/VcbvhhbhLTyqsinlqMmUmVQgvJ3uYy9l5V872FqFx3fHupK9+gBPXPxFP4BU1OtQVL3o8SurM92/ndeU++yC6DeT72sFU54wnf5571CsAA==",
      "pip/212": "/nbTJj/BSj9F0G6R0KLrt1HPkNXbq9hy8uwRlJxRB/qqqqr+AQcg1wBel521bW49EMmMpNj9P5yEveFDvKWqFkiHGAnWsRH2viv/d6sCfooxvdODVNlEkCjVWOWbn6veVq6bW6s55K9aHPsniNLYqPN52W3zSSMp5w+7amX4GLSYGSG/VeTvhhbhNDyqsintaEkUmVQA+F3uYy8l5V872HiFx3fHupK9+gBvXvxFP5jEVOtQWLVo8SurF52/ndaE++yC6DeT72sFU54wnf5571CsAA==",
      "pip/213": "/kAIS7/BdxamUG67EQZrt0k+V8XbpWgb0uwRdxJpB/qqqqr+AD/DWQB2XrknA3JM19X9Y8q0Gw7EHm97Xyvx835cdAF1vykU/2stHo9zmrZAekPacEsN8obvu2uA6wWFOxY41VPabKOOdd+2zs65b+26/f+6bMkRBIGDJ9MjdQJ+lxlc28P9zzJzeiDbdTWYrFtdvcIonxPWgpmYqOngUkBWSU9X86Yv+wBcueBE/4IV8GsQX7NQEaumeEtv9ddmddRi6xMBpk8FlIJBWv4wy8LlAA==",
      "pip/221": "/qfGcz/BVquekG6pjr6Lt164ryXbrsYjMuwS+SqJB/qqqqr+AbH7ugBrUIHEr9TC7zZzcsSM+ID3EFeY0RB/S53STY/N3KcveXHukLb5gWXuQs/zg8U1fJ4uNVNO2ueLA/gAul3ig7UPu+dR4z0nVw+KHnGCjvLyirlgHzCtTeGGdJdkOFqeQQqQ4gNVTdYYL11lXkrrFas1Dnow0Cpuse5uisG2fY7M/QBSowPG/7W1E+swScPzkZuuJojvzdFOllpa6yviKHcFrGHPYv4IKEzdgA==",
      "pip/222": "/jbXJj/Bey5F0G6YwSLrt10P0NXbq/hy8uwRlJxRB/qqqqr+AQcg1wBel521bS49EMmMp9j9P5ycPeFDvKFqFkiHGgme8RH2vgv/d6sCbKoxvdOTRNlEkCjVWOWbniNeVq6X3ys55KcaPPsnBMLYqPN52W3zSQIp5w+7SmX4GLTcGSG/VeTvhhbhJLyqsinhKMGUmVQAPN3uYy8lhX872Hq153fHupK9+gBNXvxFP5FUVOtQWH2o8SurV52/ndaF++yC6DeT72sFU54wnf5571CsAA==",
      "pip/223": "/oAMS7/BK7F9EG6JbTCrt0X+F8XbqP7AuuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLJM19X9TfxvdrgHs9mgMp8x835cc6fmkp/Pmv32czlziJZAevcRDf3WnjA01t1A6o0FOwCvPGUBAT0VOGluQt65b+9pkElhAVrKaTdYB9MjdQJg+q+HtnWmooSoCqDbdTWfoWUG0HTjNiUN7pmYyMnhO/S9BPmOnhD0/oB+ueBE/71enevQUs1LcRuuOEtv9dW8GGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/231": "/naXJj/Baj9F0G6RUCLrt1mHkNXbqdpy8uwRlJxRB/qqqqr+AQcg1wBel521bW49EMmMtNj9P5yNveFDvKUqHkiHGAlacRH2viu/V6sCbpoRvdOCVNlEkCr3WOWbjyJeVq6Tk2s55aE+HPsniMLIqPO92W3zSQIp5w+7amX4GLTYGSG/VfbvhhbhJbyqsinhKEGUmVQAuB3uYy9BxV872GuV53fHq5K9+gBtfPxFP4Fc1OtQVD2o8SurEd2/ndeV++yC6DeT72sFU54wnf5571CsAA==",
      "pip/232": "/jLTJj/BagxF0G6R2KLrt1XPENXbq/hS8uwRlJxRB/qqqqr+AQcg1wBel521bWo9EMmMptj9P5ydveFDvKFqFsiHGinSMRH2vk3fd6sCfKoxvdOTVNlEkCrXWOWbnrPeVq6fm6s55a9aXPsmgMLIqPM/2W3zSUAp5w+7amX4GLTYGSG/VdTvhhbhPLyqsinp6MEUmVQg/N3uYy8BxV872EmV53fHq5K9+gBNfvxFP5nMVOtQWDUo8SurNZ2/ndaF++yC6DeT72sFU54wnf5571CsAA==",
      "pip/233": "/oQIS7/BOpN9EG6AdLCrt00+18XbqP7guuwWGqSxB/qqqqr+AIkYNAB/Mw/8GPZM19X9TPxvdrgGM9mgMp8x8/5cc4eqUp/PmrvWczlzmJZAevcRHf3WnjI21t1A6h2FOwCneOUBADVVWGlvxt6pb+8vkElhARjKaTdYJ9MjdQJk+q+HtkWmooSoEqDbdTWXYWWG0HTD9iUN7pm8iOnhO8edBPmOjxD0/oB+meBE/7XGnevQUoXLcRuuWktv9dW8GGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/311": "/oAIS7/BCKJ9EG6BZLCrt0m618XbqtzAuuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLJM19X9XvxvdrgXM9mgMpdx+/5ccYfm0p/Pmr22czlzmZZgevcRDf3WnhIW1t1A+4SFOwCnvKUBADFTeGlvSs+pb+/rkElhAVjKaTdYJ9MjdQJk+q+HtkSmooSoCiDbdTWT4WUG0HTjPmUN7pm4yOnhO/etJPmOnhD0/oBeueBE/6VOnevQWs3LMRusWEtv9dWtGGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/312": "/nKXJj/Bax9F0G6IyKLrt1mDkNXbqdpy8uwRlJxRB/qqqqr+AQcg1wBel521bSo9EMmMhdj9P5yEveFDvKXqnsiHGClWcRH2vkmfd6sCTLoxvdOSRNlEkCrVWOWbh6PeVq6TV+s55K1+HPsnhdPYqPP72W3zSSIp5w+7SmX4GLTcGSG/VfTvhhbhNDyqsinpaMEUmVQg9J3uYy8jpV872FuVx3fHuoK9+gBPfPxFP5lMVOtQWP2osSuvEb2/ndaF++yC6DeT72sFU54wnf5571CsAA==",
      "pip/313": "/sRMS7/BO4B9EG6ZZLCrt0FyV8XbqtzAuuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLZM19X9b/xvdrgfM9mgMpuxe/5ccYcuEp/Pmr+WczlzqIZAevcQDf3WnjI01t1A8w2FOwCrtKUBATdxGGluw8+5b+/rkElhAXrKaTdYB9MjdQJg+q+HtmWmooSoGiDbdTWX4WWG0HTD/mUN7pme6OnhO9WdJPmOngD0/oB8m+BE/7VGnevQUk1LMRuqfmtv9dW8GGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/321": "/kAMS7/BVAWmUG6zGIZrt0V6l8Xbp0ob0uwRdxJpB/qqqqr+AD/DWQB2XrknA3JM19X9cMq0Gw7Unm97XyOx+/5cdiF1/ykU/yttHo9zi7ZgekPacEsN8qTNu2uA+gwFOxYwVZPaba/INd+3xt+pb+04/f+6bMsRBIGDB9MjdQJ6lxlc2/L9zzJzeqDbdTWU7FtdvcIol1PWgpm4qMngUkNGaU9X86Yv+wB8ueBE/5oF8GsQV7PQUaukGEtv9dd3ddRi6xMBpk8FlIJBWv4wy8LlAA==",
      "pip/322": "/gRIS7/BVDamUG6zkAZrt0kyF8XbpWg70uwRdxJpB/qqqqr+AD/DWQB2XrknA3ZM19X9Ysq0Gw7Enm97Xyfx835cdAH9vykU/00NPo9zmYZAekPLcEsN8qTtu2uA652FOxY8XVPabaGsdd+2zt+pb+26/f+6bIkRBIGDB9MjdQJ6lxlc29D9zzJzY6DbdTWcLNvdvcII05PWgpn4qMngUmFGaU9X86Yv+wBcu+BE/4KVcGsQW7tQUaukPAtv9dZnddRi6xMBpk8FlIJBWv4wy8LlAA==",
      "pip/323": "/oRIS7/BCpF9EG6QdTCrt02yF8XbqvzAuuwWGqSxB/qqqqr+AIkYNAB/Mw/8GPZM19X9bPxvdrgHs9mgMp9xe/5cc4dmUp/Pmp+WczlzuqZAevcAHf3WnjI01t1A8oUFOwCnMCUBAT8xOGluT9+5b+/rkElhAVvKaTdYJ9MjdQIk+q+HtmWmooSoCqDbdTWboe0G0HTDOuUN7pmeiMnhO9etBPmOngD0/oBem+BE/7zWnevQUoWLMRuqPmtv9dW9GGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/331": "/sQIS7/BKJF9EG6BbLCrt026V8XbqvzguuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLZM19X9XPxvdrgOM9mgMpOx+35cc6fiUp/PmtuWczlzm7ZgevcBDf3WnhAU1t1A+pyFOwCjfKUBATFTOGluQt+5b++tkElhATvKaTdYJ9MjdQIk+q+HtnSmooSoAqDbdTWXYe0G0HTDOuUN7pmc6OnhO8a9BPmOjxD0/oB8meBE/6RGnevQWk2LMRusektv9dWsGGK66qXay/kFlIJBWv5rpnQ+AA==",
      "pip/332": "/jaXJj/BSyxF0G6IwKLrt12DENXbqfpS8uwRlJxRB/qqqqr+AQcg1wBel521bS49EMmMh9j9P5ydveFDvKEqnkiHGglS8RH2vi+/d6sCTpoxvdOCRNlEkCjXWOWbhrveVq6Xl+s55a1+XPsmjcPIqPO92W3zSUEp5w+7SmX4GLScGSG/VcTvhhbhPLyqsint6EkUmVQA8B3uYy8HhV872GqF53fHq4K9+gBtXPxFP5hEVOtQWH3osSuvM72/ndaE++yC6DeT72sFU54wnf5571CsAA==",
      "pip/333": "/oBMS7/BG7N9EG6ZbLCrt0Vy18XbqvzguuwWGqSxB/qqqqr+AIkYNAB/Mw/8GLJM19X9bfxvdrgGM9mgMp9xe35cc6cqkp/Pmtm2czlzqqZAevcADf3WnjA21t1A8hWFOwCvdKUBADdxWGlvy9+pb++tkElhARnKaTdYB9MjdQIg+q+HtlWmooSoEqDbdTWTYe2G0HTj+uUN7pm6yOnhO+SNBPmOjwD0/oBeu+BE/7ROnevQUs0LMRuqXGtv9dW9GGK66qXay/kFlIJBWv5rpnQ+AA=="
  };
  const size = 41, quiet = 4, scale = 8;
  window.renderStoryQR = (canvas, url) => {
    // Setting dimensions also clears any previous picture, even for invalid links.
    canvas.width = canvas.height = (size + 2 * quiet) * scale;
    if (typeof url !== 'string' || !url.startsWith(prefix)) return false;
    const key = url.slice(prefix.length);
    if (!Object.prototype.hasOwnProperty.call(grids, key)) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const bytes = atob(grids[key]);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let i = 0; i < size * size; ++i) {
      if (bytes.charCodeAt(i >> 3) & (128 >> (i & 7))) {
        const x = i % size, y = Math.floor(i / size);
        ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }
    return true;
  };
})();
