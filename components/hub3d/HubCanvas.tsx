import React, { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HUB_ZONES, HubUserRole } from '../../types/hub3d.types';
import { useHub3DStore } from '../../store/useHub3DStore';
import { CameraRig } from './CameraRig';
import {
  AdminControlZone,
  AriGuide3D,
  InLeiZone,
  InstructorLabZone,
  MagicLashZone,
  StudioFloor,
  WelcomeHallZone,
} from './ProceduralAssets';

// @react-three/fiber 9.x instantiates THREE.Clock internally inside createStore,
// which logs a deprecation notice on three@0.187+. Filter only that internal message.
let r3fClockWarningGuarded = false;
function installThreeClockWarningGuard() {
  if (r3fClockWarningGuarded || typeof console === 'undefined') return;
  r3fClockWarningGuarded = true;
  const origWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (first.includes('THREE.Clock: This module has been deprecated')) {
      return;
    }
    origWarn(...args);
  };
}
installThreeClockWarningGuard();

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    return () => {
      scene.environment = null;
      envTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
};

export interface HubCanvasProps {
  hubRole?: HubUserRole;
  stats?: { courses: number; students: number; openInvoices: number };
}

export function HubCanvas({
  hubRole,
  stats = { courses: 0, students: 0, openInvoices: 0 },
}: HubCanvasProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const storeRole = useHub3DStore((s) => s.role);
  const activeZone = useHub3DStore((s) => s.activeZone);
  const hoveredZone = useHub3DStore((s) => s.hoveredZone);
  const ariMood = useHub3DStore((s) => s.ariMood);
  const navigateToZone = useHub3DStore((s) => s.navigateToZone);
  const setHoveredZone = useHub3DStore((s) => s.setHoveredZone);
  const setAriMood = useHub3DStore((s) => s.setAriMood);
  const setAriMessage = useHub3DStore((s) => s.setAriMessage);
  const selectStandInfo = useHub3DStore((s) => s.selectStandInfo);

  const effectiveRole = hubRole ?? storeRole;

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const canInstructor = HUB_ZONES.instructor_lab.allowedRoles.includes(effectiveRole);
  const canAdmin = HUB_ZONES.admin_control.allowedRoles.includes(effectiveRole);

  const handleHoverChange = (zoneId: keyof typeof HUB_ZONES, isHovered: boolean) => {
    if (isHovered) {
      setHoveredZone(zoneId);
    } else if (useHub3DStore.getState().hoveredZone === zoneId) {
      setHoveredZone(null);
    }
  };

  return (
    <div className="relative w-full h-full bg-[#f5f1eb]">
      <Canvas
        shadows={isSoftwareGl ? false : 'percentage'}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        camera={{ position: [0, 3.2, 8.5], fov: 45, near: 0.1, far: 60 }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onPointerMissed={() => selectStandInfo(null)}
      >
        <color attach="background" args={['#f5f1eb']} />
        <fogExp2 attach="fog" args={['#f5f1eb', 0.022]} />

        <ambientLight intensity={0.72} />
        <hemisphereLight args={['#FFFDF9', '#D6CEC2', 0.45]} />
        <directionalLight
          position={[6, 10, 6]}
          intensity={1.15}
          color="#FFF8EE"
          castShadow={!isSoftwareGl}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
        />

        <Suspense fallback={null}>
          <StudioEnvironment />
          <StudioFloor isSoftwareGl={isSoftwareGl} />

          <WelcomeHallZone
            active={activeZone === 'welcome_hall'}
            hovered={hoveredZone === 'welcome_hall'}
            isSoftwareGl={isSoftwareGl}
            onSelectZone={() => navigateToZone('welcome_hall')}
            onHoverChange={(h) => handleHoverChange('welcome_hall', h)}
            onSelectStand={(title, detail) => selectStandInfo({ title, detail })}
          />

          <MagicLashZone
            active={activeZone === 'magic_lash_zone'}
            hovered={hoveredZone === 'magic_lash_zone'}
            isSoftwareGl={isSoftwareGl}
            onSelectZone={() => navigateToZone('magic_lash_zone')}
            onHoverChange={(h) => handleHoverChange('magic_lash_zone', h)}
            onSelectStand={(title, detail) => selectStandInfo({ title, detail })}
          />

          <InLeiZone
            active={activeZone === 'inlei_zone'}
            hovered={hoveredZone === 'inlei_zone'}
            isSoftwareGl={isSoftwareGl}
            onSelectZone={() => navigateToZone('inlei_zone')}
            onHoverChange={(h) => handleHoverChange('inlei_zone', h)}
            onSelectStand={(title, detail) => selectStandInfo({ title, detail })}
          />

          {canInstructor && (
            <InstructorLabZone
              active={activeZone === 'instructor_lab'}
              hovered={hoveredZone === 'instructor_lab'}
              accessible={canInstructor}
              isSoftwareGl={isSoftwareGl}
              onSelectZone={() => navigateToZone('instructor_lab')}
              onHoverChange={(h) => handleHoverChange('instructor_lab', h)}
              onSelectStand={(title, detail) => selectStandInfo({ title, detail })}
            />
          )}

          {canAdmin && (
            <AdminControlZone
              active={activeZone === 'admin_control'}
              hovered={hoveredZone === 'admin_control'}
              accessible={canAdmin}
              stats={stats}
              isSoftwareGl={isSoftwareGl}
              onSelectZone={() => navigateToZone('admin_control')}
              onHoverChange={(h) => handleHoverChange('admin_control', h)}
              onSelectStand={(title, detail) => selectStandInfo({ title, detail })}
            />
          )}

          <AriGuide3D
            activeZone={activeZone}
            mood={ariMood}
            role={effectiveRole}
            isSoftwareGl={isSoftwareGl}
            onClickAri={() => {
              setAriMood('happy');
              setAriMessage(HUB_ZONES[activeZone].ariWelcomeHint[effectiveRole] || HUB_ZONES[activeZone].subtitle);
            }}
          />

          {!isSoftwareGl && (
            <ContactShadows position={[0, 0.01, 0]} opacity={0.32} scale={22} blur={2} frames={1} />
          )}

          <CameraRig isSoftwareGl={isSoftwareGl} />
        </Suspense>
      </Canvas>
    </div>
  );
}

export default HubCanvas;
