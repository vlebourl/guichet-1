import type { RoomId } from '../core/types';
import { CONTENT } from '../i18n/content';
import { Ink, MONO, SANS, makeCanvas, type Ctx, type Palette } from './ink';

/**
 * The fourteen services. Each is drawn in a 100 x 100 box: art between y 6 and 70, name around y 86,
 * door in the bottom wall. `still` is cached (three shaky variants), `live` is the small animated detail.
 */
type Still = (k: Ink, p: Palette, fr: boolean) => void;
type Live = (c: Ctx, p: Palette, t: number, hit: number, fr: boolean) => void;

const TAU = Math.PI * 2;
const seg = (c: Ctx, ...p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const disc = (c: Ctx, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };

const STILL: Record<RoomId, Still> = {
  guichet(k, p) {
    k.rect(15, 11, 62, 41, p.room);
    k.oval(37, 28, 7.5, 8.5, p.paper);
    k.path([22, 51, 24, 42, 32, 38, 42, 38, 50, 42, 52, 51]).done(p.ink);
    k.c.strokeStyle = p.ink;
    k.path([29.5, 26, 31, 20, 38, 18.5, 44, 21, 44.5, 26]).done(p.ink, 0.6);
    k.oval(63, 30, 8.5, 8.5, p.paper);
    for (const [x, y] of [[63, 30], [59.5, 27], [66.5, 27], [59.5, 33], [66.5, 33]]) k.oval(x, y, 0.7, 0.7, p.ink, 0.6);
    k.path([20, 16, 27, 14]).done(null, 0.6).path([20, 22, 24, 20]).done(null, 0.6);
    k.rect(8, 52, 84, 6, p.paper);
    k.rect(12, 58, 76, 12, p.floor).hatch(12, 58, 76, 12, 6, 0.6);
    k.rect(40, 48.5, 14, 3.5, p.ink, 0.5);
  },
  attente(k, p) {
    for (const x of [10, 31, 52]) {
      k.path([x, 30, x + 2, 50, x + 17, 50, x + 17, 70]).done(null, 1.25);
      k.path([x + 2, 50, x + 1, 70]).done(null, 1.1);
      k.rect(x + 1.5, 47, 15.5, 4, p.ink, 0.5);
      k.rect(x - 1, 27, 4, 18, p.paper, 0.9);
    }
    k.poly([75, 57, 93, 57, 90, 70, 78, 70], p.ink);
    k.curve([84, 56, 83, 45, 78, 38, 72, 42, 71, 49], 1).curve([84, 52, 87, 42, 92, 41, 95, 49], 1).curve([84, 56, 85, 40, 83, 32], 1);
    k.poly([71, 49, 68, 54, 73, 53], p.paper, 0.8).poly([95, 49, 92, 54, 97, 53], p.paper, 0.8);
    k.line(37, 6, 37, 13);
  },
  photocopieuse(k, p) {
    k.rect(16, 34, 56, 36, p.paper);
    k.poly([17, 33, 71, 33, 66, 15, 24, 13], p.room);
    k.poly([22, 30, 66, 30, 62.5, 18, 27, 17], p.floor, 0.6);
    k.path([16, 47, 72, 47]).done(null, 0.8).path([16, 58, 72, 58]).done(null, 0.8);
    k.path([38, 52.5, 50, 52.5]).done(null, 1.2).path([38, 64, 50, 64]).done(null, 1.2);
    k.poly([72, 50, 93, 45, 93, 49, 72, 56], p.floor);
    k.hatch(17, 59, 54, 10, 6, 0.45);
    k.rect(20, 37.5, 22, 6, p.ink, 0.5);
  },
  identite(k, p) {
    k.poly([9, 17, 91, 13, 93, 65, 11, 69], p.paper, 1.15);
    k.poly([9, 17, 91, 13, 91.4, 21, 9.4, 25], p.blue, 0.6);
    k.rect(17, 30, 25, 29, p.room);
    k.oval(29.5, 40, 5.6, 6.6, p.paper);
    k.path([19, 58.5, 21, 51, 27, 48, 33, 48, 38, 51, 40, 58.5]).done(p.ink, 0.6);
    k.path([24, 37, 26, 33, 33, 32.5, 35.5, 37]).done(p.ink, 0.7);
    k.path([27.4, 43.6, 31.8, 43.4]).done(null, 0.6);
    k.path([49, 32, 84, 30.3]).done(null, 1.1).path([49, 40, 78, 38.6]).done(null, 0.9).path([49, 47, 82, 45.4]).done(null, 0.9);
    k.text('<<<<<<', 67, 58.5, 11, p.soft, MONO);
  },
  a38(k, p) {
    k.poly([27, 13, 80, 9, 85, 66, 32, 70], p.floor);
    k.poly([19, 14, 70, 17, 66, 71, 15, 68], p.room);
    k.poly([21, 9, 66, 9, 77, 20, 77, 69, 21, 69], p.paper, 1.15);
    k.poly([66, 9, 66, 20, 77, 20], p.floor);
    k.text('A38', 49, 44, 27, p.red, MONO);
    k.path([28, 17, 54, 17]).done(null, 0.9);
    k.path([28, 51, 70, 51]).done(null, 0.7).path([36, 57, 70, 57]).done(null, 0.7).path([36, 63, 60, 63]).done(null, 0.7);
    k.rect(27.5, 55, 4.5, 4, null, 0.6).rect(27.5, 61, 4.5, 4, null, 0.6);
  },
  cafe(k, p) {
    k.oval(46, 66, 36, 4.6, p.floor);
    k.curve([69, 39, 85, 36, 86, 50, 68, 55], 2.6).curve([69, 39, 85, 36, 86, 50, 68, 55], 1.2, p.room);
    k.poly([21, 33, 71, 33, 66, 62, 59, 66, 33, 66, 26, 62], p.paper, 1.15);
    k.oval(46, 33.5, 25, 5.4, p.room);
    k.oval(46, 34.6, 21, 3.6, p.ink, 0.5);
    k.hatch(56, 41, 9, 21, 5, 0.6);
    k.path([34, 47, 40, 47, 40, 53, 34, 53], true).done(p.red, 0.6);
  },
  archives(k, p) {
    k.rect(9, 7, 82, 63, p.floor, 1.2);
    const w = [7, 9, 6, 8, 10, 7, 8, 6, 9], shelf = [27, 48, 69];
    shelf.forEach((y, r) => {
      let x = 11.5;
      for (let i = 0; x < 82 - (r === 1 ? 12 : 0); i++) {
        const b = w[(i * 2 + r * 4) % 9], h = 14 + ((i * 5 + r * 3) % 4), m = (i + r * 2) % 4;
        k.rect(x, y - h, b, h, m === 1 ? p.ink : m === 3 ? p.blueSoft : p.paper, 0.75);
        k.rect(x + b / 2 - 1.3, y - h + 3.5, 2.6, 4, m === 1 ? p.paper : p.room, 0.4);
        x += b + 0.4;
      }
      k.path([9, y, 91, y]).done(null, 1.15);
    });
    k.poly([75, 48, 86, 36, 89, 38, 79, 48], p.paper, 0.75);
  },
  reclamations(k, p) {
    k.poly([26, 46, 74, 46, 70, 70, 30, 70], p.room);
    k.poly([18, 37, 82, 37, 80, 46, 20, 46], p.ink);
    k.path([28, 41, 72, 41]).done(null, 1.1, p.room);
    k.oval(76, 41.5, 1.2, 1.2, p.red, 0.6, p.red);
  },
  ferme(k, p) {
    k.rect(11, 8, 78, 62, p.floor, 1.2);
    k.rect(11, 8, 78, 8, p.ink, 0.6);
    for (let y = 21; y < 68; y += 5.5) k.path([12, y, 88, y]).done(null, 0.65);
    k.hatch(70, 17, 18, 52, 5, 0.45);
    k.rect(44, 63, 12, 7, p.paper, 0.9);
    k.curve([46.5, 63, 47, 57.5, 53, 57.5, 53.5, 63], 1);
  },
  tube(k, p) {
    const a = [20, 66, 20, 36, 24, 24, 37, 19, 50, 26, 50, 48, 56, 57, 68, 57, 78, 48, 78, 13];
    k.curve(a, 9.4, p.ink); k.curve(a, 7.2, p.paper);
    for (const [x, y] of [[20, 52], [50, 36], [78, 34]]) k.rect(x - 7.5, y - 2, 15, 4, p.ink, 0.5);
    k.poly([11, 63, 29, 63, 31, 70, 9, 70], p.ink);
    k.poly([67, 8, 89, 8, 87, 15, 69, 15], p.ink);
    k.path([15.5, 48, 15.5, 38]).done(null, 0.5, p.soft).path([73.5, 28, 73.5, 18]).done(null, 0.5, p.soft);
  },
  commission(k, p) {
    k.path([18, 56, 22, 70]).done(null, 1.3).path([82, 56, 78, 70]).done(null, 1.3);
    k.oval(50, 53, 42, 11.5, p.paper, 1.2);
    k.poly([28, 50, 37, 49, 38, 54, 28, 55], p.room, 0.6).poly([60, 51, 70, 50, 71, 56, 60, 56], p.room, 0.6).poly([45, 55, 54, 55, 54, 60, 44, 60], p.room, 0.6);
    k.rect(34, 5, 32, 13, p.room, 0.8);
  },
  derogation(k, p) {
    k.poly([24, 14, 76, 14, 76, 62, 24, 62], p.paper);
    k.rect(18, 8, 64, 8, p.room).rect(18, 60, 64, 8, p.room);
    k.oval(18, 12, 2.6, 4, p.ink, 0.6).oval(82, 12, 2.6, 4, p.ink, 0.6).oval(18, 64, 2.6, 4, p.ink, 0.6).oval(82, 64, 2.6, 4, p.ink, 0.6);
    k.text('§', 41, 42, 29, p.ink, MONO);
    k.path([54, 26, 70, 26]).done(null, 0.8).path([54, 32, 68, 32]).done(null, 0.8);
    k.path([30, 50, 48, 50]).done(null, 0.8);
  },
  plante(k, p) {
    k.poly([33, 52, 67, 52, 62, 70, 38, 70], p.paper, 1.15);
    k.rect(31, 48, 38, 6, p.paper).hatch(52, 54, 11, 15, 5, 0.55);
  },
  temps(k, p) {
    k.rect(24, 6, 52, 6, p.ink, 0.7).rect(24, 65, 52, 6, p.ink, 0.7);
    k.curve([30, 13, 32, 26, 47, 37, 47, 41, 32, 51, 30, 65], 1.15).curve([70, 13, 68, 26, 53, 37, 53, 41, 68, 51, 70, 65], 1.15);
    k.path([22, 12, 22, 65]).done(null, 1).path([78, 12, 78, 65]).done(null, 1);
  },
};

const LIVE: Record<RoomId, Live> = {
  // The stamp bangs on the counter, all day long.
  guichet(c, p, t, hit) {
    const u = (t * 0.9) % 1, y = Math.max(hit, u < 0.12 ? u / 0.12 : u < 0.4 ? 1 - (u - 0.12) / 0.28 : 0) * 9;
    c.fillStyle = p.red; c.fillRect(78, 41 + y - 0.5, 11, 2.5);
    c.fillStyle = p.ink; c.fillRect(78, 37 + y, 11, 3.6); c.fillRect(82, 31 + y, 3, 7); disc(c, 83.5, 29.5 + y, 3.1); c.fill();
  },
  attente(c, p, t) {
    const a = t * 5;
    for (let i = 0; i < 3; i++) {
      const x = Math.cos(a + (i * TAU) / 3) * 23, y = Math.sin(a + (i * TAU) / 3) * 2.6;
      c.lineWidth *= 1.5; seg(c, 37, 14, 37 + x, 14 + y); c.lineWidth /= 1.5;
    }
    disc(c, 37, 14, 2.6); c.fillStyle = p.ink; c.fill();
    const u = (t * 0.22) % 1;
    if (u < 0.5) { const f = u * 2, x = 72 + Math.sin(f * 9) * 3, y = 50 + f * 18; c.beginPath(); c.ellipse(x, y, 2.6, 1.2, Math.sin(f * 9), 0, TAU); c.fill(); }
  },
  photocopieuse(c, p, t, hit) {
    const u = (t * 0.55) % 1;
    if (u < 0.6) { const f = u / 0.6, x = 22 + f * 42; c.strokeStyle = p.blue; c.lineWidth *= 2.4; seg(c, x + 1.5, 30, x, 19); c.lineWidth /= 2.4; }
    const out = Math.max(0, (u - 0.5) / 0.5) * 17;
    if (out > 1) { c.fillStyle = p.paper; c.strokeStyle = p.ink; c.beginPath(); c.moveTo(72, 49.5); c.lineTo(73 + out, 49.5 - out * 0.25); c.lineTo(73 + out, 52.5 - out * 0.25); c.lineTo(72, 54); c.closePath(); c.fill(); c.stroke(); }
    disc(c, 64, 40.5, 3); c.fillStyle = hit > 0.1 || Math.floor(t * 3.3) % 2 ? p.red : p.floor; c.strokeStyle = p.ink; c.fill(); c.stroke();
    disc(c, 54, 40.5, 1.8); c.fillStyle = p.blueSoft; c.fill();
  },
  identite(c, p, t) {
    const y = 31 + (0.5 + 0.5 * Math.sin(t * 2.1)) * 27;
    c.strokeStyle = p.red; c.lineWidth *= 1.2; seg(c, 14, y, 45, y);
  },
  // Which form for the form? Nobody knows.
  a38(c, p, t) {
    for (let i = 0; i < 2; i++) {
      const u = (t * 0.35 + i * 0.5) % 1;
      c.globalAlpha = Math.min(1, u * 6, (1 - u) * 3); c.fillStyle = p.ink; c.font = `700 ${11 + i * 3}px ${MONO}`; c.textAlign = 'center';
      c.fillText('?', (i ? 89 : 10) + Math.sin(u * 7 + i) * 2, 40 - u * 24);
    }
    c.globalAlpha = 1;
  },
  cafe(c, p, t) {
    c.strokeStyle = p.soft; c.lineWidth *= 1.3;
    for (let i = 0; i < 3; i++) {
      const x = 34 + i * 12, o = t * 2.4 + i * 1.7;
      c.beginPath(); c.moveTo(x, 26);
      for (let y = 1; y <= 5; y++) c.lineTo(x + Math.sin(o + y * 0.95) * (1 + y * 0.55), 26 - y * 3.8);
      c.stroke();
    }
  },
  archives(c, p, t, hit) {
    const u = (t * 0.31) % 1, d = Math.max(hit, Math.sin(Math.min(1, u * 2.5) * Math.PI)) * 7;
    c.fillStyle = p.red; c.strokeStyle = p.ink; c.fillRect(30, 13 - d * 0.75, 8.5, 14); c.strokeRect(30, 13 - d * 0.75, 8.5, 14);
    // A mouse lives on the second shelf.
    const m = (t * 0.12) % 1, x = 64 + Math.abs(Math.sin(m * TAU)) * 10;
    c.fillStyle = p.ink; c.beginPath(); c.ellipse(x, 45.6, 3.6, 2.2, 0, 0, TAU); c.fill(); disc(c, x + 2.6, 43.4, 1.3); c.fill();
    c.lineWidth *= 0.7; seg(c, x - 3, 46.5, x - 8, 45 + Math.sin(t * 6));
  },
  // The complaint goes straight into the shredder.
  reclamations(c, p, t) {
    const u = (t * 0.42) % 1, y = 6 + u * 34;
    c.save(); c.beginPath(); c.rect(20, 0, 60, 37.5); c.clip();
    c.fillStyle = p.paper; c.strokeStyle = p.ink; c.fillRect(35, y - 2, 30, 34); c.strokeRect(35, y - 2, 30, 34);
    c.fillStyle = p.red; c.font = `700 24px ${MONO}`; c.textAlign = 'center'; c.fillText('!', 50, y + 19);
    c.lineWidth *= 0.7; seg(c, 40, y + 25, 60, y + 25);
    c.restore();
    c.lineWidth *= 0.8; c.strokeStyle = p.ink;
    for (let i = 0; i < 8; i++) { const x = 34 + i * 4.5, w = Math.sin(t * 9 + i * 2) * 1.3; c.beginPath(); c.moveTo(x, 47); c.quadraticCurveTo(x + w, 54, x - w, 58 + (i % 3) * 3); c.stroke(); }
  },
  ferme(c, p, t, hit, fr) {
    c.save(); c.translate(50, 17); c.rotate(Math.sin(t * 1.7) * 0.05 + hit * 0.16 * Math.sin(t * 30));
    seg(c, -22, 12, 0, 0, 22, 12);
    c.fillStyle = p.paper; c.strokeStyle = p.red; c.lineWidth *= 1.4; c.fillRect(-32, 12, 64, 20); c.strokeRect(-32, 12, 64, 20);
    c.fillStyle = p.red; c.font = `700 17px ${SANS}`; c.textAlign = 'center'; c.fillText(fr ? 'FERMÉ' : 'CLOSED', 0, 28);
    c.restore();
  },
  tube(c, p, t) {
    const pts = TUBE, u = ((t * 0.5) % 1) * 1.25 * (pts.length / 2 - 1), i = Math.floor(u);
    if (i >= pts.length / 2 - 1) return;
    const f = u - i, x = pts[i * 2] + (pts[i * 2 + 2] - pts[i * 2]) * f, y = pts[i * 2 + 1] + (pts[i * 2 + 3] - pts[i * 2 + 1]) * f;
    c.save(); c.translate(x, y); c.rotate(Math.atan2(pts[i * 2 + 3] - pts[i * 2 + 1], pts[i * 2 + 2] - pts[i * 2]));
    c.fillStyle = p.red; c.fillRect(-6, -3.2, 12, 6.4); c.fillStyle = p.ink; c.fillRect(-6, -3.2, 2.4, 6.4); c.fillRect(3.6, -3.2, 2.4, 6.4);
    c.restore();
  },
  commission(c, p, t) {
    for (let i = 0; i < 5; i++) {
      const nod = Math.max(0, Math.sin(t * 2.2 + i * 1.9)) * 2.4, x = 16 + i * 17, y = 32 - Math.sin((i / 4) * Math.PI) * 5 + nod;
      c.fillStyle = p.ink; c.beginPath(); c.ellipse(x, y + 12, 7, 6, 0, Math.PI, TAU); c.fill();
      disc(c, x, y, 4.8); c.fillStyle = i % 2 ? p.room : p.ink; c.fill(); c.stroke();
    }
    c.fillStyle = p.ink;
    const n = Math.floor(t * 2) % 4;
    for (let i = 0; i < n; i++) { disc(c, 42 + i * 8, 11.5, 1.8); c.fill(); }
  },
  derogation(c, p, t, hit) {
    const s = 1 + 0.06 * Math.sin(t * 3) + hit * 0.25;
    c.save(); c.translate(65, 50); c.scale(s, s);
    c.fillStyle = p.red; c.beginPath(); c.moveTo(-5, 6); c.lineTo(-8, 19); c.lineTo(-2, 15); c.lineTo(0, 8); c.lineTo(3, 15); c.lineTo(8, 19); c.lineTo(5, 6); c.fill();
    c.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = i % 2 ? 8.4 : 10.4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.fill(); disc(c, 0, 0, 5.2); c.strokeStyle = p.paper; c.stroke();
    c.restore();
    c.strokeStyle = p.red;
    for (let i = 0; i < 6; i++) { const a = t * 0.6 + (i / 6) * TAU, r = 14 + Math.sin(t * 4 + i) * 1.4; seg(c, 65 + Math.cos(a) * r, 50 + Math.sin(a) * r, 65 + Math.cos(a) * (r + 3), 50 + Math.sin(a) * (r + 3)); }
  },
  plante(c, p, t) {
    for (let i = 0; i < 9; i++) {
      const o = i < 5 ? (i - 2) * 0.62 : (i - 6.5) * 0.58, len = i < 5 ? 37 - Math.abs(i - 2) * 3 : 27;
      const a = o + Math.sin(t * 1.4 + i) * 0.055;
      c.save(); c.translate(50, 49); c.rotate(a);
      c.fillStyle = i % 3 === 1 ? p.ink : i % 3 === 2 ? p.floor : p.room; c.strokeStyle = p.ink;
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-11, -len * 0.45, -7, -len * 0.8, 0, -len); c.bezierCurveTo(7, -len * 0.8, 11, -len * 0.45, 0, 0); c.fill(); c.stroke();
      if (i % 3 !== 1) { const w = c.lineWidth; c.lineWidth = w * 0.7; seg(c, 0, -3, 0, -len * 0.8); }
      c.restore();
    }
  },
  temps(c, p, t) {
    const u = (t * 0.09) % 1;
    c.fillStyle = p.red;
    const top = 17 + u * 18, hw = top < 26 ? 18 - (top - 13) * 0.1 : Math.max(2, 17 - (top - 26) * 1.35);
    c.beginPath(); c.moveTo(50 - hw, top); c.quadraticCurveTo(50, top + 3, 50 + hw, top); if (top < 26) c.lineTo(67, 26); c.lineTo(51, 37.5); c.lineTo(49, 37.5); if (top < 26) c.lineTo(33, 26); c.closePath(); c.fill();
    const h = 3 + u * 13;
    c.beginPath(); c.moveTo(32, 64); c.quadraticCurveTo(42, 64 - h * 0.6, 50, 64 - h); c.quadraticCurveTo(58, 64 - h * 0.6, 68, 64); c.closePath(); c.fill();
    c.strokeStyle = p.red; c.setLineDash([2.5, 2]); c.lineDashOffset = -t * 20; seg(c, 50, 38, 50, 63 - h); c.setLineDash([]);
  },
};
const TUBE = [20, 66, 20, 36, 24, 24, 37, 19, 50, 26, 50, 48, 56, 57, 68, 57, 78, 48, 78, 13];

export const BOIL = 3;
/** Extra border around a cached room, as a share of its side (ink overshoot and hatched shadow). */
export const PAD = 0.09;

/** Walls, floor, hatched shadow and door of one room. */
function shell(k: Ink, p: Palette, passive: boolean): void {
  const c = k.c;
  k.hatch(100, 6, 5.5, 98, 4.2, 0.6, p.ink).hatch(6, 100, 99.5, 5.5, 4.2, 0.6, p.ink);
  c.fillStyle = p.paper; c.fillRect(0, 0, 100, 100);
  if (passive) { k.rect(0, 0, 100, 100, null, 1.5); return; }
  k.path([32, 100, 0, 100, 0, 0, 100, 0, 100, 100, 68, 100]).done(null, 1.55);
  // Doorway: threshold and the two jambs.
  c.fillStyle = p.floor; c.fillRect(33, 99, 34, 8);
  k.path([32, 97, 32, 103]).done(null, 1.2).path([68, 97, 68, 103]).done(null, 1.2);
}

export class RoomArt {
  private cache = new Map<string, HTMLCanvasElement[]>();
  constructor(private p: Palette, private R: number, private dpr: number, private lw: number, private fr: boolean, private boil: boolean) {}
  sprites(id: RoomId): HTMLCanvasElement[] {
    let v = this.cache.get(id);
    if (!v) {
      v = [];
      for (let i = 0; i < (this.boil ? BOIL : 1); i++) v.push(this.render(id, i));
      this.cache.set(id, v);
    }
    return v;
  }
  private render(id: RoomId, variant: number): HTMLCanvasElement {
    const s = this.R * (1 + 2 * PAD), [cv, c] = makeCanvas(s * this.dpr, s * this.dpr), u = this.R / 100;
    c.scale(this.dpr * u, this.dpr * u); c.translate(PAD * 100, PAD * 100);
    const lw = this.lw / u, k = new Ink(c, id.length * 97 + id.charCodeAt(1) * 7 + variant * 1013, this.p.ink, lw, 0.42 / u);
    shell(k, this.p, id === 'plante');
    k.wob = 0.3 / u;
    STILL[id](k, this.p, this.fr);
    if (this.R >= 34) {
      const size = Math.max(9.2 / u, 15.5), name = CONTENT[this.fr ? 'fr' : 'en'].rooms[id].short;
      c.font = `600 ${size}px ${SANS}`;
      const w = c.measureText(name).width;
      if (w > 92) c.setTransform(...squeeze(c, 92 / w));
      k.text(name, w > 92 ? 50 * (w / 92) : 50, 90, size, this.p.ink, SANS, 600);
    }
    return cv;
  }
  /** The office before its opening: its shadow alone, no walls, no name. */
  silhouette(id: RoomId, color: string): HTMLCanvasElement {
    const s = this.R * (1 + 2 * PAD), [cv, c] = makeCanvas(s * this.dpr, s * this.dpr), u = this.R / 100;
    c.scale(this.dpr * u, this.dpr * u); c.translate(PAD * 100, PAD * 100);
    STILL[id](new Ink(c, 7, this.p.ink, this.lw / u, 0.3 / u), this.p, this.fr);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height);
    // Just enough of the lines to make one curious.
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.3; c.scale(this.dpr * u, this.dpr * u); c.translate(PAD * 100, PAD * 100);
    STILL[id](new Ink(c, 7, this.p.ink, this.lw / u, 0.3 / u), this.p, this.fr);
    return cv;
  }
  /** Animated detail, in the coordinates of the room whose top-left corner is at x, y. */
  live(c: Ctx, id: RoomId, x: number, y: number, t: number, hit: number): void {
    const u = this.R / 100;
    c.save(); c.translate(x, y); c.scale(u, u);
    c.lineWidth = this.lw / u; c.strokeStyle = this.p.ink; c.fillStyle = this.p.ink; c.lineCap = 'round'; c.lineJoin = 'round';
    LIVE[id](c, this.p, t, hit, this.fr);
    c.restore();
  }
}
function squeeze(c: Ctx, k: number): [number, number, number, number, number, number] {
  const m = c.getTransform();
  return [m.a * k, m.b, m.c, m.d, m.e, m.f];
}
