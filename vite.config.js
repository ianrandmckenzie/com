// vite.config.js
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'
import { existsSync, readdirSync, statSync } from 'fs'
import { readFileSync } from 'fs'
import { htmlToMarkdown, collectSitePages, renderLlmsTxt, renderSitemap } from './scripts/build-markdown.js'
import { buildLabsFeed } from './scripts/build-labs-feed.js'
import { faviconTags } from './scripts/build-favicons.js'

function headingFontPreloadPlugin() {
  return {
    name: 'heading-font-preload',
    transformIndexHtml(html) {
      return html.replace(
        /(<meta charset="[^"]*"[^>]*>)/i,
        '$1\n    <link rel="preload" href="/fonts/CormorantInfant-VariableFont_wght.woff2" as="font" type="font/woff2" crossorigin>'
      )
    },
  }
}

// Adds favicon, manifest, and theme-color metadata to every page's <head>.
function faviconMetaPlugin() {
  return {
    name: 'favicon-meta',
    transformIndexHtml(html) {
      if (/rel=["']icon["']/i.test(html)) return html
      return html.replace(/<\/head>/i, `    ${faviconTags()}\n</head>`)
    },
  }
}

// Moves Vite-injected CSS links to before any <script> tags and adds an early
// <link rel="preload"> hint so the browser discovers CSS during the first HTML
// parse pass instead of after the JS chunk has started loading.
function cssBeforeJsPlugin() {
  return {
    name: 'css-before-js',
    enforce: 'post',
    transformIndexHtml(html) {
      const cssLinkRegex = /<link rel="stylesheet"[^>]+href="(\/assets\/[^"]+\.css)"[^>]*>/g
      const jsScriptRegex = /<script type="module"[^>]+src="(\/assets\/[^"]+\.js)"[^>]*>/g
      const links = []
      const scripts = []
      let m
      while ((m = cssLinkRegex.exec(html)) !== null) {
        links.push({ full: m[0], href: m[1], crossorigin: m[0].includes('crossorigin') })
      }

      while ((m = jsScriptRegex.exec(html)) !== null) {
        scripts.push({ href: m[1], crossorigin: m[0].includes('crossorigin') })
      }

      if (!links.length && !scripts.length) return html

      // Remove CSS links from their late injected position
      for (const { full } of links) html = html.replace(full, '')

      // Build preload hints for CSS (must carry crossorigin to avoid double-fetch)
      const cssPreloads = links
        .map(({ href, crossorigin }) =>
          `    <link rel="preload" as="style"${crossorigin ? ' crossorigin' : ''} href="${href}">`)
        .join('\n')

      // Build modulepreload hints for JS (browser starts fetching the module graph immediately)
      const jsPreloads = scripts
        .map(({ href, crossorigin }) =>
          `    <link rel="modulepreload"${crossorigin ? ' crossorigin' : ''} href="${href}">`)
        .join('\n')

      // Re-insert stylesheet tags before the first <script> in <head>
      const sheets = links.map(({ full }) => `    ${full.trim()}`).join('\n')

      // Add all preloads right after <meta charset> (earliest safe position)
      const allPreloads = [cssPreloads, jsPreloads].filter(Boolean).join('\n')
      html = html.replace(/(<meta charset="[^"]*"[^>]*>)/, `$1\n${allPreloads}`)

      // Insert stylesheets before the first <script>, or before </head> when
      // the page has no head scripts.
      const firstScriptIndex = html.search(/<script[\s>]/i)
      const headEndIndex = html.search(/<\/head>/i)
      if (firstScriptIndex !== -1 && firstScriptIndex < headEndIndex) {
        html = html.replace(/(\s*)(<script[\s>])/, `\n${sheets}\n$1$2`)
      } else {
        html = html.replace(/<\/head>/i, `\n${sheets}\n</head>`)
      }

      return html
    },
  }
}

// Resolve extensionless routes to their real source or public HTML entrypoint
// instead of allowing Vite's app-root fallback to render src/index.html.
function publicIndexRoutesPlugin() {
  const rewriteExtensionlessRoute = (req, res, next, production = false) => {
    const requestUrl = new URL(req.url ?? '/', 'http://localhost')
    const pathname = requestUrl.pathname.replace(/^\/+/, '').replace(/\/+$/, '')
    const publicCandidate = pathname ? resolve('public', pathname, 'index.html') : null
    const sourceCandidate = pathname ? resolve('src', `${pathname}.html`) : null
    const publicFileCandidate = pathname ? resolve('public', pathname) : null
    const sourceFileCandidate = pathname ? resolve('src', pathname) : null
    const docsFileCandidate = pathname ? resolve('docs', pathname) : null
    const viteInternalPath = pathname.startsWith('@') || pathname.startsWith('src/') || pathname.startsWith('node_modules/') || pathname.startsWith('.vite/')
    const serveNotFound = () => {
      res.statusCode = 404
      const output = resolve('docs', '404.html')
      const source = production && existsSync(output)
        ? output
        : resolve('src', '404.html')
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(readFileSync(source, 'utf8'))
      return true
    }

    if (req.method === 'GET' && pathname && !pathname.includes('.') && publicCandidate && existsSync(publicCandidate)) {
      req.url = `/${pathname}/index.html${requestUrl.search}`
    } else if (req.method === 'GET' && pathname && !pathname.includes('.') && sourceCandidate && existsSync(sourceCandidate)) {
      req.url = `/${pathname}.html${requestUrl.search}`
    } else if (req.method === 'GET' && pathname && !pathname.includes('.') && pathname !== '404') {
      if (serveNotFound()) return
    } else if (
      req.method === 'GET'
      && pathname
      && !pathname.endsWith('.md')
      && !viteInternalPath
      && !(publicFileCandidate && existsSync(publicFileCandidate))
      && !(sourceFileCandidate && existsSync(sourceFileCandidate))
      && !(docsFileCandidate && existsSync(docsFileCandidate))
      && (pathname.endsWith('.html') || pathname.includes('.'))
    ) {
      if (serveNotFound()) return
    }
    next()
  }

  return {
    name: 'public-index-routes',
    configureServer(server) {
      server.middlewares.use((req, res, next) => rewriteExtensionlessRoute(req, res, next, false))
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => rewriteExtensionlessRoute(req, res, next, true))
    },
  }
}

// Serve Markdown representations, llms.txt, sitemap.xml, and the labs RSS feed
// during local development and preview.
function markdownRoutesPlugin() {
  const serveMarkdown = (req, res, next, production = false) => {
    const requestUrl = new URL(req.url ?? '/', 'http://localhost')
    const generated = {
      '/labs.rss': ['application/rss+xml', () => buildLabsFeed().xml],
      '/labs.xml': ['application/rss+xml', () => buildLabsFeed().xml],
      '/llms.txt': ['text/plain', () => renderLlmsTxt(collectSitePages('src'))],
      '/sitemap.xml': ['application/xml', () => renderSitemap(collectSitePages('src'))],
    }[requestUrl.pathname]
    if (req.method === 'GET' && generated) {
      res.statusCode = 200
      res.setHeader('Content-Type', `${generated[0]}; charset=utf-8`)
      res.end(generated[1]())
      return
    }
    if (!req.url || req.method !== 'GET' || !requestUrl.pathname.endsWith('.md')) {
      next()
      return
    }

    const route = requestUrl.pathname.replace(/\.md$/, '').replace(/^\/+|\/+$/g, '')
    const sourceCandidates = [
      resolve('src', `${route}.html`),
      resolve('src', route, 'index.html'),
      resolve('public', `${route}.md`),
    ]
    const source = sourceCandidates.find(candidate => existsSync(candidate))

    if (!source) {
      res.statusCode = 404
      const output = resolve('docs', '404.html')
      const fallback = production && existsSync(output)
        ? output
        : resolve('src', '404.html')
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(readFileSync(fallback, 'utf8'))
      return
    }

    const markdown = source.endsWith('.html')
      ? htmlToMarkdown(readFileSync(source, 'utf8'))
      : readFileSync(source, 'utf8')
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
    res.end(markdown)
  }

  return {
    name: 'markdown-routes',
    configureServer(server) {
      server.middlewares.use((req, res, next) => serveMarkdown(req, res, next, false))
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => serveMarkdown(req, res, next, true))
    },
  }
}

// Emit both /path/index.html and /path.html. The directory index is the
// canonical GitHub Pages shape; the flat alias also makes /path work without
// relying on a trailing-slash redirect in preview or static hosting.
function directoryIndexOutputPlugin() {
  return {
    name: 'directory-index-output',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [fileName, output] of Object.entries(bundle)) {
        if (output.type !== 'asset' || !fileName.endsWith('.html') || !fileName.includes('/')) continue
        const indexName = `${fileName.slice(0, -'.html'.length)}/index.html`
        bundle[indexName] = { ...output, fileName: indexName }
      }
    },
  }
}

// Recursively find all HTML files, excluding specified directories
function findHtmlFiles(dir, excludeDirs = ['node_modules']) {
  const results = []
  for (const entry of readdirSync(dir)) {
    if (excludeDirs.includes(entry)) continue
    const fullPath = `${dir}/${entry}`
    if (statSync(fullPath).isDirectory()) {
      results.push(...findHtmlFiles(fullPath, excludeDirs))
    } else if (entry.endsWith('.html')) {
      results.push(fullPath)
    }
  }
  return results
}

const input = Object.fromEntries(
  findHtmlFiles('src').map((file) => {
    // Strip leading "src/" and trailing ".html" to form a stable key.
    const key = file.replace(/^src\//, '').replace(/\.html$/, '').replace(/\//g, '-')
    return [key, resolve(file)]
  })
)

export default defineConfig({
  root: 'src',
  plugins: [publicIndexRoutesPlugin(), markdownRoutesPlugin(), faviconMetaPlugin(), headingFontPreloadPlugin(), tailwindcss(), cssBeforeJsPlugin(), directoryIndexOutputPlugin()],
  build: {
    outDir: '../docs',
    emptyOutDir: false, // Don't empty the docs directory to preserve existing files like CNAME
    rollupOptions: { input },
  },
  publicDir: '../public', // Ensure public files are copied
})
