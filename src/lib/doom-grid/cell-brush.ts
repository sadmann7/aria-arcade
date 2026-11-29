const bytesPerCell = 8;

const vertexShader = `#version 300 es
in uvec2 cell;
in vec4 color;
uniform vec2 size;
out vec4 fill;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 at = (vec2(cell) + corner) / size;
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
  fill = color;
}`;

const fragmentShader = `#version 300 es
precision mediump float;
in vec4 fill;
out vec4 pixel;
void main() {
  pixel = fill;
}`;

export interface CellBrush {
  paint: (colors: Int32Array, changed: Int32Array, count: number) => void;
  dispose: () => void;
}

export function packCells(
  colors: Int32Array,
  changed: Int32Array,
  count: number,
  columns: number,
  into: ArrayBuffer,
) {
  const positions = new Uint16Array(into);
  const fills = new Uint32Array(into);
  for (let at = 0; at < count; at += 1) {
    const index = changed[at] ?? 0;
    const color = colors[index] ?? 0;
    positions[at * 4] = index % columns;
    positions[at * 4 + 1] = Math.floor(index / columns);
    // Little-endian, so the bytes land as red, green, blue, alpha.
    fills[at * 2 + 1] =
      ((color >> 16) & 255) |
      (color & 0xff00) |
      ((color & 255) << 16) |
      (255 << 24);
  }
  return count * bytesPerCell;
}

const fillStyles = new Map<number, string>();

function fillStyle(color: number) {
  let style = fillStyles.get(color);
  if (style === undefined) {
    style = `rgb(${(color >> 16) & 255} ${(color >> 8) & 255} ${color & 255})`;
    fillStyles.set(color, style);
  }
  return style;
}

function createFillRectBrush(
  drawing: CanvasRenderingContext2D,
  columns: number,
): CellBrush {
  return {
    paint(colors, changed, count) {
      let last = -1;
      let at = 0;
      while (at < count) {
        const index = changed[at] ?? 0;
        const color = colors[index] ?? 0;
        const col = index % columns;
        let width = 1;
        while (
          col + width < columns &&
          at + width < count &&
          changed[at + width] === index + width &&
          colors[index + width] === color
        ) {
          width += 1;
        }
        if (color !== last) {
          drawing.fillStyle = fillStyle(color);
          last = color;
        }
        drawing.fillRect(col, Math.floor(index / columns), width, 1);
        at += width;
      }
    },
    dispose() {},
  };
}

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  return program;
}

function createQuadBrush(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  columns: number,
  rows: number,
): CellBrush | null {
  const capacity = columns * rows;
  const packed = new ArrayBuffer(capacity * bytesPerCell);
  let last: Int32Array | null = null;
  let isLost = false;

  function setUp() {
    const program = compile(gl);
    if (!program) return false;
    gl.useProgram(program);
    gl.uniform2f(gl.getUniformLocation(program, "size"), columns, rows);
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, packed.byteLength, gl.DYNAMIC_DRAW);
    const cell = gl.getAttribLocation(program, "cell");
    gl.enableVertexAttribArray(cell);
    gl.vertexAttribIPointer(cell, 2, gl.UNSIGNED_SHORT, bytesPerCell, 0);
    gl.vertexAttribDivisor(cell, 1);
    const color = gl.getAttribLocation(program, "color");
    gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(color, 4, gl.UNSIGNED_BYTE, true, bytesPerCell, 4);
    gl.vertexAttribDivisor(color, 1);
    gl.viewport(0, 0, columns, rows);
    return true;
  }

  function draw(colors: Int32Array, changed: Int32Array, count: number) {
    if (count === 0) return;
    const bytes = packCells(colors, changed, count, columns, packed);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(packed, 0, bytes));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  const onLost = (event: Event) => {
    event.preventDefault();
    isLost = true;
  };
  const onRestored = () => {
    isLost = false;
    if (!setUp() || !last) return;
    draw(
      last,
      Int32Array.from({ length: capacity }, (_, at) => at),
      capacity,
    );
  };

  if (!setUp()) return null;
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  return {
    paint(colors, changed, count) {
      last = colors;
      if (!isLost) draw(colors, changed, count);
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    },
  };
}

const softwareRenderers =
  /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function isSoftwareRenderer(renderer: string) {
  return softwareRenderers.test(renderer);
}

let hasGpu: boolean | undefined;

// A software WebGL renderer draws quads on the CPU, far slower than fillRect.
function detectGpu() {
  if (hasGpu !== undefined) return hasGpu;
  const gl = document.createElement("canvas").getContext("webgl2", {
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) {
    hasGpu = false;
    return hasGpu;
  }
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = info
    ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    : "";
  hasGpu = !isSoftwareRenderer(renderer);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return hasGpu;
}

export function createCellBrush(
  canvas: HTMLCanvasElement,
  columns: number,
  rows: number,
): CellBrush | null {
  // Unchanged cells keep last frame's pixels, so the buffer must survive.
  const gl = detectGpu()
    ? canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        preserveDrawingBuffer: true,
      })
    : null;
  if (gl) {
    const brush = createQuadBrush(canvas, gl, columns, rows);
    if (brush) return brush;
  }
  const drawing = canvas.getContext("2d");
  return drawing ? createFillRectBrush(drawing, columns) : null;
}
