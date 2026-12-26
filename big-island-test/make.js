// Makes a solo trial of the game that needs no server: node big-island-test/make.js <folder>
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
let h = fs.readFileSync(path.join(root, 'index.html'), 'utf8'); const swap = (a, b) => { if (!h.includes(a)) throw new Error('missing ' + a); h = h.split(a).join(b); };
swap('<title>Clash Island</title>', '<title>האי הגדול: משחק ניסיון</title>\n<meta name="claude:search" content="A trial of a 3D island survival game for phone and computer: ride a flying turtle, jump, glide, search homes and tall buildings for chests, drive cars with fuel and turbo, and climb to high ground while growing sea waves cover a four kilometre island. One player against 39 bots.">');
swap('/node_modules/three/build/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'); swap('/node_modules/three/examples/js/loaders/GLTFLoader.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js'); swap('"/node_modules/@fontsource/', '"https://cdn.jsdelivr.net/npm/@fontsource/');
for (const f of ['/socket.io/socket.io.js', '/party.js', '/control.js', '/cloud.js', '/brain.js']) swap('<script src="' + f + '"></script>', '');
h = h.replace(/<script src="\/([a-z]+\.js)"/g, '<script src="$1"'); swap("'/models/", "'"); swap('"/art/lobby.svg"', '"lobby.svg"');
swap('</body>', '<script src="solo.js"></script>\n</body>');
fs.writeFileSync(path.join(out, 'index.html'), h); fs.copyFileSync(path.join(__dirname, 'solo.js'), path.join(out, 'solo.js'));
for (const f of ['world', 'bigland', 'waves', 'cars', 'island', 'bigworld', 'features', 'drive', 'bigbots']) fs.copyFileSync(path.join(root, f + '.js'), path.join(out, f + '.js'));
for (const f of ['street_rebel', 'ninja_rabbit', 'chicken_fighter']) fs.copyFileSync(path.join(root, 'public/models', f + '.glb'), path.join(out, f + '.glb')); fs.copyFileSync(path.join(root, 'art/lobby.svg'), path.join(out, 'lobby.svg'));
