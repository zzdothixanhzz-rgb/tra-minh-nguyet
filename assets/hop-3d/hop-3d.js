// Hộp quà 3D mở nắp. Thư viện Three.js chỉ tải khi khách cuộn gần tới hộp.
// Máy tắt đồ họa 3D (WebGL) thì dựng cùng chiếc hộp bằng CSS, các nút và thao tác giữ nguyên.
// Nếu cả hai cách đều hỏng thì giữ hộp CSS tự xoay sẵn có trong index.html.
{
  // Có nơi nhúng trang chép lại thẻ script nên không đọc được địa chỉ của tệp này: khi đó tính theo địa chỉ trang
  const ownTag = document.currentScript?.src ? document.currentScript : document.querySelector('script[src*="hop-3d.js"]');
  const ownUrl = new URL(ownTag?.src || "assets/hop-3d/hop-3d.js", document.baseURI);
  const base = new URL(".", ownUrl).href;
  const version = ownUrl.search; // ảnh đổi theo mã ?v= của tệp này
  const showcase = document.querySelector(".box-showcase");
  const stage = showcase?.querySelector(".box-stage");
  const spinButton = showcase?.querySelector(".box-toggle");
  const openButton = showcase?.querySelector(".box-open");
  const hint = showcase?.querySelector(".box-hint");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const hasWebGL = () => {
    try {
      const probe = document.createElement("canvas");
      const options = { failIfMajorPerformanceCaveat: true }; // máy chỉ giả lập được WebGL thì dùng bản CSS cho nhẹ
      return Boolean(probe.getContext("webgl2", options) || probe.getContext("webgl", options));
    } catch { return false; }
  };

  // Kích thước theo mm: hộp ngoài 450 × 280 × 60, gói 55 × 35 × 40, xếp 6 × 5, cách nhau 10
  const BOX = { w: 450, d: 280, h: 60, board: 2 };
  const TRAY = { w: 444, d: 275, top: 57.9, insertTop: 49 };
  const PACK = { w: 55, d: 35, h: 40, cols: 6, rows: 5, gap: 10, band: 40 };
  const COLOR = { paper: "#1f3d2b", inside: "#970202", lidInside: "#233e2d", insert: "#3a5a40", gold: "#d4b26a" };

  const RAD = Math.PI / 180;
  const VIEW_CLOSED = { yaw: -28 * RAD, pitch: 14 * RAD, zoom: 1 };
  const VIEW_OPEN = { yaw: -24 * RAD, pitch: 50 * RAD, zoom: 1 };
  const FOV = 20 * RAD;
  const SPIN_SPEED = 20 * RAD; // một vòng 18 giây
  const SWAY = { angle: 36 * RAD, rate: .35 }; // khi mở nắp, hộp lắc qua lại để luôn thấy gói trà
  const ZOOM = { min: .8, max: 2.8 };
  const PITCH = { min: -80 * RAD, max: 86 * RAD };
  const LID_SECONDS = 1.9;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const phase = (t, from, to) => ease(clamp((t - from) / (to - from), 0, 1));
  const nearestTurn = (angle, reference) => angle + Math.round((reference - angle) / (2 * Math.PI)) * 2 * Math.PI;

  const loadScript = (src) => new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Không tải được " + src));
    document.head.append(script);
  });
  const decodeImage = (src) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Không tải được " + src));
    image.src = src;
  });
  const loadImage = async (src) => { // tải qua fetch để WebGL luôn được phép dùng ảnh, kể cả khi trang nằm trong khung nhúng
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error(String(response.status));
      const url = URL.createObjectURL(await response.blob());
      try { return await decodeImage(url); } finally { URL.revokeObjectURL(url); }
    } catch { return decodeImage(src); }
  };

  const drawInsert = (T, bandImage, w, d) => { // mặt khay: nền xanh, dải chữ phía gáy, viền vàng
    const S = 4, canvas = document.createElement("canvas");
    canvas.width = w * S; canvas.height = d * S;
    const x = canvas.getContext("2d");
    x.fillStyle = COLOR.insert; x.fillRect(0, 0, w * S, d * S);
    x.drawImage(bandImage, 0, 0, w * S, PACK.band * S);
    x.strokeStyle = COLOR.gold; x.lineWidth = .8 * S;
    x.strokeRect(1.2 * S, 1.2 * S, (w - 2.4) * S, (d - 2.4) * S);
    const texture = new T.CanvasTexture(canvas);
    texture.repeat.set(1 / w, 1 / d); texture.offset.set(.5, .5); // ExtrudeGeometry lấy UV theo mm
    return texture;
  };

  const packGeometry = (T) => { // gói hút chân không: khối bo góc, mặt trên hơi phồng
    const w = PACK.w - 1, h = PACK.h, d = PACK.d - 1, r = 5, puff = 2.2;
    const g = new T.BoxGeometry(w, h, d, 18, 8, 14);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const inner = new T.Vector3(), dir = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      inner.set(clamp(x, r - w / 2, w / 2 - r), clamp(y, r - h / 2, h / 2 - r), clamp(z, r - d / 2, d / 2 - r));
      dir.set(x, y, z).sub(inner).normalize();
      const px = inner.x + dir.x * r, pz = inner.z + dir.z * r;
      let py = inner.y + dir.y * r;
      const drop = h / 2 - py; // phần in tràn xuống cạnh gói
      const fx = 2 * px / w, fz = 2 * pz / d, up = Math.max(0, dir.y);
      py += puff * (1 - fx * fx) * (1 - fz * fz) * up;
      p.setXYZ(i, px, py, pz);
      dir.x += up * puff * 4 * fx / w * (1 - fz * fz) * 1.6;
      dir.z += up * puff * 4 * fz / d * (1 - fx * fx) * 1.6;
      dir.normalize();
      n.setXYZ(i, dir.x, dir.y, dir.z);
      const ux = px + Math.sign(px) * drop * Math.abs(dir.x), uz = pz + Math.sign(pz) * drop * Math.abs(dir.z);
      const artW = PACK.w + 1, artH = artW * 594 / 768; // giữ đúng tỉ lệ ảnh gói trà
      uv.setXY(i, .5 + ux / artW, 1 - (uz + d / 2 + .8) / artH);
    }
    return g;
  };

  const buildBox = (T, images, anisotropy) => {
    const texture = (image) => new T.Texture(image);
    const printed = (t, roughness = .62) => {
      t.encoding = T.sRGBEncoding; t.anisotropy = anisotropy; t.needsUpdate = true;
      return new T.MeshStandardMaterial({ map: t, roughness });
    };
    const plain = (hex, roughness = .8) => {
      const m = new T.MeshStandardMaterial({ color: hex, roughness });
      m.color.convertSRGBToLinear();
      return m;
    };
    const paper = plain(COLOR.paper, .7), inside = plain(COLOR.inside, .9), lidInside = plain(COLOR.lidInside, .75);
    const front = printed(texture(images.front)), liner = printed(texture(images.liner), .75), back = printed(texture(images.back));
    back.map.center.set(.5, .5);
    // Hai cạnh đối xứng nhau: cành chè luôn mọc từ mép trước về phía gáy
    const right = printed(texture(images.side)), left = printed(texture(images.side));
    left.map.repeat.set(-1, 1); left.map.offset.set(1, 0);

    const box = new T.Group();
    // Thứ tự mặt: phải, trái, trên, dưới, trước, sau
    const slab = (parent, [w, h, d], [x, y, z], faces) => {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), faces);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    };
    const { w, d, h, board: b } = BOX, zBack = -d / 2;
    slab(box, [w, b, d], [0, b / 2, 0], [paper, paper, paper, back, paper, paper]);
    slab(box, [w, h - 2 * b, b], [0, h / 2, zBack + b / 2], [paper, paper, paper, paper, lidInside, paper]);

    const tz = zBack + b + TRAY.d / 2, wallH = TRAY.top - b, wallY = b + wallH / 2;
    slab(box, [TRAY.w, wallH, b], [0, wallY, tz + TRAY.d / 2 - b / 2], [paper, paper, inside, paper, paper, inside]);
    slab(box, [TRAY.w, wallH, b], [0, wallY, tz - TRAY.d / 2 + b / 2], [paper, paper, inside, paper, inside, paper]);
    slab(box, [b, wallH, TRAY.d], [TRAY.w / 2 - b / 2, wallY, tz], [right, inside, inside, paper, paper, paper]);
    slab(box, [b, wallH, TRAY.d], [b / 2 - TRAY.w / 2, wallY, tz], [inside, left, inside, paper, paper, paper]);

    const lid = new T.Group(), flap = new T.Group(), flapH = 52;
    lid.position.set(0, h, zBack);
    slab(lid, [w, b, d], [0, -b / 2, d / 2], [paper, paper, front, liner, paper, paper]);
    flap.position.set(0, -b, d);
    slab(flap, [w, flapH, b], [0, -flapH / 2, -b / 2], [paper, paper, paper, paper, paper, lidInside]);
    lid.add(flap); box.add(lid);

    // Khay cố định và 30 gói trà
    const iw = TRAY.w - 2 * b, id = TRAY.d - 2 * b, stepX = PACK.w + PACK.gap, stepZ = PACK.d + PACK.gap;
    const gridD = PACK.rows * stepZ - PACK.gap, z0 = -id / 2 + PACK.band + (id - PACK.band - gridD) / 2 + PACK.d / 2;
    const slots = [];
    for (let row = 0; row < PACK.rows; row++) for (let col = 0; col < PACK.cols; col++) {
      slots.push([(col - (PACK.cols - 1) / 2) * stepX, z0 + row * stepZ]);
    }
    const rect = (path, cx, cy, rw, rh) => {
      path.moveTo(cx - rw / 2, cy - rh / 2); path.lineTo(cx + rw / 2, cy - rh / 2);
      path.lineTo(cx + rw / 2, cy + rh / 2); path.lineTo(cx - rw / 2, cy + rh / 2); path.closePath();
      return path;
    };
    const shape = rect(new T.Shape(), 0, 0, iw, id);
    for (const [x, z] of slots) shape.holes.push(rect(new T.Path(), x, -z, PACK.w, PACK.d));
    const depth = TRAY.insertTop - 2 * b;
    const insertGeometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    insertGeometry.rotateX(-Math.PI / 2);
    const insert = new T.Mesh(insertGeometry, [printed(drawInsert(T, images.band, iw, id), .85), plain("#2c4631", .95)]);
    insert.position.set(0, 2 * b, tz);
    insert.castShadow = insert.receiveShadow = true;
    box.add(insert);

    const packMaterial = printed(texture(images.pack), .34);
    packMaterial.metalness = .15;
    const packs = new T.InstancedMesh(packGeometry(T), packMaterial, slots.length);
    const holder = new T.Object3D();
    slots.forEach(([x, z], i) => {
      const wobble = Math.sin(i * 12.9898) * .5; // lệch rất nhẹ cho tự nhiên, không gói nào giống hệt gói nào
      holder.position.set(x, TRAY.insertTop - PACK.h / 2 - 1.4 + wobble * .8, tz + z);
      holder.rotation.set(wobble * .02, wobble * .012, Math.sin(i * 4.1) * .012);
      holder.updateMatrix();
      packs.setMatrixAt(i, holder.matrix);
    });
    packs.castShadow = packs.receiveShadow = true;
    box.add(packs);
    return { box, lid, flap, back: back.map };
  };

  const createWebGLBox = (T, images) => {
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    const canvas = renderer.domElement;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;

    const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV / RAD, 1, 40, 8000);
    scene.add(new T.HemisphereLight(0xffffff, 0xaab5a8, .7));
    const sun = new T.DirectionalLight(0xfff6e6, .62);
    sun.position.set(-320, 760, 620);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -400, right: 400, top: 400, bottom: -400, near: 200, far: 2000 });
    sun.shadow.bias = -.0006; sun.shadow.normalBias = .6;
    scene.add(sun);
    const sheen = new T.DirectionalLight(0xfff1d6, .38); // hắt từ phía sau để giấy bạc gói trà ánh lên
    sheen.position.set(120, 700, -620);
    scene.add(sheen);

    const { box, lid, flap, back } = buildBox(T, images, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    const table = new T.Group(); // xoay quanh trục đứng
    table.add(box); scene.add(table);

    const shade = document.createElement("canvas");
    shade.width = shade.height = 128;
    const sx = shade.getContext("2d"), fade = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, "rgba(11,32,24,.55)"); fade.addColorStop(.55, "rgba(11,32,24,.3)"); fade.addColorStop(1, "rgba(11,32,24,0)");
    sx.fillStyle = fade; sx.fillRect(0, 0, 128, 128);
    const ground = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(shade), transparent: true, depthWrite: false }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1;
    table.add(ground);

    return {
      element: canvas,
      resize(w, h) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      },
      draw(p) {
        table.rotation.y = p.yaw;
        box.rotation.x = p.tilt;
        box.position.set(0, p.y, p.z);
        back.rotation = p.lying ? 0 : Math.PI;
        lid.rotation.x = -p.lid;
        flap.rotation.x = p.flap;
        ground.scale.set(p.shadowW, p.shadowD, 1);
        ground.material.opacity = p.shadow;
        camera.position.set(0, p.targetY + Math.sin(p.pitch) * p.distance, Math.cos(p.pitch) * p.distance);
        camera.lookAt(0, p.targetY, 0);
        renderer.render(scene, camera);
      },
    };
  };

  const buildCssBox = (S) => { // cùng chiếc hộp, ghép từ các mặt phẳng CSS 3D; S là số px cho 1 mm
    const { w, d, h } = BOX, root = document.createElement("div");
    const group = (parent) => { const g = document.createElement("div"); g.className = "lite-group"; parent.append(g); return g; };
    const at = (x, y, z) => `translate3d(${x * S}px,${-y * S}px,${z * S}px)`;
    const url = (file) => `url("${base + file + version}")`;
    const TURN = { front: "", back: "rotateY(180deg)", right: "rotateY(90deg)", left: "rotateY(-90deg)", up: "rotateX(90deg)", down: "rotateX(-90deg)" };
    // Mỗi mặt: cỡ (mm), vị trí tâm, hướng, nền; shade là độ tối thêm cho mặt khuất sáng
    const face = (parent, fw, fh, position, turn, { color = COLOR.paper, file, shade = 0, mirror = false } = {}) => {
      const el = document.createElement("div"), ink = mirror ? document.createElement("div") : el;
      el.className = "lite-face";
      el.style.cssText = `width:${fw * S}px;height:${fh * S}px;margin:${-fh * S / 2}px 0 0 ${-fw * S / 2}px`;
      el.style.transform = `${at(...position)} ${TURN[turn]}`;
      if (mirror) { ink.className = "lite-mirror"; el.append(ink); }
      ink.style.backgroundColor = color;
      ink.style.backgroundImage = [`linear-gradient(rgba(0,0,0,${shade}),rgba(0,0,0,${shade}))`, ...(file ? [url(file)] : [])].join(",");
      parent.append(el);
      return el;
    };
    root.className = "lite-group";
    const table = group(root), ground = face(table, w, w, [0, -1, 0], "up"), box = group(table);
    ground.style.background = "radial-gradient(closest-side, rgba(11,32,24,.5), rgba(11,32,24,.27) 55%, transparent)";

    const label = face(box, w, d, [0, 0, 0], "down", { file: "mat-sau.webp" });
    face(box, w, h, [0, h / 2, d / 2 - 1], "front", { shade: .06 });
    face(box, w, h, [0, h / 2, -d / 2], "back");
    face(box, d - 1, h, [w / 2, h / 2, -.5], "right", { file: "canh-ben.webp", shade: .14 });
    face(box, d - 1, h, [-w / 2, h / 2, -.5], "left", { file: "canh-ben.webp", shade: .14, mirror: true });
    // Lòng hộp: miệng khay và thành trong màu đỏ, bên dưới là khay 30 gói vẽ sẵn. Ẩn hẳn khi nắp đóng
    const inner = group(box), rim = face(inner, w, d - 2, [0, h - 2, -1], "up"), wall = 5, iw = w - 2 * wall, id = d - 2 - 2 * wall, top = TRAY.insertTop, wh = h - top - 1;
    rim.style.background = "none"; rim.style.border = `${wall * S}px solid ${COLOR.inside}`;
    const red = (shade) => ({ color: COLOR.inside, shade });
    face(inner, w - 4, d - 6, [0, top - 1, -1], "up", red(.2)); // lót dưới để không hở mép giữa các mặt
    face(inner, w, 4, [0, h - 2, .4 - d / 2], "front", { color: COLOR.lidInside });
    face(inner, iw, id, [0, top, -1], "up", { color: COLOR.insert, file: "khay-30-goi.webp" });
    face(inner, iw, wh, [0, top + wh / 2 - .5, -1 - id / 2], "front", red(.12));
    face(inner, iw, wh, [0, top + wh / 2 - .5, -1 + id / 2], "back", red(.4));
    face(inner, id, wh, [-iw / 2, top + wh / 2 - .5, -1], "right", red(.3));
    face(inner, id, wh, [iw / 2, top + wh / 2 - .5, -1], "left", red(.3));

    const lid = group(box), flap = group(lid), flapH = 54;
    face(lid, w, d, [0, 0, d / 2], "up", { file: "mat-truoc.webp" });
    face(lid, w, d, [0, 0, d / 2], "down", { file: "trong-nap.webp", shade: .04 });
    face(flap, w, flapH, [0, -flapH / 2, 0], "front");
    face(flap, w, flapH, [0, -flapH / 2, 0], "back", { color: COLOR.lidInside, shade: .15 });

    let lying = null;
    return {
      root,
      draw(p, depth) {
        root.style.transform = `translateZ(${depth - p.distance * S}px) rotateX(${-p.pitch}rad) translateY(${p.targetY * S}px)`;
        table.style.transform = `rotateY(${p.yaw}rad)`;
        box.style.transform = `${at(0, p.y, p.z)} rotateX(${-p.tilt}rad)`;
        lid.style.transform = `${at(0, h, -d / 2)} rotateX(${p.lid}rad)`;
        flap.style.transform = `${at(0, 0, d)} rotateX(${-p.flap}rad)`;
        inner.style.display = p.lid > 0 ? "" : "none";
        ground.style.transform = `${at(0, -1, 0)} rotateX(90deg) scale(${p.shadowW / w},${p.shadowD / w})`;
        ground.style.opacity = p.shadow;
        if (lying !== p.lying) { lying = p.lying; label.style.transform = `rotateX(-90deg) rotateZ(${lying ? 0 : 180}deg)`; }
      },
    };
  };

  const createCssBox = () => { // hai bản to nhỏ: bản gần đúng cỡ hiện trên màn hình cho nét mịn, bản lớn khi phóng to
    const wrap = document.createElement("div"), levels = new Map();
    let depth = 1, scale = 0, shown = null;
    return {
      element: wrap,
      resize(_, height) {
        depth = height / 2 / Math.tan(FOV / 2);
        wrap.style.perspective = `${depth}px`;
        if (Math.abs(depth / 1322 - scale) < scale * .1) return;
        scale = depth / 1322; // khoảng cách nhìn khi hộp đóng, tính theo mm
        levels.clear(); wrap.replaceChildren(); shown = null;
      },
      draw(p) {
        const level = p.zoom > 1.35 ? 2.4 : 1;
        if (!levels.has(level)) { const built = buildCssBox(scale * level); levels.set(level, built); wrap.append(built.root); }
        const box = levels.get(level);
        box.draw(p, depth);
        if (shown === box) return;
        if (shown) shown.root.style.display = "none";
        box.root.style.display = ""; shown = box;
      },
    };
  };

  const start = (box) => {
    box.element.classList.add("box-canvas");
    let aspect = 1;
    const view = { ...VIEW_CLOSED };
    let opened = false, openT = 0, tween = null, swayPhase = 0, spinRamp = 0;
    let visible = true, frameId = 0, last = 0, labelLying = false;
    const isManual = () => reduceMotion.matches || showcase.classList.contains("paused");
    const homeView = () => (opened ? VIEW_OPEN : VIEW_CLOSED);

    const glideTo = (goal, seconds) => {
      const to = { ...goal, yaw: nearestTurn(goal.yaw, view.yaw) };
      if (reduceMotion.matches) { Object.assign(view, to); tween = null; }
      else tween = { from: { ...view }, to, t: 0, seconds };
      swayPhase = Math.asin(clamp(goal.yaw / SWAY.angle, -1, 1));
      spinRamp = 0;
    };

    const draw = () => {
      const lie = phase(openT, 0, .5), lift = phase(openT, .28, 1);
      const tilt = (1 - lie) * Math.PI / 2, stand = Math.sin(tilt); // đứng khi đóng, nằm xuống khi mở
      const zoomIn = clamp(view.zoom - 1, 0, 1), tan = Math.tan(FOV / 2);
      const halfH = mix(212, 307, lie), halfW = mix(262, 276, lie);
      // Nhãn đáy luôn đọc xuôi: khi hộp đứng nhìn từ sau, khi hộp nằm nhìn từ dưới lên. Chỉ đổi chiều lúc đáy khuất hẳn
      const facing = -Math.cos(tilt) * Math.sin(view.pitch) - stand * Math.cos(view.yaw) * Math.cos(view.pitch);
      if (facing < -.08) labelLying = lie > .5;
      box.draw({
        yaw: view.yaw, pitch: view.pitch, zoom: view.zoom, tilt,
        y: BOX.d / 2 * stand, z: -BOX.h / 2 * stand,
        lid: lift * 108 * RAD, flap: lift * 20 * RAD,
        lying: labelLying,
        targetY: mix(BOX.d / 2, mix(160, 50, zoomIn), lie),
        distance: (Math.max(halfH / tan, halfW / (tan * aspect)) + 120) / view.zoom,
        shadowW: BOX.w * 1.2, shadowD: mix(BOX.h * 3.2, BOX.d * 1.35, lie), shadow: clamp(view.pitch / (6 * RAD), 0, 1),
      });
    };

    const step = (dt) => { // trả về true khi còn chuyển động
      let moving = false;
      const goal = opened ? 1 : 0;
      if (openT !== goal) {
        openT = reduceMotion.matches ? goal : clamp(openT + Math.sign(goal - openT) * dt / LID_SECONDS, 0, 1);
        moving = true;
      }
      if (tween) {
        tween.t = Math.min(1, tween.t + dt / tween.seconds);
        const k = ease(tween.t);
        for (const key of ["yaw", "pitch", "zoom"]) view[key] = mix(tween.from[key], tween.to[key], k);
        if (tween.t === 1) tween = null;
        moving = true;
      } else if (!isManual()) {
        spinRamp = Math.min(1, spinRamp + dt / .8);
        if (opened) {
          const before = Math.sin(swayPhase);
          swayPhase += SWAY.rate * dt * spinRamp;
          view.yaw += SWAY.angle * (Math.sin(swayPhase) - before);
        } else view.yaw += SPIN_SPEED * dt * spinRamp;
        moving = true;
      }
      return moving;
    };

    const tick = (now) => {
      frameId = 0;
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      const moving = step(dt);
      draw();
      if (moving) wake();
    };
    const wake = () => {
      if (frameId || !visible) return;
      if (performance.now() - last > 100) last = performance.now();
      frameId = requestAnimationFrame(tick);
    };

    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      aspect = w / h;
      box.resize(w, h);
      wake();
    };

    const describe = () => {
      stage.setAttribute("aria-label", opened
        ? "Mô hình 3D hộp quà Trà Đinh Minh Nguyệt đang mở nắp, bên trong có 30 gói trà xếp 6 cột, 5 hàng"
        : "Mô hình 3D hộp quà Trà Đinh Minh Nguyệt đang đóng nắp, cho thấy mặt trước, mặt sau và cạnh hộp");
    };
    const syncMode = () => { // chỉ nhận thao tác tay khi hộp đang tạm dừng, để vuốt trang không bị kẹt
      const manual = isManual();
      stage.classList.toggle("manual", manual);
      if (manual) stage.tabIndex = 0; else stage.removeAttribute("tabindex");
      if (hint) hint.classList.toggle("show", manual);
    };

    const setOpen = (next) => {
      opened = next;
      openButton.textContent = opened ? "Đóng nắp" : "Mở nắp";
      glideTo(opened || isManual() ? homeView() : { ...VIEW_CLOSED, yaw: view.yaw }, LID_SECONDS * .8);
      describe(); wake();
    };
    openButton.addEventListener("click", () => setOpen(!opened));

    // site.js đổi lớp "paused" và chữ trên nút; ở đây chỉ nối tiếp phần 3D
    spinButton?.addEventListener("click", () => {
      pointers.clear();
      if (!isManual()) glideTo(homeView(), .9);
      syncMode(); wake();
    });
    reduceMotion.addEventListener?.("change", () => { syncMode(); wake(); });

    const turn = (dx, dy) => {
      tween = null;
      view.yaw += dx; view.pitch = clamp(view.pitch + dy, PITCH.min, PITCH.max);
      wake();
    };
    const zoomBy = (factor) => {
      const next = clamp(view.zoom * factor, ZOOM.min, ZOOM.max);
      if (Math.abs(next - view.zoom) < 1e-4) return false;
      tween = null; view.zoom = next; wake();
      return true;
    };

    const pointers = new Map();
    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    stage.addEventListener("pointerdown", (e) => {
      if (!isManual() || (e.pointerType === "mouse" && e.button !== 0) || pointers.size === 2) return;
      stage.setPointerCapture?.(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.classList.add("grabbing");
    });
    stage.addEventListener("pointermove", (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const before = pointers.size === 2 ? spread() : 0, dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 2) { if (before > 0) zoomBy(spread() / before); }
      else turn(dx * .0085 / Math.sqrt(view.zoom), dy * .0065 / Math.sqrt(view.zoom));
    });
    const release = (e) => { pointers.delete(e.pointerId); if (!pointers.size) stage.classList.remove("grabbing"); };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) stage.addEventListener(type, release);

    stage.addEventListener("wheel", (e) => {
      if (!isManual()) return;
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1);
      // Hết cỡ thu phóng thì nhả ra cho trang cuộn tiếp
      if (zoomBy(Math.exp(-clamp(pixels, -240, 240) * (e.ctrlKey ? .01 : .0014))) || e.ctrlKey) e.preventDefault();
    }, { passive: false });

    stage.addEventListener("keydown", (e) => {
      if (!isManual()) return;
      const act = { ArrowLeft: () => turn(-.14, 0), ArrowRight: () => turn(.14, 0), ArrowUp: () => turn(0, -.1), ArrowDown: () => turn(0, .1), "+": () => zoomBy(1.15), "=": () => zoomBy(1.15), "-": () => zoomBy(1 / 1.15) }[e.key];
      if (act) { act(); e.preventDefault(); }
    });

    box.element.addEventListener("webglcontextlost", (e) => { e.preventDefault(); stage.classList.remove("ready"); });
    box.element.addEventListener("webglcontextrestored", () => { stage.classList.add("ready"); wake(); });

    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(stage);
    new ResizeObserver(resize).observe(stage);

    stage.append(box.element);
    resize();
    draw();
    stage.classList.add("ready");
    describe(); syncMode();
    return { setOpen };
  };

  const loadWebGLBox = async () => {
    const names = { front: "mat-truoc.webp", liner: "trong-nap.webp", band: "dai-chu.webp", back: "mat-sau.webp", side: "canh-ben.webp", pack: "goi-tra.webp" };
    const [, loaded] = await Promise.all([
      window.THREE || loadScript(base + "three.min.js"),
      Promise.all(Object.entries(names).map(async ([key, file]) => [key, await loadImage(base + file + version)])),
    ]);
    return createWebGLBox(window.THREE, Object.fromEntries(loaded));
  };
  const loadCssBox = async () => {
    await Promise.all(["mat-truoc.webp", "trong-nap.webp", "mat-sau.webp", "canh-ben.webp", "khay-30-goi.webp"].map((file) => decodeImage(base + file + version)));
    return createCssBox();
  };

  if (stage && openButton) {
    if (hint) hint.textContent = matchMedia("(pointer: coarse)").matches
      ? "Kéo để xoay hộp, chụm hai ngón để thu phóng"
      : "Kéo chuột để xoay hộp, cuộn chuột để thu phóng";
    let loading = false, wantOpen = false;
    openButton.hidden = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      for (const loadBox of hasWebGL() ? [loadWebGLBox, loadCssBox] : [loadCssBox]) {
        try {
          const model = start(await loadBox());
          showcase.dataset.cach = loadBox === loadCssBox ? "css" : "webgl";
          openButton.removeEventListener("click", queueOpen);
          if (wantOpen) model.setOpen(true);
          return;
        } catch (error) {
          console.warn("Một cách dựng hộp 3D không chạy được.", error);
          showcase.dataset.loi3d = String(error);
          stage.querySelector(".box-canvas")?.remove();
          stage.classList.remove("ready", "manual");
        }
      }
      openButton.hidden = true;
    };
    const queueOpen = () => { wantOpen = true; load(); }; // bấm trước khi tải xong thì mở ngay khi sẵn sàng
    openButton.addEventListener("click", queueOpen);
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      near.disconnect(); load();
    }, { rootMargin: "500px 0px" });
    near.observe(stage);
  }
}
