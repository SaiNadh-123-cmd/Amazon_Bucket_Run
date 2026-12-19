"use client";

import { useEffect, useRef } from "react";

interface SnowParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speedY: number;
  driftBase: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
  depth: number;
  isDrop: boolean;
}

export function SnowfallCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let animationFrameId = 0;
    let particles: SnowParticle[] = [];

    // Cursor state updated via passive window listener (canvas stays pointer-events: none)
    const mouse = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      active: false,
      lastMoveAt: 0,
    };

    const createParticle = (randomY: boolean): SnowParticle => {
      const depth = Math.random(); // 0 = far/small/slow, 1 = near/larger/faster
      const isDrop = Math.random() > 0.8;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -14 - Math.random() * 48,
        vx: 0,
        vy: 0,
        radius: 0.85 + depth * 2.25,
        speedY: 0.4 + depth * 1.25,
        driftBase: (Math.random() - 0.5) * 0.22,
        swayAmp: 0.24 + depth * 0.58,
        swayFreq: 0.005 + Math.random() * 0.01,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.22 + depth * 0.42,
        depth,
        isDrop,
      };
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(
        Math.max(Math.floor((width * height) / 11500), 60),
        140
      );
      particles = Array.from({ length: targetCount }, () => createParticle(true));
    };

    const handleMouseMove = (event: MouseEvent) => {
      const now = performance.now();
      if (mouse.active) {
        const dt = Math.max(now - mouse.lastMoveAt, 8);
        const rawVx = ((event.clientX - mouse.x) / dt) * 16;
        const rawVy = ((event.clientY - mouse.y) / dt) * 16;
        // Blend smoothly & clamp velocity to avoid harsh teleports
        mouse.vx = mouse.vx * 0.55 + Math.max(-28, Math.min(28, rawVx)) * 0.45;
        mouse.vy = mouse.vy * 0.55 + Math.max(-28, Math.min(28, rawVy)) * 0.45;
      }
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.active = true;
      mouse.lastMoveAt = now;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
      mouse.vx = 0;
      mouse.vy = 0;
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave, { passive: true });

    let time = 0;
    const INTERACTION_RADIUS = 165;
    const INTERACTION_RADIUS_SQ = INTERACTION_RADIUS * INTERACTION_RADIUS;

    const render = () => {
      time += 1;
      ctx.clearRect(0, 0, width, height);

      // Gently decay mouse velocity when cursor pauses
      mouse.vx *= 0.92;
      mouse.vy *= 0.92;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          // Mouse repulsion + cursor wind-gust response
          if (mouse.active) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const distSq = dx * dx + dy * dy;

            if (distSq > 0.01 && distSq < INTERACTION_RADIUS_SQ) {
              const dist = Math.sqrt(distSq);
              const influence = 1 - dist / INTERACTION_RADIUS;
              const smoothForce = influence * influence;
              const depthScale = 0.55 + p.depth * 0.85;

              // Repel radially away from pointer
              const nx = dx / dist;
              const ny = dy / dist;
              p.vx += nx * smoothForce * 0.82 * depthScale;
              p.vy += ny * smoothForce * 0.42 * depthScale;

              // Follow directional breeze created by cursor velocity
              p.vx += mouse.vx * smoothForce * 0.085 * depthScale;
              p.vy += mouse.vy * smoothForce * 0.045 * depthScale;
            }
          }

          // Smooth air damping so particles glide naturally back to steady fall
          p.vx *= 0.94;
          p.vy *= 0.94;

          const sway = Math.sin(time * p.swayFreq + p.phase) * p.swayAmp;
          p.x += p.driftBase + sway + p.vx;
          p.y += p.speedY + p.vy;

          if (p.y > height + 20) {
            particles[i] = createParticle(false);
            continue;
          }
          if (p.x > width + 20) p.x = -16;
          if (p.x < -20) p.x = width + 16;
        }

        // Crisp frosted white/icy snowflakes visible over both snowy video and solid Blue Ice cards
        if (p.isDrop) {
          // Delicate translucent falling drop tilted slightly with cursor velocity
          const tailX = p.x - p.vx * 1.4;
          const tailY = p.y - p.radius * 4.4;
          const grad = ctx.createLinearGradient(tailX, tailY, p.x, p.y);
          grad.addColorStop(0, "rgba(224, 242, 254, 0)");
          grad.addColorStop(1, `rgba(240, 249, 255, ${Math.min(0.9, p.opacity * 1.15)})`);

          ctx.beginPath();
          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.max(0.9, p.radius * 0.58);
          ctx.lineCap = "round";
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else {
          // Soft bokeh snowflake in bright frosty white
          const glowRadius = p.radius * 2.35;
          const radial = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowRadius);
          radial.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, p.opacity * 1.25)})`);
          radial.addColorStop(0.45, `rgba(224, 242, 254, ${p.opacity * 0.65})`);
          radial.addColorStop(1, "rgba(186, 230, 253, 0)");

          ctx.beginPath();
          ctx.fillStyle = radial;
          ctx.arc(p.x, p.y, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        animationFrameId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
