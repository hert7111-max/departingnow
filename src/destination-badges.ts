import * as THREE from 'three'

export function makeDestinationBadges() {
  const scene = new THREE.Scene()
  scene.name = 'destination-badges'
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 10)
  camera.position.z = 1
  let viewportHeight = 1, fontRevision = 0
  void document.fonts.load('19px VT323').then(() => { fontRevision++ }, () => {})

  function attach(button: HTMLButtonElement) {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    const material = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
    const sprite = new THREE.Sprite(material)
    sprite.name = button.textContent ?? ''
    sprite.visible = false
    sprite.center.set(0.5, 1)
    scene.add(sprite)
    let textureKey = ''

    function paint(width: number, height: number, state: 'idle' | 'active' | 'selected') {
      const key = `${width},${height},${state},${fontRevision}`
      if (key === textureKey) return
      textureKey = key
      const size = 2, edge = 4
      const pixelWidth = (width + edge * 2) * size, pixelHeight = (height + 14) * size
      if (!material.map || canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        // WebGL texture storage keeps its original dimensions until the texture is replaced.
        material.map?.dispose()
        canvas.width = pixelWidth
        canvas.height = pixelHeight
        const map = new THREE.CanvasTexture(canvas)
        map.colorSpace = THREE.SRGBColorSpace
        map.generateMipmaps = false
        map.minFilter = map.magFilter = THREE.LinearFilter
        material.map = map
        material.needsUpdate = true
      }
      context.resetTransform()
      context.clearRect(0, 0, pixelWidth, pixelHeight)
      context.setTransform(size, 0, 0, size, edge * size, edge * size)
      const bright = state !== 'idle'
      const gradient = context.createLinearGradient(0, 0, width, height)
      gradient.addColorStop(0, bright ? '#496dbbe8' : '#304f91c9')
      gradient.addColorStop(1, bright ? '#6552a6ea' : '#48316cc7')
      context.beginPath()
      context.roundRect(0.5, 0.5, width - 1, height - 1, 4)
      context.fillStyle = gradient
      context.fill()
      context.save()
      context.clip()
      context.fillStyle = '#e4edff17'
      for (let y = 2; y < height; y += 4) context.fillRect(0, y, width, 1)
      context.restore()
      context.strokeStyle = state === 'selected' ? '#f3dcff' : bright ? '#cfceff' : '#bccbffa0'
      context.stroke()
      if (bright) {
        context.strokeStyle = '#cee0ff50'
        context.beginPath()
        context.roundRect(-1.5, -1.5, width + 3, height + 3, 5)
        context.stroke()
      }
      context.fillStyle = '#c3d1fdb5'
      context.beginPath()
      context.moveTo(width / 2, height + 3)
      context.lineTo(width / 2 + 3, height + 6)
      context.lineTo(width / 2, height + 9)
      context.lineTo(width / 2 - 3, height + 6)
      context.closePath()
      context.fill()

      const { fontSize, fontFamily } = getComputedStyle(button)
      context.font = `${fontSize} ${fontFamily}`
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      const label = button.textContent ?? ''
      const x = width / 2, y = height / 2
      context.fillStyle = '#ec82df9c'
      context.fillText(label, x + 0.8, y)
      context.fillStyle = '#7cf0f7aa'
      context.fillText(label, x - 0.8, y)
      context.fillStyle = '#f4efff'
      context.fillText(label, x, y)
      material.map.needsUpdate = true
    }

    return {
      hide() { sprite.visible = false },
      place(x: number, y: number, width: number, height: number, order: number, active: boolean, selected: boolean) {
        paint(width, height, selected ? 'selected' : active ? 'active' : 'idle')
        sprite.position.set(x, viewportHeight - y + 4, 0)
        sprite.scale.set(width + 8, height + 14, 1)
        sprite.renderOrder = order
        sprite.visible = true
      },
    }
  }

  return {
    attach,
    resize(width: number, height: number) {
      viewportHeight = height
      camera.right = width
      camera.top = height
      camera.updateProjectionMatrix()
    },
    draw(renderer: THREE.WebGLRenderer) { renderer.render(scene, camera) },
  }
}
