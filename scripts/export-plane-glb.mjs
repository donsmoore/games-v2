import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ObjectLoader } from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { Blob as BufferBlob } from "buffer";

if (typeof globalThis.Blob === "undefined") {
  globalThis.Blob = BufferBlob;
}

if (typeof globalThis.FileReader === "undefined") {
  class NodeFileReader {
    constructor() {
      this.onloadend = null;
      this.result = null;
    }

    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer();
      this.#finish();
    }

    async readAsDataURL(blob) {
      const buffer = Buffer.from(await blob.arrayBuffer());
      const mime = blob.type || "application/octet-stream";
      this.result = `data:${mime};base64,${buffer.toString("base64")}`;
      this.#finish();
    }

    #finish() {
      if (typeof this.onloadend === "function") {
        this.onloadend({ target: this });
      }
    }
  }

  globalThis.FileReader = NodeFileReader;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const assetsDir = path.resolve(__dirname, "../assets");
const jsonPath = path.join(assetsDir, "toy-plane.json");
const glbPath = path.join(assetsDir, "toy-plane.glb");

if (!fs.existsSync(jsonPath)) {
  console.error(`Could not find ${jsonPath}. Run export-plane.js first.`);
  process.exit(1);
}

const raw = fs.readFileSync(jsonPath, "utf8");
const json = JSON.parse(raw);

const loader = new ObjectLoader();
const planeObject = loader.parse(json);

const exporter = new GLTFExporter();

const saveBinary = (data) => {
  let buffer;
  if (data instanceof ArrayBuffer) {
    buffer = Buffer.from(data);
  } else if (ArrayBuffer.isView(data)) {
    buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  } else if (Buffer.isBuffer(data)) {
    buffer = data;
  }

  if (buffer) {
    fs.writeFileSync(glbPath, buffer);
    console.log(`Exported plane GLB to ${glbPath}`);
    return true;
  }

  return false;
};
const handleResult = (result) => {
    if (!saveBinary(result)) {
      const gltfPath = glbPath.replace(/\.glb$/, ".gltf");
      fs.writeFileSync(gltfPath, JSON.stringify(result, null, 2));
      console.log(
        `Exporter returned JSON. Saved glTF instead at ${gltfPath} (binary not available).`
      );
    }
};

const handleError = (error) => {
  console.error("Failed to export plane:", error);
  process.exit(1);
};

exporter.parse(
  planeObject,
  handleResult,
  handleError,
  { binary: true, onlyVisible: true }
);

