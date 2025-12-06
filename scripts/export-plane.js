const fs = require("fs");
const path = require("path");
const THREE = require("three");

function createToyPlane() {
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff3dc,
    metalness: 0.2,
    roughness: 0.45,
  });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: 0xff8c5a,
    roughness: 0.4,
    metalness: 0.1,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x274a78,
    roughness: 0.3,
    metalness: 0.2,
  });

  const plane = new THREE.Group();

  const fuselageGeometry = new THREE.CylinderGeometry(0.7, 0.9, 7, 20);
  fuselageGeometry.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeometry, bodyMaterial);
  fuselage.castShadow = true;
  plane.add(fuselage);

  const noseGeometry = new THREE.ConeGeometry(1.1, 2, 20);
  noseGeometry.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeometry, accentMaterial);
  nose.position.z = -4.1;
  plane.add(nose);

  const wingGeometry = new THREE.BoxGeometry(8, 0.2, 1.6);
  const wings = new THREE.Mesh(wingGeometry, trimMaterial);
  plane.add(wings);

  const tailWingGeometry = new THREE.BoxGeometry(3, 0.2, 0.9);
  const tailWing = new THREE.Mesh(tailWingGeometry, trimMaterial);
  tailWing.position.z = 3.2;
  tailWing.position.y = 0.6;
  plane.add(tailWing);

  const finGeometry = new THREE.BoxGeometry(0.2, 1.8, 1);
  const fin = new THREE.Mesh(finGeometry, accentMaterial);
  fin.position.set(0, 1.2, 2.9);
  plane.add(fin);

  const propellerGeometry = new THREE.BoxGeometry(0.12, 2.6, 0.2);
  const propellerMaterial = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const propeller = new THREE.Mesh(propellerGeometry, propellerMaterial);
  propeller.position.z = -4.8;
  plane.add(propeller);

  return plane;
}

function main() {
  const plane = createToyPlane();
  const json = plane.toJSON();
  const outputPath = path.resolve(__dirname, "../assets/toy-plane.json");
  fs.writeFileSync(outputPath, JSON.stringify(json, null, 2), "utf8");
  console.log(`Exported plane JSON to ${outputPath}`);
}

main();


