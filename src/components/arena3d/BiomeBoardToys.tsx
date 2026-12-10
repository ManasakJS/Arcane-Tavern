import React, { useRef } from 'react';
import { sfx } from '@/audio/sfx';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { triggerBiomeToy, type BiomeToyId } from './BiomeStage25D';

export interface BiomeBoardToysProps {
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  isFieldShifting: boolean;
}

const TOY_COOLDOWN_MS = 350;

const TOY_ZONES: ReadonlyArray<{
  id: BiomeToyId;
  className: string;
  sound: 'tap' | 'heal' | 'land_tap';
  color: 'BLUE' | 'GREEN' | 'YELLOW';
}> = [
  {
    id: 'banner',
    className: 'left-[9%] top-[11%] w-[8%] h-[28%] rounded-xl',
    sound: 'tap',
    color: 'BLUE',
  },
  {
    id: 'wildflowers-left',
    className: 'left-[1.5%] top-[43%] w-[11%] h-[19%] rounded-full',
    sound: 'heal',
    color: 'GREEN',
  },
  {
    id: 'wildflowers-right',
    className: 'right-[3.5%] top-[52%] w-[10%] h-[17%] rounded-full',
    sound: 'heal',
    color: 'GREEN',
  },
  {
    id: 'column-right',
    className: 'right-[1.5%] bottom-[4%] w-[11%] h-[22%] rounded-xl',
    sound: 'land_tap',
    color: 'YELLOW',
  },
];

/** Clickable outer-perimeter Easter Egg zones that animate backdrop props without touching HUD or card hitboxes. */
export const BiomeBoardToys: React.FC<BiomeBoardToysProps> = ({
  playerBiome,
  aiBiome,
  isFieldShifting,
}) => {
  const lastClickedRef = useRef<Record<BiomeToyId, number>>({
    banner: 0,
    'wildflowers-left': 0,
    'wildflowers-right': 0,
    'column-right': 0,
  });

  if (playerBiome !== 'STONE' || aiBiome !== 'STONE' || isFieldShifting) {
    return null;
  }

  const handleActivate = (zone: (typeof TOY_ZONES)[number]) => {
    const now = Date.now();
    if (now - lastClickedRef.current[zone.id] < TOY_COOLDOWN_MS) {
      return;
    }
    lastClickedRef.current[zone.id] = now;
    triggerBiomeToy(zone.id);
    sfx.play(zone.sound, zone.color);
  };

  return (
    <div
      aria-hidden="true"
      className="hidden sm:block pointer-events-none fixed inset-0 z-[18] select-none"
    >
      {TOY_ZONES.map((zone) => (
        <div
          key={zone.id}
          data-board-toy={zone.id}
          onClick={() => handleActivate(zone)}
          className={`pointer-events-auto cursor-pointer absolute ${zone.className}`}
        />
      ))}
    </div>
  );
};
