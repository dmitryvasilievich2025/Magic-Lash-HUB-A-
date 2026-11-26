import React, { useEffect, useRef } from 'react';

interface Props {
  className?: string;
  children?: React.ReactNode;
}

/**
 * 60 FPS Multi-layer Interactive Parallax Background
 * Uses direct DOM manipulation & RAF (no React re-renders)
 */
export const ParallaxBackground: React.FC<Props> = ({ className = '', children }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const orb1Ref = useRef<HTMLDivElement>(null);
  const orb2Ref = useRef<HTMLDivElement>(null);
  const orb3Ref = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let targetX = mouseX;
    let targetY = mouseY;
    let rafId: number;

    const handleMouseMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const animate = () => {
      // Linear interpolation (lerp) for ultra-smooth fluid movement
      mouseX += (targetX - mouseX) * 0.05;
      mouseY += (targetY - mouseY) * 0.05;

      const centerX = window.innerWidth / 2;
      const centerY = window.innerHeight / 2;
      const diffX = mouseX - centerX;
      const diffY = mouseY - centerY;

      // Layer 1: Purple Ambient Orb (depth: 0.04)
      if (orb1Ref.current) {
        orb1Ref.current.style.transform = `translate3d(${diffX * 0.04}px, ${diffY * 0.04}px, 0)`;
      }

      // Layer 2: Indigo Cyan Orb (depth: -0.06)
      if (orb2Ref.current) {
        orb2Ref.current.style.transform = `translate3d(${diffX * -0.06}px, ${diffY * -0.06}px, 0)`;
      }

      // Layer 3: Warm Lash Gold/Rose Orb (depth: 0.08)
      if (orb3Ref.current) {
        orb3Ref.current.style.transform = `translate3d(${diffX * 0.08}px, ${diffY * 0.08}px, 0)`;
      }

      // Layer 4: Perspective Cyber Grid (depth: -0.02)
      if (gridRef.current) {
        gridRef.current.style.transform = `translate3d(${diffX * -0.02}px, ${diffY * -0.02}px, 0) rotateX(${diffY * 0.01}deg) rotateY(${diffX * -0.01}deg)`;
      }

      // Layer 5: Cursor Interactive Spotlight
      if (spotlightRef.current) {
        spotlightRef.current.style.transform = `translate3d(${mouseX - 250}px, ${mouseY - 250}px, 0)`;
      }

      rafId = requestAnimationFrame(animate);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    rafId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative overflow-hidden pointer-events-none select-none ${className}`}>
      {/* Dynamic Cursor Spotlight */}
      <div
        ref={spotlightRef}
        className="absolute top-0 left-0 w-[500px] h-[500px] bg-gradient-to-r from-purple-500/10 to-indigo-500/5 rounded-full blur-[100px] pointer-events-none will-change-transform"
      />

      {/* Layer 1: Deep Purple Glow */}
      <div
        ref={orb1Ref}
        className="absolute -top-32 -left-32 w-[600px] h-[600px] bg-purple-600/15 rounded-full blur-[140px] will-change-transform"
      />

      {/* Layer 2: Electric Indigo Glow */}
      <div
        ref={orb2Ref}
        className="absolute top-1/3 -right-40 w-[550px] h-[550px] bg-indigo-600/15 rounded-full blur-[150px] will-change-transform"
      />

      {/* Layer 3: Lash Rose Gold Shimmer */}
      <div
        ref={orb3Ref}
        className="absolute -bottom-40 left-1/3 w-[650px] h-[650px] bg-pink-600/10 rounded-full blur-[160px] will-change-transform"
      />

      {/* Layer 4: 3D Grid Overlay */}
      <div
        ref={gridRef}
        className="absolute inset-0 bg-[linear-gradient(to_right,#1F232B0D_1px,transparent_1px),linear-gradient(to_bottom,#1F232B0D_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-70 will-change-transform"
      />

      {children}
    </div>
  );
};

export default ParallaxBackground;
