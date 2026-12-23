import * as THREE from 'three';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoPath } from 'd3-geo';
import landTopo from 'world-atlas/land-50m.json';

/**
 * Real-world major metropolitan hubs [lon, lat, weight]
 * Used alongside coastline population density to synthesize authentic orbital night lights.
 */
const METRO_HUBS = [
  // East & Southeast Asia
  [139.7, 35.7, 1.0], [135.5, 34.7, 0.85], [136.9, 35.2, 0.7], [127.0, 37.5, 0.95], [129.0, 35.1, 0.7],
  [121.5, 31.2, 1.0], [120.2, 30.3, 0.85], [118.8, 32.1, 0.8], [116.4, 39.9, 1.0], [117.2, 39.1, 0.85],
  [114.1, 22.3, 0.95], [113.3, 23.1, 0.95], [114.3, 30.6, 0.85], [104.1, 30.7, 0.85], [106.5, 29.6, 0.8],
  [108.9, 34.3, 0.75], [113.7, 34.8, 0.8], [121.5, 25.0, 0.8], [100.5, 13.7, 0.85], [103.8, 1.35, 0.9],
  [106.8, -6.2, 0.9], [112.7, -7.2, 0.75], [121.0, 14.6, 0.8], [105.8, 21.0, 0.75], [106.7, 10.8, 0.8],
  // South Asia & Middle East
  [77.2, 28.6, 1.0], [72.9, 19.1, 0.95], [88.4, 22.6, 0.85], [77.6, 13.0, 0.85], [80.3, 13.1, 0.8],
  [78.5, 17.4, 0.8], [74.3, 31.5, 0.8], [67.0, 24.9, 0.8], [90.4, 23.8, 0.85],
  [55.3, 25.2, 0.9], [51.4, 35.7, 0.85], [46.7, 24.7, 0.8], [35.2, 31.8, 0.75], [44.4, 33.3, 0.75],
  // Nile Corridor & Africa
  [31.2, 30.0, 1.0], [29.9, 31.2, 0.8], [31.0, 27.2, 0.65], [32.9, 24.1, 0.55],
  [3.4, 6.5, 0.85], [28.0, -26.2, 0.85], [18.4, -33.9, 0.7], [36.8, -1.3, 0.65], [-7.6, 33.6, 0.7],
  // Europe
  [-0.1, 51.5, 1.0], [-2.2, 53.5, 0.8], [2.35, 48.85, 1.0], [4.35, 50.85, 0.85], [4.9, 52.37, 0.85],
  [6.96, 50.94, 0.85], [8.68, 50.1, 0.8], [13.4, 52.5, 0.85], [11.58, 48.14, 0.75], [9.19, 45.46, 0.9],
  [12.5, 41.9, 0.85], [14.27, 40.85, 0.75], [-3.7, 40.4, 0.9], [2.17, 41.38, 0.85], [-9.14, 38.7, 0.7],
  [18.07, 59.33, 0.75], [21.0, 52.23, 0.8], [14.4, 50.08, 0.75], [16.37, 48.2, 0.75], [19.04, 47.5, 0.75],
  [28.98, 41.0, 0.95], [37.62, 55.75, 1.0], [30.3, 59.93, 0.8], [23.73, 37.98, 0.75],
  // North America
  [-74.0, 40.7, 1.0], [-71.06, 42.36, 0.85], [-75.16, 39.95, 0.85], [-77.04, 38.9, 0.9],
  [-87.63, 41.88, 0.95], [-83.05, 42.33, 0.8], [-79.38, 43.65, 0.9], [-73.57, 45.5, 0.8],
  [-84.39, 33.75, 0.85], [-80.19, 25.76, 0.85], [-95.37, 29.76, 0.9], [-96.8, 32.78, 0.9],
  [-118.24, 34.05, 1.0], [-122.42, 37.77, 0.9], [-117.16, 32.72, 0.8], [-122.33, 47.6, 0.85],
  [-112.07, 33.45, 0.8], [-104.99, 39.74, 0.75], [-99.13, 19.43, 0.95], [-103.35, 20.66, 0.75],
  // South America
  [-46.63, -23.55, 1.0], [-43.17, -22.9, 0.9], [-58.38, -34.6, 0.95], [-70.67, -33.45, 0.8],
  [-74.07, 4.71, 0.8], [-77.04, -12.05, 0.8], [-66.9, 10.48, 0.7],
  // Oceania
  [151.2, -33.87, 0.85], [144.96, -37.81, 0.8], [153.03, -27.47, 0.7], [174.76, -36.85, 0.65]
];

/**
 * Deterministic seeded PRNG so parallel Earths get reproducible city corridors
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bakes a packed 2048x1024 RGBA geography data texture using real 1:50m Natural Earth vectors:
 *   R = Crisp Land Mask (1 = land, 0 = ocean)
 *   G = Interior Elevation / Coastal Shelf Gradient (0..0.45 ocean shelf, 0.5..1.0 continental interior)
 *   B = Authentic Metropolitan & Coastal Night City Lights
 *   A = Alternate-reality divergence / urban grid intensity
 */
export function buildPlanetaryGeoTexture(renderer) {
  const width = 2048;
  const height = 1024;

  const landFeature = feature(landTopo, landTopo.objects.land);
  const projection = geoEquirectangular()
    .scale(width / (2 * Math.PI))
    .translate([width / 2, height / 2]);

  // 1. Sharp Land Mask Canvas
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, width, height);
  maskCtx.fillStyle = '#ffffff';
  const pathGen = geoPath(projection, maskCtx);
  maskCtx.beginPath();
  pathGen(landFeature);
  maskCtx.fill();

  // 2. Hardware-blurred Elevation & Continental Shelf Canvas
  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = width;
  shelfCanvas.height = height;
  const shelfCtx = shelfCanvas.getContext('2d', { willReadFrequently: true });
  shelfCtx.fillStyle = '#000000';
  shelfCtx.fillRect(0, 0, width, height);

  // Wide blur creates deep continental interiors + broad ocean shelves
  shelfCtx.filter = 'blur(22px)';
  shelfCtx.globalAlpha = 0.65;
  shelfCtx.drawImage(maskCanvas, 0, 0);

  // Medium blur sharpens coastal plains and island chains
  shelfCtx.filter = 'blur(6px)';
  shelfCtx.globalAlpha = 0.55;
  shelfCtx.drawImage(maskCanvas, 0, 0);
  shelfCtx.filter = 'none';
  shelfCtx.globalAlpha = 1.0;

  // 3. Night City Lights Canvas (Coastline luminescence + Metro Hubs + Highway Webs)
  const cityCanvas = document.createElement('canvas');
  cityCanvas.width = width;
  cityCanvas.height = height;
  const cityCtx = cityCanvas.getContext('2d', { willReadFrequently: true });
  cityCtx.fillStyle = '#000000';
  cityCtx.fillRect(0, 0, width, height);

  // Subtle inhabited coastline ribbon (only in temperate/tropical latitudes, masked later by land & latitude)
  const cityPath = geoPath(projection, cityCtx);
  cityCtx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  cityCtx.lineWidth = 2.4;
  cityCtx.beginPath();
  cityPath(landFeature);
  cityCtx.stroke();

  const rand = mulberry32(61610005);

  // Highway filaments connecting nearby metropolitan hubs
  cityCtx.lineWidth = 0.9;
  for (let i = 0; i < METRO_HUBS.length; i++) {
    const [lonA, latA, wA] = METRO_HUBS[i];
    const [xA, yA] = projection([lonA, latA]);
    for (let j = i + 1; j < METRO_HUBS.length; j++) {
      const [lonB, latB, wB] = METRO_HUBS[j];
      const dLon = Math.abs(lonA - lonB);
      const dLat = Math.abs(latA - latB);
      if (dLon < 16 && dLat < 12 && dLon + dLat < 20) {
        const [xB, yB] = projection([lonB, latB]);
        cityCtx.strokeStyle = `rgba(255, 255, 255, ${(0.18 * Math.min(wA, wB)).toFixed(3)})`;
        cityCtx.beginPath();
        cityCtx.moveTo(xA, yA);
        const midX = (xA + xB) * 0.5 + (rand() - 0.5) * 8;
        const midY = (yA + yB) * 0.5 + (rand() - 0.5) * 8;
        cityCtx.quadraticCurveTo(midX, midY, xB, yB);
        cityCtx.stroke();
      }
    }
  }

  // Metropolitan clusters & satellite towns
  for (const [lon, lat, weight] of METRO_HUBS) {
    const [cx, cy] = projection([lon, lat]);
    const radius = 5 + weight * 14;
    const grad = cityCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, weight * 1.05)})`);
    grad.addColorStop(0.32, `rgba(255, 255, 255, ${(weight * 0.55).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cityCtx.fillStyle = grad;
    cityCtx.beginPath();
    cityCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    cityCtx.fill();

    // Dense satellite nodes around major cities
    const satellites = Math.floor(8 + weight * 16);
    for (let s = 0; s < satellites; s++) {
      const ang = rand() * Math.PI * 2;
      const dist = (0.15 + Math.pow(rand(), 1.6) * 0.95) * radius * 1.35;
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist * 0.8;
      const sr = 0.7 + rand() * 2.1;
      cityCtx.fillStyle = `rgba(255, 255, 255, ${(0.25 + rand() * 0.55 * weight).toFixed(3)})`;
      cityCtx.beginPath();
      cityCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      cityCtx.fill();
    }
  }

  // 4. Pack R, G, B into a single crisp DataTexture
  const maskData = maskCtx.getImageData(0, 0, width, height).data;
  const shelfData = shelfCtx.getImageData(0, 0, width, height).data;
  const cityData = cityCtx.getImageData(0, 0, width, height).data;

  const packed = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    // Latitude factor suppresses false coastline city lights in Antarctica/high Arctic
    const latNorm = Math.abs((y / height) * 2 - 1); // 0 at equator, 1 at poles
    const habitableMask = latNorm > 0.68 ? Math.max(0, 1 - (latNorm - 0.68) * 6.5) : 1.0;

    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 4;
      const land = maskData[idx]; // 0..255
      const shelf = shelfData[idx]; // 0..255
      // Mask city lights strictly onto land (with slight coastal bridge tolerance)
      const landFactor = land > 45 ? 1.0 : 0.0;
      const city = Math.min(255, Math.floor(cityData[idx] * landFactor * habitableMask));

      packed[idx] = land;
      packed[idx + 1] = shelf;
      packed[idx + 2] = city;
      packed[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(packed, width, height, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  if (renderer) {
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  texture.needsUpdate = true;

  return texture;
}
