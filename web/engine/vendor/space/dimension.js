/**
 * The six ways a box can lie. Each name lists which original side ends up on the
 * length, height and width axis: `whl` puts the original width along the length, keeps
 * the height vertical and puts the original length along the width.
 */
export const ROTATIONS = ['lhw', 'whl', 'wlh', 'hlw', 'hwl', 'lwh'];
/** Rotations that keep the original height vertical ("this side up"). */
export const UPRIGHT_ROTATIONS = ['lhw', 'whl'];
const axis = (d, side) => (side === 'l' ? d.l : side === 'h' ? d.h : d.w);
export function rotate(d, rotation) {
    return { l: axis(d, rotation[0]), h: axis(d, rotation[1]), w: axis(d, rotation[2]) };
}
export function volume(d) {
    return d.l * d.h * d.w;
}
/** Whether `inner` fits inside `outer` without rotating. */
export function fits(outer, inner) {
    return outer.l >= inner.l && outer.h >= inner.h && outer.w >= inner.w;
}
export function subtract(a, b) {
    return { l: a.l - b.l, h: a.h - b.h, w: a.w - b.w };
}
