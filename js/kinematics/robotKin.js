// Giao diện thống nhất FK/IK cho một robot theo cấu hình (config.js → ROBOTS[id]).
// Mọi toạ độ ở Base Frame, đơn vị m / rad: target = {x, y, z, yaw}; z = chiều cao so với mặt làm việc.
import { limitsOf } from './limits.js';
import { scaraFK, scaraIK } from './scaraKin.js';
import { sixDofFK, sixDofIK } from './sixDofKin.js';

const cache = new WeakMap();

/**
 * @param {object} cfg phần tử ROBOTS[id]
 * @returns {{id:string,type:string,dof:number,spec:object,limits:object,reach:number,
 *   fk:(q:number[],out?:object)=>object, ik:(t:object,out?:object,lim?:object|null)=>object,
 *   reachRatio:(t:{x:number,y:number})=>number}}
 */
export function getKin(cfg) {
  let k = cache.get(cfg);
  if (k) return k;
  const limits = limitsOf(cfg);
  const spec = cfg.spec;
  if (cfg.dof === 4) {
    k = {
      id: cfg.id, type: 'scara', dof: 4, spec, limits,
      reach: spec.L1 + spec.L2,
      fk: (q, out) => scaraFK(q, spec, out),
      ik: (t, out, lim = limits) => scaraIK(t, spec, lim, out),
    };
  } else {
    k = {
      id: cfg.id, type: '6dof', dof: 6, spec, limits,
      reach: spec.a2 + spec.d4,
      fk: (q, out) => sixDofFK(q, spec, out),
      ik: (t, out, lim = limits) => sixDofIK(t, spec, lim, out),
    };
  }
  k.reachRatio = (t) => Math.hypot(t.x, t.y) / k.reach;
  cache.set(cfg, k);
  return k;
}
