import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { stage, type Mode } from './stage'

type Look = Mode | 'thinking'
const colors: Record<Look, [string, string]> = {
  idle: ['#6366f1', '#d946ef'],
  listening: ['#f43f5e', '#f59e0b'],
  thinking: ['#22d3ee', '#818cf8'],
  speaking: ['#34d399', '#a78bfa'],
}
const scripts = ['अ', 'அ', 'అ', 'ಅ', 'অ', 'અ', 'ਅ', 'അ', 'ଅ', 'A']

const vertex = /* glsl */ `
  uniform float time; uniform float energy; uniform float size;
  varying float wave;
  void main() {
    vec3 p = position;
    wave = sin(p.x * 3.0 + time * 1.7) * sin(p.y * 4.0 + time * 1.3) * sin(p.z * 3.5 + time);
    p *= 1.0 + wave * (0.08 + energy * 0.5) + energy * 0.12;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = (2.6 + energy * 2.0) * size * (6.0 / -view.z);
  }`
const fragment = /* glsl */ `
  uniform vec3 colorA; uniform vec3 colorB;
  varying float wave;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(mix(colorA, colorB, wave * 1.5 + 0.5), smoothstep(0.5, 0.1, d) * 0.6);
  }`

function glyph(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.font = '80px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#e0e7ff'
  ctx.fillText(text, 64, 70)
  return new THREE.CanvasTexture(canvas)
}

export default function Orb({ busy, language }: { busy: boolean; language?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const thinking = useRef(busy)
  const [look, setLook] = useState<Look>('idle')
  const [failed, setFailed] = useState(false)
  useEffect(() => { thinking.current = busy }, [busy])

  useEffect(() => {
    const el = host.current!
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      setFailed(true)
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
    camera.position.z = 4.6

    const uniforms = {
      time: { value: 0 }, energy: { value: 0 }, size: { value: 1 },
      colorA: { value: new THREE.Color(colors.idle[0]) }, colorB: { value: new THREE.Color(colors.idle[1]) },
    }
    const sphere = new THREE.IcosahedronGeometry(1.15, 24)
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    scene.add(new THREE.Points(sphere, material))

    const shell = new THREE.IcosahedronGeometry(1.55, 1)
    const wire = new THREE.MeshBasicMaterial({ color: '#818cf8', wireframe: true, transparent: true, opacity: 0.12 })
    const cage = new THREE.Mesh(shell, wire)
    scene.add(cage)

    const sprites = scripts.map((s) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyph(s), transparent: true, depthWrite: false }))
      sprite.scale.setScalar(0.42)
      scene.add(sprite)
      return sprite
    })

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el
      renderer.setSize(w, h)
      // fewer pixels per particle on a small stage, so it never burns out to white
      uniforms.size.value = Math.min(1, h / 600) * renderer.getPixelRatio()
      camera.aspect = w / h || 1
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)

    const pointer = { x: 0, y: 0 }
    const move = (e: PointerEvent) => {
      pointer.x = e.clientX / window.innerWidth - 0.5
      pointer.y = e.clientY / window.innerHeight - 0.5
    }
    window.addEventListener('pointermove', move)

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = new THREE.Timer()
    const a = new THREE.Color()
    const b = new THREE.Color()
    let energy = 0
    let spin = 0
    let previous: Look = 'idle'
    renderer.setAnimationLoop((now) => {
      timer.update(now)
      const dt = Math.min(timer.getDelta(), 0.05) * (calm ? 0.15 : 1)
      const mode: Look = stage.mode !== 'idle' ? stage.mode : thinking.current ? 'thinking' : 'idle'
      if (mode !== previous) setLook((previous = mode))
      const target = calm ? 0 : mode === 'thinking' ? 0.3 : stage.level()
      energy += (target - energy) * 0.2
      spin += dt * (mode === 'thinking' ? 1.8 : 0.25 + energy)
      uniforms.time.value += dt * (mode === 'thinking' ? 3 : 1)
      uniforms.energy.value = energy
      uniforms.colorA.value.lerp(a.set(colors[mode][0]), 0.08)
      uniforms.colorB.value.lerp(b.set(colors[mode][1]), 0.08)
      wire.color.copy(uniforms.colorA.value)
      cage.rotation.set(spin * 0.3, -spin * 0.5, 0)
      scene.children[0].rotation.y = spin
      sprites.forEach((sprite, i) => {
        const angle = spin * 0.5 + (i / sprites.length) * Math.PI * 2
        sprite.position.set(Math.cos(angle) * 2.5, Math.sin(angle * 2) * 0.35 + Math.sin(angle) * 0.45, Math.sin(angle) * 1.2)
        sprite.material.opacity = 0.35 + (Math.sin(angle) + 1) * 0.3
      })
      camera.position.x += (pointer.x * 1.2 - camera.position.x) * 0.05
      camera.position.y += (-pointer.y * 0.8 - camera.position.y) * 0.05
      camera.lookAt(0, 0, 0)
      renderer.render(scene, camera)
    })

    return () => {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      window.removeEventListener('pointermove', move)
      sprites.forEach((s) => { s.material.map?.dispose(); s.material.dispose() })
      sphere.dispose(); shell.dispose(); material.dispose(); wire.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  const label: Record<Look, string> = {
    idle: 'Ready for any language',
    listening: 'Listening…',
    thinking: 'Understanding…',
    speaking: `Speaking ${language ?? ''}`.trim(),
  }
  return (
    <div className="relative h-full w-full">
      <div ref={host} aria-hidden className="absolute inset-0" />
      {failed && <div aria-hidden className="absolute inset-0 m-auto size-32 animate-pulse rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 blur-sm" />}
      <p role="status" className="absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/40 px-3 py-1 text-xs text-slate-200">{label[look]}</p>
    </div>
  )
}
