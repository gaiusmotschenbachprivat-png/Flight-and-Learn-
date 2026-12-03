// GLSL for a realistic Earth: day/night terminator from the real sun position, city lights,
// ocean specular, relief shading from a bump map and an atmospheric rim.

export const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }
`

export const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform sampler2D waterMap;
  uniform sampler2D bumpMap;
  uniform vec3 sunDir;
  uniform float bumpScale;
  uniform float dim;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  #include <common>
  #include <logdepthbuf_pars_fragment>

  // Relief shading: finite differences of the (bilinear-filtered) height map along east/north.
  vec3 perturb(vec3 n, vec2 uv) {
    vec2 texel = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float h0 = texture2D(bumpMap, uv).r;
    float hx = texture2D(bumpMap, uv + vec2(texel.x, 0.0)).r;
    float hy = texture2D(bumpMap, uv + vec2(0.0, texel.y)).r;
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-6, 0.0, 0.0));
    vec3 north = cross(n, east);
    return normalize(n - bumpScale * ((hx - h0) * east + (hy - h0) * north));
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vNormalW);
    vec3 nb = perturb(n, vUv);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float sunDot = dot(n, sunDir);
    float dayMix = smoothstep(-0.16, 0.2, sunDot);

    vec3 day = texture2D(dayMap, vUv).rgb;
    float water = texture2D(waterMap, vUv).r;
    float diff = clamp(dot(nb, sunDir) * 1.15 + 0.08, 0.0, 1.0);
    vec3 dayCol = day * (0.12 + 1.05 * diff);
    // slightly richer, deeper oceans
    dayCol = mix(dayCol, dayCol * vec3(0.78, 0.9, 1.12), water * 0.6);

    vec3 h = normalize(sunDir + viewDir);
    float spec = pow(max(dot(n, h), 0.0), 120.0) * water * 0.22;
    float glint = pow(max(dot(n, h), 0.0), 14.0) * water * 0.015;

    vec3 lights = texture2D(nightMap, vUv).rgb;
    lights = pow(lights, vec3(1.6)) * vec3(1.0, 0.78, 0.48) * 2.2;
    vec3 nightCol = day * 0.025 + lights * (1.0 - water * 0.8);

    vec3 col = mix(nightCol, dayCol, dayMix);
    col += (spec + glint) * vec3(1.0, 0.92, 0.8) * dayMix;

    // twilight band
    float twilight = smoothstep(-0.2, 0.0, sunDot) * (1.0 - smoothstep(0.0, 0.25, sunDot));
    col += vec3(0.22, 0.12, 0.16) * twilight * 0.12;

    // atmospheric rim
    float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
    col = mix(col, vec3(0.38, 0.62, 1.0) * (0.25 + 0.75 * dayMix), fres * 0.55);

    col *= dim;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

export const atmosphereVertex = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
    #include <logdepthbuf_vertex>
  }
`

export const atmosphereFragment = /* glsl */ `
  uniform vec3 sunDir;
  uniform float dim;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec3 viewDir = normalize(cameraPosition - vPosW);
    vec3 n = normalize(vNormalW);
    // back faces: 1 at the Earth's limb, fading to 0 at the outer edge of the shell
    float a = pow(clamp(-dot(n, viewDir) / 0.36, 0.0, 1.0), 2.4);
    float sun = smoothstep(-0.35, 0.45, dot(n, sunDir));
    vec3 col = mix(vec3(0.08, 0.14, 0.38), vec3(0.32, 0.6, 1.0), sun);
    a *= 0.25 + 0.75 * sun;
    gl_FragColor = vec4(col * a * 1.6 * dim, a * dim);
  }
`
