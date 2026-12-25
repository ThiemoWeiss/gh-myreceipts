import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { expect, test } from 'vitest'

test('provides a scoped home-screen manifest and appropriately sized Android and Apple icons', async () => {
  const server = await createServer({
    server: { middlewareMode: true },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  let html: string
  try {
    html = await server.transformIndexHtml('/gh-myreceipts/', readFileSync(resolve('index.html'), 'utf8'))
  } finally {
    await server.close()
  }
  const document = new DOMParser().parseFromString(html, 'text/html')
  const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  const appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  expect(manifestLink?.getAttribute('href')).toBe('/gh-myreceipts/manifest.webmanifest')
  expect(appleLink?.getAttribute('href')).toBe('/gh-myreceipts/icons/apple-touch-icon.png')

  const manifest: {
    start_url: string
    scope: string
    display: string
    icons: { src: string, sizes: string, type: string }[]
  } = JSON.parse(readFileSync(resolve('public/manifest.webmanifest'), 'utf8'))
  const manifestUrl = new URL(manifestLink!.getAttribute('href')!, 'https://example.test')
  expect(new URL(manifest.start_url, manifestUrl).pathname).toBe('/gh-myreceipts/')
  expect(new URL(manifest.scope, manifestUrl).pathname).toBe('/gh-myreceipts/')
  expect(manifest.display).toBe('standalone')

  const checkPng = (path: string, size: number) => {
    const png = readFileSync(resolve('public', path))
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(png.readUInt32BE(16)).toBe(size)
    expect(png.readUInt32BE(20)).toBe(size)
  }
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((entry) => entry.sizes === `${size}x${size}`)
    expect(icon?.type).toBe('image/png')
    if (!icon) throw new Error(`Missing ${size}x${size} icon`)
    expect(new URL(icon.src, manifestUrl).pathname).toBe(`/gh-myreceipts/${icon.src}`)
    checkPng(icon.src, size)
  }
  checkPng('icons/apple-touch-icon.png', 180)
})
