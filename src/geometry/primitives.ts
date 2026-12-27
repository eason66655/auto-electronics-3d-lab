import * as THREE from 'three';

/**
 * Precision procedural mechanical & CAD geometry builders.
 * Used to produce real helical threads, 60-2 trigger wheels, rounded/beveled
 * castings, hex fasteners, coil springs, cooling fins, and automotive connectors.
 */

/** Creates a 2D rounded rectangle Shape centered at (0, 0) */
export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const r = Math.min(radius, width / 2 - 0.001, height / 2 - 0.001);
  const x = -width / 2;
  const y = -height / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + width - r, y);
  s.quadraticCurveTo(x + width, y, x + width, y + r);
  s.lineTo(x + width, y + height - r);
  s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  s.lineTo(x + r, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Creates a chamfered/beveled industrial block centered at origin */
export function createBeveledBlock(
  width: number,
  height: number,
  depth: number,
  cornerRadius = 0.03,
  bevelSize = 0.012
): THREE.ExtrudeGeometry {
  const w = Math.max(0.01, width - bevelSize * 2);
  const h = Math.max(0.01, height - bevelSize * 2);
  const d = Math.max(0.004, depth - bevelSize * 2);
  const shape = createRoundedRectShape(w, h, cornerRadius);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -d / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates an authentic 60-2 crankshaft reluctor trigger wheel:
 * 60 angular tooth slots with 2 consecutive missing teeth for TDC reference!
 */
export function createTriggerWheelGeometry(
  outerRadius: number,
  rootRadius: number,
  innerBoreRadius: number,
  thickness: number,
  totalSlots = 60,
  missingTeeth = 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / totalSlots;
  const toothTopHalf = step * 0.24;
  const toothRootHalf = step * 0.34;

  const activeTeeth = totalSlots - missingTeeth;
  for (let i = 0; i < totalSlots; i++) {
    const centerA = i * step;
    if (i < activeTeeth) {
      const a0 = centerA - toothRootHalf;
      const a1 = centerA - toothTopHalf;
      const a2 = centerA + toothTopHalf;
      const a3 = centerA + toothRootHalf;
      if (i === 0) {
        shape.moveTo(Math.cos(a0) * rootRadius, Math.sin(a0) * rootRadius);
      } else {
        shape.lineTo(Math.cos(a0) * rootRadius, Math.sin(a0) * rootRadius);
      }
      shape.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
      shape.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
      shape.lineTo(Math.cos(a3) * rootRadius, Math.sin(a3) * rootRadius);
    } else {
      // Missing teeth flat gap at rootRadius
      const a0 = centerA - step * 0.45;
      const a3 = centerA + step * 0.45;
      shape.lineTo(Math.cos(a0) * rootRadius, Math.sin(a0) * rootRadius);
      shape.lineTo(Math.cos(a3) * rootRadius, Math.sin(a3) * rootRadius);
    }
  }
  shape.closePath();

  // Center crankshaft hub bore
  const bore = new THREE.Path();
  bore.absarc(0, 0, innerBoreRadius, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  // 6 circular lightening holes around the web
  const webRadius = (rootRadius + innerBoreRadius) * 0.52;
  const holeR = (rootRadius - innerBoreRadius) * 0.22;
  for (let h = 0; h < 6; h++) {
    const ang = (h / 6) * Math.PI * 2 + Math.PI / 6;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(ang) * webRadius, Math.sin(ang) * webRadius, holeR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.12,
    bevelSize: thickness * 0.1,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geom.translate(0, 0, -thickness / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates real 3D helical screw threads (for M14 spark plug & M18 O2 sensor)
 */
export function createHelicalThreadGeometry(
  majorRadius: number,
  length: number,
  turns: number,
  tubeRadius: number
): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  const steps = Math.max(48, Math.floor(turns * 20));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    const y = (t - 0.5) * length;
    points.push(new THREE.Vector3(Math.cos(angle) * majorRadius, y, Math.sin(angle) * majorRadius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, steps, tubeRadius, 6, false);
}

/**
 * Generates a real 3D helical compression spring (for fuel injector return spring & HV coil spring)
 */
export function createHelicalSpringGeometry(
  coilRadius: number,
  height: number,
  turns: number,
  wireRadius: number
): THREE.TubeGeometry {
  const points: THREE.Vector3[] = [];
  const steps = Math.max(40, Math.floor(turns * 18));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    const y = (t - 0.5) * height;
    points.push(new THREE.Vector3(Math.cos(angle) * coilRadius, y, Math.sin(angle) * coilRadius));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, steps, wireRadius, 8, false);
}

/** Builds a detailed flanged hex bolt assembly (hex head + flange washer + inner recess) */
export function createHexBolt(
  radius: number,
  headHeight: number,
  mat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const washer = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.38, radius * 1.42, headHeight * 0.25, 16),
    mat
  );
  washer.position.y = headHeight * 0.125;
  group.add(washer);

  const hex = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, headHeight, 6),
    mat
  );
  hex.position.y = headHeight * 0.62;
  group.add(hex);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.72, radius * 0.88, headHeight * 0.16, 12),
    mat
  );
  cap.position.y = headHeight * 1.16;
  group.add(cap);

  return group;
}

/** Builds a precision automotive sealed electrical connector with latch clip & gold pins */
export function createAutomotiveConnector(
  pinCount: number,
  width: number,
  height: number,
  depth: number,
  bodyMat: THREE.Material,
  sealMat: THREE.Material,
  pinMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Outer beveled shroud
  const shroud = new THREE.Mesh(
    createBeveledBlock(width, height, depth, Math.min(width, height) * 0.22, 0.008),
    bodyMat
  );
  g.add(shroud);

  // Locking release tab on top
  const tab = new THREE.Mesh(
    createBeveledBlock(width * 0.48, height * 0.28, depth * 0.72, 0.006, 0.004),
    bodyMat
  );
  tab.position.set(0, height * 0.54, -depth * 0.06);
  g.add(tab);

  // Waterproof silicone perimeter gasket collar
  const collar = new THREE.Mesh(
    createBeveledBlock(width * 1.06, height * 1.06, depth * 0.18, Math.min(width, height) * 0.22, 0.004),
    sealMat
  );
  collar.position.z = -depth * 0.28;
  g.add(collar);

  // Exposed brass/gold blade pins on front face
  const cols = Math.min(pinCount, 4);
  const rows = Math.ceil(pinCount / cols);
  const pinGeom = new THREE.BoxGeometry(width * 0.08, height * 0.14, depth * 0.34);
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols && idx < pinCount; c++, idx++) {
      const pin = new THREE.Mesh(pinGeom, pinMat);
      const px = cols === 1 ? 0 : ((c / (cols - 1)) - 0.5) * width * 0.58;
      const py = rows === 1 ? 0 : ((r / (rows - 1)) - 0.5) * height * 0.42;
      pin.position.set(px, py, depth * 0.42);
      g.add(pin);
    }
  }

  return g;
}

/** Builds a toothed spur gear / camshaft sprocket with lightening cutouts */
export function createGearGeometry(
  pitchRadius: number,
  toothCount: number,
  toothDepth: number,
  thickness: number,
  boreRadius: number,
  spokes = 5
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outerR = pitchRadius + toothDepth * 0.5;
  const rootR = pitchRadius - toothDepth * 0.5;
  const step = (Math.PI * 2) / toothCount;

  for (let i = 0; i < toothCount; i++) {
    const a = i * step;
    const p0 = a - step * 0.34;
    const p1 = a - step * 0.18;
    const p2 = a + step * 0.18;
    const p3 = a + step * 0.34;
    if (i === 0) shape.moveTo(Math.cos(p0) * rootR, Math.sin(p0) * rootR);
    else shape.lineTo(Math.cos(p0) * rootR, Math.sin(p0) * rootR);
    shape.lineTo(Math.cos(p1) * outerR, Math.sin(p1) * outerR);
    shape.lineTo(Math.cos(p2) * outerR, Math.sin(p2) * outerR);
    shape.lineTo(Math.cos(p3) * rootR, Math.sin(p3) * rootR);
  }
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  if (spokes > 0 && rootR - boreRadius > 0.1) {
    const holeDist = (rootR + boreRadius) * 0.52;
    const holeR = (rootR - boreRadius) * 0.24;
    for (let s = 0; s < spokes; s++) {
      const ang = (s / spokes) * Math.PI * 2;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(ang) * holeDist, Math.sin(ang) * holeDist, holeR, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.08,
    bevelSize: toothDepth * 0.08,
    bevelSegments: 1,
  });
  geom.translate(0, 0, -thickness / 2);
  geom.computeVertexNormals();
  return geom;
}

/** Sets castShadow & receiveShadow recursively on an Object3D */
export function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/** Tags every Mesh in a subtree with partId for fast raycast hit resolution */
export function tagPartId(obj: THREE.Object3D, partId: string): void {
  obj.traverse((child) => {
    child.userData.partId = partId;
  });
}
