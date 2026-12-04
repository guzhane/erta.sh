// Pure spatial mix calculator for the street radio: distance rolloff + gentle stereo pan outdoors, and a low-pass
// muffled mix when listening from inside the office.

import type { SceneId } from "../levels/scenes.ts";
import { isSkyScene } from "../levels/sky.ts";

export type RadioMix = {
  /** Gain multiplier in [0, 1] applied after the radio's base music level. */
  gain: number;
  /** Low-pass filter cutoff frequency in Hz. */
  filterHz: number;
  /** Stereo pan in [-1, 1] (negative left, positive right). */
  pan: number;
};

export const RADIO_SPATIAL = {
  nearRadius: 60,
  farRadius: 1100,
  minOutdoorGain: 0.08,
  nearFilterHz: 14000,
  farFilterHz: 1600,
  maxOutdoorPan: 0.55,
  panRange: 260,
  officeGain: 0.24,
  officeFilterHz: 460,
  officeWindowX: 69,
  maxOfficePan: 0.25,
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Computes gain, low-pass cutoff and stereo pan for the street radio given the player's scene and position. */
export function radioMix(scene: SceneId, playerX: number, radioX: number): RadioMix {
  if (isSkyScene(scene) || scene === "roke") {
    return { gain: 0, filterHz: RADIO_SPATIAL.officeFilterHz, pan: 0 };
  }
  if (scene === "office") {
    const pan = clamp(
      ((RADIO_SPATIAL.officeWindowX - playerX) / 140) * RADIO_SPATIAL.maxOfficePan,
      -RADIO_SPATIAL.maxOfficePan,
      RADIO_SPATIAL.maxOfficePan,
    );
    return {
      gain: RADIO_SPATIAL.officeGain,
      filterHz: RADIO_SPATIAL.officeFilterHz,
      pan,
    };
  }

  const dx = radioX - playerX;
  const dist = Math.abs(dx);
  const t = clamp((dist - RADIO_SPATIAL.nearRadius) / (RADIO_SPATIAL.farRadius - RADIO_SPATIAL.nearRadius), 0, 1);
  const atten = (1 - t) ** 2;
  const gain = RADIO_SPATIAL.minOutdoorGain + (1 - RADIO_SPATIAL.minOutdoorGain) * atten;
  const filterHz = RADIO_SPATIAL.farFilterHz * (RADIO_SPATIAL.nearFilterHz / RADIO_SPATIAL.farFilterHz) ** atten;
  const pan = clamp(
    (dx / RADIO_SPATIAL.panRange) * RADIO_SPATIAL.maxOutdoorPan,
    -RADIO_SPATIAL.maxOutdoorPan,
    RADIO_SPATIAL.maxOutdoorPan,
  );
  return { gain, filterHz, pan };
}
