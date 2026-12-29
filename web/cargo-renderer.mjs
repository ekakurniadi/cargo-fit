const triangles = [0, 1, 2, 0, 2, 3];
const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
const edgeColor = [23, 42, 33];

function resize(canvas, width, height, ratio) {
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function createWebGLRenderer(canvas, gl) {
  const vertex = compile(gl, gl.VERTEX_SHADER, `#version 300 es
    layout(location = 0) in vec3 point;
    layout(location = 1) in vec3 color;
    layout(location = 2) in vec2 faceUV;
    uniform vec3 viewport;
    out vec2 uv;
    out vec3 fill;
    void main() {
      gl_Position = vec4(2.0 * point.x / viewport.x - 1.0,
        1.0 - 2.0 * point.y / viewport.y, -point.z / viewport.z, 1.0);
      uv = faceUV;
      fill = color / 255.0;
    }
  `);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform float stroke;
    in vec2 uv;
    in vec3 fill;
    out vec4 pixel;
    void main() {
      vec2 gradient = sqrt(dFdx(uv) * dFdx(uv) + dFdy(uv) * dFdy(uv));
      vec2 distanceToEdge = min(uv, 1.0 - uv) / gradient;
      float border = clamp(stroke + 0.5 - min(distanceToEdge.x, distanceToEdge.y), 0.0, 1.0);
      pixel = vec4(mix(fill, vec3(23.0, 42.0, 33.0) / 255.0, 0.62 * border), 1.0);
    }
  `);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }

  const viewport = gl.getUniformLocation(program, 'viewport');
  const stroke = gl.getUniformLocation(program, 'stroke');
  const buffer = gl.createBuffer();
  const stride = 8;
  let vertices = new Float32Array();
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [location, length, offset] of [[0, 3, 0], [1, 3, 3], [2, 2, 6]]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, length, gl.FLOAT, false, stride * 4, offset * 4);
  }
  // Opaque fragments write depth, so a rear face cannot cover a nearer one.
  gl.enable(gl.DEPTH_TEST);

  return (faces, width, height, ratio, lineWidth, depthRange) => {
    resize(canvas, width, height, ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!faces.length) return;
    gl.uniform3f(viewport, width, height, depthRange);
    gl.uniform1f(stroke, lineWidth * ratio / 2);

    const size = faces.length * triangles.length * stride;
    if (vertices.length < size) vertices = new Float32Array(size);
    let cursor = 0;
    for (const { points, color } of faces) {
      for (const index of triangles) {
        vertices.set(points[index], cursor);
        vertices.set(color, cursor + 3);
        vertices.set(uv[index], cursor + 6);
        cursor += stride;
      }
    }
    gl.bufferData(gl.ARRAY_BUFFER, vertices.subarray(0, size), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, size / stride);
  };
}

function createSoftwareRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let image;
  let depth;
  return (faces, width, height, ratio, lineWidth) => {
    // Cap software rasterization cost when the viewer fills a large screen.
    const resolution = Math.min(ratio, 1, Math.sqrt(850_000 / (width * height)));
    resize(canvas, width, height, resolution);
    const w = canvas.width;
    const h = canvas.height;
    if (!image || image.width !== w || image.height !== h) {
      image = ctx.createImageData(w, h);
      depth = new Float32Array(w * h);
    }
    const pixels = image.data;
    pixels.fill(0);
    depth.fill(-Infinity);
    const sx = w / width;
    const sy = h / height;
    const stroke = lineWidth * resolution / 2;

    for (const { points, color } of faces) {
      const [a, b, , d] = points;
      const ux = (b[0] - a[0]) * sx;
      const uy = (b[1] - a[1]) * sy;
      const vx = (d[0] - a[0]) * sx;
      const vy = (d[1] - a[1]) * sy;
      const determinant = ux * vy - uy * vx;
      if (Math.abs(determinant) < 1e-8) continue;

      // Invert the projected face's two basis vectors to get UV and depth.
      const duX = vy / determinant;
      const duY = -vx / determinant;
      const dvX = -uy / determinant;
      const dvY = ux / determinant;
      const uDistance = 1 / Math.hypot(duX, duY);
      const vDistance = 1 / Math.hypot(dvX, dvY);
      const x0 = a[0] * sx;
      const y0 = a[1] * sy;
      const minX = Math.max(0, Math.ceil(x0 + Math.min(0, ux) + Math.min(0, vx) - .5 - 1e-7));
      const maxX = Math.min(w - 1, Math.floor(x0 + Math.max(0, ux) + Math.max(0, vx) - .5 + 1e-7));
      const minY = Math.max(0, Math.ceil(y0 + Math.min(0, uy) + Math.min(0, vy) - .5 - 1e-7));
      const maxY = Math.min(h - 1, Math.floor(y0 + Math.max(0, uy) + Math.max(0, vy) - .5 + 1e-7));
      const duZ = b[2] - a[2];
      const dvZ = d[2] - a[2];
      for (let y = minY; y <= maxY; y++) {
        const row = y * w;
        const dy = y + .5 - y0;
        for (let x = minX; x <= maxX; x++) {
          const dx = x + .5 - x0;
          const u = duX * dx + duY * dy;
          const v = dvX * dx + dvY * dy;
          if (u < -1e-7 || v < -1e-7 || u > 1.0000001 || v > 1.0000001) continue;

          const z = a[2] + u * duZ + v * dvZ;
          const index = row + x;
          if (z <= depth[index]) continue;
          depth[index] = z;
          const distance = Math.min(Math.min(u, 1 - u) * uDistance, Math.min(v, 1 - v) * vDistance);
          const blend = .62 * Math.max(0, Math.min(1, stroke + .5 - distance));
          const offset = index * 4;
          pixels[offset] = color[0] + blend * (edgeColor[0] - color[0]);
          pixels[offset + 1] = color[1] + blend * (edgeColor[1] - color[1]);
          pixels[offset + 2] = color[2] + blend * (edgeColor[2] - color[2]);
          pixels[offset + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  };
}

export function createCargoRenderer(canvas, redraw) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true });
  if (!gl) return createSoftwareRenderer(canvas);

  function replaceWithSoftwareCanvas() {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    return createSoftwareRenderer(replacement);
  }

  let draw;
  try {
    draw = createWebGLRenderer(canvas, gl);
  } catch {
    return replaceWithSoftwareCanvas();
  }
  canvas.addEventListener('webglcontextlost', () => {
    draw = replaceWithSoftwareCanvas();
    redraw();
  }, { once: true });
  return (...args) => draw(...args);
}
