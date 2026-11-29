import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { HUB_ZONES } from '../../types/hub3d.types';
import { useHub3DStore } from '../../store/useHub3DStore';

const targetPosVec = new THREE.Vector3();
const targetLookVec = new THREE.Vector3();

interface CameraRigProps {
  isSoftwareGl?: boolean;
}

export const CameraRig: React.FC<CameraRigProps> = ({ isSoftwareGl = false }) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const activeZone = useHub3DStore((state) => state.activeZone);
  const isTransitioning = useHub3DStore((state) => state.isTransitioning);
  const setTransitioning = useHub3DStore((state) => state.setTransitioning);
  const { camera } = useThree();

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !isTransitioning) return;

    const zone = HUB_ZONES[activeZone];
    targetPosVec.set(...zone.cameraPosition);
    targetLookVec.set(...zone.cameraTarget);

    const smoothFactor = 1 - Math.exp(-3.5 * delta);
    camera.position.lerp(targetPosVec, smoothFactor);
    controls.target.lerp(targetLookVec, smoothFactor);
    controls.update();

    if (
      camera.position.distanceTo(targetPosVec) < 0.02 &&
      controls.target.distanceTo(targetLookVec) < 0.02
    ) {
      camera.position.copy(targetPosVec);
      controls.target.copy(targetLookVec);
      controls.update();
      setTransitioning(false);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!isSoftwareGl}
      dampingFactor={0.06}
      minDistance={2.2}
      maxDistance={12}
      maxPolarAngle={Math.PI / 2 - 0.06} // Не даємо камері опускатися нижче рівня підлоги
      minPolarAngle={0.25}
      onStart={() => setTransitioning(false)}
    />
  );
};

export default CameraRig;
