import { readFileSync as read, writeFileSync } from 'node:fs'
const file = (name) => read('dist/' + name, 'utf8')
const inline = (text) => JSON.stringify(text).replaceAll('<', '\\u003c')
const notices =
  ['react', 'react-dom', 'scheduler', 'vite']
    .map((pkg) => {
      const path = 'node_modules/' + pkg + (pkg === 'vite' ? '/LICENSE.md' : '/LICENSE')
      return pkg + '\n' + read(path, 'utf8').split(/\r?\n##? /)[0]
    })
    .join('\n\n') +
  '\n\nInter\n' +
  read('src/fonts/OFL.txt', 'utf8')
writeFileSync('dist/notices.txt', notices)
const html = file('index.html').replace(
  '</body>',
  () =>
    '<template id="licenses">' +
    notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</template></body>',
)
const js = html.match(/src="\/(assets\/[^"]+.js)"/)[1]
const css = html.match(/href="\/(assets\/[^"]+.css)"/)[1]
const output = html
  .replace(/<link [^>]*stylesheet[^>]+>/, () => '<style>' + file(css) + '</style>')
  .replace(
    /<script [^>]*src=[^>]+><\/script>/,
    () =>
      '<script>window.edition=' +
      inline(JSON.parse(file('edition.json'))) +
      '</script><script type="module">' +
      file(js).replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
writeFileSync('EyesOnDev.html', output)
