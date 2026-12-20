/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import type { CustomAIFilter } from '../types/ai';
import {
  ThreeDFilterSceneHandle,
  mountThreeDFilterScene,
} from '../utils/threeDFilterEngine';

interface ThreeDFilterOverlayProps {
  config: Partial<CustomAIFilter>;
  className?: string;
  interactive?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
}

export const ThreeDFilterOverlay: React.FC<ThreeDFilterOverlayProps> = ({
  config,
  className = '',
  interactive = true,
  onCanvasReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ThreeDFilterSceneHandle | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const handle = mountThreeDFilterScene(canvas, config);
    sceneRef.current = handle;
    onCanvasReady?.(canvas);

    const rect = container.getBoundingClientRect();
    handle.resize(Math.max(120, rect.width), Math.max(120, rect.height));

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(120, Math.floor(entry.contentRect.width));
        const h = Math.max(120, Math.floor(entry.contentRect.height));
        handle.resize(w, h);
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      onCanvasReady?.(null);
      handle.dispose();
      sceneRef.current = null;
    };
  }, []);

  const customNodesKey = JSON.stringify(config.threeDCustomNodes || []);

  useEffect(() => {
    sceneRef.current?.updateConfig(config);
  }, [
    config.threeDFilterPreset,
    config.threeDIntensity,
    config.threeDParticles,
    config.threeDMetallic,
    config.threeDPrimaryColor,
    config.threeDSecondaryColor,
    config.accentColor,
    config.headAccessory,
    config.eyeAccessory,
    config.overlayStyle,
    config.filterName,
    config.lensShader,
    customNodesKey,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !sceneRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    sceneRef.current.setPointerTilt(nx, ny);
  };

  const handlePointerLeave = () => {
    sceneRef.current?.setPointerTilt(0, 0);
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`absolute inset-0 overflow-hidden ${interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'} ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        aria-label={config.filterName || '3D WebGL Filter Overlay'}
      />
    </div>
  );
};
