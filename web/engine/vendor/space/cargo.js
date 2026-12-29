import { rotate } from './dimension.js';
import { Space } from './space.js';
/**
 * A block of identical boxes placed in a bin: `stack.l × stack.h × stack.w` copies of one
 * box, all in the same rotation. `ref` is whatever you use to identify the box type.
 */
export class Cargo extends Space {
    ref;
    rotation;
    stack;
    /** The box size after rotation. */
    unit;
    constructor(ref, size, rotation, position, stack = { l: 1, h: 1, w: 1 }) {
        const unit = rotate(size, rotation);
        super(unit.l * stack.l, unit.h * stack.h, unit.w * stack.w, position.l, position.h, position.w);
        this.ref = ref;
        this.rotation = rotation;
        this.stack = stack;
        this.unit = unit;
    }
    /** Number of boxes in this block. */
    get count() {
        return this.stack.l * this.stack.h * this.stack.w;
    }
}
