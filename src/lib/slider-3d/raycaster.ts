import {
  cellKey,
  clamp,
  getCellMaterial,
  isPerimeterCell,
  isWallCollapsed,
  MAP_SIZE,
  projectWallRange,
  RELICS,
  WALL_MATERIALS,
  type WallMaterialId,
  type WorldState,
} from "./world";

export interface RayColumn {
  index: number;
  bottom: number;
  top: number;
  perpDist: number;
  mapX: number;
  mapY: number;
  material: WallMaterialId;
  materialName: string;
  side: 0 | 1;
  wallX: number;
  isWarped: boolean;
  isBedrock: boolean;
  colorCss: string;
  stripeCss: string;
}

export interface ProjectedRelic {
  id: string;
  name: string;
  screenXPercent: number;
  sizePercent: number;
  distance: number;
  isVisible: boolean;
}

export interface RayFrame {
  columns: RayColumn[];
  relics: ProjectedRelic[];
  centerHit: RayColumn | null;
}

export const FOV_RADIANS = (64 * Math.PI) / 180;
export const RESOLUTION_CHOICES = [24, 48, 72, 96] as const;
export type ResolutionColumns = (typeof RESOLUTION_CHOICES)[number];
export const DEFAULT_COLUMNS: ResolutionColumns = 48;

function toMaterialId(raw: number): WallMaterialId {
  if (raw === 2 || raw === 3 || raw === 4 || raw === 5) return raw;
  return 1;
}

function shadeWallColor(
  material: WallMaterialId,
  side: 0 | 1,
  perpDist: number,
  wallX: number,
  isWarped: boolean,
) {
  const meta = WALL_MATERIALS[material];
  const fog = 1 / (1 + perpDist * 0.22);
  const sideFactor = side === 1 ? 0.78 : 1;
  const rib =
    Math.sin(wallX * Math.PI * 6) * 2.5 +
    (wallX < 0.04 || wallX > 0.96 ? -6 : 0);

  const hue = isWarped ? 196 : meta.hue;
  const sat = isWarped ? 78 : Math.round(meta.saturation * (0.55 + 0.45 * fog));
  const lightness = clamp(
    Math.round(meta.baseLightness * fog * sideFactor + rib),
    8,
    78,
  );
  const topHighlight = clamp(lightness + 11, 14, 88);
  const bottomShadow = clamp(lightness - 10, 5, 65);

  const colorCss = `linear-gradient(180deg, hsl(${hue} ${sat}% ${topHighlight}%) 0%, hsl(${hue} ${sat}% ${lightness}%) 50%, hsl(${hue} ${sat}% ${bottomShadow}%) 100%)`;
  const stripeCss = `hsl(${meta.accentHue} ${sat}% ${clamp(lightness + 14, 18, 86)}%)`;
  return { colorCss, stripeCss };
}

export function castFrame(world: WorldState, columnCount: number): RayFrame {
  const { player, warps } = world;
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeScale = Math.tan(FOV_RADIANS / 2);
  const planeX = -dirY * planeScale;
  const planeY = dirX * planeScale;

  const columns: RayColumn[] = [];
  const zBuffer: number[] = [];

  for (let i = 0; i < columnCount; i++) {
    const cameraX = (2 * (i + 0.5)) / columnCount - 1;
    const rayDirX = dirX + planeX * cameraX;
    const rayDirY = dirY + planeY * cameraX;

    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);

    const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
    const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

    let stepX = 1;
    let sideDistX = 0;
    if (rayDirX < 0) {
      stepX = -1;
      sideDistX = (player.x - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1 - player.x) * deltaDistX;
    }

    let stepY = 1;
    let sideDistY = 0;
    if (rayDirY < 0) {
      stepY = -1;
      sideDistY = (player.y - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1 - player.y) * deltaDistY;
    }

    let side: 0 | 1 = 0;
    let hitMaterial: WallMaterialId = 1;

    for (let step = 0; step < MAP_SIZE * 3; step++) {
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }

      const cell = getCellMaterial(mapX, mapY);
      if (cell > 0) {
        const isBedrock = isPerimeterCell(mapX, mapY);
        const warp = warps[cellKey(mapX, mapY)];
        if (isBedrock || cell === 5 || !isWallCollapsed(warp)) {
          hitMaterial = toMaterialId(cell);
          break;
        }
      }
    }

    const rawPerp =
      side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
    const perpDist = Math.max(rawPerp, 0.12);
    zBuffer.push(perpDist);

    const wallHit =
      side === 0
        ? player.y + perpDist * rayDirY
        : player.x + perpDist * rayDirX;
    const wallX = wallHit - Math.floor(wallHit);

    const warp = warps[cellKey(mapX, mapY)];
    const [bottom, top] = projectWallRange(perpDist, warp);
    const isWarped = warp !== undefined;
    const isBedrock = isPerimeterCell(mapX, mapY);
    const { colorCss, stripeCss } = shadeWallColor(
      hitMaterial,
      side,
      perpDist,
      wallX,
      isWarped,
    );

    columns.push({
      index: i,
      bottom,
      top,
      perpDist,
      mapX,
      mapY,
      material: hitMaterial,
      materialName: WALL_MATERIALS[hitMaterial].name,
      side,
      wallX,
      isWarped,
      isBedrock,
      colorCss,
      stripeCss,
    });
  }

  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const relics: ProjectedRelic[] = [];

  for (const relic of RELICS) {
    if (world.collectedRelics.includes(relic.id)) continue;
    const spriteX = relic.x - player.x;
    const spriteY = relic.y - player.y;
    const transformX = invDet * (dirY * spriteX - dirX * spriteY);
    const transformY = invDet * (-planeY * spriteX + planeX * spriteY);

    if (transformY <= 0.25) {
      relics.push({
        id: relic.id,
        name: relic.name,
        screenXPercent: 50,
        sizePercent: 0,
        distance: Math.hypot(spriteX, spriteY),
        isVisible: false,
      });
      continue;
    }

    const screenXRatio = 0.5 * (1 + transformX / transformY);
    const colIndex = Math.floor(screenXRatio * columnCount);
    const depthAtColumn = zBuffer[colIndex] ?? 0;
    const isVisible =
      screenXRatio >= 0.02 &&
      screenXRatio <= 0.98 &&
      transformY < depthAtColumn;

    relics.push({
      id: relic.id,
      name: relic.name,
      screenXPercent: clamp(screenXRatio * 100, 0, 100),
      sizePercent: clamp(24 / transformY, 5, 34),
      distance: transformY,
      isVisible,
    });
  }

  relics.sort((a, b) => b.distance - a.distance);

  const centerHit = columns[Math.floor(columnCount / 2)] ?? null;
  return { columns, relics, centerHit };
}
