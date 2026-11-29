import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { AriMood, HUB_ZONES, HubUserRole, HubZoneId } from '../../types/hub3d.types';

const _targetVec = new THREE.Vector3();

function createStudioFloorTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#efe9e0';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle warm architectural travertine tile seams
  ctx.strokeStyle = 'rgba(180, 155, 110, 0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Fine mineral specks
  for (let i = 0; i < 600; i++) {
    const x = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * 512;
    const y = Math.abs((Math.sin(i * 78.233) * 19341.123) % 1) * 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(212, 175, 55, 0.08)' : 'rgba(120, 105, 85, 0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(anisotropy || 4, 8);
  return tex;
}

function createScreenTexture(title: string, subtitle: string, accentHex: string, lines: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#14141B');
  grad.addColorStop(1, '#1E1F2A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 300);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(title.toUpperCase(), 32, 54);

  ctx.fillStyle = '#B8BDC9';
  ctx.font = '15px sans-serif';
  ctx.fillText(subtitle, 32, 82);

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(32, 104, 448, 2);

  lines.forEach((line, idx) => {
    ctx.fillStyle = '#F5F1EB';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`• ${line}`, 36, 144 + idx * 40);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const SignPlate: React.FC<{
  text: string;
  position: [number, number, number];
  color?: string;
  width?: number;
  height?: number;
}> = ({ text, position, color = '#1F232B', width = 2.0, height = 0.36 }) => {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 96);
    ctx.font = '800 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 48);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text, color]);

  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
};

export const StudioFloor: React.FC<{ isSoftwareGl: boolean }> = ({ isSoftwareGl }) => {
  const { gl } = useThree();
  const floorTex = useMemo(
    () => createStudioFloorTexture(isSoftwareGl ? 1 : gl.capabilities.getMaxAnisotropy()),
    [gl, isSoftwareGl]
  );

  useEffect(() => () => floorTex.dispose(), [floorTex]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={!isSoftwareGl}>
        <circleGeometry args={[18, 64]} />
        <meshStandardMaterial
          map={floorTex}
          roughness={0.82}
          metalness={0.05}
          envMapIntensity={0.45}
        />
      </mesh>
      {/* Brushed brass center compass inlay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[2.35, 2.45, 64]} />
        <meshStandardMaterial
          color="#d4af37"
          roughness={0.25}
          metalness={0.88}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    </group>
  );
};

interface ZoneProps {
  active: boolean;
  hovered?: boolean;
  isSoftwareGl: boolean;
  onSelectZone: () => void;
  onSelectStand: (title: string, detail: string) => void;
  onHoverChange?: (hovered: boolean) => void;
}

export const WelcomeHallZone: React.FC<ZoneProps> = ({ active, hovered, isSoftwareGl, onSelectZone, onSelectStand, onHoverChange }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.25;
    }
  });

  return (
    <group
      position={[0, 0, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange?.(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHoverChange?.(false);
      }}
    >
      {/* Travertine / Gold plinth */}
      <mesh position={[0, 0.06, 0]} receiveShadow={!isSoftwareGl} onClick={(e) => { e.stopPropagation(); onSelectZone(); }}>
        <cylinderGeometry args={[1.65, 1.8, 0.12, 32]} />
        <meshStandardMaterial
          color={active ? '#d4af37' : hovered ? '#dfd2ba' : '#e7e2da'}
          roughness={0.35}
          metalness={active ? 0.45 : 0.08}
        />
      </mesh>
      {/* Reception counter */}
      <mesh
        position={[0, 0.56, -0.55]}
        castShadow={!isSoftwareGl}
        onClick={(e) => {
          e.stopPropagation();
          onSelectStand('Стійка Magic Lash HUB', 'Центральна навігація між напрямками Magic Lash, InLei® та навчальними модулями.');
        }}
      >
        <cylinderGeometry args={[0.95, 1.05, 0.86, 24, 1, false, -Math.PI * 0.35, Math.PI * 0.7]} />
        <meshStandardMaterial color="#1F212B" roughness={0.45} metalness={0.25} />
      </mesh>
      {/* Warm marble countertop */}
      <mesh position={[0, 1.01, -0.55]}>
        <cylinderGeometry args={[1.0, 1.0, 0.05, 24, 1, false, -Math.PI * 0.35, Math.PI * 0.7]} />
        <meshStandardMaterial color="#f5f1eb" roughness={0.22} metalness={0.1} />
      </mesh>
      {/* Architectural gold portal */}
      <mesh position={[-1.55, 1.35, -0.8]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.1, 2.5, 0.1]} />
        <meshStandardMaterial color="#252834" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[1.55, 1.35, -0.8]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.1, 2.5, 0.1]} />
        <meshStandardMaterial color="#252834" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 2.6, -0.8]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[3.22, 0.12, 0.16]} />
        <meshStandardMaterial color="#d4af37" roughness={0.22} metalness={0.9} />
      </mesh>
      {/* Rotating HUB emblem */}
      <mesh ref={ringRef} position={[0, 1.95, -0.75]}>
        <torusGeometry args={[0.52, 0.025, 12, 48]} />
        <meshStandardMaterial
          color="#d4af37"
          emissive="#b48a1e"
          emissiveIntensity={active ? 0.85 : 0.25}
          roughness={0.2}
          metalness={0.88}
        />
      </mesh>
      <SignPlate text="MAGIC LASH HUB" position={[0, 2.9, -0.76]} color="#16161d" width={2.2} height={0.4} />
    </group>
  );
};

export const MagicLashZone: React.FC<ZoneProps> = ({ active, hovered, isSoftwareGl, onSelectZone, onSelectStand, onHoverChange }) => {
  const screenTex = useMemo(
    () =>
      createScreenTexture('Magic Lash System', 'Geometry · Retention · Volumes', '#C084FC', [
        'Постановка руки та ізоляція',
        'Архітектура та моделювання погляду',
        'Робота з клеєм та мікрокліматом',
      ]),
    []
  );
  useEffect(() => () => screenTex.dispose(), [screenTex]);

  return (
    <group
      position={[-4.2, 0, -1.5]}
      rotation={[0, 0.32, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange?.(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHoverChange?.(false);
      }}
    >
      <mesh position={[0, 0.06, 0]} receiveShadow={!isSoftwareGl} onClick={(e) => { e.stopPropagation(); onSelectZone(); }}>
        <cylinderGeometry args={[1.55, 1.68, 0.12, 32]} />
        <meshStandardMaterial
          color={active ? '#d4af37' : hovered ? '#dfd2ba' : '#e7e2da'}
          roughness={0.35}
          metalness={active ? 0.45 : 0.08}
        />
      </mesh>

      {/* Workstation pedestal */}
      <mesh
        position={[0, 0.52, 0.25]}
        castShadow={!isSoftwareGl}
        onClick={(e) => {
          e.stopPropagation();
          onSelectStand('Робочий стенд Magic Lash', 'Картки моделювання погляду, підбір вигинів C/CC/D/L та контроль чистоти склейок.');
        }}
      >
        <boxGeometry args={[1.45, 0.8, 0.68]} />
        <meshStandardMaterial color="#1E202E" roughness={0.5} metalness={0.25} />
      </mesh>
      {/* Brushed steel tray */}
      <mesh position={[-0.3, 0.94, 0.25]} castShadow={!isSoftwareGl}>
        <boxGeometry args={[0.48, 0.04, 0.34]} />
        <meshStandardMaterial color="#E5E7EB" roughness={0.18} metalness={0.92} />
      </mesh>
      {[0, 1, 2].map(i => (
        <mesh key={i} position={[-0.3, 0.97, 0.15 + i * 0.09]}>
          <boxGeometry args={[0.36, 0.015, 0.035]} />
          <meshStandardMaterial color="#16161d" roughness={0.85} metalness={0.05} />
        </mesh>
      ))}
      {/* Precision adhesive bottle */}
      <group position={[0.32, 0.92, 0.26]}>
        <mesh position={[0, 0.08, 0]} castShadow={!isSoftwareGl}>
          <cylinderGeometry args={[0.055, 0.06, 0.16, 20]} />
          <meshStandardMaterial color="#16161d" roughness={0.3} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <coneGeometry args={[0.04, 0.08, 16]} />
          <meshStandardMaterial color="#A855F7" roughness={0.25} metalness={0.75} />
        </mesh>
      </group>

      {/* Studio Ring Lamp */}
      <mesh position={[0.85, 1.05, -0.05]}>
        <cylinderGeometry args={[0.028, 0.035, 1.9, 16]} />
        <meshStandardMaterial color="#9CA3AF" roughness={0.2} metalness={0.9} />
      </mesh>
      <mesh position={[0.52, 1.95, 0.06]} rotation={[0.25, -0.3, 0]}>
        <torusGeometry args={[0.28, 0.025, 12, 32]} />
        <meshStandardMaterial color="#FFFFFF" emissive="#E9D5FF" emissiveIntensity={active ? 1.1 : 0.4} roughness={0.2} metalness={0.2} />
      </mesh>

      {/* Diagnostic Screen */}
      <group position={[0, 1.42, -0.78]}>
        <mesh castShadow={!isSoftwareGl}>
          <boxGeometry args={[1.9, 1.18, 0.07]} />
          <meshStandardMaterial color="#181A24" roughness={0.4} metalness={0.55} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[1.78, 1.08]} />
          <meshStandardMaterial map={screenTex} emissive="#FFFFFF" emissiveMap={screenTex} emissiveIntensity={0.35} roughness={0.2} />
        </mesh>
      </group>
      <SignPlate text="MAGIC LASH" position={[0, 2.24, -0.76]} color="#581C87" width={1.8} height={0.32} />
    </group>
  );
};

export const InLeiZone: React.FC<ZoneProps> = ({ active, hovered, isSoftwareGl, onSelectZone, onSelectStand, onHoverChange }) => {
  const screenTex = useMemo(
    () =>
      createScreenTexture('InLei® Lash Filler 25.9', 'Made in Italy · Clinical Efficacy', '#F59E0B', [
        'Form 1 · Fix 2 · Filler 3 протокол',
        'Підбір бігуді-валиків та натяжіння',
        'Гіпоалергенна формула та таймінги',
      ]),
    []
  );
  useEffect(() => () => screenTex.dispose(), [screenTex]);

  return (
    <group
      position={[4.2, 0, -1.5]}
      rotation={[0, -0.32, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange?.(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHoverChange?.(false);
      }}
    >
      <mesh position={[0, 0.06, 0]} receiveShadow={!isSoftwareGl} onClick={(e) => { e.stopPropagation(); onSelectZone(); }}>
        <cylinderGeometry args={[1.55, 1.68, 0.12, 32]} />
        <meshStandardMaterial
          color={active ? '#d4af37' : hovered ? '#dfd2ba' : '#e7e2da'}
          roughness={0.35}
          metalness={active ? 0.45 : 0.08}
        />
      </mesh>

      {/* Display podium */}
      <mesh
        position={[0, 0.5, 0.25]}
        castShadow={!isSoftwareGl}
        onClick={(e) => {
          e.stopPropagation();
          onSelectStand('Стенд системи InLei®', 'Італійська триетапна система ламінування та філера вій: точні експозиції, валики та контроль pH.');
        }}
      >
        <cylinderGeometry args={[0.8, 0.9, 0.8, 32]} />
        <meshStandardMaterial color="#1D1B24" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.92, 0.25]}>
        <cylinderGeometry args={[0.83, 0.83, 0.04, 32]} />
        <meshStandardMaterial color="#d4af37" roughness={0.18} metalness={0.92} />
      </mesh>

      {/* 3 Iconic InLei Vials */}
      {[
        { x: -0.3, color: '#FDE68A', cap: '#D97706' },
        { x: 0, color: '#F59E0B', cap: '#B45309' },
        { x: 0.3, color: '#FBBF24', cap: '#92400E' },
      ].map((vial, idx) => (
        <group key={idx} position={[vial.x, 0.94, 0.22]}>
          <mesh position={[0, 0.13, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.07, 0.075, 0.26, 20]} />
            <meshStandardMaterial color={vial.color} roughness={0.18} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.29, 0]}>
            <cylinderGeometry args={[0.045, 0.05, 0.075, 16]} />
            <meshStandardMaterial color={vial.cap} roughness={0.2} metalness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Diagnostic Screen */}
      <group position={[0, 1.42, -0.78]}>
        <mesh castShadow={!isSoftwareGl}>
          <boxGeometry args={[1.9, 1.18, 0.07]} />
          <meshStandardMaterial color="#181A24" roughness={0.4} metalness={0.55} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[1.78, 1.08]} />
          <meshStandardMaterial map={screenTex} emissive="#FFFFFF" emissiveMap={screenTex} emissiveIntensity={0.35} roughness={0.2} />
        </mesh>
      </group>
      <SignPlate text="INLEI® SYSTEM" position={[0, 2.24, -0.76]} color="#92400E" width={1.9} height={0.34} />
    </group>
  );
};

export const InstructorLabZone: React.FC<ZoneProps & { accessible: boolean }> = ({
  active,
  hovered,
  accessible,
  isSoftwareGl,
  onSelectZone,
  onSelectStand,
  onHoverChange,
}) => {
  const screenTex = useMemo(
    () =>
      createScreenTexture('Instructor Lab', 'Practice Scenarios & QA', '#38BDF8', [
        'Методичні матеріали Маргарити Гуліної',
        'Розбір типових помилок початківців',
        'Чеклісти атестації на моделях',
      ]),
    []
  );
  useEffect(() => () => screenTex.dispose(), [screenTex]);

  return (
    <group
      position={[-2.8, 0, -5.5]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange?.(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHoverChange?.(false);
      }}
    >
      <mesh position={[0, 0.06, 0]} receiveShadow={!isSoftwareGl} onClick={(e) => { e.stopPropagation(); onSelectZone(); }}>
        <cylinderGeometry args={[1.55, 1.68, 0.12, 32]} />
        <meshStandardMaterial
          color={active ? '#d4af37' : hovered ? '#dfd2ba' : '#e7e2da'}
          roughness={0.35}
          metalness={active ? 0.45 : 0.08}
        />
      </mesh>
      {/* Desk */}
      <mesh
        position={[0, 0.52, 0.15]}
        castShadow={!isSoftwareGl}
        onClick={(e) => {
          e.stopPropagation();
          onSelectStand('Методична панель викладача', 'Шаблони перевірки практики, стандарти якості та типові помилки студентів.');
        }}
      >
        <boxGeometry args={[1.75, 0.8, 0.72]} />
        <meshStandardMaterial color="#1A2234" roughness={0.45} metalness={0.35} />
      </mesh>
      <mesh position={[-0.5, 0.96, 0.2]} rotation={[0, 0.15, 0]}>
        <boxGeometry args={[0.36, 0.07, 0.26]} />
        <meshStandardMaterial color="#38BDF8" roughness={0.65} metalness={0.05} />
      </mesh>
      <mesh position={[0, 1.44, -0.68]}>
        <boxGeometry args={[1.95, 1.15, 0.08]} />
        <meshStandardMaterial color="#0F172A" roughness={0.4} metalness={0.55} />
      </mesh>
      <mesh position={[0, 1.44, -0.63]}>
        <planeGeometry args={[1.82, 1.05]} />
        <meshStandardMaterial
          map={screenTex}
          emissive="#FFFFFF"
          emissiveMap={screenTex}
          emissiveIntensity={accessible ? (active ? 0.45 : hovered ? 0.38 : 0.25) : 0.08}
          roughness={0.2}
        />
      </mesh>
      <SignPlate
        text="INSTRUCTOR LAB"
        position={[0, 2.24, -0.64]}
        color="#0369A1"
        width={2.0}
        height={0.34}
      />
    </group>
  );
};

export const AdminControlZone: React.FC<ZoneProps & {
  accessible: boolean;
  stats: { courses: number; students: number; openInvoices: number };
}> = ({ active, hovered, accessible, stats, isSoftwareGl, onSelectZone, onSelectStand, onHoverChange }) => {
  const screenTex = useMemo(
    () =>
      createScreenTexture('HUB Control Tower', 'Operations & Telemetry', '#10B981', [
        `Програм у каталозі: ${stats.courses}`,
        `Студентів у базі: ${stats.students}`,
        `Відкритих рахунків: ${stats.openInvoices}`,
      ]),
    [stats.courses, stats.students, stats.openInvoices]
  );
  useEffect(() => () => screenTex.dispose(), [screenTex]);

  return (
    <group
      position={[2.8, 0, -5.5]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHoverChange?.(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHoverChange?.(false);
      }}
    >
      <mesh position={[0, 0.06, 0]} receiveShadow={!isSoftwareGl} onClick={(e) => { e.stopPropagation(); onSelectZone(); }}>
        <cylinderGeometry args={[1.55, 1.68, 0.12, 32]} />
        <meshStandardMaterial
          color={active ? '#d4af37' : hovered ? '#dfd2ba' : '#e7e2da'}
          roughness={0.35}
          metalness={active ? 0.45 : 0.08}
        />
      </mesh>
      <mesh
        position={[0, 0.56, 0.18]}
        castShadow={!isSoftwareGl}
        onClick={(e) => {
          e.stopPropagation();
          onSelectStand('Диспетчерська Magic Lash HUB', `Активно програм: ${stats.courses}, студентів: ${stats.students}, відкритих рахунків: ${stats.openInvoices}.`);
        }}
      >
        <cylinderGeometry args={[0.98, 1.08, 0.86, 6]} />
        <meshStandardMaterial color="#162221" roughness={0.4} metalness={0.45} />
      </mesh>
      <mesh position={[0, 1.46, -0.68]}>
        <boxGeometry args={[2.0, 1.18, 0.08]} />
        <meshStandardMaterial color="#0F172A" roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh position={[0, 1.46, -0.63]}>
        <planeGeometry args={[1.88, 1.06]} />
        <meshStandardMaterial
          map={screenTex}
          emissive="#FFFFFF"
          emissiveMap={screenTex}
          emissiveIntensity={accessible ? (active ? 0.45 : hovered ? 0.38 : 0.25) : 0.08}
          roughness={0.2}
        />
      </mesh>
      <SignPlate
        text="ADMIN CONTROL"
        position={[0, 2.26, -0.64]}
        color="#047857"
        width={2.0}
        height={0.34}
      />
    </group>
  );
};

const MOOD_GLOW: Record<AriMood, string> = {
  idle: '#10b981',
  greeting: '#34d399',
  listening: '#38bdf8',
  guiding: '#d4af37',
  happy: '#10b981',
};

export const AriGuide3D: React.FC<{
  activeZone: HubZoneId;
  mood: AriMood;
  role: HubUserRole;
  isSoftwareGl: boolean;
  onClickAri: () => void;
}> = ({ activeZone, mood, isSoftwareGl, onClickAri }) => {
  const groupRef = useRef<THREE.Group>(null);
  const catRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Mesh>(null);

  const targetPos = HUB_ZONES[activeZone].ariPosition;
  const moodGlow = MOOD_GLOW[mood] || '#10b981';

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    _targetVec.set(targetPos[0], targetPos[1], targetPos[2]);
    groupRef.current.position.x = THREE.MathUtils.damp(groupRef.current.position.x, _targetVec.x, 4.5, delta);
    groupRef.current.position.z = THREE.MathUtils.damp(groupRef.current.position.z, _targetVec.z, 4.5, delta);

    const t = state.clock.elapsedTime;
    if (catRef.current) {
      catRef.current.position.y = Math.sin(t * 2.1) * 0.035;
      catRef.current.rotation.y = Math.sin(t * 0.75) * 0.16;
    }
    if (tailRef.current) {
      tailRef.current.rotation.z = Math.sin(t * 2.6) * 0.24;
    }
  });

  return (
    <group
      ref={groupRef}
      position={targetPos}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClickAri();
      }}
    >
      {/* Brushed Gold Base Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.32, 0.39, 36]} />
        <meshStandardMaterial
          color="#d4af37"
          emissive={moodGlow}
          emissiveIntensity={0.45}
          roughness={0.2}
          metalness={0.85}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      <group ref={catRef}>
        {/* Тіло чорної кішки ARI */}
        <mesh position={[0, 0.35, 0]} castShadow={!isSoftwareGl}>
          <capsuleGeometry args={[0.18, 0.32, 8, 16]} />
          <meshStandardMaterial color="#16161d" roughness={0.55} metalness={0.1} />
        </mesh>

        {/* Золотий нашийник із смарагдовим медальйоном */}
        <mesh position={[0, 0.54, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.145, 0.018, 10, 24]} />
          <meshStandardMaterial color="#d4af37" roughness={0.2} metalness={0.9} />
        </mesh>
        <mesh position={[0, 0.52, 0.16]}>
          <octahedronGeometry args={[0.032, 0]} />
          <meshStandardMaterial color="#34d399" emissive={moodGlow} emissiveIntensity={1.2} roughness={0.15} metalness={0.4} />
        </mesh>

        {/* Голова ARI */}
        <mesh position={[0, 0.72, 0.05]} castShadow={!isSoftwareGl}>
          <sphereGeometry args={[0.17, 20, 20]} />
          <meshStandardMaterial color="#16161d" roughness={0.52} metalness={0.1} />
        </mesh>

        {/* Котячі вушка */}
        <mesh position={[-0.1, 0.88, 0.03]} rotation={[0.1, 0, 0.28]} castShadow={!isSoftwareGl}>
          <coneGeometry args={[0.055, 0.13, 12]} />
          <meshStandardMaterial color="#16161d" roughness={0.55} />
        </mesh>
        <mesh position={[0.1, 0.88, 0.03]} rotation={[0.1, 0, -0.28]} castShadow={!isSoftwareGl}>
          <coneGeometry args={[0.055, 0.13, 12]} />
          <meshStandardMaterial color="#16161d" roughness={0.55} />
        </mesh>

        {/* Світні смарагдово-золоті очі */}
        <mesh position={[-0.06, 0.74, 0.19]}>
          <sphereGeometry args={[0.024, 12, 12]} />
          <meshStandardMaterial color="#34d399" emissive={moodGlow} emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[0.06, 0.74, 0.19]}>
          <sphereGeometry args={[0.024, 12, 12]} />
          <meshStandardMaterial color="#34d399" emissive={moodGlow} emissiveIntensity={1.6} />
        </mesh>

        {/* Плавний хвіст */}
        <mesh ref={tailRef} position={[0, 0.34, -0.24]} rotation={[-0.8, 0, 0]} castShadow={!isSoftwareGl}>
          <capsuleGeometry args={[0.035, 0.34, 6, 12]} />
          <meshStandardMaterial color="#16161d" roughness={0.55} />
        </mesh>
      </group>

      <SignPlate text="ARI • AI-ГІД" position={[0, 1.15, 0]} color="#16161d" width={1.35} height={0.26} />
    </group>
  );
};
