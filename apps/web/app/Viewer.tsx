"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Color,
  Group,
  Mesh,
  MOUSE,
  PCFShadowMap,
  EquirectangularReflectionMapping,
  type DataTexture,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { wardrobe, loadModel } from "../../../packages/scene/fitted.mjs";
import { dispose } from "../../../packages/scene/mannequin.mjs";
import type {
  Body,
  Product,
  OutfitItems,
} from "../../../packages/domain/model";
export type ViewProps = {
  body: Body;
  items: OutfitItems;
  products: Product[];
  turn: number;
  zoom: number;
  reset: number;
};
function ObjectView({ object }: { object: Group }) {
  useEffect(() => () => dispose(object), [object]);
  return <primitive object={object} dispose={null} />;
}
function Figure({ body, items, products }: ViewProps) {
  const { gl, invalidate } = useThree();
  const outfit = useMemo(
    () =>
      Object.values(items).flatMap((item) => {
        const product = products.find((p) => p.id === item.productId);
        return product
          ? [{ style: product.style, color: item.color, size: item.size }]
          : [];
      }),
    [items, products],
  );
  const selection = [
    "shoe",
    "limbs",
    body.hair,
    ...outfit.map((item) => item.style),
  ]
    .filter((id) => id !== "none")
    .join(",");
  const [loaded, setLoaded] = useState<{
    key: string;
    assets: Record<string, Mesh>;
  }>();
  useEffect(() => {
    let active = true;
    const ids = selection.split(",");
    Promise.allSettled(ids.map(loadModel)).then((results) => {
      if (!active) return;
      const assets: Record<string, Mesh> = {};
      results.forEach((result, i) => {
        if (result.status === "fulfilled") assets[ids[i]] = result.value;
      });
      setLoaded({ key: selection, assets });
    });
    return () => {
      active = false;
    };
  }, [selection]);
  const figure = useMemo(
    () => (loaded ? wardrobe(body, outfit, loaded.assets) : null),
    [body, outfit, loaded],
  );
  useEffect(() => {
    const canvas = gl.domElement;
    if (loaded?.key === selection) {
      canvas.dataset.models =
        Object.keys(loaded.assets).length === selection.split(",").length
          ? "ready"
          : "fallback";
    }
    invalidate();
    return () => {
      delete canvas.dataset.models;
    };
  }, [gl, loaded, selection, invalidate, figure]);
  return figure ? <ObjectView object={figure} /> : null;
}
let lightMap: Promise<DataTexture> | undefined;
function StudioLight() {
  const { scene, invalidate, gl } = useThree();
  const [lit, setLit] = useState(false);
  useEffect(() => {
    let live = true;
    lightMap ??= new HDRLoader().loadAsync("/models/studio.hdr");
    lightMap
      .then((env) => {
        if (!live) return;
        env.mapping = EquirectangularReflectionMapping;
        scene.environment = env;
        scene.environmentIntensity = 0.315;
        scene.environmentRotation.y = -0.86;
        setLit(true);
        gl.domElement.dataset.light = "studio";
        invalidate();
      })
      .catch(() => {
        lightMap = undefined;
        gl.domElement.dataset.light = "ambient";
      });
    return () => {
      live = false;
      scene.environment = null;
    };
  }, [gl, scene, invalidate]);
  return <hemisphereLight args={["#fff9f5", "#d8cabc", lit ? 0.14 : 1.44]} />;
}
function GroundShadow({ body }: { body: Body }) {
  const offset = (body.hips / 558) * 0.607 + 0.022;
  const length = (body.footLength + 2) / 100;
  return (
    <group>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          rotation={[-Math.PI / 2, 0, -0.085 - side * 0.1]}
          position={[
            side * offset + 0.005,
            0.011,
            length * 0.23 - side * (0.068 + offset * 0.085),
          ]}
        >
          <planeGeometry args={[1.35, length * 3.18]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            vertexShader={`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
            fragmentShader={`varying vec2 vUv;
      void main(){
        vec2 p=vUv-0.5;
        vec2 d=p-vec2(.085,.068);
        float shade=0.16*exp(-22.*d.x*d.x-32.*d.y*d.y);
        shade+=0.22*exp(-235.*p.x*p.x-49.*p.y*p.y);
        shade+=0.45*exp(-755.*p.x*p.x-1990.*pow(abs(p.y),4.));
        gl_FragColor=vec4(0.09,0.065,0.04,shade);
      }`}
          />
        </mesh>
      ))}
    </group>
  );
}
function Camera({ turn, zoom, reset, body }: ViewProps) {
  const { camera, gl, invalidate, size } = useThree();
  const orbit = useMemo(() => new OrbitControls(camera), [camera]);
  const previous = useRef<{ turn: number; reset: number } | null>(null);
  useEffect(() => {
    orbit.connect(gl.domElement);
    orbit.enablePan = false;
    orbit.enableZoom = false;
    orbit.enableDamping = false;
    orbit.minPolarAngle = Math.PI * 0.32;
    orbit.maxPolarAngle = Math.PI * 0.53;
    orbit.mouseButtons.LEFT = MOUSE.ROTATE;
    const draw = () => invalidate();
    orbit.addEventListener("change", draw);
    return () => {
      orbit.removeEventListener("change", draw);
      orbit.dispose();
    };
  }, [orbit, invalidate, gl.domElement]);
  useEffect(() => {
    const center =
      body.height / 200 - 0.019 + (Math.max(0, zoom - 1) * body.height) / 250;
    const radius =
      ((body.height / 100) *
        2.44 *
        Math.max(1, 0.5 / (size.width / size.height))) /
      zoom;
    const prev = previous.current;
    const resetView = !prev || prev.reset !== reset;
    const theta = resetView
      ? 0.31
      : orbit.getAzimuthalAngle() + turn - prev.turn;
    const pitch = resetView ? Math.PI / 2 - 0.083 : orbit.getPolarAngle();
    previous.current = { turn, reset };
    orbit.target.set(0, center, 0);
    camera.position.set(
      Math.sin(theta) * radius * Math.sin(pitch),
      center + radius * Math.cos(pitch),
      Math.cos(theta) * radius * Math.sin(pitch),
    );
    camera.lookAt(orbit.target);
    orbit.update();
    invalidate();
  }, [
    camera,
    orbit,
    body.height,
    turn,
    zoom,
    reset,
    size.width,
    size.height,
    invalidate,
  ]);
  return null;
}
class Boundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}
export default function Viewer(props: ViewProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const fallback = (
    <div className="no-gl">
      <img src="/garments/mannequin.png" alt="Mannequin minh họa" />
      <span>Bật tăng tốc đồ họa để xem avatar tương tác.</span>
    </div>
  );
  if (!ready) return null;
  return (
    <Boundary fallback={fallback}>
      <Canvas
        shadows={{ type: PCFShadowMap }}
        frameloop="demand"
        dpr={[1.4, 2]}
        camera={{ fov: 26, near: 0.05, far: 30 }}
        fallback={fallback}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => gl.setClearColor(new Color(0xffffff), 0)}
      >
        <StudioLight />
        <directionalLight
          position={[-4, 4, 4]}
          color="#fff7ef"
          intensity={2.3}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-normalBias={0.0025}
          shadow-radius={3.2}
          shadow-bias={-0.00018}
          shadow-camera-left={-2}
          shadow-camera-right={2}
          shadow-camera-top={2}
          shadow-camera-bottom={-2}
        />
        <directionalLight
          position={[2, 3, -3]}
          color="#fff7ed"
          intensity={2.4}
        />
        <GroundShadow body={props.body} />
        <Figure {...props} />
        <Camera {...props} />
      </Canvas>
    </Boundary>
  );
}
