import { Color, NormalBlending, ShaderMaterial, type Blending } from "three";

/** Round dots sized in scene units (aSize). uPx: drawing-buffer px per unit at distance 1. */
export function pointsMaterial(color: string, { blending = NormalBlending }: { blending?: Blending } = {}) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending,
    uniforms: { uPx: { value: 1000 }, uColor: { value: new Color(color) } },
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uPx;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPx / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.15, d);
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
}
