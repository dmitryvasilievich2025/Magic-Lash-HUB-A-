import React from 'react';
import { HubUserRole } from '../../types/hub3d.types';
import { HubCanvas } from './HubCanvas';

interface CanvasProps {
  hubRole: HubUserRole;
  stats: { courses: number; students: number; openInvoices: number };
}

const Hub3DCanvas: React.FC<CanvasProps> = ({ hubRole, stats }) => {
  return <HubCanvas hubRole={hubRole} stats={stats} />;
};

export default Hub3DCanvas;
