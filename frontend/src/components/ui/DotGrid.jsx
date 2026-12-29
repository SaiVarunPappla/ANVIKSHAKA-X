import { useEffect, useRef, useCallback } from 'react';
import './DotGrid.css';

export default function DotGrid({
  baseColor = '#1b3b31',
  activeColor = '#2dd4bf',
  shape = 'circle',
  dotSize = 5,
  gap = 18,
  proximity = 140,
  strength = 1,
  bounce = 0.6,
  tension = 0.4,
  returnDuration = 0.8,
  shockRadius = 320,
  shockStrength = 5,
  swell = 0.8,
  stretch = 0.5,
  glow = 0.5,
  fade = 0.15,
  opacity = 0.85,
  intro = true,
  mouseInteraction = true,
  clickShock = true,
  className = '',
}) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const stateRef = useRef({
    pointerX: -9999,
    pointerY: -9999,
    shockwaves: [],
    isIntersecting: true,
    prefersReducedMotion: false,
    introProgress: intro ? 0 : 1,
  });

  const hexToRgb = useCallback((hex) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? [parseInt(result[1], 16) / 255, parseInt(result[2], 16) / 255, parseInt(result[3], 16) / 255]
      : [0, 0, 0];
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: false });
    if (!gl) {
      console.warn('WebGL2 not supported');
      return;
    }

    const state = stateRef.current;
    state.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Vertex shader with full 3D spring physics
    const vertexShaderSource = `#version 300 es
      precision highp float;
      
      in vec2 a_position;
      in vec2 a_offset;
      
      uniform vec2 u_resolution;
      uniform vec2 u_pointer;
      uniform float u_time;
      uniform float u_proximity;
      uniform float u_strength;
      uniform float u_bounce;
      uniform float u_tension;
      uniform float u_dotSize;
      uniform float u_swell;
      uniform float u_stretch;
      uniform float u_introProgress;
      
      flat out vec3 v_baseColor;
      flat out vec3 v_activeColor;
      out float v_intensity;
      out float v_shockIntensity;
      
      uniform vec3 u_baseColor;
      uniform vec3 u_activeColor;
      uniform float u_shockwaveCount;
      uniform vec4 u_shockwaves[16];
      
      void main() {
        vec2 worldPos = a_offset;
        vec2 pixelPos = worldPos;
        
        // Intro animation: pop-in from center
        float introPush = 0.0;
        if (u_introProgress < 1.0) {
          vec2 center = u_resolution * 0.5;
          float distFromCenter = length(pixelPos - center);
          float introWave = smoothstep(0.0, u_resolution.x * 0.7, distFromCenter - u_introProgress * u_resolution.x * 0.7);
          introPush = introWave * 50.0 * (1.0 - u_introProgress);
        }
        
        // Cursor proximity spring physics
        float dist = distance(pixelPos, u_pointer);
        float influence = smoothstep(u_proximity, 0.0, dist);
        
        float spring = 0.0;
        if (influence > 0.0) {
          float angle = atan(pixelPos.y - u_pointer.y, pixelPos.x - u_pointer.x);
          float pushDist = influence * u_strength * 24.0;
          spring = pushDist * (1.0 - influence * u_bounce) * (1.0 + u_tension);
          worldPos += vec2(cos(angle), sin(angle)) * spring;
          
          // Swell effect: dot size expansion
          float swellFactor = influence * u_swell;
          worldPos += a_position * u_dotSize * swellFactor;
        }
        
        // Click shockwave ripples
        float shockIntensity = 0.0;
        for (int i = 0; i < 16; i++) {
          if (float(i) >= u_shockwaveCount) break;
          vec4 shock = u_shockwaves[i];
          vec2 shockCenter = shock.xy;
          float shockRadius = shock.z;
          float shockStrength = shock.w;
          
          float shockDist = distance(pixelPos, shockCenter);
          float wave = abs(shockDist - shockRadius);
          if (wave < 30.0) {
            shockIntensity += (1.0 - wave / 30.0) * shockStrength;
            
            // Stretch effect: directional push
            float shockAngle = atan(pixelPos.y - shockCenter.y, pixelPos.x - shockCenter.x);
            float shockPush = (1.0 - wave / 30.0) * shockStrength * u_stretch * 15.0;
            worldPos += vec2(cos(shockAngle), sin(shockAngle)) * shockPush;
          }
        }
        
        // Intro push
        worldPos += normalize(pixelPos - u_resolution * 0.5) * introPush;
        
        vec2 finalPos = worldPos + a_position * u_dotSize;
        vec2 clipSpace = (finalPos / u_resolution) * 2.0 - 1.0;
        gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
        
        v_baseColor = u_baseColor;
        v_activeColor = u_activeColor;
        v_intensity = influence;
        v_shockIntensity = clamp(shockIntensity, 0.0, 1.0);
      }
    `;

    // Fragment shader with glow
    const fragmentShaderSource = `#version 300 es
      precision highp float;
      
      flat in vec3 v_baseColor;
      flat in vec3 v_activeColor;
      in float v_intensity;
      in float v_shockIntensity;
      
      uniform float u_opacity;
      uniform float u_fade;
      uniform float u_glow;
      
      out vec4 fragColor;
      
      void main() {
        vec3 color = mix(v_baseColor, v_activeColor, v_intensity);
        if (v_shockIntensity > 0.0) {
          color = mix(color, v_activeColor, v_shockIntensity * 0.8);
        }
        
        float alpha = u_opacity;
        if (v_intensity > 0.0) {
          alpha = mix(u_opacity, u_opacity * (1.0 + u_glow), v_intensity);
        }
        if (v_shockIntensity > 0.0) {
          alpha = mix(alpha, min(alpha * 1.5, 1.0), v_shockIntensity);
        }
        
        fragColor = vec4(color, alpha);
      }
    `;

    function compileShader(source, type) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vertexShader = compileShader(vertexShaderSource, gl.VERTEX_SHADER);
    const fragmentShader = compileShader(fragmentShaderSource, gl.FRAGMENT_SHADER);
    if (!vertexShader || !fragmentShader) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return;
    }

    gl.useProgram(program);

    // Quad vertices (shape handled by size)
    const quadVertices = new Float32Array([
      -0.5, -0.5,
       0.5, -0.5,
      -0.5,  0.5,
       0.5,  0.5,
    ]);

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, quadVertices, gl.STATIC_DRAW);

    const positionLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(positionLoc, 0);

    const offsetLoc = gl.getAttribLocation(program, 'a_offset');
    const offsetBuffer = gl.createBuffer();

    // Uniforms
    const u_resolution = gl.getUniformLocation(program, 'u_resolution');
    const u_pointer = gl.getUniformLocation(program, 'u_pointer');
    const u_time = gl.getUniformLocation(program, 'u_time');
    const u_proximity = gl.getUniformLocation(program, 'u_proximity');
    const u_strength = gl.getUniformLocation(program, 'u_strength');
    const u_bounce = gl.getUniformLocation(program, 'u_bounce');
    const u_tension = gl.getUniformLocation(program, 'u_tension');
    const u_dotSize = gl.getUniformLocation(program, 'u_dotSize');
    const u_opacity = gl.getUniformLocation(program, 'u_opacity');
    const u_fade = gl.getUniformLocation(program, 'u_fade');
    const u_glow = gl.getUniformLocation(program, 'u_glow');
    const u_swell = gl.getUniformLocation(program, 'u_swell');
    const u_stretch = gl.getUniformLocation(program, 'u_stretch');
    const u_introProgress = gl.getUniformLocation(program, 'u_introProgress');
    const u_baseColor = gl.getUniformLocation(program, 'u_baseColor');
    const u_activeColor = gl.getUniformLocation(program, 'u_activeColor');
    const u_shockwaveCount = gl.getUniformLocation(program, 'u_shockwaveCount');
    const u_shockwaves = gl.getUniformLocation(program, 'u_shockwaves');

    const baseRgb = hexToRgb(baseColor);
    const activeRgb = hexToRgb(activeColor);

    gl.uniform3f(u_baseColor, baseRgb[0], baseRgb[1], baseRgb[2]);
    gl.uniform3f(u_activeColor, activeRgb[0], activeRgb[1], activeRgb[2]);
    gl.uniform1f(u_proximity, proximity);
    gl.uniform1f(u_strength, strength);
    gl.uniform1f(u_bounce, bounce);
    gl.uniform1f(u_tension, tension);
    gl.uniform1f(u_dotSize, dotSize);
    gl.uniform1f(u_opacity, opacity);
    gl.uniform1f(u_fade, fade);
    gl.uniform1f(u_glow, glow);
    gl.uniform1f(u_swell, swell);
    gl.uniform1f(u_stretch, stretch);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let instanceCount = 0;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u_resolution, canvas.width, canvas.height);

      // Rebuild grid
      const cols = Math.ceil(canvas.width / gap) + 1;
      const rows = Math.ceil(canvas.height / gap) + 1;
      instanceCount = cols * rows;

      const offsets = new Float32Array(instanceCount * 2);
      let idx = 0;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          offsets[idx++] = col * gap;
          offsets[idx++] = row * gap;
        }
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, offsetBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(offsetLoc);
      gl.vertexAttribPointer(offsetLoc, 2, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(offsetLoc, 1);
    }

    const startTime = Date.now();

    function render(time) {
      if (!state.isIntersecting || state.prefersReducedMotion) {
        animationRef.current = requestAnimationFrame(render);
        return;
      }

      // Intro animation progress
      if (intro && state.introProgress < 1) {
        const elapsed = Date.now() - startTime;
        state.introProgress = Math.min(1, elapsed / (returnDuration * 1000));
        gl.uniform1f(u_introProgress, state.introProgress);
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform2f(u_pointer, state.pointerX, state.pointerY);
      gl.uniform1f(u_time, time * 0.001);

      // Update shockwaves
      state.shockwaves = state.shockwaves.filter(sw => {
        sw.radius += (shockRadius / 100) * 2;
        sw.strength *= 0.96;
        return sw.strength > 0.01 && sw.radius < shockRadius;
      });

      const shockData = new Float32Array(16 * 4);
      state.shockwaves.forEach((sw, i) => {
        if (i < 16) {
          shockData[i * 4] = sw.x;
          shockData[i * 4 + 1] = sw.y;
          shockData[i * 4 + 2] = sw.radius;
          shockData[i * 4 + 3] = sw.strength;
        }
      });
      gl.uniform1f(u_shockwaveCount, Math.min(state.shockwaves.length, 16));
      gl.uniform4fv(u_shockwaves, shockData);

      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, instanceCount);
      animationRef.current = requestAnimationFrame(render);
    }

    resize();
    animationRef.current = requestAnimationFrame(render);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        state.isIntersecting = entry.isIntersecting;
      },
      { threshold: 0 }
    );
    intersectionObserver.observe(canvas);

    const handlePointerMove = (e) => {
      if (state.prefersReducedMotion || !mouseInteraction) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      state.pointerX = (e.clientX - rect.left) * dpr;
      state.pointerY = (e.clientY - rect.top) * dpr;
    };

    const handlePointerLeave = () => {
      state.pointerX = -9999;
      state.pointerY = -9999;
    };

    const handleClick = (e) => {
      if (state.prefersReducedMotion || !clickShock) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const x = (e.clientX - rect.left) * dpr;
      const y = (e.clientY - rect.top) * dpr;
      state.shockwaves.push({ x, y, radius: 0, strength: shockStrength });
    };

    if (mouseInteraction) {
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerleave', handlePointerLeave);
    }
    if (clickShock) {
      canvas.addEventListener('click', handleClick);
    }

    return () => {
      cancelAnimationFrame(animationRef.current);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      if (mouseInteraction) {
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerleave', handlePointerLeave);
      }
      if (clickShock) {
        canvas.removeEventListener('click', handleClick);
      }
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      gl.deleteBuffer(quadBuffer);
      gl.deleteBuffer(offsetBuffer);
    };
  }, [
    baseColor, activeColor, dotSize, gap, opacity, fade, glow, 
    proximity, strength, bounce, tension, returnDuration,
    shockRadius, shockStrength, swell, stretch, intro, 
    mouseInteraction, clickShock, hexToRgb
  ]);

  return <canvas ref={canvasRef} className={`dot-grid ${className}`} />;
}
