// src/index.ts
import { v4 as uuidv4 } from "./uuid.mjs";
var PackingAlgorithmType = /* @__PURE__ */ ((PackingAlgorithmType2) => {
  PackingAlgorithmType2["EB_AFIT"] = "EB_AFIT";
  return PackingAlgorithmType2;
})(PackingAlgorithmType || {});
var Item = class {
  constructor(id, dim1, dim2, dim3, quantity) {
    this.id = id;
    this.dim1 = dim1;
    this.dim2 = dim2;
    this.dim3 = dim3;
    this.quantity = quantity;
    this.volume = dim1 * dim2 * dim3;
  }
  volume;
  isPacked = false;
  coordX = 0;
  coordY = 0;
  coordZ = 0;
  packDimX = 0;
  packDimY = 0;
  packDimZ = 0;
};
var Container = class {
  constructor(id, length, width, height) {
    this.id = id;
    this.length = length;
    this.width = width;
    this.height = height;
    this.volume = length * width * height;
  }
  volume;
};
var AlgorithmPackingResult = class {
  constructor(algorithm) {
    this.algorithm = algorithm;
  }
  packedItems = [];
  unpackedItems = [];
  isCompletePacked = false;
  packTimeMilliseconds = 0;
  percentContainerVolumePacked = 0;
  percentItemVolumePacked = 0;
};
var ContainerPackingResult = class {
  constructor(containerId) {
    this.containerId = containerId;
  }
  algorithmPackingResults = [];
};
var Layer = class {
  constructor(layerDim = 0, layerEval = 0) {
    this.layerDim = layerDim;
    this.layerEval = layerEval;
  }
};
var ScrapPad = class {
  cumX = 0;
  cumZ = 0;
  post = null;
  pre = null;
};
var EB_AFIT = class {
  itemsToPack = [];
  itemsPackedInOrder = [];
  layers = [];
  result;
  scrapfirst = new ScrapPad();
  smallestZ = new ScrapPad();
  trash = new ScrapPad();
  evened;
  hundredPercentPacked = false;
  layerDone;
  packing;
  packingBest = false;
  quit = false;
  bboxi = 0;
  bestIteration = 0;
  bestVariant = 0;
  boxi = 0;
  cboxi = 0;
  layerListLen = 0;
  packedItemCount = 0;
  x = 0;
  bbfx = 0;
  bbfy = 0;
  bbfz = 0;
  bboxx = 0;
  bboxy = 0;
  bboxz = 0;
  bfx = 0;
  bfy = 0;
  bfz = 0;
  boxx = 0;
  boxy = 0;
  boxz = 0;
  cboxx = 0;
  cboxy = 0;
  cboxz = 0;
  layerinlayer = 0;
  layerThickness = 0;
  lilz = 0;
  packedVolume = 0;
  packedy = 0;
  prelayer = 0;
  prepackedy = 0;
  preremainpy = 0;
  px = 0;
  py = 0;
  pz = 0;
  remainpy = 0;
  remainpz = 0;
  itemsToPackCount = 0;
  totalItemVolume = 0;
  totalContainerVolume = 0;
  run(container, items) {
    this.initialize(container, items);
    this.executeIterations(container);
    this.report(container);
    const result = new AlgorithmPackingResult("EB_AFIT" /* EB_AFIT */);
    for (let i = 1; i <= this.itemsToPackCount; i++) {
      this.itemsToPack[i].quantity = 1;
      if (!this.itemsToPack[i].isPacked) {
        result.unpackedItems.push(this.itemsToPack[i]);
      } else {
        result.packedItems.push(this.itemsToPack[i]);
      }
    }
    if (result.unpackedItems.length === 0) {
      result.isCompletePacked = true;
    }
    return result;
  }
  analyzeBox(hmx, hy, hmy, hz, hmz, dim1, dim2, dim3) {
    if (dim1 <= hmx && dim2 <= hmy && dim3 <= hmz) {
      if (dim2 <= hy) {
        if (hy - dim2 < this.bfy) {
          this.boxx = dim1;
          this.boxy = dim2;
          this.boxz = dim3;
          this.bfx = hmx - dim1;
          this.bfy = hy - dim2;
          this.bfz = Math.abs(hz - dim3);
          this.boxi = this.x;
        } else if (hy - dim2 == this.bfy && hmx - dim1 < this.bfx) {
          this.boxx = dim1;
          this.boxy = dim2;
          this.boxz = dim3;
          this.bfx = hmx - dim1;
          this.bfy = hy - dim2;
          this.bfz = Math.abs(hz - dim3);
          this.boxi = this.x;
        } else if (hy - dim2 == this.bfy && hmx - dim1 == this.bfx && Math.abs(hz - dim3) < this.bfz) {
          this.boxx = dim1;
          this.boxy = dim2;
          this.boxz = dim3;
          this.bfx = hmx - dim1;
          this.bfy = hy - dim2;
          this.bfz = Math.abs(hz - dim3);
          this.boxi = this.x;
        }
      } else {
        if (dim2 - hy < this.bbfy) {
          this.bboxx = dim1;
          this.bboxy = dim2;
          this.bboxz = dim3;
          this.bbfx = hmx - dim1;
          this.bbfy = dim2 - hy;
          this.bbfz = Math.abs(hz - dim3);
          this.bboxi = this.x;
        } else if (dim2 - hy == this.bbfy && hmx - dim1 < this.bbfx) {
          this.bboxx = dim1;
          this.bboxy = dim2;
          this.bboxz = dim3;
          this.bbfx = hmx - dim1;
          this.bbfy = dim2 - hy;
          this.bbfz = Math.abs(hz - dim3);
          this.bboxi = this.x;
        } else if (dim2 - hy == this.bbfy && hmx - dim1 == this.bbfx && Math.abs(hz - dim3) < this.bbfz) {
          this.bboxx = dim1;
          this.bboxy = dim2;
          this.bboxz = dim3;
          this.bbfx = hmx - dim1;
          this.bbfy = dim2 - hy;
          this.bbfz = Math.abs(hz - dim3);
          this.bboxi = this.x;
        }
      }
    }
  }
  checkFound() {
    this.evened = false;
    if (this.boxi != 0) {
      this.cboxi = this.boxi;
      this.cboxx = this.boxx;
      this.cboxy = this.boxy;
      this.cboxz = this.boxz;
    } else {
      if (this.bboxi > 0 && (this.layerinlayer != 0 || this.smallestZ.pre == null && this.smallestZ.post == null)) {
        if (this.layerinlayer == 0) {
          this.prelayer = this.layerThickness;
          this.lilz = this.smallestZ.cumZ;
        }
        this.cboxi = this.bboxi;
        this.cboxx = this.bboxx;
        this.cboxy = this.bboxy;
        this.cboxz = this.bboxz;
        this.layerinlayer = this.layerinlayer + this.bboxy - this.layerThickness;
        this.layerThickness = this.bboxy;
      } else {
        if (this.smallestZ.pre == null && this.smallestZ.post == null) {
          this.layerDone = true;
        } else {
          this.evened = true;
          if (this.smallestZ.pre == null) {
            this.trash = this.smallestZ.post;
            this.smallestZ.cumX = this.smallestZ.post.cumX;
            this.smallestZ.cumZ = this.smallestZ.post.cumZ;
            this.smallestZ.post = this.smallestZ.post.post;
            if (this.smallestZ.post != null) {
              this.smallestZ.post.pre = this.smallestZ;
            }
          } else if (this.smallestZ.post == null) {
            this.smallestZ.pre.post = null;
            this.smallestZ.pre.cumX = this.smallestZ.cumX;
          } else {
            if (this.smallestZ.pre.cumZ == this.smallestZ.post.cumZ) {
              this.smallestZ.pre.post = this.smallestZ.post.post;
              if (this.smallestZ.post.post != null) {
                this.smallestZ.post.post.pre = this.smallestZ.pre;
              }
              this.smallestZ.pre.cumX = this.smallestZ.post.cumX;
            } else {
              this.smallestZ.pre.post = this.smallestZ.post;
              this.smallestZ.post.pre = this.smallestZ.pre;
              if (this.smallestZ.pre.cumZ < this.smallestZ.post.cumZ) {
                this.smallestZ.pre.cumX = this.smallestZ.cumX;
              }
            }
          }
        }
      }
    }
  }
  executeIterations(container) {
    let itelayer;
    let layersIndex;
    let bestVolume = 0;
    for (let containerOrientationVariant = 1; containerOrientationVariant <= 6 && !this.quit; containerOrientationVariant++) {
      switch (containerOrientationVariant) {
        case 1:
          this.px = container.length;
          this.py = container.height;
          this.pz = container.width;
          break;
        case 2:
          this.px = container.width;
          this.py = container.height;
          this.pz = container.length;
          break;
        case 3:
          this.px = container.width;
          this.py = container.length;
          this.pz = container.height;
          break;
        case 4:
          this.px = container.height;
          this.py = container.length;
          this.pz = container.width;
          break;
        case 5:
          this.px = container.length;
          this.py = container.width;
          this.pz = container.height;
          break;
        case 6:
          this.px = container.height;
          this.py = container.width;
          this.pz = container.length;
          break;
      }
      this.layers.push(new Layer(0, -1));
      this.listCanditLayers();
      this.layers.sort((a, b) => a.layerEval - b.layerEval);
      for (layersIndex = 1; layersIndex <= this.layerListLen && !this.quit; layersIndex++) {
        this.packedVolume = 0;
        this.packedy = 0;
        this.packing = true;
        this.layerThickness = this.layers[layersIndex].layerDim;
        itelayer = layersIndex;
        this.remainpy = this.py;
        this.remainpz = this.pz;
        this.packedItemCount = 0;
        for (this.x = 1; this.x <= this.itemsToPackCount; this.x++) {
          this.itemsToPack[this.x].isPacked = false;
        }
        do {
          this.layerinlayer = 0;
          this.layerDone = false;
          this.packLayer();
          this.packedy = this.packedy + this.layerThickness;
          this.remainpy = this.py - this.packedy;
          if (this.layerinlayer != 0 && !this.quit) {
            this.prepackedy = this.packedy;
            this.preremainpy = this.remainpy;
            this.remainpy = this.layerThickness - this.prelayer;
            this.packedy = this.packedy - this.layerThickness + this.prelayer;
            this.remainpz = this.lilz;
            this.layerThickness = this.layerinlayer;
            this.layerDone = false;
            this.packLayer();
            this.packedy = this.prepackedy;
            this.remainpy = this.preremainpy;
            this.remainpz = this.pz;
          }
          this.findLayer(this.remainpy);
        } while (this.packing && !this.quit);
        if (this.packedVolume > bestVolume && !this.quit) {
          bestVolume = this.packedVolume;
          this.bestVariant = containerOrientationVariant;
          this.bestIteration = itelayer;
        }
        if (this.hundredPercentPacked) break;
      }
      if (this.hundredPercentPacked) break;
      if (container.length == container.height && container.height == container.width)
        containerOrientationVariant = 6;
      this.layers = [];
    }
  }
  findBox(hmx, hy, hmy, hz, hmz) {
    let y;
    this.bfx = 32767;
    this.bfy = 32767;
    this.bfz = 32767;
    this.bbfx = 32767;
    this.bbfy = 32767;
    this.bbfz = 32767;
    this.boxi = 0;
    this.bboxi = 0;
    for (y = 1; y <= this.itemsToPackCount; y = y + this.itemsToPack[y].quantity) {
      for (this.x = y; this.x < this.x + this.itemsToPack[y].quantity - 1; this.x++) {
        if (!this.itemsToPack[this.x].isPacked) break;
      }
      if (this.itemsToPack[this.x].isPacked) continue;
      if (this.x > this.itemsToPackCount) return;
      this.analyzeBox(
        hmx,
        hy,
        hmy,
        hz,
        hmz,
        this.itemsToPack[this.x].dim1,
        this.itemsToPack[this.x].dim2,
        this.itemsToPack[this.x].dim3
      );
      if (this.itemsToPack[this.x].dim1 == this.itemsToPack[this.x].dim3 && this.itemsToPack[this.x].dim3 == this.itemsToPack[this.x].dim2)
        continue;
      this.analyzeBox(
        hmx,
        hy,
        hmy,
        hz,
        hmz,
        this.itemsToPack[this.x].dim1,
        this.itemsToPack[this.x].dim3,
        this.itemsToPack[this.x].dim2
      );
      this.analyzeBox(
        hmx,
        hy,
        hmy,
        hz,
        hmz,
        this.itemsToPack[this.x].dim2,
        this.itemsToPack[this.x].dim1,
        this.itemsToPack[this.x].dim3
      );
      this.analyzeBox(
        hmx,
        hy,
        hmy,
        hz,
        hmz,
        this.itemsToPack[this.x].dim2,
        this.itemsToPack[this.x].dim3,
        this.itemsToPack[this.x].dim1
      );
      this.analyzeBox(
        hmx,
        hy,
        hmy,
        hz,
        hmz,
        this.itemsToPack[this.x].dim3,
        this.itemsToPack[this.x].dim1,
        this.itemsToPack[this.x].dim2
      );
      this.analyzeBox(
        hmx,
        hy,
        hmy,
        hz,
        hmz,
        this.itemsToPack[this.x].dim3,
        this.itemsToPack[this.x].dim2,
        this.itemsToPack[this.x].dim1
      );
    }
  }
  findLayer(thickness) {
    let exdim = 0;
    let dimdif;
    let dimen2 = 0;
    let dimen3 = 0;
    let y;
    let z;
    let layereval;
    let evaluation;
    this.layerThickness = 0;
    evaluation = 1e6;
    for (this.x = 1; this.x <= this.itemsToPackCount; this.x++) {
      if (this.itemsToPack[this.x].isPacked) continue;
      for (y = 1; y <= 3; y++) {
        switch (y) {
          case 1:
            exdim = this.itemsToPack[this.x].dim1;
            dimen2 = this.itemsToPack[this.x].dim2;
            dimen3 = this.itemsToPack[this.x].dim3;
            break;
          case 2:
            exdim = this.itemsToPack[this.x].dim2;
            dimen2 = this.itemsToPack[this.x].dim1;
            dimen3 = this.itemsToPack[this.x].dim3;
            break;
          case 3:
            exdim = this.itemsToPack[this.x].dim3;
            dimen2 = this.itemsToPack[this.x].dim1;
            dimen3 = this.itemsToPack[this.x].dim2;
            break;
        }
        layereval = 0;
        if (exdim <= thickness && (dimen2 <= this.px && dimen3 <= this.pz || dimen3 <= this.px && dimen2 <= this.pz)) {
          for (z = 1; z <= this.itemsToPackCount; z++) {
            if (!(this.x == z) && !this.itemsToPack[z].isPacked) {
              dimdif = Math.abs(exdim - this.itemsToPack[z].dim1);
              if (Math.abs(exdim - this.itemsToPack[z].dim2) < dimdif) {
                dimdif = Math.abs(exdim - this.itemsToPack[z].dim2);
              }
              if (Math.abs(exdim - this.itemsToPack[z].dim3) < dimdif) {
                dimdif = Math.abs(exdim - this.itemsToPack[z].dim3);
              }
              layereval = layereval + dimdif;
            }
          }
          if (layereval < evaluation) {
            evaluation = layereval;
            this.layerThickness = exdim;
          }
        }
      }
    }
    if (this.layerThickness == 0 || this.layerThickness > this.remainpy)
      this.packing = false;
  }
  findSmallestZ() {
    let scrapmemb = this.scrapfirst;
    this.smallestZ = scrapmemb;
    while (scrapmemb.post != null) {
      if (scrapmemb.post.cumZ < this.smallestZ.cumZ) {
        this.smallestZ = scrapmemb.post;
      }
      scrapmemb = scrapmemb.post;
    }
  }
  initialize(container, items) {
    this.itemsToPack = [];
    this.itemsPackedInOrder = [];
    this.result = new ContainerPackingResult(container.id);
    this.itemsToPack.push(new Item("init", 0, 0, 0, 0));
    this.layers = [];
    this.itemsToPackCount = 0;
    items.forEach((item) => {
      for (let i = 1; i <= item.quantity; i++) {
        const newItem = new Item(
          item.id,
          item.dim1,
          item.dim2,
          item.dim3,
          item.quantity
        );
        this.itemsToPack.push(newItem);
      }
      this.itemsToPackCount += item.quantity;
    });
    this.itemsToPack.push(new Item("init", 0, 0, 0, 0));
    this.totalContainerVolume = container.length * container.height * container.width;
    this.totalItemVolume = 0;
    for (this.x = 1; this.x <= this.itemsToPackCount; this.x++) {
      this.totalItemVolume = this.totalItemVolume + this.itemsToPack[this.x].volume;
    }
    this.scrapfirst = new ScrapPad();
    this.scrapfirst.pre = null;
    this.scrapfirst.post = null;
    this.packingBest = false;
    this.hundredPercentPacked = false;
    this.quit = false;
  }
  listCanditLayers() {
    let same;
    let exdim = 0;
    let dimdif;
    let dimen2 = 0;
    let dimen3 = 0;
    let y;
    let z;
    let k;
    let layereval;
    this.layerListLen = 0;
    for (this.x = 1; this.x <= this.itemsToPackCount; this.x++) {
      for (y = 1; y <= 3; y++) {
        switch (y) {
          case 1:
            exdim = this.itemsToPack[this.x].dim1;
            dimen2 = this.itemsToPack[this.x].dim2;
            dimen3 = this.itemsToPack[this.x].dim3;
            break;
          case 2:
            exdim = this.itemsToPack[this.x].dim2;
            dimen2 = this.itemsToPack[this.x].dim1;
            dimen3 = this.itemsToPack[this.x].dim3;
            break;
          case 3:
            exdim = this.itemsToPack[this.x].dim3;
            dimen2 = this.itemsToPack[this.x].dim1;
            dimen3 = this.itemsToPack[this.x].dim2;
            break;
        }
        if (exdim > this.py || (dimen2 > this.px || dimen3 > this.pz) && (dimen3 > this.px || dimen2 > this.pz))
          continue;
        same = false;
        for (k = 1; k <= this.layerListLen; k++) {
          if (exdim == this.layers[k].layerDim) {
            same = true;
            continue;
          }
        }
        if (same) continue;
        layereval = 0;
        for (z = 1; z <= this.itemsToPackCount; z++) {
          if (!(this.x == z)) {
            dimdif = Math.abs(exdim - this.itemsToPack[z].dim1);
            if (Math.abs(exdim - this.itemsToPack[z].dim2) < dimdif) {
              dimdif = Math.abs(exdim - this.itemsToPack[z].dim2);
            }
            if (Math.abs(exdim - this.itemsToPack[z].dim3) < dimdif) {
              dimdif = Math.abs(exdim - this.itemsToPack[z].dim3);
            }
            layereval = layereval + dimdif;
          }
        }
        this.layerListLen++;
        this.layers.push(new Layer());
        this.layers[this.layerListLen].layerEval = layereval;
        this.layers[this.layerListLen].layerDim = exdim;
      }
    }
  }
  outputBoxList() {
    let packCoordX = 0;
    let packCoordY = 0;
    let packCoordZ = 0;
    let packDimX = 0;
    let packDimY = 0;
    let packDimZ = 0;
    switch (this.bestVariant) {
      case 1:
        packCoordX = this.itemsToPack[this.cboxi].coordX;
        packCoordY = this.itemsToPack[this.cboxi].coordY;
        packCoordZ = this.itemsToPack[this.cboxi].coordZ;
        packDimX = this.itemsToPack[this.cboxi].packDimX;
        packDimY = this.itemsToPack[this.cboxi].packDimY;
        packDimZ = this.itemsToPack[this.cboxi].packDimZ;
        break;
      case 2:
        packCoordX = this.itemsToPack[this.cboxi].coordZ;
        packCoordY = this.itemsToPack[this.cboxi].coordY;
        packCoordZ = this.itemsToPack[this.cboxi].coordX;
        packDimX = this.itemsToPack[this.cboxi].packDimZ;
        packDimY = this.itemsToPack[this.cboxi].packDimY;
        packDimZ = this.itemsToPack[this.cboxi].packDimX;
        break;
      case 3:
        packCoordX = this.itemsToPack[this.cboxi].coordY;
        packCoordY = this.itemsToPack[this.cboxi].coordZ;
        packCoordZ = this.itemsToPack[this.cboxi].coordX;
        packDimX = this.itemsToPack[this.cboxi].packDimY;
        packDimY = this.itemsToPack[this.cboxi].packDimZ;
        packDimZ = this.itemsToPack[this.cboxi].packDimX;
        break;
      case 4:
        packCoordX = this.itemsToPack[this.cboxi].coordY;
        packCoordY = this.itemsToPack[this.cboxi].coordX;
        packCoordZ = this.itemsToPack[this.cboxi].coordZ;
        packDimX = this.itemsToPack[this.cboxi].packDimY;
        packDimY = this.itemsToPack[this.cboxi].packDimX;
        packDimZ = this.itemsToPack[this.cboxi].packDimZ;
        break;
      case 5:
        packCoordX = this.itemsToPack[this.cboxi].coordX;
        packCoordY = this.itemsToPack[this.cboxi].coordZ;
        packCoordZ = this.itemsToPack[this.cboxi].coordY;
        packDimX = this.itemsToPack[this.cboxi].packDimX;
        packDimY = this.itemsToPack[this.cboxi].packDimZ;
        packDimZ = this.itemsToPack[this.cboxi].packDimY;
        break;
      case 6:
        packCoordX = this.itemsToPack[this.cboxi].coordZ;
        packCoordY = this.itemsToPack[this.cboxi].coordX;
        packCoordZ = this.itemsToPack[this.cboxi].coordY;
        packDimX = this.itemsToPack[this.cboxi].packDimZ;
        packDimY = this.itemsToPack[this.cboxi].packDimX;
        packDimZ = this.itemsToPack[this.cboxi].packDimY;
        break;
    }
    this.itemsToPack[this.cboxi].coordX = packCoordX;
    this.itemsToPack[this.cboxi].coordY = packCoordY;
    this.itemsToPack[this.cboxi].coordZ = packCoordZ;
    this.itemsToPack[this.cboxi].packDimX = packDimX;
    this.itemsToPack[this.cboxi].packDimY = packDimY;
    this.itemsToPack[this.cboxi].packDimZ = packDimZ;
    this.itemsPackedInOrder.push(this.itemsToPack[this.cboxi]);
  }
  packLayer() {
    let lenx;
    let lenz;
    let lpz;
    if (this.layerThickness == 0) {
      this.packing = false;
      return;
    }
    this.scrapfirst.cumX = this.px;
    this.scrapfirst.cumZ = 0;
    for (; !this.quit; ) {
      this.findSmallestZ();
      if (this.smallestZ.pre == null && this.smallestZ.post == null) {
        lenx = this.smallestZ.cumX;
        lpz = this.remainpz - this.smallestZ.cumZ;
        this.findBox(lenx, this.layerThickness, this.remainpy, lpz, lpz);
        this.checkFound();
        if (this.layerDone) break;
        if (this.evened) continue;
        this.itemsToPack[this.cboxi].coordX = 0;
        this.itemsToPack[this.cboxi].coordY = this.packedy;
        this.itemsToPack[this.cboxi].coordZ = this.smallestZ.cumZ;
        if (this.cboxx == this.smallestZ.cumX) {
          this.smallestZ.cumZ = this.smallestZ.cumZ + this.cboxz;
        } else {
          this.smallestZ.post = new ScrapPad();
          this.smallestZ.post.post = null;
          this.smallestZ.post.pre = this.smallestZ;
          this.smallestZ.post.cumX = this.smallestZ.cumX;
          this.smallestZ.post.cumZ = this.smallestZ.cumZ;
          this.smallestZ.cumX = this.cboxx;
          this.smallestZ.cumZ = this.smallestZ.cumZ + this.cboxz;
        }
      } else if (this.smallestZ.pre == null) {
        lenx = this.smallestZ.cumX;
        lenz = this.smallestZ.post.cumZ - this.smallestZ.cumZ;
        lpz = this.remainpz - this.smallestZ.cumZ;
        this.findBox(lenx, this.layerThickness, this.remainpy, lenz, lpz);
        this.checkFound();
        if (this.layerDone) break;
        if (this.evened) continue;
        this.itemsToPack[this.cboxi].coordY = this.packedy;
        this.itemsToPack[this.cboxi].coordZ = this.smallestZ.cumZ;
        if (this.cboxx == this.smallestZ.cumX) {
          this.itemsToPack[this.cboxi].coordX = 0;
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.post.cumZ) {
            this.smallestZ.cumZ = this.smallestZ.post.cumZ;
            this.smallestZ.cumX = this.smallestZ.post.cumX;
            this.trash = this.smallestZ.post;
            this.smallestZ.post = this.smallestZ.post.post;
            if (this.smallestZ.post != null) {
              this.smallestZ.post.pre = this.smallestZ;
            }
          } else {
            this.smallestZ.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        } else {
          this.itemsToPack[this.cboxi].coordX = this.smallestZ.cumX - this.cboxx;
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.post.cumZ) {
            this.smallestZ.cumX = this.smallestZ.cumX - this.cboxx;
          } else {
            this.smallestZ.post.pre = new ScrapPad();
            this.smallestZ.post.pre.post = this.smallestZ.post;
            this.smallestZ.post.pre.pre = this.smallestZ;
            this.smallestZ.post = this.smallestZ.post.pre;
            this.smallestZ.post.cumX = this.smallestZ.cumX;
            this.smallestZ.cumX = this.smallestZ.cumX - this.cboxx;
            this.smallestZ.post.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        }
      } else if (this.smallestZ.post == null) {
        lenx = this.smallestZ.cumX - this.smallestZ.pre.cumX;
        lenz = this.smallestZ.pre.cumZ - this.smallestZ.cumZ;
        lpz = this.remainpz - this.smallestZ.cumZ;
        this.findBox(lenx, this.layerThickness, this.remainpy, lenz, lpz);
        this.checkFound();
        if (this.layerDone) break;
        if (this.evened) continue;
        this.itemsToPack[this.cboxi].coordY = this.packedy;
        this.itemsToPack[this.cboxi].coordZ = this.smallestZ.cumZ;
        this.itemsToPack[this.cboxi].coordX = this.smallestZ.pre.cumX;
        if (this.cboxx == this.smallestZ.cumX - this.smallestZ.pre.cumX) {
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.pre.cumZ) {
            this.smallestZ.pre.cumX = this.smallestZ.cumX;
            this.smallestZ.pre.post = null;
          } else {
            this.smallestZ.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        } else {
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.pre.cumZ) {
            this.smallestZ.pre.cumX = this.smallestZ.pre.cumX + this.cboxx;
          } else {
            this.smallestZ.pre.post = new ScrapPad();
            this.smallestZ.pre.post.pre = this.smallestZ.pre;
            this.smallestZ.pre.post.post = this.smallestZ;
            this.smallestZ.pre = this.smallestZ.pre.post;
            this.smallestZ.pre.cumX = this.smallestZ.pre.pre.cumX + this.cboxx;
            this.smallestZ.pre.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        }
      } else if (this.smallestZ.pre.cumZ == this.smallestZ.post.cumZ) {
        lenx = this.smallestZ.cumX - this.smallestZ.pre.cumX;
        lenz = this.smallestZ.pre.cumZ - this.smallestZ.cumZ;
        lpz = this.remainpz - this.smallestZ.cumZ;
        this.findBox(lenx, this.layerThickness, this.remainpy, lenz, lpz);
        this.checkFound();
        if (this.layerDone) break;
        if (this.evened) continue;
        this.itemsToPack[this.cboxi].coordY = this.packedy;
        this.itemsToPack[this.cboxi].coordZ = this.smallestZ.cumZ;
        if (this.cboxx == this.smallestZ.cumX - this.smallestZ.pre.cumX) {
          this.itemsToPack[this.cboxi].coordX = this.smallestZ.pre.cumX;
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.post.cumZ) {
            this.smallestZ.pre.cumX = this.smallestZ.post.cumX;
            if (this.smallestZ.post.post != null) {
              this.smallestZ.pre.post = this.smallestZ.post.post;
              this.smallestZ.post.post.pre = this.smallestZ.pre;
            } else {
              this.smallestZ.pre.post = null;
            }
          } else {
            this.smallestZ.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        } else if (this.smallestZ.pre.cumX < this.px - this.smallestZ.cumX) {
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.pre.cumZ) {
            this.smallestZ.cumX = this.smallestZ.cumX - this.cboxx;
            this.itemsToPack[this.cboxi].coordX = this.smallestZ.cumX;
          } else {
            this.itemsToPack[this.cboxi].coordX = this.smallestZ.pre.cumX;
            this.smallestZ.pre.post = new ScrapPad();
            this.smallestZ.pre.post.pre = this.smallestZ.pre;
            this.smallestZ.pre.post.post = this.smallestZ;
            this.smallestZ.pre = this.smallestZ.pre.post;
            this.smallestZ.pre.cumX = this.smallestZ.pre.pre.cumX + this.cboxx;
            this.smallestZ.pre.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        } else {
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.pre.cumZ) {
            this.smallestZ.pre.cumX = this.smallestZ.pre.cumX + this.cboxx;
            this.itemsToPack[this.cboxi].coordX = this.smallestZ.pre.cumX;
          } else {
            this.itemsToPack[this.cboxi].coordX = this.smallestZ.cumX - this.cboxx;
            this.smallestZ.post.pre = new ScrapPad();
            this.smallestZ.post.pre.post = this.smallestZ.post;
            this.smallestZ.post.pre.pre = this.smallestZ;
            this.smallestZ.post = this.smallestZ.post.pre;
            this.smallestZ.post.cumX = this.smallestZ.cumX;
            this.smallestZ.post.cumZ = this.smallestZ.cumZ + this.cboxz;
            this.smallestZ.cumX = this.smallestZ.cumX - this.cboxx;
          }
        }
      } else {
        lenx = this.smallestZ.cumX - this.smallestZ.pre.cumX;
        lenz = this.smallestZ.pre.cumZ - this.smallestZ.cumZ;
        lpz = this.remainpz - this.smallestZ.cumZ;
        this.findBox(lenx, this.layerThickness, this.remainpy, lenz, lpz);
        this.checkFound();
        if (this.layerDone) break;
        if (this.evened) continue;
        this.itemsToPack[this.cboxi].coordY = this.packedy;
        this.itemsToPack[this.cboxi].coordZ = this.smallestZ.cumZ;
        this.itemsToPack[this.cboxi].coordX = this.smallestZ.pre.cumX;
        if (this.cboxx == this.smallestZ.cumX - this.smallestZ.pre.cumX) {
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.pre.cumZ) {
            this.smallestZ.pre.cumX = this.smallestZ.cumX;
            this.smallestZ.pre.post = this.smallestZ.post;
            this.smallestZ.post.pre = this.smallestZ.pre;
          } else {
            this.smallestZ.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        } else {
          if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.pre.cumZ) {
            this.smallestZ.pre.cumX = this.smallestZ.pre.cumX + this.cboxx;
          } else if (this.smallestZ.cumZ + this.cboxz == this.smallestZ.post.cumZ) {
            this.itemsToPack[this.cboxi].coordX = this.smallestZ.cumX - this.cboxx;
            this.smallestZ.cumX = this.smallestZ.cumX - this.cboxx;
          } else {
            this.smallestZ.pre.post = new ScrapPad();
            this.smallestZ.pre.post.pre = this.smallestZ.pre;
            this.smallestZ.pre.post.post = this.smallestZ;
            this.smallestZ.pre = this.smallestZ.pre.post;
            this.smallestZ.pre.cumX = this.smallestZ.pre.pre.cumX + this.cboxx;
            this.smallestZ.pre.cumZ = this.smallestZ.cumZ + this.cboxz;
          }
        }
      }
      this.volumeCheck();
    }
  }
  report(container) {
    this.quit = false;
    switch (this.bestVariant) {
      case 1:
        this.px = container.length;
        this.py = container.height;
        this.pz = container.width;
        break;
      case 2:
        this.px = container.width;
        this.py = container.height;
        this.pz = container.length;
        break;
      case 3:
        this.px = container.width;
        this.py = container.length;
        this.pz = container.height;
        break;
      case 4:
        this.px = container.height;
        this.py = container.length;
        this.pz = container.width;
        break;
      case 5:
        this.px = container.length;
        this.py = container.width;
        this.pz = container.height;
        break;
      case 6:
        this.px = container.height;
        this.py = container.width;
        this.pz = container.length;
        break;
    }
    this.packingBest = true;
    this.layers = [];
    this.layers.push(new Layer(0, -1));
    this.listCanditLayers();
    this.layers.sort((a, b) => a.layerEval - b.layerEval);
    this.packedVolume = 0;
    this.packedy = 0;
    this.packing = true;
    this.layerThickness = this.layers[this.bestIteration].layerDim;
    this.remainpy = this.py;
    this.remainpz = this.pz;
    for (this.x = 1; this.x <= this.itemsToPackCount; this.x++) {
      this.itemsToPack[this.x].isPacked = false;
    }
    do {
      this.layerinlayer = 0;
      this.layerDone = false;
      this.packLayer();
      this.packedy = this.packedy + this.layerThickness;
      this.remainpy = this.py - this.packedy;
      if (this.layerinlayer > 1e-4) {
        this.prepackedy = this.packedy;
        this.preremainpy = this.remainpy;
        this.remainpy = this.layerThickness - this.prelayer;
        this.packedy = this.packedy - this.layerThickness + this.prelayer;
        this.remainpz = this.lilz;
        this.layerThickness = this.layerinlayer;
        this.layerDone = false;
        this.packLayer();
        this.packedy = this.prepackedy;
        this.remainpy = this.preremainpy;
        this.remainpz = this.pz;
      }
      if (!this.quit) {
        this.findLayer(this.remainpy);
      }
    } while (this.packing && !this.quit);
  }
  volumeCheck() {
    this.itemsToPack[this.cboxi].isPacked = true;
    this.itemsToPack[this.cboxi].packDimX = this.cboxx;
    this.itemsToPack[this.cboxi].packDimY = this.cboxy;
    this.itemsToPack[this.cboxi].packDimZ = this.cboxz;
    this.packedVolume = this.packedVolume + this.itemsToPack[this.cboxi].volume;
    this.packedItemCount++;
    if (this.packingBest) {
      this.outputBoxList();
    } else if (this.packedVolume == this.totalContainerVolume || this.packedVolume == this.totalItemVolume) {
      this.packing = false;
      this.hundredPercentPacked = true;
    }
  }
};
var PackingService = class _PackingService {
  static pack(containers, itemsToPack, algorithmTypeIDs = ["EB_AFIT" /* EB_AFIT */]) {
    const results = containers.map(
      (container) => this.packSingle(container, itemsToPack, algorithmTypeIDs)
    );
    return results;
  }
  static packSingle(container, itemsToPack, algorithmTypeIDs = ["EB_AFIT" /* EB_AFIT */]) {
    const containerPackingResult = new ContainerPackingResult(container.id);
    algorithmTypeIDs.forEach((algorithmTypeID) => {
      const algorithm = _PackingService.getAlgorithmByID(algorithmTypeID);
      const items = [];
      itemsToPack.forEach((item) => {
        items.push(
          new Item(item.id, item.dim1, item.dim2, item.dim3, item.quantity)
        );
      });
      const startTime = Date.now();
      const algorithmResult = algorithm.run(container, items);
      const endTime = Date.now();
      algorithmResult.packTimeMilliseconds = endTime - startTime;
      const containerVolume = container.length * container.height * container.width;
      const itemVolumePacked = algorithmResult.packedItems.reduce(
        (acc, item) => acc + item.volume,
        0
      );
      const itemVolumeUnpacked = algorithmResult.unpackedItems.reduce(
        (acc, item) => acc + item.volume,
        0
      );
      algorithmResult.percentContainerVolumePacked = Math.round(itemVolumePacked / containerVolume * 100 * 100) / 100;
      algorithmResult.percentItemVolumePacked = Math.round(
        itemVolumePacked / (itemVolumePacked + itemVolumeUnpacked) * 100 * 100
      ) / 100;
      containerPackingResult.algorithmPackingResults.push(algorithmResult);
    });
    return containerPackingResult;
  }
  /**
   *
   * @param itemsToPack
   * @param algorithmTypeIDs
   *
   * Generate as many containers of the same dimensions as needed to pack all items.
   */
  static packIncremental(itemsToPack, containerDimensions, maxVolumePercentage = 100, idGenerator = uuidv4) {
    const containers = [];
    const results = [];
    let remainingItems = itemsToPack;
    while (remainingItems.length > 0) {
      const containerId = idGenerator();
      const scaleFactor = Math.cbrt(maxVolumePercentage / 100);
      const container = new Container(
        containerId,
        containerDimensions.length * scaleFactor,
        containerDimensions.height * scaleFactor,
        containerDimensions.width * scaleFactor
      );
      const result = this.packSingle(container, remainingItems);
      results.push(result);
      containers.push(container);
      remainingItems = result.algorithmPackingResults[0].unpackedItems;
    }
    const aggregatedResults = [];
    results.forEach((result, index) => {
      const itemQuantities = [];
      result.algorithmPackingResults[0].packedItems.forEach((item) => {
        const existingItem = itemQuantities.find((i) => i.itemId === item.id);
        if (existingItem) {
          existingItem.quantity++;
        } else {
          itemQuantities.push({ itemId: item.id, quantity: 1 });
        }
      });
      aggregatedResults.push({
        containerId: containers[index].id,
        itemQuantities
      });
    });
    return { containers, results, aggregatedResults };
  }
  static getAlgorithmByID(algorithmTypeID) {
    switch (algorithmTypeID) {
      case "EB_AFIT" /* EB_AFIT */:
        return new EB_AFIT();
      default:
        throw new Error("Invalid algorithm type ID");
    }
  }
};
export {
  AlgorithmPackingResult,
  Container,
  ContainerPackingResult,
  EB_AFIT,
  Item,
  Layer,
  PackingAlgorithmType,
  PackingService,
  ScrapPad
};
