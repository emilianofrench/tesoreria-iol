import * as THREE from "three";

/**
 * Modelo del tesorero: un banquero clásico con galera, bigote canoso y un monóculo que se ilumina cuando piensa.
 * Geometría procedural, sin assets externos. La animación está en TreasurerAvatar.tsx.
 */

/** Colores que cambian con el modo: violeta en el claro, dorado en el oscuro. */
const PALETTE = {
  light: { silk: 0x7a4be0, silkSheen: 0xcbb8ff, glow: 0xa78bff, hud: 0xd9ccff, suitSheen: 0x5b5478, satinSheen: 0x6f64a0, feltSheen: 0x7d70b8 },
  dark: { silk: 0xb8892f, silkSheen: 0xffe3a3, glow: 0xffd27a, hud: 0xffe9bd, suitSheen: 0x5f5640, satinSheen: 0x8a7440, feltSheen: 0x8a7440 },
};
const GLOW = PALETTE.light.glow;

export const HAT_REST = new THREE.Vector3(0, 0.7, -0.04);
const HAT_TILT = -0.07;

/** Tubo que cambia de grosor a lo largo de la curva (bigote, cejas, mechones). */
function taperedTube(points: [number, number, number][], radius: (u: number) => number, segments = 40): THREE.BufferGeometry {
  const radial = 14;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, segments, 1, radial);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = Math.floor(i / (radial + 1)) / segments;
    const c = curve.getPointAt(u);
    p.fromBufferAttribute(pos, i).sub(c).multiplyScalar(radius(u)).add(c);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return geo;
}

/** Profundidad del saco en (x, y): la cápsula escalada del torso. */
function chestZ(x: number, y: number): number {
  const over = Math.max(0, Math.abs(y / 0.9) - 0.3);
  return 0.75 * Math.sqrt(Math.max(0, 1.05 ** 2 - over ** 2 - (x / 1.25) ** 2));
}

/** Franja de tela apoyada en el pecho, entre dos bordes. */
function chestPanel(left: (y: number) => number, right: (y: number) => number, offset: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 10, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = -0.15 + (pos.getY(i) + 0.5) * 1.05;
    const x = left(y) + (pos.getX(i) + 0.5) * (right(y) - left(y));
    pos.setXYZ(i, x, y, chestZ(x, y) + offset);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Trama de tela para el relieve del traje. */
function fabricBump(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const twill = (x + y) % 8 < 4 ? 150 : 90;
      data.fill(twill + ((x * 37 + y * 91) % 23), (y * n + x) * 4, (y * n + x) * 4 + 3);
      data[(y * n + x) * 4 + 3] = 255;
    }
  const tex = new THREE.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 10);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function buildTreasurer() {
  const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xf0bf98, roughness: 0.6, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9d7a) });
  const blush = std(0xe99a8c, 0.9);
  const hair = new THREE.MeshPhysicalMaterial({ color: 0x7d818e, roughness: 0.6, sheen: 0.5, sheenColor: new THREE.Color(0xdfe3f2) });
  const whisker = new THREE.MeshPhysicalMaterial({ color: 0xa3a7b3, roughness: 0.6, sheen: 0.5, sheenColor: new THREE.Color(0xffffff) });
  const bump = fabricBump();
  const suit = new THREE.MeshPhysicalMaterial({ color: 0x1d1c24, roughness: 0.92, bumpMap: bump, bumpScale: 0.2, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x5b5478) });
  const satin = new THREE.MeshPhysicalMaterial({ color: 0x121117, roughness: 0.35, sheen: 0.5, sheenColor: new THREE.Color(0x6f64a0), side: THREE.DoubleSide });
  const silk = new THREE.MeshPhysicalMaterial({ color: PALETTE.light.silk, roughness: 0.42, sheen: 0.6, sheenColor: new THREE.Color(PALETTE.light.silkSheen) });
  const gold = std(0xe2b04a, 0.28, 0.75);
  const white = std(0xffffff, 0.4);
  const iris = std(0x6b4527, 0.35);
  const dark = std(0x120d18, 0.25);
  const mouthMat = std(0x6b1d2e, 0.6);
  const lipMat = std(0x8a3f3a, 0.7);
  const lens = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.05, emissive: GLOW, emissiveIntensity: 0, depthWrite: false });
  const ringGlow = new THREE.MeshStandardMaterial({ color: 0xe2b04a, roughness: 0.28, metalness: 0.75, emissive: GLOW, emissiveIntensity: 0 });
  const hud = new THREE.MeshBasicMaterial({ color: 0xd9ccff, transparent: true, opacity: 0, depthWrite: false });

  const mesh = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const root = new THREE.Group();

  // ── Cuerpo: saco con solapas, camisa, moño, pañuelo y pin
  const body = new THREE.Group();
  body.position.y = -1.95;
  root.add(body);
  mesh(new THREE.CapsuleGeometry(1.05, 0.6, 12, 40), suit, body).scale.set(1.25, 0.9, 0.75);
  // Camisa y solapas: siguen la curva del saco
  const opening = (y: number) => 0.04 + 0.2 * Math.max(0, y + 0.15);
  mesh(chestPanel((y) => -opening(y), opening, 0.012), white, body);
  for (const s of [-1, 1]) {
    // La solapa se abre hacia arriba y tiene el corte clásico a media altura
    const edge = (y: number) => (y > 0.58 ? 0.5 - (y - 0.58) * 0.5 : 0.42 - (0.58 - y) * 0.36);
    mesh(chestPanel((y) => s * opening(y), (y) => s * edge(y), 0.03), satin, body);
    const piping = Array.from({ length: 24 }, (_, i): [number, number, number] => {
      const y = 0.57 - i * 0.03;
      return [s * edge(y), y, chestZ(edge(y), y) + 0.035];
    });
    mesh(taperedTube(piping, () => 0.008), silk, body);
    const tip = mesh(new THREE.ConeGeometry(0.13, 0.3, 3), white, body, s * 0.17, 0.86, 0.72);
    tip.scale.z = 0.3;
    tip.rotation.z = Math.PI + s * 0.55;
  }
  for (const y of [0.52, 0.24]) mesh(new THREE.SphereGeometry(0.026, 16, 16), gold, body, 0, y, chestZ(0, y) + 0.02).scale.z = 0.5;
  const wing = new THREE.Shape();
  wing.moveTo(0, -0.06);
  wing.bezierCurveTo(0.1, -0.08, 0.2, -0.19, 0.31, -0.17);
  wing.bezierCurveTo(0.37, -0.1, 0.37, 0.1, 0.31, 0.17);
  wing.bezierCurveTo(0.2, 0.19, 0.1, 0.08, 0, 0.06);
  wing.lineTo(0, -0.06);
  const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 4, curveSegments: 16 });
  for (const s of [-1, 1]) {
    const w = mesh(wingGeo, silk, body, s * 0.03, 0.93, 0.84);
    w.scale.x = s;
    w.rotation.y = -s * 0.12;
  }
  mesh(new THREE.CapsuleGeometry(0.06, 0.07, 6, 12), silk, body, 0, 0.93, 0.92).scale.z = 0.8;
  // Pañuelo: dos puntas superpuestas que asoman del bolsillo
  const pocket = new THREE.Group();
  pocket.position.set(0.74, 0.44, 0.71);
  pocket.rotation.set(-0.35, 0.5, -0.12);
  body.add(pocket);
  for (const [x, h, z] of [[-0.05, 0.17, 0.012], [0.045, 0.13, 0]]) {
    const fold = new THREE.Shape([new THREE.Vector2(-0.09, 0), new THREE.Vector2(0.09, 0), new THREE.Vector2(0.015, h)]);
    mesh(new THREE.ExtrudeGeometry(fold, { depth: 0.01, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 3 }), silk, pocket, x, 0, z);
  }
  mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), satin, pocket, 0, -0.02, 0.01);
  const pin = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 24), gold, body, -0.34, 0.66, chestZ(0.34, 0.66) + 0.04);
  pin.rotation.x = Math.PI / 2 - 0.45;

  // ── Cabeza
  const head = new THREE.Group();
  head.position.y = 0.15;
  root.add(head);
  mesh(new THREE.SphereGeometry(1, 64, 64), skin, head).scale.set(0.95, 1.05, 0.92);
  mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.6, 24), skin, head, 0, -1.05);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.2, 24, 24), skin, head, s * 0.94, 0, 0);
    ear.scale.set(0.5, 1, 0.7);
    const inner = mesh(new THREE.SphereGeometry(0.11, 16, 16), blush, head, s * 0.99, 0, 0.07);
    inner.scale.set(0.4, 1, 0.6);
  }

  // Pelo canoso: casquete, ondas peinadas al costado (se ven al sacarse la galera) y patillas
  const scalp = mesh(new THREE.SphereGeometry(1.02, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.4), hair, head);
  scalp.scale.set(0.97, 1.07, 0.95);
  scalp.rotation.x = -0.36;
  const lock = (u: number) => 0.004 + 0.16 * Math.pow(Math.sin(Math.PI * u), 0.7);
  const waves = new THREE.Group(); // solo sin galera: puesta, las taparía mal
  head.add(waves);
  for (const [z, y, w] of [[0.56, 0.84, 1], [0.36, 0.99, 1.05], [0.12, 1.06, 1.05], [-0.14, 1.06, 1]])
    mesh(taperedTube([[-0.46, y - 0.1, z - 0.02], [-0.15, y + 0.03, z], [0.22, y + 0.02, z], [0.56, y - 0.2, z - 0.1]], (u) => lock(u) * w), hair, waves);
  for (const s of [-1, 1]) {
    mesh(taperedTube([[s * 0.76, 0.66, 0.26], [s * 0.89, 0.42, 0.22], [s * 0.93, 0.18, 0.2], [s * 0.9, -0.06, 0.22]], (u) => 0.004 + 0.085 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)), 0.8)), hair, head);
    mesh(taperedTube([[s * 0.8, 0.62, 0.02], [s * 0.96, 0.42, -0.02], [s * 1.0, 0.22, -0.08]], (u) => 0.004 + 0.12 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.85)), 0.8)), hair, head);
  }

  // Ojos con iris y párpado
  const eyes = [-1, 1].map((s) => {
    const group = new THREE.Group();
    group.position.set(s * 0.33, 0.1, 0.79);
    group.rotation.y = s * 0.12;
    head.add(group);
    mesh(new THREE.SphereGeometry(0.175, 32, 32), white, group).scale.z = 0.66;
    const gaze = new THREE.Group();
    group.add(gaze);
    mesh(new THREE.SphereGeometry(0.1, 24, 24), iris, gaze, 0, 0, 0.065).scale.z = 0.62;
    mesh(new THREE.SphereGeometry(0.06, 20, 20), dark, gaze, 0, 0, 0.1).scale.z = 0.6;
    const spark = mesh(new THREE.SphereGeometry(0.024, 12, 12), white, gaze, 0.035, 0.04, 0.128);
    spark.castShadow = false;
    const lid = mesh(new THREE.SphereGeometry(0.187, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), skin, group);
    const lidPivot = new THREE.Group();
    lidPivot.scale.z = 0.74;
    group.add(lidPivot);
    lidPivot.add(lid);
    return { gaze, lid };
  });

  // Cejas: arqueadas, en un grupo para subirlas e inclinarlas
  const brows = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.34, 0.42, 0.83);
    mesh(taperedTube([[-s * 0.17, -0.02, 0.05], [0, 0.045, 0.03], [s * 0.2, -0.03, -0.07]], (u) => 0.052 * Math.sin(Math.PI * (0.22 + u * 0.72))), hair, g);
    head.add(g);
    return { group: g, side: s };
  });

  mesh(new THREE.SphereGeometry(0.14, 32, 32), skin, head, 0, -0.1, 0.96).scale.set(0.95, 0.95, 1.1);
  for (const s of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.15, 24, 24), blush, head, s * 0.59, -0.13, 0.685);
    cheek.scale.set(1, 0.7, 0.22);
    cheek.rotation.y = s * 0.7;
    cheek.castShadow = false;
  }

  // Bigote canoso con puntas hacia arriba
  const mustache = new THREE.Group();
  for (const s of [-1, 1])
    mesh(
      taperedTube([[-s * 0.02, -0.26, 0.97], [s * 0.17, -0.33, 0.97], [s * 0.38, -0.37, 0.87], [s * 0.57, -0.29, 0.76], [s * 0.66, -0.13, 0.72]], (u) => 0.012 + 0.115 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.78)), 1.15), 56),
      whisker,
      mustache,
    );
  head.add(mustache);

  // Boca: abierta (habla, festeja) y cerrada (media sonrisa)
  const mouth = mesh(new THREE.SphereGeometry(0.16, 24, 24), mouthMat, head, 0, -0.5, 0.84);
  const teeth = mesh(new THREE.CapsuleGeometry(0.035, 0.14, 6, 12).rotateZ(Math.PI / 2), white, head, 0, -0.45, 0.885);
  const lips = new THREE.Group();
  lips.position.set(0.03, -0.53, 0.83);
  head.add(lips);
  mesh(taperedTube([[-0.17, 0.035, -0.02], [-0.03, -0.02, 0.02], [0.1, -0.012, 0.01], [0.21, 0.06, -0.04]], (u) => 0.008 + 0.014 * Math.sin(Math.PI * u)), lipMat, lips);

  // ── Monóculo: aro dorado, cadena y, cuando piensa, luz y datos
  const monocle = new THREE.Group();
  monocle.position.set(0.335, 0.1, 0.945);
  monocle.rotation.y = 0.14;
  head.add(monocle);
  mesh(new THREE.TorusGeometry(0.245, 0.026, 16, 56), ringGlow, monocle);
  const glass = mesh(new THREE.CircleGeometry(0.235, 40), lens, monocle, 0, 0, 0.01);
  glass.castShadow = glass.receiveShadow = false;
  const orbit = new THREE.Group();
  orbit.position.z = 0.02;
  monocle.add(orbit);
  for (let i = 0; i < 3; i++) {
    const arc = mesh(new THREE.TorusGeometry(0.305, 0.011, 8, 24, 1.15), hud, orbit);
    arc.rotation.z = (i * Math.PI * 2) / 3;
    arc.castShadow = false;
  }
  const bars = [0, 1, 2, 3].map((i) => {
    const b = mesh(new THREE.PlaneGeometry(0.03, 0.12).translate(0, 0.06, 0), hud, monocle, -0.07 + i * 0.047, -0.185, 0.03);
    b.castShadow = false;
    return b;
  });
  const glowLight = new THREE.PointLight(GLOW, 0, 2.2, 1.6);
  glowLight.position.set(0.1, 0, 0.5);
  monocle.add(glowLight);
  mesh(taperedTube([[0.57, 0.05, 0.93], [0.72, -0.2, 0.86], [0.76, -0.55, 0.78], [0.68, -0.95, 0.78], [0.56, -1.4, 0.82], [0.4, -1.75, 0.7]], () => 0.011, 64), gold, head);

  // ── Galera con cinta de seda (el origen está en la base del ala)
  const hat = new THREE.Group();
  hat.position.copy(HAT_REST);
  hat.rotation.z = HAT_TILT;
  hat.scale.y = 0.86;
  head.add(hat);
  const profile = (pts: [number, number][]) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36), 72);
  const felt = new THREE.MeshPhysicalMaterial({ color: 0x17161d, roughness: 0.5, sheen: 0.8, sheenRoughness: 0.35, sheenColor: new THREE.Color(0x7d70b8), side: THREE.DoubleSide });
  const brim = mesh(profile([[0.68, 0.03], [0.85, 0.02], [1.0, 0.05], [1.07, 0.11], [1.055, 0.13], [0.98, 0.085], [0.85, 0.055], [0.68, 0.06]]), felt, hat);
  brim.scale.z = 0.94;
  mesh(profile([[0.72, 0.03], [0.7, 0.2], [0.69, 0.45], [0.71, 0.7], [0.75, 0.88], [0.735, 0.92], [0.66, 0.935], [0.3, 0.94], [0.001, 0.94]]), felt, hat);
  mesh(new THREE.CylinderGeometry(0.706, 0.728, 0.22, 72, 1, true), silk, hat, 0, 0.17);

  // ── Brazos: escondidos abajo hasta que saluda o festeja. El origen es la palma.
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    mesh(new THREE.CapsuleGeometry(0.2, 2.6, 8, 24), suit, arm, 0, -1.73);
    mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.14, 24), white, arm, 0, -0.23);
    mesh(new THREE.SphereGeometry(0.06, 16, 16), gold, arm, side * 0.06, -0.23, 0.16).scale.z = 0.5;
    mesh(new THREE.SphereGeometry(0.19, 24, 24), skin, arm).scale.set(1, 1.05, 0.55);
    for (let i = 0; i < 4; i++) {
      const spread = (i - 1.5) * 0.17;
      const finger = mesh(new THREE.CapsuleGeometry(0.047, 0.16, 6, 12), skin, arm, Math.sin(spread) * 0.5, 0.25 - Math.abs(i - 1.5) * 0.025, 0);
      finger.rotation.z = -spread;
    }
    mesh(new THREE.CapsuleGeometry(0.05, 0.12, 6, 12), skin, arm, -side * 0.2, 0.05, 0.02).rotation.z = side * 0.9;
    arm.visible = false;
    root.add(arm);
    return { arm, side };
  });

  // Monedas que caen cuando festeja
  const coinGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.025, 20);
  const coins = Array.from({ length: 16 }, (_, i) => {
    const m = new THREE.Mesh(coinGeo, gold);
    m.visible = false;
    return { mesh: m, x: -1.65 + (3.3 * ((i * 7) % 16)) / 15, offset: ((i * 5) % 16) / 16, spin: 3 + (i % 4) };
  });

  const dispose = () => {
    const seen = new Set<{ dispose: () => void }>([bump, coinGeo, gold]);
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        seen.add(o.geometry);
        seen.add(o.material as THREE.Material);
      }
    });
    seen.forEach((x) => x.dispose());
  };

  /** Cambia la seda, los brillos y la luz del monóculo según el modo de la app. */
  const paint = (theme: keyof typeof PALETTE) => {
    const p = PALETTE[theme];
    silk.color.setHex(p.silk);
    silk.sheenColor.setHex(p.silkSheen);
    suit.sheenColor.setHex(p.suitSheen);
    satin.sheenColor.setHex(p.satinSheen);
    felt.sheenColor.setHex(p.feltSheen);
    hud.color.setHex(p.hud);
    for (const lit of [lens.emissive, ringGlow.emissive, glowLight.color]) lit.setHex(p.glow);
  };

  /** Monóculo encendido de 0 a 1; `t` mueve los datos. */
  const setGlow = (glow: number, t: number) => {
    lens.opacity = 0.1 + glow * 0.3;
    lens.emissiveIntensity = glow * 0.55;
    ringGlow.emissiveIntensity = glow * 1.3;
    hud.opacity = glow * 0.95;
    glowLight.intensity = glow * 1.6;
    orbit.visible = glow > 0.02;
    orbit.rotation.z = -t * 1.6;
    bars.forEach((b, i) => {
      b.visible = glow > 0.02;
      b.scale.y = 0.45 + 0.4 * (1 + Math.sin(t * 4 + i * 1.7));
    });
  };

  return { root, body, head, waves, eyes, brows, mustache, mouth, teeth, lips, hat, hatTilt: HAT_TILT, arms, coins, paint, setGlow, dispose };
}
