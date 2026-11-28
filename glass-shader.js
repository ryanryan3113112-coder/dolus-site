const panel = document.querySelector(".window");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(any-pointer: fine)");
let renderer;
let frame = 0;
let point;

function createRenderer() {
  const canvas = document.createElement("canvas");
  canvas.className = "glass-shader";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", {
    alpha: true, premultipliedAlpha: true, antialias: false,
  });
  if (!gl) return null;

  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, "attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}"],
    [gl.FRAGMENT_SHADER, [
      "precision mediump float;",
      "uniform vec2 size, cursor;",
      "void main(){",
      "  vec2 uv=gl_FragCoord.xy/size;",
      "  vec2 scale=vec2(size.x/size.y,1.);",
      "  vec2 delta=(uv-cursor)*scale;",
      "  vec2 q=abs(uv*scale-scale*.5)-(scale*.5-.045);",
      "  float borderDistance=abs(length(max(q,0.))+min(max(q.x,q.y),0.)-.045);",
      "  float halo=1.-smoothstep(0.,.50,length(delta));",
      "  float edge=1.-smoothstep(0.,.009,borderDistance);",
      "  float glint=edge*halo*(.45+.55*halo);",
      "  float alpha=halo*.10+glint*.55;",
      "  gl_FragColor=vec4(vec3(1.,.73,.54)*alpha,alpha);",
      "}",
    ].join("\n")],
  ];
  for (const [type, source] of shaders) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, "size");
  const cursor = gl.getUniformLocation(program, "cursor");

  canvas.addEventListener("webglcontextlost", () => {
    canvas.remove();
    delete panel.dataset.shader;
    renderer = null;
  });
  panel.prepend(canvas);
  panel.dataset.shader = "";
  return {
    draw({ x, y, width, height }) {
      const density = Math.min(devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.round(width * density));
      const h = Math.max(1, Math.round(height * density));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(size, w, h);
      gl.uniform2f(cursor, x / width, 1 - y / height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function drawPoint() {
  frame = 0;
  if (point && renderer && !reduce.matches) renderer.draw(point);
}

panel.addEventListener("pointermove", event => {
  if (reduce.matches || !finePointer.matches || event.pointerType === "touch") return;
  if (renderer === undefined) renderer = createRenderer();
  if (!renderer) return;
  const bounds = panel.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  point = {
    x: event.clientX - bounds.left, y: event.clientY - bounds.top,
    width: bounds.width, height: bounds.height,
  };
  if (!frame) frame = requestAnimationFrame(drawPoint);
});

function stopDrawing() {
  point = null;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}
panel.addEventListener("pointerleave", stopDrawing);
reduce.addEventListener("change", stopDrawing);
