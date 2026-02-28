import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Text } from '@react-three/drei'
import { Physics, useBox, useConvexPolyhedron, usePlane } from '@react-three/cannon'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

const DICE_FONTS = {
  classy: 'https://fonts.gstatic.com/s/cinzeldecorative/v19/daaCSScvJGqLYhG8nNt8KPPswUAPnh7U.ttf',
  typewriter: 'https://fonts.gstatic.com/s/specialelite/v20/XLYgIZbkc4JPUL5CVArUVL0nhnc.ttf',
  mono: 'https://fonts.gstatic.com/s/robotomono/v31/L0xuDF4xlVMF-BfR8bXMIhJHg45mwgGEFl0_3vqPQw.ttf',
  pixel: 'https://fonts.gstatic.com/s/pressstart2p/v16/e3t4euO8T-267oIAQAu6jDQyK0nS.ttf',
  spooky: 'https://fonts.gstatic.com/s/creepster/v13/AlZy_zVUqJz4yMrniH4hdQ.ttf',
}

const defaults = {
  cameraFov: 53,
  cameraHeight: 20,
  cameraDistance: 13.5,
  minDistance: 10,
  maxDistance: 20,
  rotateSpeed: 1.9,
  autoFollowCamera: true,

  gravity: -32,
  dieRadius: 0.55,
  dieMass: 0.2,
  dieRestitution: 0.75,
  dieFriction: 0.1,
  linearDamping: 0,
  angularDamping: 0.02,
  throwMultiplier: 2.4,
  maxThrowSpeed: 20,
  dragFollowStrength: 8,
  dragVelocitySmoothing: 0.35,

  trayWidth: 21,
  trayLength: 20.5,
  wallHeight: 1.4,
  wallThickness: 0.5,

  dieColor: '#f7f4ee',
  dieTextColor: '#1f2430',
  dieTextOutlineColor: '#ffffff',
  dieFont: 'typewriter',
  dieTextSurfaceOffset: 0.032,
  dieRoughness: 0.42,
  dieMetalness: 0.08,

  trayFloorColor: '#3b2f27',
  trayWallColor: '#5f4b3e',
  trayRoughness: 0.8,
  trayMetalness: 0.04,

  exposure: 1.1,
  ambientEnabled: true,
  ambientIntensity: 0.35,
  ambientColor: '#d6def6',
  hemiEnabled: true,
  hemiIntensity: 0.28,
  hemiSkyColor: '#c3d2ff',
  hemiGroundColor: '#3a2f26',
  keyEnabled: true,
  keyIntensity: 1.45,
  keyColor: '#ffe8c8',
  keyX: 8,
  keyY: 16,
  keyZ: 6,
  fillEnabled: true,
  fillIntensity: 0.5,
  fillColor: '#86a5ff',
  fillX: -10,
  fillY: 9,
  fillZ: -6,
}

function getIcosahedronData(radius = 1) {
  const geometry = new THREE.IcosahedronGeometry(radius, 0)
  const position = geometry.attributes.position

  const rawPoints = []
  for (let i = 0; i < position.count; i++) {
    rawPoints.push([position.getX(i), position.getY(i), position.getZ(i)])
  }

  const indexArray = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: position.count }, (_, i) => i)

  const points = []
  const remap = new Array(rawPoints.length)
  const keyToIndex = new Map()

  for (let i = 0; i < rawPoints.length; i++) {
    const [x, y, z] = rawPoints[i]
    const key = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`

    if (!keyToIndex.has(key)) {
      keyToIndex.set(key, points.length)
      points.push([x, y, z])
    }

    remap[i] = keyToIndex.get(key)
  }

  const faces = []
  const normals = []
  const centers = []

  for (let i = 0; i < indexArray.length; i += 3) {
    const a = remap[indexArray[i]]
    const b = remap[indexArray[i + 1]]
    const c = remap[indexArray[i + 2]]
    if (a === b || b === c || a === c) continue

    faces.push([a, b, c])

    const va = new THREE.Vector3(...points[a])
    const vb = new THREE.Vector3(...points[b])
    const vc = new THREE.Vector3(...points[c])

    const normal = new THREE.Vector3().subVectors(vb, va).cross(new THREE.Vector3().subVectors(vc, va)).normalize()
    const center = new THREE.Vector3().add(va).add(vb).add(vc).multiplyScalar(1 / 3)

    normals.push(normal)
    centers.push(center)
  }

  geometry.dispose()
  return { points, faces, normals, centers }
}

function Table({ tray, visuals }) {
  const lidHeight = tray.wallHeight + 0.4

  usePlane(() => ({ rotation: [-Math.PI / 2, 0, 0], position: [0, 0, 0], type: 'Static' }))

  useBox(() => ({
    args: [tray.trayWidth + tray.wallThickness * 2, tray.wallHeight, tray.wallThickness],
    position: [0, tray.wallHeight / 2, tray.trayLength / 2 + tray.wallThickness / 2],
    type: 'Static',
    material: { restitution: 0.45 },
  }))

  useBox(() => ({
    args: [tray.trayWidth + tray.wallThickness * 2, tray.wallHeight, tray.wallThickness],
    position: [0, tray.wallHeight / 2, -tray.trayLength / 2 - tray.wallThickness / 2],
    type: 'Static',
    material: { restitution: 0.45 },
  }))

  useBox(() => ({
    args: [tray.wallThickness, tray.wallHeight, tray.trayLength],
    position: [tray.trayWidth / 2 + tray.wallThickness / 2, tray.wallHeight / 2, 0],
    type: 'Static',
    material: { restitution: 0.45 },
  }))

  useBox(() => ({
    args: [tray.wallThickness, tray.wallHeight, tray.trayLength],
    position: [-tray.trayWidth / 2 - tray.wallThickness / 2, tray.wallHeight / 2, 0],
    type: 'Static',
    material: { restitution: 0.45 },
  }))

  useBox(() => ({
    args: [tray.trayWidth, tray.wallThickness, tray.trayLength],
    position: [0, lidHeight, 0],
    type: 'Static',
  }))

  return (
    <group>
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[tray.trayWidth + tray.wallThickness * 2, 0.04, tray.trayLength + tray.wallThickness * 2]} />
        <meshStandardMaterial color={visuals.trayFloorColor} roughness={visuals.trayRoughness} metalness={visuals.trayMetalness} />
      </mesh>

      <mesh position={[0, tray.wallHeight / 2, tray.trayLength / 2 + tray.wallThickness / 2]} castShadow>
        <boxGeometry args={[tray.trayWidth + tray.wallThickness * 2, tray.wallHeight, tray.wallThickness]} />
        <meshStandardMaterial color={visuals.trayWallColor} roughness={visuals.trayRoughness} metalness={visuals.trayMetalness} />
      </mesh>
      <mesh position={[0, tray.wallHeight / 2, -tray.trayLength / 2 - tray.wallThickness / 2]} castShadow>
        <boxGeometry args={[tray.trayWidth + tray.wallThickness * 2, tray.wallHeight, tray.wallThickness]} />
        <meshStandardMaterial color={visuals.trayWallColor} roughness={visuals.trayRoughness} metalness={visuals.trayMetalness} />
      </mesh>
      <mesh position={[tray.trayWidth / 2 + tray.wallThickness / 2, tray.wallHeight / 2, 0]} castShadow>
        <boxGeometry args={[tray.wallThickness, tray.wallHeight, tray.trayLength]} />
        <meshStandardMaterial color={visuals.trayWallColor} roughness={visuals.trayRoughness} metalness={visuals.trayMetalness} />
      </mesh>
      <mesh position={[-tray.trayWidth / 2 - tray.wallThickness / 2, tray.wallHeight / 2, 0]} castShadow>
        <boxGeometry args={[tray.wallThickness, tray.wallHeight, tray.trayLength]} />
        <meshStandardMaterial color={visuals.trayWallColor} roughness={visuals.trayRoughness} metalness={visuals.trayMetalness} />
      </mesh>
    </group>
  )
}

function D20({ onSettled, onRollStart, onThrowStart, onPositionChange, rollTrigger, disableDrag, dice, tray, visuals }) {
  const dragHeight = dice.dieRadius + 0.02
  const lidHeight = tray.wallHeight + 0.4

  const { points, faces, normals, centers } = useMemo(() => getIcosahedronData(dice.dieRadius), [dice.dieRadius])

  const [ref, api] = useConvexPolyhedron(() => ({
    mass: dice.dieMass,
    args: [points, faces],
    position: [0, dragHeight, 0],
    angularDamping: dice.angularDamping,
    linearDamping: dice.linearDamping,
    material: { restitution: dice.dieRestitution, friction: dice.dieFriction },
    allowSleep: true,
    sleepSpeedLimit: 0.25,
    sleepTimeLimit: 0.5,
  }))

  const labelTransforms = useMemo(() => {
    const base = new THREE.Vector3(0, 0, 1)
    return centers.map((center, i) => {
      const normal = normals[i].clone().normalize()
      const position = center.clone().add(normal.clone().multiplyScalar(visuals.dieTextSurfaceOffset))
      const quaternion = new THREE.Quaternion().setFromUnitVectors(base, normal)
      return {
        number: i + 1,
        position: [position.x, position.y, position.z],
        quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w],
      }
    })
  }, [centers, normals, visuals.dieTextSurfaceOffset])

  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -dragHeight), [dragHeight])
  const dragState = useRef({
    active: false,
    pointerPoint: new THREE.Vector3(),
    controlledPoint: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    smoothVelocity: new THREE.Vector3(),
    lastTime: 0,
  })

  const velocityRef = useRef([0, 0, 0])
  const angularVelocityRef = useRef([0, 0, 0])
  const quaternionRef = useRef([0, 0, 0, 1])
  const positionRef = useRef([0, dragHeight, 0])
  const settledTime = useRef(0)
  const smoothSpeedRef = useRef(0)
  const smoothSpinRef = useRef(0)
  const lastRollTriggerRef = useRef(rollTrigger)

  useEffect(() => {
    const unsubV = api.velocity.subscribe((v) => (velocityRef.current = v))
    const unsubA = api.angularVelocity.subscribe((v) => (angularVelocityRef.current = v))
    const unsubQ = api.quaternion.subscribe((q) => (quaternionRef.current = q))
    const unsubP = api.position.subscribe((p) => {
      positionRef.current = p
      onPositionChange?.(p)
    })
    return () => {
      unsubV()
      unsubA()
      unsubQ()
      unsubP()
    }
  }, [api, onPositionChange])

  useEffect(() => {
    if (rollTrigger === lastRollTriggerRef.current) return
    lastRollTriggerRef.current = rollTrigger

    if (dragState.current.active) return

    const [px, py, pz] = positionRef.current
    const dir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5)
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0)
    dir.normalize()

    const planarSpeed = THREE.MathUtils.lerp(dice.maxThrowSpeed * 0.35, dice.maxThrowSpeed, Math.random())
    const lift = THREE.MathUtils.lerp(0.7, 1.8, Math.random())
    const spin = THREE.MathUtils.lerp(4, 18, Math.random())

    api.wakeUp()
    api.position.set(px, Math.max(py, dragHeight), pz)
    api.velocity.set(dir.x * planarSpeed, lift, dir.z * planarSpeed)
    api.angularVelocity.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin)

    settledTime.current = 0
    smoothSpeedRef.current = 0
    smoothSpinRef.current = 0
    onRollStart?.()
    onThrowStart?.()
  }, [rollTrigger, api, dice.maxThrowSpeed, dragHeight, onRollStart, onThrowStart])

  const setFromPointer = (e) => {
    const hit = new THREE.Vector3()
    if (!e.ray.intersectPlane(dragPlane, hit)) return null

    const clampedX = THREE.MathUtils.clamp(hit.x, -tray.trayWidth / 2 + dice.dieRadius, tray.trayWidth / 2 - dice.dieRadius)
    const clampedZ = THREE.MathUtils.clamp(hit.z, -tray.trayLength / 2 + dice.dieRadius, tray.trayLength / 2 - dice.dieRadius)
    return new THREE.Vector3(clampedX, dragHeight, clampedZ)
  }

  const onPointerDown = (e) => {
    // Left click drags die. Right click is reserved for camera orbit controls.
    if (e.button !== 0 || disableDrag || e.shiftKey) return
    e.stopPropagation()
    e.target.setPointerCapture(e.pointerId)

    const point = setFromPointer(e)
    if (!point) return

    dragState.current.active = true
    dragState.current.pointerPoint.copy(point)
    dragState.current.controlledPoint.copy(point)
    dragState.current.lastTime = performance.now()
    dragState.current.velocity.set(0, 0, 0)
    dragState.current.smoothVelocity.set(0, 0, 0)

    api.wakeUp()
    api.velocity.set(0, 0, 0)
    api.angularVelocity.set(0, 0, 0)
    api.position.set(point.x, point.y, point.z)

    settledTime.current = 0
    smoothSpeedRef.current = 0
    smoothSpinRef.current = 0
    onRollStart()
  }

  const onPointerMove = (e) => {
    if (!dragState.current.active) return
    e.stopPropagation()

    const point = setFromPointer(e)
    if (!point) return

    dragState.current.pointerPoint.copy(point)
  }

  const onPointerUp = (e) => {
    if (!dragState.current.active) return
    e.stopPropagation()
    e.target.releasePointerCapture(e.pointerId)

    dragState.current.active = false
    onThrowStart?.()

    const v = dragState.current.smoothVelocity.clone().multiplyScalar(dice.throwMultiplier)
    if (v.length() > dice.maxThrowSpeed) v.setLength(dice.maxThrowSpeed)

    const speed = v.length()
    const spin = Math.min(16, speed * 0.8 + 3)

    api.velocity.set(v.x, Math.min(1.4, 0.7 + speed * 0.12), v.z)
    api.angularVelocity.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin)
  }

  useFrame((_, delta) => {
    if (dragState.current.active) {
      const follow = 1 - Math.exp(-dice.dragFollowStrength * delta)
      const prev = dragState.current.controlledPoint.clone()

      dragState.current.controlledPoint.lerp(dragState.current.pointerPoint, follow)
      const rawVelocity = dragState.current.controlledPoint.clone().sub(prev).divideScalar(Math.max(delta, 1 / 240))

      dragState.current.velocity.copy(rawVelocity)
      dragState.current.smoothVelocity.lerp(rawVelocity, dice.dragVelocitySmoothing)

      api.position.set(
        dragState.current.controlledPoint.x,
        dragState.current.controlledPoint.y,
        dragState.current.controlledPoint.z,
      )
      api.velocity.set(0, 0, 0)
      api.angularVelocity.set(0, 0, 0)
      smoothSpeedRef.current = 0
      smoothSpinRef.current = 0
      return
    }

    const [vx, vy, vz] = velocityRef.current
    const [ax, ay, az] = angularVelocityRef.current
    const [px, py, pz] = positionRef.current

    const maxX = tray.trayWidth / 2 - dice.dieRadius * 0.6
    const maxZ = tray.trayLength / 2 - dice.dieRadius * 0.6
    if (Math.abs(px) > maxX || Math.abs(pz) > maxZ || py > lidHeight + 0.5) {
      const nx = THREE.MathUtils.clamp(px, -maxX, maxX)
      const nz = THREE.MathUtils.clamp(pz, -maxZ, maxZ)
      api.position.set(nx, Math.min(py, lidHeight - dice.dieRadius * 0.5), nz)
      api.velocity.set(vx * -0.25, Math.min(vy, 0.4), vz * -0.25)
    }

    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
    const spin = Math.sqrt(ax * ax + ay * ay + az * az)

    const smoothing = 1 - Math.exp(-10 * delta)
    smoothSpeedRef.current = THREE.MathUtils.lerp(smoothSpeedRef.current, speed, smoothing)
    smoothSpinRef.current = THREE.MathUtils.lerp(smoothSpinRef.current, spin, smoothing)

    const nearGround = py < dice.dieRadius + 0.16
    const quietEnough = smoothSpeedRef.current < 0.17 && smoothSpinRef.current < 0.24

    if (nearGround && quietEnough) {
      settledTime.current += delta
      if (settledTime.current > 0.6) {
        api.velocity.set(0, 0, 0)
        api.angularVelocity.set(0, 0, 0)
        api.sleep()

        const q = new THREE.Quaternion(...quaternionRef.current)
        let bestFace = 0
        let bestDot = -Infinity

        for (let i = 0; i < normals.length; i++) {
          const worldNormal = normals[i].clone().applyQuaternion(q)
          if (worldNormal.y > bestDot) {
            bestDot = worldNormal.y
            bestFace = i
          }
        }

        onSettled(bestFace + 1)
        settledTime.current = -999
      }
    } else {
      settledTime.current = 0
    }
  })

  const dragHandlers = disableDrag ? {} : { onPointerDown, onPointerMove, onPointerUp }

  return (
    <mesh ref={ref} castShadow receiveShadow {...dragHandlers}>
      <icosahedronGeometry args={[dice.dieRadius, 0]} />
      <meshStandardMaterial color={visuals.dieColor} roughness={visuals.dieRoughness} metalness={visuals.dieMetalness} />

      {labelTransforms.map((label) => (
        <Text
          key={label.number}
          position={label.position}
          quaternion={label.quaternion}
          font={DICE_FONTS[visuals.dieFont]}
          fontSize={Math.max(0.12, dice.dieRadius * 0.25)}
          color={visuals.dieTextColor}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.004}
          outlineColor={visuals.dieTextOutlineColor}
          raycast={() => null}
        >
          {String(label.number)}
        </Text>
      ))}
    </mesh>
  )
}

function SliderRow({ label, min, max, step, value, onChange }) {
  return (
    <label className="slider-row">
      <div className="slider-head">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

function ColorRow({ label, value, onChange }) {
  return (
    <label className="color-row">
      <span>{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function SelectRow({ label, value, options, onChange }) {
  return (
    <label className="select-row">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function LightingRig({ lighting }) {
  const { gl } = useThree()

  useEffect(() => {
    gl.physicallyCorrectLights = true
    gl.toneMapping = THREE.ACESFilmicToneMapping
  }, [gl])

  useEffect(() => {
    gl.toneMappingExposure = lighting.exposure
  }, [gl, lighting.exposure])

  return null
}

function CameraRig({
  cameraHeight,
  cameraDistance,
  cameraFov,
  controlsRef,
  followEnabled,
  followActive,
  diePositionRef,
}) {
  const { camera } = useThree()

  useEffect(() => {
    camera.position.set(0, cameraHeight, cameraDistance)
    camera.lookAt(0, 0, 0)
  }, [camera, cameraHeight, cameraDistance])

  useEffect(() => {
    camera.fov = cameraFov
    camera.updateProjectionMatrix()
  }, [camera, cameraFov])

  useFrame((_, delta) => {
    if (!followEnabled || !followActive || !controlsRef.current || !diePositionRef.current) return

    const [dx, dy, dz] = diePositionRef.current
    const desiredTarget = new THREE.Vector3(dx, Math.max(dy, 0.1), dz)

    const followHeight = Math.max(4, cameraHeight * 0.55)
    const followDistance = Math.max(3, cameraDistance * 0.45)
    const desiredCameraPos = new THREE.Vector3(dx, desiredTarget.y + followHeight, dz + followDistance)

    const t = 1 - Math.exp(-7 * delta)
    controlsRef.current.target.lerp(desiredTarget, t)
    camera.position.lerp(desiredCameraPos, t)
    controlsRef.current.update()
  })

  return null
}

export default function App() {
  const [result, setResult] = useState(null)
  const [isShiftDown, setIsShiftDown] = useState(false)
  const [isRolling, setIsRolling] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [rollTrigger, setRollTrigger] = useState(0)
  const [settings, setSettings] = useState(defaults)

  const controlsRef = useRef(null)
  const diePositionRef = useRef([0, 0.57, 0])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Shift') setIsShiftDown(true)
      if (e.key.toLowerCase() === 'm') setMenuOpen((v) => !v)

      if (e.code === 'Space') {
        const tag = document.activeElement?.tagName?.toLowerCase()
        if (tag === 'input' || tag === 'select' || tag === 'textarea') return

        e.preventDefault()
        setRollTrigger((v) => v + 1)
      }
    }

    const onKeyUp = (e) => {
      if (e.key === 'Shift') setIsShiftDown(false)
    }
    const onBlur = () => setIsShiftDown(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const update = (key) => (value) => setSettings((prev) => ({ ...prev, [key]: value }))

  const tableKey = `${settings.trayWidth}-${settings.trayLength}-${settings.wallHeight}-${settings.wallThickness}`
  const diceKey = `${settings.dieRadius}-${settings.dieMass}-${settings.dieRestitution}-${settings.dieFriction}-${settings.linearDamping}-${settings.angularDamping}`
  const shadowExtent = Math.max(settings.trayWidth, settings.trayLength) * 0.95
  const shadowFar = Math.max(50, settings.keyY + 40)

  return (
    <div className="app">
      <div className="panel">
        <button className="menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Open controls">
          ☰
        </button>

        <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
          <div className="sidebar-title">Dice Controls</div>

          <details open>
            <summary>Camera Control</summary>
            <label className="toggle-row">
              <span>Follow Die While Rolling</span>
              <input
                type="checkbox"
                checked={settings.autoFollowCamera}
                onChange={(e) => update('autoFollowCamera')(e.target.checked)}
              />
            </label>
            <SliderRow label="FOV" min={20} max={70} step={1} value={settings.cameraFov} onChange={update('cameraFov')} />
            <SliderRow label="Height" min={8} max={20} step={0.5} value={settings.cameraHeight} onChange={update('cameraHeight')} />
            <SliderRow label="Distance" min={5} max={16} step={0.5} value={settings.cameraDistance} onChange={update('cameraDistance')} />
            <SliderRow label="Rotate Speed" min={0.3} max={2.5} step={0.1} value={settings.rotateSpeed} onChange={update('rotateSpeed')} />
          </details>

          <details open>
            <summary>Dice Physics</summary>
            <SliderRow label="Weight (Mass)" min={0.2} max={5} step={0.1} value={settings.dieMass} onChange={update('dieMass')} />
            <SliderRow label="Bounciness" min={0} max={1} step={0.05} value={settings.dieRestitution} onChange={update('dieRestitution')} />
            <SliderRow label="Friction" min={0} max={1} step={0.05} value={settings.dieFriction} onChange={update('dieFriction')} />
            <SliderRow label="Linear Damping" min={0} max={0.6} step={0.01} value={settings.linearDamping} onChange={update('linearDamping')} />
            <SliderRow label="Angular Damping" min={0} max={0.8} step={0.01} value={settings.angularDamping} onChange={update('angularDamping')} />
            <SliderRow label="Die Radius" min={0.45} max={1.2} step={0.05} value={settings.dieRadius} onChange={update('dieRadius')} />
            <SliderRow label="Throw Force" min={0.4} max={2.4} step={0.05} value={settings.throwMultiplier} onChange={update('throwMultiplier')} />
            <SliderRow label="Max Throw Speed" min={5} max={20} step={0.5} value={settings.maxThrowSpeed} onChange={update('maxThrowSpeed')} />
            <SliderRow label="Drag Follow" min={2} max={20} step={0.5} value={settings.dragFollowStrength} onChange={update('dragFollowStrength')} />
            <SliderRow label="Release Smoothing" min={0.05} max={0.95} step={0.05} value={settings.dragVelocitySmoothing} onChange={update('dragVelocitySmoothing')} />
            <SliderRow label="Gravity" min={-60} max={-5} step={1} value={settings.gravity} onChange={update('gravity')} />
          </details>

          <details open>
            <summary>Lighting</summary>
            <SliderRow label="Exposure" min={0.6} max={1.8} step={0.05} value={settings.exposure} onChange={update('exposure')} />

            <label className="toggle-row">
              <span>Ambient Light</span>
              <input type="checkbox" checked={settings.ambientEnabled} onChange={(e) => update('ambientEnabled')(e.target.checked)} />
            </label>
            <SliderRow label="Ambient Intensity" min={0} max={1.2} step={0.01} value={settings.ambientIntensity} onChange={update('ambientIntensity')} />
            <ColorRow label="Ambient Color" value={settings.ambientColor} onChange={update('ambientColor')} />

            <label className="toggle-row">
              <span>Hemisphere Light</span>
              <input type="checkbox" checked={settings.hemiEnabled} onChange={(e) => update('hemiEnabled')(e.target.checked)} />
            </label>
            <SliderRow label="Hemisphere Intensity" min={0} max={1.2} step={0.01} value={settings.hemiIntensity} onChange={update('hemiIntensity')} />
            <ColorRow label="Sky Color" value={settings.hemiSkyColor} onChange={update('hemiSkyColor')} />
            <ColorRow label="Ground Color" value={settings.hemiGroundColor} onChange={update('hemiGroundColor')} />

            <label className="toggle-row">
              <span>Key Light</span>
              <input type="checkbox" checked={settings.keyEnabled} onChange={(e) => update('keyEnabled')(e.target.checked)} />
            </label>
            <SliderRow label="Key Intensity" min={0} max={3} step={0.05} value={settings.keyIntensity} onChange={update('keyIntensity')} />
            <ColorRow label="Key Color" value={settings.keyColor} onChange={update('keyColor')} />
            <SliderRow label="Key X" min={-20} max={20} step={0.5} value={settings.keyX} onChange={update('keyX')} />
            <SliderRow label="Key Y" min={2} max={24} step={0.5} value={settings.keyY} onChange={update('keyY')} />
            <SliderRow label="Key Z" min={-20} max={20} step={0.5} value={settings.keyZ} onChange={update('keyZ')} />

            <label className="toggle-row">
              <span>Fill Light</span>
              <input type="checkbox" checked={settings.fillEnabled} onChange={(e) => update('fillEnabled')(e.target.checked)} />
            </label>
            <SliderRow label="Fill Intensity" min={0} max={2} step={0.05} value={settings.fillIntensity} onChange={update('fillIntensity')} />
            <ColorRow label="Fill Color" value={settings.fillColor} onChange={update('fillColor')} />
            <SliderRow label="Fill X" min={-20} max={20} step={0.5} value={settings.fillX} onChange={update('fillX')} />
            <SliderRow label="Fill Y" min={2} max={24} step={0.5} value={settings.fillY} onChange={update('fillY')} />
            <SliderRow label="Fill Z" min={-20} max={20} step={0.5} value={settings.fillZ} onChange={update('fillZ')} />
          </details>

          <details open>
            <summary>Colors & Texture</summary>
            <ColorRow label="Die Color" value={settings.dieColor} onChange={update('dieColor')} />
            <ColorRow label="Die Text" value={settings.dieTextColor} onChange={update('dieTextColor')} />
            <ColorRow label="Text Outline" value={settings.dieTextOutlineColor} onChange={update('dieTextOutlineColor')} />
            <SelectRow
              label="Number Font"
              value={settings.dieFont}
              onChange={update('dieFont')}
              options={[
                { value: 'typewriter', label: 'Typewriter (Special Elite)' },
                { value: 'classy', label: 'Classy Serif (Cinzel Decorative)' },
                { value: 'mono', label: 'Mono (Roboto Mono)' },
                { value: 'pixel', label: 'Pixel Retro (Press Start 2P)' },
                { value: 'spooky', label: 'Spooky (Creepster)' },
              ]}
            />
            <SliderRow label="Text Surface Offset" min={0.015} max={0.08} step={0.001} value={settings.dieTextSurfaceOffset} onChange={update('dieTextSurfaceOffset')} />
            <SliderRow label="Die Roughness" min={0} max={1} step={0.01} value={settings.dieRoughness} onChange={update('dieRoughness')} />
            <SliderRow label="Die Metalness" min={0} max={1} step={0.01} value={settings.dieMetalness} onChange={update('dieMetalness')} />

            <ColorRow label="Tray Floor" value={settings.trayFloorColor} onChange={update('trayFloorColor')} />
            <ColorRow label="Tray Walls" value={settings.trayWallColor} onChange={update('trayWallColor')} />
            <SliderRow label="Tray Roughness" min={0} max={1} step={0.01} value={settings.trayRoughness} onChange={update('trayRoughness')} />
            <SliderRow label="Tray Metalness" min={0} max={1} step={0.01} value={settings.trayMetalness} onChange={update('trayMetalness')} />
          </details>

          <details open>
            <summary>Tray / Box</summary>
            <SliderRow label="Width" min={8} max={28} step={0.5} value={settings.trayWidth} onChange={update('trayWidth')} />
            <SliderRow label="Length" min={8} max={28} step={0.5} value={settings.trayLength} onChange={update('trayLength')} />
            <SliderRow label="Wall Height" min={1} max={6} step={0.1} value={settings.wallHeight} onChange={update('wallHeight')} />
            <SliderRow label="Wall Thickness" min={0.3} max={2.5} step={0.1} value={settings.wallThickness} onChange={update('wallThickness')} />
          </details>
        </aside>

        <div className="result">{result ? `Result: ${result}` : 'Drag the die to roll'}</div>
        <div className="canvas-wrap">
          <Canvas
            shadows
            gl={{ antialias: true }}
            camera={{ position: [0, settings.cameraHeight, settings.cameraDistance], fov: settings.cameraFov, near: 0.1, far: 140 }}
            onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
          >
            <color attach="background" args={['#131722']} />
            <LightingRig
              lighting={{
                exposure: settings.exposure,
              }}
            />

            {settings.ambientEnabled && <ambientLight intensity={settings.ambientIntensity} color={settings.ambientColor} />}
            {settings.hemiEnabled && (
              <hemisphereLight
                intensity={settings.hemiIntensity}
                color={settings.hemiSkyColor}
                groundColor={settings.hemiGroundColor}
              />
            )}
            {settings.keyEnabled && (
              <directionalLight
                position={[settings.keyX, settings.keyY, settings.keyZ]}
                intensity={settings.keyIntensity}
                color={settings.keyColor}
                castShadow
                shadow-mapSize-width={2048}
                shadow-mapSize-height={2048}
                shadow-camera-left={-shadowExtent}
                shadow-camera-right={shadowExtent}
                shadow-camera-top={shadowExtent}
                shadow-camera-bottom={-shadowExtent}
                shadow-camera-near={0.1}
                shadow-camera-far={shadowFar}
                shadow-bias={-0.00012}
                shadow-normalBias={0.02}
              />
            )}
            {settings.fillEnabled && (
              <directionalLight
                position={[settings.fillX, settings.fillY, settings.fillZ]}
                intensity={settings.fillIntensity}
                color={settings.fillColor}
              />
            )}

            <CameraRig
              cameraHeight={settings.cameraHeight}
              cameraDistance={settings.cameraDistance}
              cameraFov={settings.cameraFov}
              controlsRef={controlsRef}
              followEnabled={settings.autoFollowCamera}
              followActive={isRolling}
              diePositionRef={diePositionRef}
            />

            <Physics gravity={[0, settings.gravity, 0]} iterations={14} broadphase="SAP">
              <Table
                key={tableKey}
                tray={{
                  trayWidth: settings.trayWidth,
                  trayLength: settings.trayLength,
                  wallHeight: settings.wallHeight,
                  wallThickness: settings.wallThickness,
                }}
                visuals={{
                  trayFloorColor: settings.trayFloorColor,
                  trayWallColor: settings.trayWallColor,
                  trayRoughness: settings.trayRoughness,
                  trayMetalness: settings.trayMetalness,
                }}
              />
              <D20
                key={diceKey + tableKey}
                onSettled={(value) => {
                  setResult(value)
                  setIsRolling(false)
                }}
                onRollStart={() => {
                  setResult(null)
                  setIsRolling(false)
                }}
                onThrowStart={() => setIsRolling(true)}
                onPositionChange={(p) => {
                  diePositionRef.current = p
                }}
                rollTrigger={rollTrigger}
                disableDrag={isShiftDown}
                dice={{
                  dieRadius: settings.dieRadius,
                  dieMass: settings.dieMass,
                  dieRestitution: settings.dieRestitution,
                  dieFriction: settings.dieFriction,
                  linearDamping: settings.linearDamping,
                  angularDamping: settings.angularDamping,
                  throwMultiplier: settings.throwMultiplier,
                  maxThrowSpeed: settings.maxThrowSpeed,
                  dragFollowStrength: settings.dragFollowStrength,
                  dragVelocitySmoothing: settings.dragVelocitySmoothing,
                }}
                tray={{
                  trayWidth: settings.trayWidth,
                  trayLength: settings.trayLength,
                  wallHeight: settings.wallHeight,
                }}
                visuals={{
                  dieColor: settings.dieColor,
                  dieTextColor: settings.dieTextColor,
                  dieTextOutlineColor: settings.dieTextOutlineColor,
                  dieFont: settings.dieFont,
                  dieTextSurfaceOffset: settings.dieTextSurfaceOffset,
                  dieRoughness: settings.dieRoughness,
                  dieMetalness: settings.dieMetalness,
                }}
              />
            </Physics>

            <OrbitControls
              ref={controlsRef}
              makeDefault
              target={[0, 0, 0]}
              enableRotate={!settings.autoFollowCamera || !isRolling}
              enablePan={false}
              enableZoom={false}
              rotateSpeed={settings.rotateSpeed}
              minPolarAngle={0.2}
              maxPolarAngle={1.35}
              minDistance={settings.minDistance}
              maxDistance={settings.maxDistance}
              mouseButtons={{
                LEFT: isShiftDown ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
                RIGHT: THREE.MOUSE.ROTATE,
              }}
            />
          </Canvas>
        </div>
      </div>
    </div>
  )
}
